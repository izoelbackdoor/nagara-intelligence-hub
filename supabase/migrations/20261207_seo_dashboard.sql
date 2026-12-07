-- Dashboard SEO tahap 1 (7 Des 2026) — melanjutkan 20261205_seo_klien.sql. Aditif & aman diulang.
-- Tambahan: lead telepon & formulir (GA4), klik HP vs desktop + halaman teratas (Search Console),
-- kesehatan teknis per halaman penting (PageSpeed Insights + URL Inspection), kota & pesaing (persiapan DataForSEO tahap 2).
-- Rancangan: doc "Rancangan Dashboard SEO NADI".

-- ── 1. Kolom & tabel ──
alter table public.seo_situs
  add column if not exists halaman_penting text[] not null default '{}', -- URL yang dicek PageSpeed & indeks (maks 5; kosong = beranda)
  add column if not exists kota text,                                    -- lokasi pencarian DataForSEO (tahap 2), mis. 'Surabaya'
  add column if not exists pesaing text[] not null default '{}',         -- domain pesaing dipantau (tahap 2, maks 5)
  add column if not exists gbp_lokasi text;                              -- ID lokasi Google Business Profile (bila API disetujui)

alter table public.seo_bulanan
  add column if not exists telp_klik integer,     -- GA4: event klik telepon
  add column if not exists form_kirim integer,    -- GA4: generate_lead / form_submit
  add column if not exists klik_hp integer,       -- Search Console: klik dari HP
  add column if not exists klik_desktop integer;  -- Search Console: klik dari desktop (+ tablet)

create table if not exists public.seo_halaman (
  situs_id bigint not null references public.seo_situs(id) on delete cascade,
  bulan date not null,
  url text not null,
  klik integer, tayangan integer, ctr numeric, posisi numeric,
  primary key (situs_id, bulan, url)
);

create table if not exists public.seo_teknis (
  situs_id bigint not null references public.seo_situs(id) on delete cascade,
  tanggal date not null,
  url text not null,
  perangkat text not null check (perangkat in ('hp', 'desktop')),
  skor integer,               -- skor performa Lighthouse 0–100
  lcp_ms integer,             -- Largest Contentful Paint
  inp_ms integer,             -- Interaction to Next Paint (data lapangan; null bila belum ada)
  cls numeric,                -- Cumulative Layout Shift
  sumber text,                -- 'lapangan' (data pengguna Chrome) atau 'lab'
  indeks_status text,         -- hasil URL Inspection (hanya baris 'hp'), mis. 'Submitted and indexed'
  galat text,
  dibuat timestamptz not null default now(),
  primary key (situs_id, tanggal, url, perangkat)
);
create index if not exists seo_teknis_urut on public.seo_teknis (situs_id, url, perangkat, tanggal desc);

alter table public.seo_halaman enable row level security;
alter table public.seo_teknis enable row level security;

