-- Laporan SEO klien (5 Des 2026)
-- Data bulanan per situs klien SEO: Google Search Console + GA4 (sinkron otomatis dari server CC, lib/seo.js),
-- Google Business Profile (diisi pemilik), laporan bulanan (draf → terbit). Klien hanya melihat laporan TERBIT
-- di portal klien.nagaraku.id (RPC klien_seo, service role saja). Aditif & aman diulang.

-- ── 1. Tabel ──
create table if not exists public.seo_situs (
  id bigserial primary key,
  wa text not null,                         -- nomor klien (format 62…), sama dengan klien_layanan.wa
  nama text,                                -- nama usaha yang tampil di laporan
  layanan_id bigint references public.klien_layanan(id) on delete set null,
  domain text not null,                     -- contoh: ahsanperdanaofficial.com
  gsc_property text,                        -- 'sc-domain:contoh.com' atau 'https://contoh.com/'
  ga4_property text,                        -- angka property GA4, contoh '412345678'
  wa_pola text not null default 'wa.me|api.whatsapp.com|whatsapp.com', -- linkDomain klik keluar yang dihitung sebagai chat WA
  kata_kunci text[] not null default '{}',  -- kata kunci yang dipantau (maks 50)
  mulai date,                               -- tanggal pekerjaan SEO dimulai
  baseline_bulan date,                      -- bulan pembanding (umumnya bulan sebelum mulai)
  aktif boolean not null default true,
  sinkron_at timestamptz,
  sinkron_ok boolean,
  sinkron_info text,
  dibuat timestamptz not null default now(),
  diubah timestamptz not null default now()
);
create index if not exists seo_situs_wa on public.seo_situs (wa);

create table if not exists public.seo_bulanan (
  situs_id bigint not null references public.seo_situs(id) on delete cascade,
  bulan date not null,                      -- tanggal 1 bulan itu
  klik integer, tayangan integer, ctr numeric, posisi numeric,          -- Search Console
  wa_klik integer, sesi_organik integer,                                -- GA4
  maps_telepon integer, maps_rute integer, maps_tayangan integer,       -- Google Business Profile (manual)
  ulasan_jumlah integer, ulasan_rating numeric,
  diubah timestamptz not null default now(),
  primary key (situs_id, bulan)
);

create table if not exists public.seo_kata_kunci (
  situs_id bigint not null references public.seo_situs(id) on delete cascade,
  bulan date not null,
  kata_kunci text not null,
  klik integer, tayangan integer, posisi numeric,
  primary key (situs_id, bulan, kata_kunci)
);

create table if not exists public.seo_laporan (
  id bigserial primary key,
  situs_id bigint not null references public.seo_situs(id) on delete cascade,
  bulan date not null,
  status text not null default 'draf' check (status in ('draf', 'terbit')),
  ringkasan text,
  sorotan jsonb not null default '[]',      -- ["Halaman baru … menyumbang 112 klik", …]
  pekerjaan jsonb not null default '[]',    -- [{"kategori":"Artikel","isi":"…"}]
  rencana jsonb not null default '[]',      -- [{"judul":"…","isi":"…"}]
  target jsonb not null default '[]',       -- [{"label":"Artikel terbit","selesai":4,"target":4}]
  catatan jsonb not null default '[]',      -- ["…"]
  keputusan text,                           -- "Perlu keputusan Anda"
  sesi text,                                -- "Rabu, 9 Des 2026 · 10.00 WIB · Google Meet"
  terbit_at timestamptz,
  dibuat timestamptz not null default now(),
  diubah timestamptz not null default now(),
  unique (situs_id, bulan)
);

alter table public.seo_situs enable row level security;
alter table public.seo_bulanan enable row level security;
alter table public.seo_kata_kunci enable row level security;
alter table public.seo_laporan enable row level security;

-- ── 2. Ingest hasil sinkron Google (dipanggil lib/seo.js) ──
-- p = {situs_id, ok, info, bulanan:[{bulan,klik,tayangan,ctr,posisi,wa_klik,sesi_organik}], kata_kunci:[{bulan,kata_kunci,klik,tayangan,posisi}]}
-- Kolom yang tidak dikirim (null) tidak menimpa nilai lama; kolom Google Business Profile tidak disentuh.
create or replace function public.seo_ingest(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id bigint := (p->>'situs_id')::bigint; r jsonb; n1 int := 0; n2 int := 0;
begin
  if not exists (select 1 from seo_situs where id = v_id) then return jsonb_build_object('ok', false, 'info', 'situs tidak ada'); end if;
  for r in select * from jsonb_array_elements(coalesce(p->'bulanan', '[]')) loop
    insert into seo_bulanan (situs_id, bulan, klik, tayangan, ctr, posisi, wa_klik, sesi_organik, diubah)
    values (v_id, date_trunc('month', (r->>'bulan')::date)::date, (r->>'klik')::int, (r->>'tayangan')::int, (r->>'ctr')::numeric,
            (r->>'posisi')::numeric, (r->>'wa_klik')::int, (r->>'sesi_organik')::int, now())
    on conflict (situs_id, bulan) do update set
      klik = coalesce(excluded.klik, seo_bulanan.klik), tayangan = coalesce(excluded.tayangan, seo_bulanan.tayangan),
      ctr = coalesce(excluded.ctr, seo_bulanan.ctr), posisi = coalesce(excluded.posisi, seo_bulanan.posisi),
      wa_klik = coalesce(excluded.wa_klik, seo_bulanan.wa_klik), sesi_organik = coalesce(excluded.sesi_organik, seo_bulanan.sesi_organik),
      diubah = now();
    n1 := n1 + 1;
  end loop;
  for r in select * from jsonb_array_elements(coalesce(p->'kata_kunci', '[]')) loop
    insert into seo_kata_kunci (situs_id, bulan, kata_kunci, klik, tayangan, posisi)
    values (v_id, date_trunc('month', (r->>'bulan')::date)::date, lower(left(r->>'kata_kunci', 120)), (r->>'klik')::int, (r->>'tayangan')::int, (r->>'posisi')::numeric)
    on conflict (situs_id, bulan, kata_kunci) do update set klik = excluded.klik, tayangan = excluded.tayangan, posisi = excluded.posisi;
    n2 := n2 + 1;
  end loop;
  update seo_situs set sinkron_at = now(), sinkron_ok = coalesce((p->>'ok')::boolean, true), sinkron_info = left(p->>'info', 500) where id = v_id;
  return jsonb_build_object('ok', true, 'bulanan', n1, 'kata_kunci', n2);
end $$;

-- ── 3. Ringkasan satu bulan (dipakai CC & portal) ──
create or replace function public.seo_ringkas(p_situs bigint, p_bulan date)
returns jsonb language sql stable security definer set search_path = public as $$
  with s as (select * from seo_situs where id = p_situs),
  b as (select * from seo_bulanan where situs_id = p_situs)
  select jsonb_build_object(
    'bulan', p_bulan,
    'ini', (select to_jsonb(b) - 'situs_id' from b where bulan = p_bulan),
    'lalu', (select to_jsonb(b) - 'situs_id' from b where bulan = (p_bulan - interval '1 month')::date),
    'baseline', (select to_jsonb(b) - 'situs_id' from b, s where b.bulan = s.baseline_bulan),
    'tren', (select coalesce(jsonb_agg(jsonb_build_object('bulan', bulan, 'klik', klik, 'tayangan', tayangan, 'wa_klik', wa_klik,
                     'maps', coalesce(maps_telepon, 0) + coalesce(maps_rute, 0)) order by bulan), '[]')
             from b where bulan between (p_bulan - interval '5 months')::date and p_bulan),
    'kata_kunci', (select coalesce(jsonb_agg(jsonb_build_object('kata_kunci', k.kata_kunci, 'posisi', k.posisi, 'klik', k.klik,
                     'posisi_awal', (select a.posisi from seo_kata_kunci a, s where a.situs_id = p_situs and a.bulan = s.baseline_bulan and a.kata_kunci = k.kata_kunci))
                     order by k.posisi nulls last), '[]')
             from seo_kata_kunci k where k.situs_id = p_situs and k.bulan = p_bulan),
    'kata_kunci_dipantau', (select cardinality(kata_kunci) from s)
  );
$$;

-- ── 4. Command Center ──
create or replace function public.hub_seo(p_id bigint default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when p_id is null then jsonb_build_object(
    'situs', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'wa', s.wa, 'nama', coalesce(s.nama, l.nama_klien), 'domain', s.domain, 'aktif', s.aktif,
        'mulai', s.mulai, 'baseline_bulan', s.baseline_bulan, 'sinkron_at', s.sinkron_at, 'sinkron_ok', s.sinkron_ok, 'sinkron_info', s.sinkron_info,
        'gsc', s.gsc_property is not null, 'ga4', s.ga4_property is not null,
        'akhir', (select jsonb_build_object('bulan', bulan, 'klik', klik, 'wa_klik', wa_klik) from seo_bulanan where situs_id = s.id and klik is not null order by bulan desc limit 1),
        'laporan', (select jsonb_build_object('bulan', bulan, 'status', status) from seo_laporan where situs_id = s.id order by bulan desc limit 1)
      ) order by s.aktif desc, s.id desc), '[]') from seo_situs s left join klien_layanan l on l.id = s.layanan_id),
    'klien', (select coalesce(jsonb_agg(distinct jsonb_build_object('wa', wa, 'nama', nama_klien, 'layanan_id', id, 'layanan', layanan_kode)), '[]')
              from klien_layanan where layanan_kode like 'seo%' and status in ('aktif', 'penawaran')),
    'google', jsonb_build_object('catatan', 'Akun layanan Google diatur di env GOOGLE_SA_JSON server CC')
  ) else (
    select jsonb_build_object(
      'situs', to_jsonb(s) || jsonb_build_object('nama', coalesce(s.nama, l.nama_klien)),
      'bulanan', (select coalesce(jsonb_agg(to_jsonb(b) - 'situs_id' order by bulan desc), '[]') from (select * from seo_bulanan where situs_id = s.id order by bulan desc limit 18) b),
      'kata_kunci', (select coalesce(jsonb_agg(jsonb_build_object('bulan', bulan, 'kata_kunci', kata_kunci, 'posisi', posisi, 'klik', klik, 'tayangan', tayangan) order by bulan desc, posisi nulls last), '[]')
                     from seo_kata_kunci where situs_id = s.id and bulan >= (date_trunc('month', now()) - interval '12 months')::date),
      'laporan', (select coalesce(jsonb_agg(to_jsonb(r) order by bulan desc), '[]') from seo_laporan r where situs_id = s.id)
    ) from seo_situs s left join klien_layanan l on l.id = s.layanan_id where s.id = p_id
  ) end;