-- ── 2. Ingest Google (lib/seo.js) — sama seperti sebelumnya + kolom baru + halaman teratas ──
-- p = {situs_id, ok, info, bulanan:[{bulan,klik,tayangan,ctr,posisi,wa_klik,sesi_organik,telp_klik,form_kirim,klik_hp,klik_desktop}],
--      kata_kunci:[…], halaman:[{bulan,url,klik,tayangan,ctr,posisi}]}
create or replace function public.seo_ingest(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id bigint := (p->>'situs_id')::bigint; r jsonb; n1 int := 0; n2 int := 0; n3 int := 0; v_bln date[];
begin
  if not exists (select 1 from seo_situs where id = v_id) then return jsonb_build_object('ok', false, 'info', 'situs tidak ada'); end if;
  for r in select * from jsonb_array_elements(coalesce(p->'bulanan', '[]')) loop
    insert into seo_bulanan (situs_id, bulan, klik, tayangan, ctr, posisi, wa_klik, sesi_organik, telp_klik, form_kirim, klik_hp, klik_desktop, diubah)
    values (v_id, date_trunc('month', (r->>'bulan')::date)::date, (r->>'klik')::int, (r->>'tayangan')::int, (r->>'ctr')::numeric,
            (r->>'posisi')::numeric, (r->>'wa_klik')::int, (r->>'sesi_organik')::int, (r->>'telp_klik')::int, (r->>'form_kirim')::int,
            (r->>'klik_hp')::int, (r->>'klik_desktop')::int, now())
    on conflict (situs_id, bulan) do update set
      klik = coalesce(excluded.klik, seo_bulanan.klik), tayangan = coalesce(excluded.tayangan, seo_bulanan.tayangan),
      ctr = coalesce(excluded.ctr, seo_bulanan.ctr), posisi = coalesce(excluded.posisi, seo_bulanan.posisi),
      wa_klik = coalesce(excluded.wa_klik, seo_bulanan.wa_klik), sesi_organik = coalesce(excluded.sesi_organik, seo_bulanan.sesi_organik),
      telp_klik = coalesce(excluded.telp_klik, seo_bulanan.telp_klik), form_kirim = coalesce(excluded.form_kirim, seo_bulanan.form_kirim),
      klik_hp = coalesce(excluded.klik_hp, seo_bulanan.klik_hp), klik_desktop = coalesce(excluded.klik_desktop, seo_bulanan.klik_desktop),
      diubah = now();
    n1 := n1 + 1;
  end loop;
  for r in select * from jsonb_array_elements(coalesce(p->'kata_kunci', '[]')) loop
    insert into seo_kata_kunci (situs_id, bulan, kata_kunci, klik, tayangan, posisi)
    values (v_id, date_trunc('month', (r->>'bulan')::date)::date, lower(left(r->>'kata_kunci', 120)), (r->>'klik')::int, (r->>'tayangan')::int, (r->>'posisi')::numeric)
    on conflict (situs_id, bulan, kata_kunci) do update set klik = excluded.klik, tayangan = excluded.tayangan, posisi = excluded.posisi;
    n2 := n2 + 1;
  end loop;
  -- Halaman teratas: bulan yang dikirim diganti seluruhnya (daftar 10 besar bisa berubah).
  select coalesce(array_agg(distinct date_trunc('month', (x->>'bulan')::date)::date), '{}') into v_bln from jsonb_array_elements(coalesce(p->'halaman', '[]')) x;
  if cardinality(v_bln) > 0 then delete from seo_halaman where situs_id = v_id and bulan = any (v_bln); end if;
  for r in select * from jsonb_array_elements(coalesce(p->'halaman', '[]')) loop
    insert into seo_halaman (situs_id, bulan, url, klik, tayangan, ctr, posisi)
    values (v_id, date_trunc('month', (r->>'bulan')::date)::date, left(r->>'url', 500), (r->>'klik')::int, (r->>'tayangan')::int, (r->>'ctr')::numeric, (r->>'posisi')::numeric)
    on conflict (situs_id, bulan, url) do update set klik = excluded.klik, tayangan = excluded.tayangan, ctr = excluded.ctr, posisi = excluded.posisi;
    n3 := n3 + 1;
  end loop;
  update seo_situs set sinkron_at = now(), sinkron_ok = coalesce((p->>'ok')::boolean, true), sinkron_info = left(p->>'info', 500) where id = v_id;
  return jsonb_build_object('ok', true, 'bulanan', n1, 'kata_kunci', n2, 'halaman', n3);
end $$;

-- ── 3. Kesehatan teknis (PageSpeed + URL Inspection), bergilir agar muat dalam batas waktu cron ──
-- Pemeriksaan berikutnya: halaman penting (atau beranda) × HP/desktop yang belum dicek 7 hari terakhir, paling lama dulu.
drop function if exists public.seo_teknis_berikut(int);
create or replace function public.seo_teknis_berikut(p_limit int default 2, p_situs bigint default null)
returns jsonb language sql stable security definer set search_path = public as $$
  with u as (
    select s.id situs_id, s.gsc_property, x.url, d.perangkat
    from seo_situs s
    cross join lateral unnest(case when cardinality(s.halaman_penting) > 0 then s.halaman_penting[1:5] else array['https://' || s.domain || '/'] end) x(url)
    cross join (values ('hp'), ('desktop')) d(perangkat)
    where s.aktif and (p_situs is null or s.id = p_situs)
  ), t as (
    select u.*, (select max(tanggal) from seo_teknis k where k.situs_id = u.situs_id and k.url = u.url and k.perangkat = u.perangkat) terakhir from u
  )
  select coalesce(jsonb_agg(jsonb_build_object('situs_id', situs_id, 'gsc_property', gsc_property, 'url', url, 'perangkat', perangkat) order by terakhir nulls first, situs_id), '[]')
  from (select * from t where terakhir is null or terakhir < current_date - 6 order by terakhir nulls first, situs_id limit greatest(1, least(p_limit, 20))) z;
$$;

create or replace function public.seo_teknis_ingest(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from seo_situs where id = (p->>'situs_id')::bigint) then return jsonb_build_object('ok', false, 'info', 'situs tidak ada'); end if;
  insert into seo_teknis (situs_id, tanggal, url, perangkat, skor, lcp_ms, inp_ms, cls, sumber, indeks_status, galat)
  values ((p->>'situs_id')::bigint, current_date, left(p->>'url', 500), p->>'perangkat', (p->>'skor')::int, (p->>'lcp_ms')::int, (p->>'inp_ms')::int,
          (p->>'cls')::numeric, nullif(p->>'sumber', ''), left(nullif(p->>'indeks_status', ''), 120), left(nullif(p->>'galat', ''), 300))
  on conflict (situs_id, tanggal, url, perangkat) do update set skor = excluded.skor, lcp_ms = excluded.lcp_ms, inp_ms = excluded.inp_ms,
    cls = excluded.cls, sumber = excluded.sumber, indeks_status = coalesce(excluded.indeks_status, seo_teknis.indeks_status), galat = excluded.galat, dibuat = now();
  return jsonb_build_object('ok', true);
end $$;

-- Hasil teknis terbaru per halaman × perangkat (dipakai ringkasan, CC, portal).
create or replace function public.seo_teknis_terbaru(p_situs bigint)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('url', url, 'perangkat', perangkat, 'tanggal', tanggal, 'skor', skor, 'lcp_ms', lcp_ms,
           'inp_ms', inp_ms, 'cls', cls, 'sumber', sumber, 'indeks_status', indeks_status, 'galat', galat) order by url, perangkat desc), '[]')
  from (select distinct on (url, perangkat) * from seo_teknis where situs_id = p_situs order by url, perangkat, tanggal desc) z;
$$;

-- Situs yang perlu draf laporan bulan lalu (dipakai cron tanggal 3): punya data bulan itu, belum punya laporan.
create or replace function public.seo_draf_perlu()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'domain', s.domain)), '[]')
  from seo_situs s
  where s.aktif
    and exists (select 1 from seo_bulanan b where b.situs_id = s.id and b.bulan = (date_trunc('month', now()) - interval '1 month')::date)
    and not exists (select 1 from seo_laporan l where l.situs_id = s.id and l.bulan = (date_trunc('month', now()) - interval '1 month')::date);
$$;

-- ── 4. Ringkasan satu bulan — bentuk lama + lead, halaman teratas, teknis ──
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
                     'telp_klik', telp_klik, 'form_kirim', form_kirim,
                     'lead', case when wa_klik is null and telp_klik is null and form_kirim is null then null
                                  else coalesce(wa_klik, 0) + coalesce(telp_klik, 0) + coalesce(form_kirim, 0) end,
                     'maps', coalesce(maps_telepon, 0) + coalesce(maps_rute, 0)) order by bulan), '[]')
             from b where bulan between (p_bulan - interval '5 months')::date and p_bulan),
    'kata_kunci', (select coalesce(jsonb_agg(jsonb_build_object('kata_kunci', k.kata_kunci, 'posisi', k.posisi, 'klik', k.klik,
                     'posisi_awal', (select a.posisi from seo_kata_kunci a, s where a.situs_id = p_situs and a.bulan = s.baseline_bulan and a.kata_kunci = k.kata_kunci))
                     order by k.posisi nulls last), '[]')
             from seo_kata_kunci k where k.situs_id = p_situs and k.bulan = p_bulan),
    'kata_kunci_dipantau', (select cardinality(kata_kunci) from s),
    'halaman', (select coalesce(jsonb_agg(jsonb_build_object('url', url, 'klik', klik, 'tayangan', tayangan, 'posisi', posisi) order by klik desc nulls last), '[]')
                from (select * from seo_halaman where situs_id = p_situs and bulan = p_bulan order by klik desc nulls last limit 5) h),
    'teknis', seo_teknis_terbaru(p_situs)
  );