$$;

create or replace function public.hub_seo_aksi(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_op text := p->>'op'; v_id bigint; v_bulan date; v_kk text[]; r seo_laporan;
begin
  if v_op = 'situs_simpan' then
    if coalesce(trim(p->>'domain'), '') = '' or coalesce(p->>'wa', '') !~ '^62[0-9]{8,13}$' then
      return jsonb_build_object('ok', false, 'info', 'Isi nomor WA klien (62…) dan domain');
    end if;
    select coalesce(array_agg(k), '{}') into v_kk from (
      select distinct lower(trim(x)) k from jsonb_array_elements_text(coalesce(p->'kata_kunci', '[]')) x where trim(x) <> '' limit 50) z;
    if nullif(p->>'id', '') is null then
      insert into seo_situs (wa, nama, layanan_id, domain, gsc_property, ga4_property, wa_pola, kata_kunci, mulai, baseline_bulan, aktif)
      values (p->>'wa', nullif(trim(p->>'nama'), ''), nullif(p->>'layanan_id', '')::bigint,
              lower(regexp_replace(trim(p->>'domain'), '^https?://|/+$', '', 'g')),
              nullif(trim(p->>'gsc_property'), ''), nullif(regexp_replace(coalesce(p->>'ga4_property', ''), '\D', '', 'g'), ''),
              coalesce(nullif(trim(p->>'wa_pola'), ''), 'wa.me|api.whatsapp.com|whatsapp.com'), v_kk,
              nullif(p->>'mulai', '')::date, date_trunc('month', nullif(p->>'baseline_bulan', '')::date)::date, true)
      returning id into v_id;
    else
      v_id := (p->>'id')::bigint;
      update seo_situs set wa = p->>'wa', nama = nullif(trim(p->>'nama'), ''), layanan_id = nullif(p->>'layanan_id', '')::bigint,
        domain = lower(regexp_replace(trim(p->>'domain'), '^https?://|/+$', '', 'g')),
        gsc_property = nullif(trim(p->>'gsc_property'), ''), ga4_property = nullif(regexp_replace(coalesce(p->>'ga4_property', ''), '\D', '', 'g'), ''),
        wa_pola = coalesce(nullif(trim(p->>'wa_pola'), ''), wa_pola), kata_kunci = v_kk,
        mulai = nullif(p->>'mulai', '')::date, baseline_bulan = date_trunc('month', nullif(p->>'baseline_bulan', '')::date)::date,
        aktif = coalesce((p->>'aktif')::boolean, aktif), diubah = now()
      where id = v_id;
      if not found then return jsonb_build_object('ok', false, 'info', 'Situs tidak ditemukan'); end if;
    end if;
    return jsonb_build_object('ok', true, 'id', v_id);

  elsif v_op = 'gbp_simpan' then
    v_id := (p->>'situs_id')::bigint; v_bulan := date_trunc('month', (p->>'bulan')::date)::date;
    insert into seo_bulanan (situs_id, bulan, maps_telepon, maps_rute, maps_tayangan, ulasan_jumlah, ulasan_rating, diubah)
    values (v_id, v_bulan, nullif(p->>'maps_telepon', '')::int, nullif(p->>'maps_rute', '')::int, nullif(p->>'maps_tayangan', '')::int,
            nullif(p->>'ulasan_jumlah', '')::int, nullif(p->>'ulasan_rating', '')::numeric, now())
    on conflict (situs_id, bulan) do update set maps_telepon = excluded.maps_telepon, maps_rute = excluded.maps_rute,
      maps_tayangan = excluded.maps_tayangan, ulasan_jumlah = excluded.ulasan_jumlah, ulasan_rating = excluded.ulasan_rating, diubah = now();
    return jsonb_build_object('ok', true);

  elsif v_op = 'laporan_simpan' then
    v_id := (p->>'situs_id')::bigint; v_bulan := date_trunc('month', (p->>'bulan')::date)::date;
    if v_bulan is null or not exists (select 1 from seo_situs where id = v_id) then return jsonb_build_object('ok', false, 'info', 'Situs/bulan tidak valid'); end if;
    insert into seo_laporan (situs_id, bulan, ringkasan, sorotan, pekerjaan, rencana, target, catatan, keputusan, sesi)
    values (v_id, v_bulan, nullif(trim(p->>'ringkasan'), ''), coalesce(p->'sorotan', '[]'), coalesce(p->'pekerjaan', '[]'), coalesce(p->'rencana', '[]'),
            coalesce(p->'target', '[]'), coalesce(p->'catatan', '[]'), nullif(trim(p->>'keputusan'), ''), nullif(trim(p->>'sesi'), ''))
    on conflict (situs_id, bulan) do update set ringkasan = excluded.ringkasan, sorotan = excluded.sorotan, pekerjaan = excluded.pekerjaan,
      rencana = excluded.rencana, target = excluded.target, catatan = excluded.catatan, keputusan = excluded.keputusan, sesi = excluded.sesi, diubah = now()
    returning * into r;
    return jsonb_build_object('ok', true, 'laporan', to_jsonb(r));

  elsif v_op in ('laporan_terbit', 'laporan_tarik') then
    update seo_laporan set status = case when v_op = 'laporan_terbit' then 'terbit' else 'draf' end,
      terbit_at = case when v_op = 'laporan_terbit' then now() else null end, diubah = now()
    where id = (p->>'id')::bigint returning * into r;
    if not found then return jsonb_build_object('ok', false, 'info', 'Laporan tidak ditemukan'); end if;
    if v_op = 'laporan_terbit' and coalesce(r.ringkasan, '') = '' then
      update seo_laporan set status = 'draf', terbit_at = null where id = r.id;
      return jsonb_build_object('ok', false, 'info', 'Isi ringkasan sebelum menerbitkan');
    end if;
    insert into office_events (desk_key, level, message, meta)
      select 'usul', 'info', case when v_op = 'laporan_terbit' then 'Laporan SEO terbit: ' else 'Laporan SEO ditarik: ' end
             || coalesce(s.nama, s.domain) || ' · ' || to_char(r.bulan, 'MM/YYYY'), jsonb_build_object('seo_laporan', r.id)
      from seo_situs s where s.id = r.situs_id;
    return jsonb_build_object('ok', true, 'laporan', to_jsonb(r),
      'situs', (select jsonb_build_object('wa', wa, 'nama', nama, 'domain', domain) from seo_situs where id = r.situs_id));
  end if;
  return jsonb_build_object('ok', false, 'info', 'op tidak dikenal');
end $$;

-- ── 5. Portal klien (repo nadi-international, service role) ──
-- Hanya laporan TERBIT milik nomor ini. p_situs/p_bulan kosong = laporan terbaru.
create or replace function public.klien_seo(p_wa text, p_situs bigint default null, p_bulan date default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_daftar jsonb; v_lap seo_laporan; v_s seo_situs;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'nama', coalesce(s.nama, s.domain), 'domain', s.domain,
           'bulan', (select coalesce(jsonb_agg(bulan order by bulan desc), '[]') from seo_laporan where situs_id = s.id and status = 'terbit'))
         order by s.id), '[]')
    into v_daftar from seo_situs s where s.wa = p_wa and s.aktif
      and exists (select 1 from seo_laporan where situs_id = s.id and status = 'terbit');
  select l.* into v_lap from seo_laporan l join seo_situs s on s.id = l.situs_id
   where s.wa = p_wa and s.aktif and l.status = 'terbit'
     and (p_situs is null or l.situs_id = p_situs) and (p_bulan is null or l.bulan = date_trunc('month', p_bulan)::date)
   order by l.bulan desc limit 1;
  if v_lap.id is null then return jsonb_build_object('daftar', v_daftar, 'laporan', null); end if;
  select * into v_s from seo_situs where id = v_lap.situs_id;
  return jsonb_build_object('daftar', v_daftar,
    'situs', jsonb_build_object('id', v_s.id, 'nama', coalesce(v_s.nama, v_s.domain), 'domain', v_s.domain, 'mulai', v_s.mulai, 'baseline_bulan', v_s.baseline_bulan),
    'laporan', to_jsonb(v_lap) - 'situs_id' - 'dibuat',
    'data', seo_ringkas(v_s.id, v_lap.bulan));