$$;

-- ── 5. Command Center ──
create or replace function public.hub_seo(p_id bigint default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when p_id is null then jsonb_build_object(
    'situs', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'wa', s.wa, 'nama', coalesce(s.nama, l.nama_klien), 'domain', s.domain, 'aktif', s.aktif,
        'mulai', s.mulai, 'baseline_bulan', s.baseline_bulan, 'sinkron_at', s.sinkron_at, 'sinkron_ok', s.sinkron_ok, 'sinkron_info', s.sinkron_info,
        'gsc', s.gsc_property is not null, 'ga4', s.ga4_property is not null,
        'akhir', (select jsonb_build_object('bulan', bulan, 'klik', klik, 'wa_klik', wa_klik,
                    'lead', case when wa_klik is null and telp_klik is null and form_kirim is null then null
                                 else coalesce(wa_klik, 0) + coalesce(telp_klik, 0) + coalesce(form_kirim, 0) end)
                  from seo_bulanan where situs_id = s.id and klik is not null order by bulan desc limit 1),
        'skor_hp', (select min(skor) from (select distinct on (url) skor from seo_teknis where situs_id = s.id and perangkat = 'hp' order by url, tanggal desc) t),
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
      'halaman', (select coalesce(jsonb_agg(jsonb_build_object('bulan', bulan, 'url', url, 'klik', klik, 'tayangan', tayangan, 'posisi', posisi) order by bulan desc, klik desc nulls last), '[]')
                  from seo_halaman where situs_id = s.id and bulan >= (date_trunc('month', now()) - interval '6 months')::date),
      'teknis', seo_teknis_terbaru(s.id),
      'laporan', (select coalesce(jsonb_agg(to_jsonb(r) order by bulan desc), '[]') from seo_laporan r where situs_id = s.id)
    ) from seo_situs s left join klien_layanan l on l.id = s.layanan_id where s.id = p_id
  ) end;
$$;

create or replace function public.hub_seo_aksi(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_op text := p->>'op'; v_id bigint; v_bulan date; v_kk text[]; v_hal text[]; v_pes text[]; r seo_laporan;
begin
  if v_op = 'situs_simpan' then
    if coalesce(trim(p->>'domain'), '') = '' or coalesce(p->>'wa', '') !~ '^62[0-9]{8,13}$' then
      return jsonb_build_object('ok', false, 'info', 'Isi nomor WA klien (62…) dan domain');
    end if;
    select coalesce(array_agg(k), '{}') into v_kk from (
      select distinct lower(trim(x)) k from jsonb_array_elements_text(coalesce(p->'kata_kunci', '[]')) x where trim(x) <> '' limit 50) z;
    select coalesce(array_agg(u), '{}') into v_hal from (
      select distinct trim(x) u from jsonb_array_elements_text(coalesce(p->'halaman_penting', '[]')) x where trim(x) ~ '^https?://[^ ]+$' limit 5) z;
    select coalesce(array_agg(d), '{}') into v_pes from (
      select distinct lower(regexp_replace(trim(x), '^https?://|/.*$', '', 'g')) d from jsonb_array_elements_text(coalesce(p->'pesaing', '[]')) x where trim(x) <> '' limit 5) z;
    if nullif(p->>'id', '') is null then
      insert into seo_situs (wa, nama, layanan_id, domain, gsc_property, ga4_property, wa_pola, kata_kunci, mulai, baseline_bulan, aktif, halaman_penting, kota, pesaing)
      values (p->>'wa', nullif(trim(p->>'nama'), ''), nullif(p->>'layanan_id', '')::bigint,
              lower(regexp_replace(trim(p->>'domain'), '^https?://|/+$', '', 'g')),
              nullif(trim(p->>'gsc_property'), ''), nullif(regexp_replace(coalesce(p->>'ga4_property', ''), '\D', '', 'g'), ''),
              coalesce(nullif(trim(p->>'wa_pola'), ''), 'wa.me|api.whatsapp.com|whatsapp.com'), v_kk,
              nullif(p->>'mulai', '')::date, date_trunc('month', nullif(p->>'baseline_bulan', '')::date)::date, true,
              v_hal, nullif(trim(p->>'kota'), ''), v_pes)
      returning id into v_id;
    else
      v_id := (p->>'id')::bigint;
      update seo_situs set wa = p->>'wa', nama = nullif(trim(p->>'nama'), ''), layanan_id = nullif(p->>'layanan_id', '')::bigint,
        domain = lower(regexp_replace(trim(p->>'domain'), '^https?://|/+$', '', 'g')),
        gsc_property = nullif(trim(p->>'gsc_property'), ''), ga4_property = nullif(regexp_replace(coalesce(p->>'ga4_property', ''), '\D', '', 'g'), ''),
        wa_pola = coalesce(nullif(trim(p->>'wa_pola'), ''), wa_pola), kata_kunci = v_kk,
        mulai = nullif(p->>'mulai', '')::date, baseline_bulan = date_trunc('month', nullif(p->>'baseline_bulan', '')::date)::date,
        aktif = coalesce((p->>'aktif')::boolean, aktif),
        halaman_penting = case when p ? 'halaman_penting' then v_hal else halaman_penting end,
        kota = case when p ? 'kota' then nullif(trim(p->>'kota'), '') else kota end,
        pesaing = case when p ? 'pesaing' then v_pes else pesaing end,
        diubah = now()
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
    -- Draf otomatis (Claude) tidak boleh menimpa laporan yang sudah terbit.
    if coalesce((p->>'hanya_draf')::boolean, false) and exists (select 1 from seo_laporan where situs_id = v_id and bulan = v_bulan and status = 'terbit') then
      return jsonb_build_object('ok', false, 'info', 'Laporan bulan ini sudah terbit — tarik dulu bila ingin membuat draf baru');
    end if;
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

-- Situs aktif untuk sinkron (lib/seo.js)
create or replace function public.seo_situs_sinkron()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'domain', domain, 'gsc_property', gsc_property, 'ga4_property', ga4_property,
           'wa_pola', wa_pola, 'kata_kunci', kata_kunci, 'baseline_bulan', baseline_bulan, 'sinkron_at', sinkron_at) order by sinkron_at nulls first), '[]')
  from seo_situs where aktif and (gsc_property is not null or ga4_property is not null);
$$;

revoke all on function public.seo_ingest(jsonb), public.seo_ringkas(bigint, date), public.hub_seo(bigint), public.hub_seo_aksi(jsonb),
  public.seo_situs_sinkron(), public.seo_teknis_berikut(int, bigint), public.seo_teknis_ingest(jsonb), public.seo_teknis_terbaru(bigint),
  public.seo_draf_perlu() from public, anon, authenticated;