end $$;

-- Klien SEO boleh masuk portal walau belum punya tagihan/proyek.
create or replace function public.klien_boleh_login(p_wa text)
returns jsonb language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from klien_akun where wa = p_wa and not aktif) then jsonb_build_object('boleh', false, 'alasan', 'diblokir')
    else jsonb_build_object('boleh',
      exists (select 1 from klien_akun where wa = p_wa and aktif)
      or exists (select 1 from prod_projects where no_wa = p_wa and status <> 'batal')
      or exists (select 1 from sales_quotes where client_wa = p_wa and status in ('terkirim', 'diterima'))
      or exists (select 1 from project_briefs where no_wa = p_wa and status in ('Penawaran Terkirim', 'Negosiasi', 'Deal'))
      or exists (select 1 from klien_tagihan where wa = p_wa and status <> 'batal')
      or exists (select 1 from klien_layanan where wa = p_wa)
      or exists (select 1 from seo_situs where wa = p_wa and aktif),
      'nama', coalesce(
        (select nama from klien_akun where wa = p_wa),
        (select nama_klien from klien_layanan where wa = p_wa order by id desc limit 1),
        (select nama from seo_situs where wa = p_wa and nama is not null order by id desc limit 1),
        (select nama_usaha from prod_projects where no_wa = p_wa order by created_at desc limit 1),
        (select nama_usaha from project_briefs where no_wa = p_wa order by created_at desc limit 1),
        (select client_name from sales_quotes where client_wa = p_wa order by id desc limit 1)))
  end;
$$;

-- Situs aktif untuk sinkron (lib/seo.js)
create or replace function public.seo_situs_sinkron()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'domain', domain, 'gsc_property', gsc_property, 'ga4_property', ga4_property,
           'wa_pola', wa_pola, 'kata_kunci', kata_kunci, 'baseline_bulan', baseline_bulan, 'sinkron_at', sinkron_at) order by sinkron_at nulls first), '[]')
  from seo_situs where aktif and (gsc_property is not null or ga4_property is not null);
$$;

revoke all on function public.seo_ingest(jsonb), public.seo_ringkas(bigint, date), public.hub_seo(bigint), public.hub_seo_aksi(jsonb),
  public.klien_seo(text, bigint, date), public.klien_boleh_login(text), public.seo_situs_sinkron() from public, anon, authenticated;
