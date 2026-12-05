-- Portal klien NADI (klien.nagaraku.id) + katalog layanan NADI — 5 Des 2026.
-- Portal dijalankan repo nadi-international (api/klien.js) dengan service role; semua fungsi di sini
-- hanya bisa dipanggil service role (tidak untuk anon/authenticated). Aditif & aman diulang.

-- ── 1. Katalog layanan NADI (peta usaha: Studio NADI = jasa, NADI Platform = SaaS) ──
create table if not exists public.nadi_layanan (
  kode        text primary key,
  lini        text not null check (lini in ('studio', 'platform')),
  kelompok    text not null,                 -- mis. Website, Otomasi, Pemeliharaan, SaaS
  nama        text not null,
  deskripsi   text,
  model       text not null check (model in ('sekali', 'bulanan', 'langganan', 'khusus')),
  harga_mulai numeric,                       -- rupiah; null = penawaran khusus
  status      text not null default 'aktif' check (status in ('aktif', 'akan_datang', 'ide', 'arsip')),
  url         text,
  urutan      int not null default 100,
  diubah      timestamptz not null default now()
);
alter table public.nadi_layanan enable row level security;

insert into public.nadi_layanan (kode, lini, kelompok, nama, deskripsi, model, harga_mulai, status, url, urutan) values
  ('web-esensial',  'studio', 'Website', 'Website Esensial', 's.d. 5 halaman, 1 fitur sederhana, SEO dasar, 14 hari kerja', 'sekali', 4000000, 'aktif', null, 10),
  ('web-bisnis',    'studio', 'Website', 'Website Bisnis', 's.d. 10 halaman, CMS + blog, SEO + setup Google, ±3 minggu', 'sekali', 7500000, 'aktif', null, 11),
  ('web-pro',       'studio', 'Website', 'Website Pro', 's.d. 20 halaman dua bahasa, booking, admin panel, payment gateway', 'sekali', 12000000, 'aktif', null, 12),
  ('sistem-custom', 'studio', 'Sistem & aplikasi', 'Sistem informasi & aplikasi bisnis kustom', 'Aplikasi web sesuai proses bisnis', 'khusus', null, 'aktif', null, 20),
  ('otomasi',       'studio', 'Otomasi', 'Otomasi proses & integrasi', 'WhatsApp, API, alur kerja otomatis', 'khusus', null, 'aktif', null, 30),
  ('dashboard',     'studio', 'Data', 'Data, dashboard & pelaporan', 'Dashboard bisnis dan laporan otomatis', 'khusus', null, 'aktif', null, 40),
  ('hosting',       'studio', 'Pemeliharaan', 'Layanan bulanan (domain, hosting, SSL)', 'Wajib untuk website yang kami kelola', 'bulanan', 400000, 'aktif', null, 50),
  ('maint-basic',   'studio', 'Pemeliharaan', 'Maintenance Basic', null, 'bulanan', 300000, 'aktif', null, 51),
  ('maint-standard','studio', 'Pemeliharaan', 'Maintenance Standard', null, 'bulanan', 500000, 'aktif', null, 52),
  ('maint-pro',     'studio', 'Pemeliharaan', 'Maintenance Professional', null, 'bulanan', 1000000, 'aktif', null, 53),
  ('konsultasi',    'studio', 'Konsultasi', 'Konsultasi IT & transformasi digital', null, 'khusus', null, 'aktif', null, 60),
  ('konten-medsos', 'studio', 'Konten', 'Konten & kelola media sosial', null, 'bulanan', null, 'akan_datang', null, 70),
  ('seo-bulanan',   'studio', 'Konten', 'SEO bulanan', null, 'bulanan', null, 'akan_datang', null, 71),
  ('edukit',        'platform', 'SaaS', 'Nagara EduKit', 'Operasional diklat: presensi, sertifikat, laporan', 'langganan', 499000, 'aktif', 'https://edukit.nagaraku.id', 100),
  ('hadir',         'platform', 'SaaS', 'Nagara Hadir', 'Absensi GPS + selfie & HRIS', 'langganan', null, 'aktif', 'https://hadir-absensi.vercel.app', 101),
  ('kasir',         'platform', 'SaaS', 'Nagara Kasir', 'POS UMKM multi-vertikal', 'langganan', null, 'akan_datang', null, 102),
  ('smartdocs',     'platform', 'SaaS', 'Nagara SmartDocs', 'Alat PDF & dokumen', 'langganan', null, 'akan_datang', null, 110),
  ('socialnest',    'platform', 'SaaS', 'Nagara SocialNest', 'Penjadwal media sosial', 'langganan', null, 'akan_datang', null, 111),
  ('supporthub',    'platform', 'SaaS', 'Nagara SupportHub', 'Helpdesk omnichannel', 'langganan', null, 'akan_datang', null, 112),
  ('vision',        'platform', 'SaaS', 'Nagara Vision', 'Generator gambar & video AI', 'langganan', null, 'akan_datang', null, 113),
  ('eduverse',      'platform', 'SaaS', 'Nagara EduVerse', 'Sistem informasi sekolah', 'langganan', null, 'akan_datang', null, 114),
  ('hotel',         'platform', 'SaaS', 'Nadi Hotel Management', 'PMS & reservasi hotel/guesthouse', 'langganan', null, 'akan_datang', null, 115),
  ('kangsayur',     'platform', 'Vertikal', 'KangSayur', null, 'langganan', null, 'ide', null, 120),
  ('ruangkatering', 'platform', 'Vertikal', 'RuangKatering', null, 'langganan', null, 'ide', null, 121),
  ('rumahbantu',    'platform', 'Vertikal', 'RumahBantu', null, 'langganan', null, 'ide', null, 122),
  ('tukangtikung',  'platform', 'Vertikal', 'TukangTikung', null, 'langganan', null, 'ide', null, 123)
on conflict (kode) do nothing;

-- ── 2. Layanan per klien: klien X memakai / ditawari layanan apa ──
create table if not exists public.klien_layanan (
  id           bigint generated always as identity primary key,
  wa           text not null check (wa ~ '^628[0-9]{7,12}$'),
  nama_klien   text not null,
  lead_id      bigint references public.crm_leads(id) on delete set null,
  layanan_kode text not null references public.nadi_layanan(kode),
  status       text not null default 'aktif' check (status in ('penawaran', 'aktif', 'selesai', 'berhenti')),
  nilai        numeric,                       -- nilai kontrak / harga per siklus
  mulai        date,
  berakhir     date,                          -- untuk bulanan/langganan: berlaku s/d
  project_id   uuid references public.prod_projects(id) on delete set null,
  catatan      text,
  dibuat       timestamptz not null default now(),
  diubah       timestamptz not null default now()
);
create index if not exists klien_layanan_wa_idx on public.klien_layanan (wa);
alter table public.klien_layanan enable row level security;

-- ── 3. Akun portal, OTP, tagihan ──
create table if not exists public.klien_akun (
  wa             text primary key check (wa ~ '^628[0-9]{7,12}$'),
  nama           text,
  aktif          boolean not null default true,   -- false = diblokir pemilik
  sesi_versi     int not null default 1,          -- naikkan untuk mengeluarkan semua sesi
  login_terakhir timestamptz,
  dibuat         timestamptz not null default now()
);
alter table public.klien_akun enable row level security;

create table if not exists public.klien_otp (
  id          bigint generated always as identity primary key,
  wa          text not null,
  kode_hash   text not null,                -- HMAC di server, kode asli tidak disimpan
  kedaluwarsa timestamptz not null,
  percobaan   int not null default 0,
  dipakai     boolean not null default false,
  dibuat      timestamptz not null default now()
);
create index if not exists klien_otp_wa_idx on public.klien_otp (wa, dibuat desc);
alter table public.klien_otp enable row level security;

create table if not exists public.klien_tagihan (
  id          bigint generated always as identity primary key,
  nomor       text unique,
  wa          text not null check (wa ~ '^628[0-9]{7,12}$'),
  nama_klien  text not null,
  project_id  uuid references public.prod_projects(id) on delete set null,
  layanan_id  bigint references public.klien_layanan(id) on delete set null,
  jenis       text not null check (jenis in ('dp', 'pelunasan', 'bulanan', 'lain')),
  keterangan  text not null,
  jumlah      numeric not null check (jumlah >= 10000),
  status      text not null default 'belum' check (status in ('belum', 'menunggu', 'lunas', 'batal')),
  jatuh_tempo date,
  order_id    text unique,                   -- order Midtrans terakhir
  snap_token  text,
  snap_url    text,
  metode      text,
  dibayar_at  timestamptz,
  payload     jsonb,                         -- notifikasi Midtrans terakhir
  dibuat      timestamptz not null default now(),
  diubah      timestamptz not null default now()
);
create index if not exists klien_tagihan_wa_idx on public.klien_tagihan (wa);
alter table public.klien_tagihan enable row level security;

-- ── 4. Fungsi portal (dipanggil api/klien.js dengan service role) ──

-- Nomor ini boleh login? (punya proyek, penawaran terkirim, tagihan, atau layanan; tidak diblokir)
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
      or exists (select 1 from klien_layanan where wa = p_wa),
      'nama', coalesce(
        (select nama from klien_akun where wa = p_wa),
        (select nama_klien from klien_layanan where wa = p_wa order by id desc limit 1),
        (select nama_usaha from prod_projects where no_wa = p_wa order by created_at desc limit 1),
        (select nama_usaha from project_briefs where no_wa = p_wa order by created_at desc limit 1),
        (select client_name from sales_quotes where client_wa = p_wa order by id desc limit 1)))
  end;
$$;

-- Simpan OTP baru. Batas: 3 per 15 menit, 8 per hari per nomor.
create or replace function public.klien_otp_simpan(p_wa text, p_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from klien_otp where wa = p_wa and dibuat > now() - interval '15 minutes') >= 3 then
    return jsonb_build_object('ok', false, 'info', 'Terlalu sering. Coba lagi 15 menit lagi.');
  end if;
  if (select count(*) from klien_otp where wa = p_wa and dibuat > now() - interval '1 day') >= 8 then
    return jsonb_build_object('ok', false, 'info', 'Batas kode hari ini habis. Coba lagi besok atau hubungi NADI.');
  end if;
  update klien_otp set dipakai = true where wa = p_wa and not dipakai;   -- kode lama tidak berlaku
  insert into klien_otp (wa, kode_hash, kedaluwarsa) values (p_wa, p_hash, now() + interval '10 minutes');
  delete from klien_otp where dibuat < now() - interval '7 days';
  return jsonb_build_object('ok', true);
end $$;

-- Cek OTP. Maks 5 percobaan per kode. Berhasil → akun dibuat/diperbarui.
create or replace function public.klien_otp_cek(p_wa text, p_hash text, p_nama text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o klien_otp; a klien_akun;
begin
  select * into o from klien_otp where wa = p_wa and not dipakai and kedaluwarsa > now() order by dibuat desc limit 1 for update;
  if not found then return jsonb_build_object('ok', false, 'info', 'Kode kedaluwarsa. Minta kode baru.'); end if;
  if o.percobaan >= 5 then
    update klien_otp set dipakai = true where id = o.id;
    return jsonb_build_object('ok', false, 'info', 'Terlalu banyak percobaan. Minta kode baru.');
  end if;
  if o.kode_hash <> p_hash then
    update klien_otp set percobaan = percobaan + 1 where id = o.id;
    return jsonb_build_object('ok', false, 'info', 'Kode salah.');
  end if;
  update klien_otp set dipakai = true where id = o.id;
  insert into klien_akun (wa, nama, login_terakhir) values (p_wa, p_nama, now())
  on conflict (wa) do update set login_terakhir = now(), nama = coalesce(klien_akun.nama, excluded.nama)
  returning * into a;
  if not a.aktif then return jsonb_build_object('ok', false, 'info', 'Akses portal untuk nomor ini dinonaktifkan.'); end if;
  return jsonb_build_object('ok', true, 'wa', a.wa, 'nama', a.nama, 'v', a.sesi_versi);
end $$;

-- Sesi masih sah? (akun aktif & versi sesi sama)
create or replace function public.klien_sesi_sah(p_wa text, p_v int)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from klien_akun where wa = p_wa and aktif and sesi_versi = p_v);
$$;

-- Semua data portal untuk satu nomor. Hanya data milik nomor itu.
create or replace function public.klien_portal(p_wa text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'akun', (select jsonb_build_object('wa', wa, 'nama', nama) from klien_akun where wa = p_wa),
    'proyek', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'kode', p.kode, 'nama', p.nama_usaha, 'jenis', p.jenis_proyek, 'status', p.status,
        'mulai', p.mulai, 'target', p.target_selesai, 'diubah', p.updated_at,
        'preview', case when p.status in ('uat', 'serah_terima', 'selesai') then p.preview_url end)
        order by p.created_at desc)
      from prod_projects p where p.no_wa = p_wa and p.status <> 'batal'), '[]'::jsonb),
    'penawaran', coalesce((select jsonb_agg(x order by x->>'tanggal' desc) from (
        select jsonb_build_object('sumber', 'kalkulator', 'judul', coalesce(q.project_title, 'Penawaran ' || q.number), 'nomor', q.number,
          'status', q.status, 'harga', coalesce(q.offer_price, q.price_final), 'berlaku', q.valid_until,
          'tanggal', coalesce(q.sent_at, q.created_at), 'token', q.share_token) x
        from sales_quotes q where q.client_wa = p_wa and q.status in ('terkirim', 'diterima', 'ditolak', 'kedaluwarsa')
        union all
        select jsonb_build_object('sumber', 'brief', 'judul', coalesce(b.jenis_proyek, 'Proyek') || ' — ' || b.nama_usaha, 'nomor', null,
          'status', b.status, 'harga', coalesce(b.harga_deal, b.harga_penawaran), 'berlaku', null,
          'tanggal', b.created_at, 'token', null)
        from project_briefs b where b.no_wa = p_wa and b.status in ('Penawaran Terkirim', 'Negosiasi', 'Deal')
      ) s), '[]'::jsonb),
    'tagihan', coalesce((select jsonb_agg(jsonb_build_object(
        'id', t.id, 'nomor', t.nomor, 'jenis', t.jenis, 'keterangan', t.keterangan, 'jumlah', t.jumlah,
        'status', t.status, 'jatuh_tempo', t.jatuh_tempo, 'dibayar_at', t.dibayar_at, 'metode', t.metode, 'dibuat', t.dibuat)
        order by (t.status = 'lunas'), t.dibuat desc)
      from klien_tagihan t where t.wa = p_wa and t.status <> 'batal'), '[]'::jsonb),
    'layanan', coalesce((select jsonb_agg(jsonb_build_object(
        'nama', l.nama, 'lini', l.lini, 'model', l.model, 'status', k.status, 'nilai', k.nilai,
        'mulai', k.mulai, 'berakhir', k.berakhir, 'url', l.url)
        order by (k.status = 'aktif') desc, k.dibuat desc)
      from klien_layanan k join nadi_layanan l on l.kode = k.layanan_kode where k.wa = p_wa and k.status <> 'penawaran'), '[]'::jsonb)
  );
$$;

-- Siapkan order Midtrans untuk tagihan milik nomor ini. Mengembalikan data tagihan atau alasan gagal.
create or replace function public.klien_tagihan_order(p_id bigint, p_wa text, p_order text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t klien_tagihan;
begin
  select * into t from klien_tagihan where id = p_id and wa = p_wa for update;
  if not found then return jsonb_build_object('ok', false, 'info', 'Tagihan tidak ditemukan.'); end if;
  if t.status = 'lunas' then return jsonb_build_object('ok', false, 'info', 'Tagihan ini sudah lunas.'); end if;
  if t.status = 'batal' then return jsonb_build_object('ok', false, 'info', 'Tagihan ini dibatalkan.'); end if;
  update klien_tagihan set order_id = p_order, status = 'menunggu', diubah = now() where id = t.id;
  return jsonb_build_object('ok', true, 'id', t.id, 'nomor', t.nomor, 'jumlah', t.jumlah, 'keterangan', t.keterangan, 'nama', t.nama_klien);
end $$;

create or replace function public.klien_tagihan_snap(p_id bigint, p_token text, p_url text)
returns void language sql security definer set search_path = public as $$
  update klien_tagihan set snap_token = p_token, snap_url = p_url, diubah = now() where id = p_id;
$$;

-- Efek setelah tagihan lunas: catat event; DP lunas → keputusan "DP sudah masuk" dijalankan otomatis.
create or replace function public.klien_efek_lunas(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t klien_tagihan; a office_approvals; r jsonb;
begin
  select * into t from klien_tagihan where id = p_id;
  insert into office_events (unit_key, desk_key, level, message)
  values ('sales', 'usul', 'info', left('Pembayaran diterima: ' || t.nomor || ' · ' || t.nama_klien || ' · ' || nadi_rp(t.jumlah) || coalesce(' (' || t.metode || ')', ''), 500));
  if t.jenis = 'dp' and t.project_id is not null then
    select * into a from office_approvals where project_id = t.project_id and kind = 'dp' and status = 'menunggu' order by created_at desc limit 1;
    if found then r := prod_aksi(a.id, a.token, 'setuju', null); end if;
    perform prod_tg(t.project_id, '💰 DP lunas: ' || t.nomor || ' · ' || nadi_rp(t.jumlah) || coalesce(chr(10) || (r->>'info'), ''), jsonb_build_object('tagihan', t.id));
  elsif t.project_id is not null then
    perform prod_tg(t.project_id, '💰 Pembayaran lunas: ' || t.nomor || ' · ' || t.keterangan || ' · ' || nadi_rp(t.jumlah), jsonb_build_object('tagihan', t.id));
  end if;
  return coalesce(r, '{}'::jsonb);
end $$;

-- Notifikasi Midtrans (tanda tangan & status sudah diverifikasi di server).
create or replace function public.klien_tagihan_hasil(p_order text, p_status text, p_metode text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t klien_tagihan; baru boolean := false;
begin
  select * into t from klien_tagihan where order_id = p_order for update;
  if not found then return jsonb_build_object('ok', false, 'info', 'order tidak dikenal'); end if;
  if p_status = 'lunas' and t.status <> 'lunas' then
    update klien_tagihan set status = 'lunas', dibayar_at = now(), metode = p_metode, payload = p_payload, diubah = now() where id = t.id;
    baru := true;
    perform klien_efek_lunas(t.id);
  elsif p_status = 'gagal' and t.status = 'menunggu' then
    update klien_tagihan set status = 'belum', payload = p_payload, diubah = now() where id = t.id;
  elsif p_status = 'menunggu' and t.status not in ('lunas', 'batal') then
    update klien_tagihan set status = 'menunggu', metode = p_metode, payload = p_payload, diubah = now() where id = t.id;
  end if;
  return jsonb_build_object('ok', true, 'baru_lunas', baru, 'wa', t.wa, 'nomor', t.nomor, 'jumlah', t.jumlah, 'nama', t.nama_klien, 'keterangan', t.keterangan);
end $$;

-- ── 5. Untuk Command Center (tab Portal klien) ──
create or replace function public.hub_klien()
returns jsonb language sql stable security definer set search_path = public as $$
  with kontak as (
    select no_wa as wa, nama_usaha as nama from prod_projects where no_wa is not null and status <> 'batal'
    union select client_wa, client_name from sales_quotes where client_wa is not null and status in ('terkirim', 'diterima')
    union select no_wa, nama_usaha from project_briefs where status in ('Penawaran Terkirim', 'Negosiasi', 'Deal')
    union select wa, nama_klien from klien_layanan
    union select wa, nama_klien from klien_tagihan
    union select wa, nama from klien_akun
  ), satu as (select wa, max(nama) as nama from kontak where wa ~ '^628[0-9]{7,12}$' group by wa)
  select jsonb_build_object(
    'katalog', (select jsonb_agg(to_jsonb(l) order by l.urutan) from nadi_layanan l where l.status <> 'arsip'),
    'klien', coalesce((select jsonb_agg(jsonb_build_object(
        'wa', s.wa, 'nama', coalesce(a.nama, s.nama), 'akun_aktif', coalesce(a.aktif, true), 'login_terakhir', a.login_terakhir,
        'proyek', (select jsonb_agg(jsonb_build_object('id', p.id, 'kode', p.kode, 'status', p.status, 'jenis', p.jenis_proyek))
                   from prod_projects p where p.no_wa = s.wa and p.status <> 'batal'),
        'layanan', (select jsonb_agg(jsonb_build_object('id', k.id, 'kode', k.layanan_kode, 'nama', l.nama, 'status', k.status, 'nilai', k.nilai, 'mulai', k.mulai, 'berakhir', k.berakhir) order by k.id desc)
                    from klien_layanan k join nadi_layanan l on l.kode = k.layanan_kode where k.wa = s.wa),
        'tagihan', (select jsonb_agg(jsonb_build_object('id', t.id, 'nomor', t.nomor, 'jenis', t.jenis, 'keterangan', t.keterangan, 'jumlah', t.jumlah, 'status', t.status, 'dibayar_at', t.dibayar_at) order by t.id desc)
                    from klien_tagihan t where t.wa = s.wa)) order by coalesce(a.login_terakhir, '-infinity'::timestamptz) desc, s.nama)
      from satu s left join klien_akun a on a.wa = s.wa), '[]'::jsonb),
    'per_layanan', coalesce((select jsonb_agg(jsonb_build_object('kode', l.kode, 'nama', l.nama, 'lini', l.lini,
        'aktif', (select count(*) from klien_layanan k where k.layanan_kode = l.kode and k.status = 'aktif'),
        'total', (select count(*) from klien_layanan k where k.layanan_kode = l.kode)) order by l.urutan)
      from nadi_layanan l where l.status <> 'arsip'), '[]'::jsonb),
    'ringkas', jsonb_build_object(
      'belum_bayar', (select coalesce(sum(jumlah), 0) from klien_tagihan where status in ('belum', 'menunggu')),
      'lunas_30_hari', (select coalesce(sum(jumlah), 0) from klien_tagihan where status = 'lunas' and dibayar_at > now() - interval '30 days'),
      'akun', (select count(*) from klien_akun where aktif))
  );
$$;

create or replace function public.hub_klien_aksi(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare op text := p->>'op'; wa_ text := p->>'wa'; t klien_tagihan; k klien_layanan;
begin
  if op = 'tagihan_buat' then
    if coalesce(wa_, '') !~ '^628[0-9]{7,12}$' then return jsonb_build_object('ok', false, 'info', 'Nomor WA tidak valid'); end if;
    if coalesce((p->>'jumlah')::numeric, 0) < 10000 then return jsonb_build_object('ok', false, 'info', 'Jumlah minimal Rp10.000'); end if;
    if coalesce(trim(p->>'keterangan'), '') = '' then return jsonb_build_object('ok', false, 'info', 'Keterangan wajib diisi'); end if;
    insert into klien_tagihan (wa, nama_klien, project_id, layanan_id, jenis, keterangan, jumlah, jatuh_tempo)
    values (wa_, left(coalesce(nullif(trim(p->>'nama'), ''), wa_), 200), nullif(p->>'project_id', '')::uuid, nullif(p->>'layanan_id', '')::bigint,
            coalesce(p->>'jenis', 'lain'), left(trim(p->>'keterangan'), 300), round((p->>'jumlah')::numeric), nullif(p->>'jatuh_tempo', '')::date)
    returning * into t;
    update klien_tagihan set nomor = 'INV-' || to_char(now() at time zone 'Asia/Jakarta', 'YYMM') || '-' || lpad(t.id::text, 4, '0') where id = t.id
    returning * into t;
    return jsonb_build_object('ok', true, 'tagihan', to_jsonb(t));
  elsif op = 'tagihan_batal' then
    update klien_tagihan set status = 'batal', diubah = now() where id = (p->>'id')::bigint and status in ('belum', 'menunggu') returning * into t;
    return jsonb_build_object('ok', t.id is not null);
  elsif op = 'tagihan_lunas_manual' then   -- transfer di luar Midtrans
    update klien_tagihan set status = 'lunas', dibayar_at = now(), metode = 'manual', diubah = now() where id = (p->>'id')::bigint and status in ('belum', 'menunggu') returning * into t;
    if found then perform klien_efek_lunas(t.id); end if;
    return jsonb_build_object('ok', t.id is not null);
  elsif op = 'layanan_simpan' then
    if coalesce(wa_, '') !~ '^628[0-9]{7,12}$' then return jsonb_build_object('ok', false, 'info', 'Nomor WA tidak valid'); end if;
    if nullif(p->>'id', '') is null then
      insert into klien_layanan (wa, nama_klien, layanan_kode, status, nilai, mulai, berakhir, project_id, catatan, lead_id)
      values (wa_, left(coalesce(nullif(trim(p->>'nama'), ''), wa_), 200), p->>'kode', coalesce(p->>'status', 'aktif'), nullif(p->>'nilai', '')::numeric,
              nullif(p->>'mulai', '')::date, nullif(p->>'berakhir', '')::date, nullif(p->>'project_id', '')::uuid, nullif(p->>'catatan', ''),
              (select id from crm_leads where wa = wa_ order by id limit 1))
      returning * into k;
    else
      update klien_layanan set status = coalesce(p->>'status', status), nilai = nullif(p->>'nilai', '')::numeric,
        mulai = nullif(p->>'mulai', '')::date, berakhir = nullif(p->>'berakhir', '')::date, catatan = nullif(p->>'catatan', ''), diubah = now()
      where id = (p->>'id')::bigint returning * into k;
    end if;
    return jsonb_build_object('ok', k.id is not null, 'layanan', to_jsonb(k));
  elsif op = 'akun' then
    insert into klien_akun (wa, nama, aktif) values (wa_, nullif(p->>'nama', ''), coalesce((p->>'aktif')::boolean, true))
    on conflict (wa) do update set aktif = excluded.aktif, sesi_versi = klien_akun.sesi_versi + case when excluded.aktif then 0 else 1 end;
    return jsonb_build_object('ok', true);
  end if;
  return jsonb_build_object('ok', false, 'info', 'op tidak dikenal');
end $$;

do $$ declare f text; begin
  foreach f in array array['klien_boleh_login(text)', 'klien_otp_simpan(text,text)', 'klien_otp_cek(text,text,text)', 'klien_sesi_sah(text,int)',
    'klien_portal(text)', 'klien_tagihan_order(bigint,text,text)', 'klien_tagihan_snap(bigint,text,text)',
    'klien_tagihan_hasil(text,text,text,jsonb)', 'klien_efek_lunas(bigint)', 'hub_klien()', 'hub_klien_aksi(jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

-- ── 6. Harga layanan Studio NADI yang belum punya harga (riset pasar 5 Des 2026) ──
delete from nadi_layanan where kode in ('konten-medsos','seo-bulanan') and not exists (select 1 from klien_layanan k where k.layanan_kode = nadi_layanan.kode);
update nadi_layanan set harga_mulai = 15000000, model = 'sekali', deskripsi = 'Mulai Rp15 jt untuk sistem 3–5 modul dengan login multi-peran; sistem menengah umumnya Rp30–75 jt (penawaran per ruang lingkup)', diubah = now() where kode = 'sistem-custom';
update nadi_layanan set nama = 'Otomasi alur kerja & integrasi', harga_mulai = 3500000, model = 'sekali', deskripsi = 'Per alur kerja (n8n/API: form → CRM, laporan otomatis, sinkron data); alur kompleks dihitung per penawaran', diubah = now() where kode = 'otomasi';
update nadi_layanan set nama = 'Dashboard web kustom', harga_mulai = 7500000, model = 'sekali', deskripsi = 'Dashboard berlogin dengan data langsung dari sistem/database', urutan = 41, diubah = now() where kode = 'dashboard';
update nadi_layanan set nama = 'Konsultasi IT (per sesi 60 menit)', harga_mulai = 350000, model = 'sekali', deskripsi = 'Online; brief awal 30 menit tetap gratis', diubah = now() where kode = 'konsultasi';
insert into nadi_layanan (kode, lini, kelompok, nama, deskripsi, model, harga_mulai, status, urutan) values
 ('otomasi-wa', 'studio', 'Otomasi', 'Chatbot WhatsApp AI (setup)', 'Bot jawab FAQ & harga dari KB usaha, serah terima ke admin, rekap chat; + kelola bulanan Rp300 rb. Belum termasuk biaya Fonnte/Meta & pemakaian AI', 'sekali', 2000000, 'aktif', 29),
 ('otomasi-wa-kelola', 'studio', 'Otomasi', 'Chatbot WhatsApp AI (kelola bulanan)', 'Update KB, pantau & perbaiki jawaban, laporan bulanan', 'bulanan', 300000, 'aktif', 31),
 ('dashboard-looker', 'studio', 'Data', 'Dashboard laporan (Looker Studio)', '1 dashboard dari Google Sheets/GA4/Ads, s.d. 10 grafik, 2 revisi', 'sekali', 1750000, 'aktif', 40),
 ('konsultasi-bulanan', 'studio', 'Konsultasi', 'Pendampingan digital bulanan', '4 sesi online + tanya jawab WA jam kerja', 'bulanan', 1250000, 'aktif', 61),
 ('audit-digital', 'studio', 'Konsultasi', 'Audit digital usaha', 'Cek website, medsos, Google Business Profile + rekomendasi tertulis', 'sekali', 750000, 'aktif', 62),
 ('medsos-starter', 'studio', 'Konten & medsos', 'Kelola Medsos Starter', '1 akun (IG, cross-post FB), 12 konten/bln (10 desain + 2 reels), caption, jadwal posting, laporan bulanan. Min. 3 bulan', 'bulanan', 1500000, 'aktif', 70),
 ('medsos-growth', 'studio', 'Konten & medsos', 'Kelola Medsos Growth', '2 platform, 20 konten/bln (termasuk 6 reels/video), rencana konten, balas komentar & DM jam kerja. Min. 3 bulan', 'bulanan', 2750000, 'aktif', 71),
 ('medsos-pro', 'studio', 'Konten & medsos', 'Kelola Medsos Pro', '3 platform, 30 konten/bln (termasuk 10 video), community management harian, laporan + rekomendasi. Min. 3 bulan', 'bulanan', 4500000, 'aktif', 72),
 ('iklan-meta', 'studio', 'Konten & medsos', 'Kelola iklan Meta (FB/IG)', 'Setup kampanye, materi iklan, optimasi mingguan, laporan. Belum termasuk saldo iklan', 'bulanan', 1000000, 'aktif', 73),
 ('seo-lokal', 'studio', 'SEO', 'SEO Lokal', 'Optimasi Google Business Profile + 4 posting GBP, 1 artikel, cek teknis, laporan. Min. 3 bulan', 'bulanan', 1250000, 'aktif', 80),
 ('seo-growth', 'studio', 'SEO', 'SEO Growth', '10 kata kunci, 4 artikel/bln, on-page, backlink direktori lokal, laporan. Min. 3 bulan', 'bulanan', 2900000, 'aktif', 81),
 ('seo-pro', 'studio', 'SEO', 'SEO Pro', '25 kata kunci, 8 artikel/bln, technical SEO, backlink, dashboard GA4/GSC. Min. 3 bulan', 'bulanan', 5500000, 'aktif', 82)
on conflict (kode) do update set nama = excluded.nama, deskripsi = excluded.deskripsi, model = excluded.model, harga_mulai = excluded.harga_mulai, status = excluded.status, urutan = excluded.urutan, diubah = now();

-- ── 7. Siap jual vs coming soon (keputusan pemilik 5 Des 2026) ──
update nadi_layanan set status = 'akan_datang', diubah = now()
where kode in ('dashboard-looker','medsos-starter','medsos-growth','medsos-pro','iklan-meta','seo-lokal','seo-growth','seo-pro');
-- ── 8. Performa per layanan + langganan/kuota alat yang dipakai NADI (5 Des 2026) ──
create or replace function public.hub_layanan_performa()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by (x->>'pendapatan')::numeric desc, (x->>'urutan')::int), '[]'::jsonb) from (
    select jsonb_build_object(
      'kode', l.kode, 'nama', l.nama, 'lini', l.lini, 'status', l.status, 'model', l.model, 'urutan', l.urutan,
      'klien_aktif', count(distinct k.wa) filter (where k.status = 'aktif'),
      'klien_total', count(distinct k.wa),
      'ditawarkan', count(*) filter (where k.status = 'penawaran'),
      'berhenti', count(*) filter (where k.status = 'berhenti'),
      'mrr', coalesce(sum(k.nilai) filter (where k.status = 'aktif' and l.model in ('bulanan', 'langganan')), 0),
      'nilai_kontrak', coalesce(sum(k.nilai) filter (where k.status <> 'penawaran' and l.model in ('sekali', 'khusus')), 0),
      'pendapatan', coalesce((select sum(t.jumlah) from klien_tagihan t join klien_layanan k2 on k2.id = t.layanan_id where k2.layanan_kode = l.kode and t.status = 'lunas'), 0),
      'pendapatan_30', coalesce((select sum(t.jumlah) from klien_tagihan t join klien_layanan k2 on k2.id = t.layanan_id where k2.layanan_kode = l.kode and t.status = 'lunas' and t.dibayar_at > now() - interval '30 days'), 0),
      'piutang', coalesce((select sum(t.jumlah) from klien_tagihan t join klien_layanan k2 on k2.id = t.layanan_id where k2.layanan_kode = l.kode and t.status in ('belum', 'menunggu')), 0)
    ) x
    from nadi_layanan l left join klien_layanan k on k.layanan_kode = l.kode
    where l.status <> 'arsip'
    group by l.kode
  ) s;
$$;

create table if not exists public.ngi_langganan (
  id           bigint generated always as identity primary key,
  nama         text not null,
  vendor       text,
  kategori     text not null default 'lain',      -- whatsapp, ai, hosting, database, domain, pembayaran, otomasi, konten, lain
  dipakai_untuk text,
  paket        text,
  biaya        numeric,
  siklus       text check (siklus in ('bulanan', 'tahunan', 'sekali', 'pemakaian', 'gratis')),
  kuota_sisa   numeric,
  kuota_total  numeric,
  satuan       text,                              -- pesan, kredit, USD, fungsi, GB
  ambang       numeric,                           -- peringatan bila kuota_sisa <= ambang
  kadaluarsa   timestamptz,
  sumber       text not null default 'manual' check (sumber in ('manual', 'otomatis')),
  auto_kode    text unique,                       -- 'fonnte' = dicek otomatis lewat API
  status_teks  text,
  catatan      text,
  url          text,
  cek_terakhir timestamptz,
  aktif        boolean not null default true,
  diubah       timestamptz not null default now()
);
alter table public.ngi_langganan enable row level security;

insert into public.ngi_langganan (nama, vendor, kategori, dipakai_untuk, sumber, auto_kode, satuan, ambang, url) values
  ('Fonnte — nomor NADI', 'Fonnte', 'whatsapp', 'Inbox WA, Nara, OTP portal klien, notifikasi', 'otomatis', 'fonnte', 'pesan', 300, 'https://md.fonnte.com')
on conflict (auto_kode) do nothing;
insert into public.ngi_langganan (nama, vendor, kategori, dipakai_untuk, siklus, satuan, url, catatan)
select * from (values
  ('Anthropic API (Nara)', 'Anthropic', 'ai', 'Nara: widget + WhatsApp', 'pemakaian', 'USD', 'https://console.anthropic.com/settings/billing', 'Saldo tidak bisa dibaca otomatis — isi saldo & tanggal kedaluwarsa kredit dari Console'),
  ('Claude API (karyawan AI)', 'Anthropic', 'ai', 'Agen Command Center (Arah, Usul, Rawat)', 'pemakaian', 'USD', 'https://console.anthropic.com/settings/billing', 'Biaya harian tercatat di office_costs'),
  ('Vercel', 'Vercel', 'hosting', 'nagaraku.id, Command Center, demo', null, 'fungsi', 'https://vercel.com/dashboard', 'Hobby: maks 12 serverless function per project (Command Center memakai 11)'),
  ('Supabase — nagara-command-center', 'Supabase', 'database', 'Database Command Center & portal klien', null, 'GB', 'https://supabase.com/dashboard/project/uaozmljwwigwhuofbwet', null),
  ('Domain nagaraku.id', 'Rumahweb', 'domain', 'Website & semua subdomain NADI', 'tahunan', null, 'https://clientzone.rumahweb.com', 'Isi tanggal kedaluwarsa domain'),
  ('Midtrans', 'Midtrans', 'pembayaran', 'Pembayaran portal klien & EduKit', 'pemakaian', null, 'https://dashboard.midtrans.com', 'Tanpa biaya bulanan; potongan per transaksi'),
  ('VPS n8n & Postiz', 'IDCloudHost', 'otomasi', 'n8n.nagaraku.id, social.nagaraku.id', 'bulanan', null, 'https://my.idcloudhost.com', 'Isi paket & tanggal perpanjangan'),
  ('Higgsfield', 'Higgsfield', 'konten', 'Studio Desain (gambar/video AI)', 'bulanan', 'kredit', 'https://higgsfield.ai', null),
  ('ElevenLabs', 'ElevenLabs', 'konten', 'Voiceover video', 'bulanan', 'karakter', 'https://elevenlabs.io/app/usage', null)
) v(nama, vendor, kategori, dipakai_untuk, siklus, satuan, url, catatan)
where not exists (select 1 from public.ngi_langganan n where n.nama = v.nama);

create or replace function public.hub_langganan()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'daftar', coalesce((select jsonb_agg(to_jsonb(n) || jsonb_build_object(
        'peringatan', case
          when n.kadaluarsa is not null and n.kadaluarsa < now() then 'kedaluwarsa'
          when n.kadaluarsa is not null and n.kadaluarsa < now() + interval '14 days' then 'segera_habis'
          when n.kuota_sisa is not null and n.ambang is not null and n.kuota_sisa <= n.ambang then 'kuota_menipis'
          when n.status_teks is not null and n.status_teks ilike '%disconnect%' then 'terputus'
          end,
        'hari_lagi', case when n.kadaluarsa is not null then ceil(extract(epoch from (n.kadaluarsa - now())) / 86400)::int end)
        order by n.kadaluarsa nulls last, n.nama) from ngi_langganan n where n.aktif), '[]'::jsonb),
    'biaya_ai_30_hari', (select coalesce(sum(usd), 0) from office_costs where created_at > now() - interval '30 days'),
    'biaya_ai_hari_ini', (select coalesce(sum(usd), 0) from office_costs where created_at > date_trunc('day', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta')
  );
$$;

create or replace function public.hub_langganan_simpan(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r ngi_langganan;
begin
  if nullif(p->>'id', '') is null then
    if coalesce(trim(p->>'nama'), '') = '' then return jsonb_build_object('ok', false, 'info', 'Nama wajib diisi'); end if;
    insert into ngi_langganan (nama) values (left(trim(p->>'nama'), 120)) returning * into r;
  end if;
  update ngi_langganan set
    nama = coalesce(nullif(trim(p->>'nama'), ''), nama),
    vendor = case when p ? 'vendor' then nullif(trim(p->>'vendor'), '') else vendor end,
    kategori = coalesce(nullif(p->>'kategori', ''), kategori),
    dipakai_untuk = case when p ? 'dipakai_untuk' then nullif(trim(p->>'dipakai_untuk'), '') else dipakai_untuk end,
    paket = case when p ? 'paket' then nullif(trim(p->>'paket'), '') else paket end,
    biaya = case when p ? 'biaya' then nullif(p->>'biaya', '')::numeric else biaya end,
    siklus = case when p ? 'siklus' then nullif(p->>'siklus', '') else siklus end,
    kuota_sisa = case when p ? 'kuota_sisa' and sumber = 'manual' then nullif(p->>'kuota_sisa', '')::numeric else kuota_sisa end,
    kuota_total = case when p ? 'kuota_total' then nullif(p->>'kuota_total', '')::numeric else kuota_total end,
    satuan = case when p ? 'satuan' then nullif(trim(p->>'satuan'), '') else satuan end,
    ambang = case when p ? 'ambang' then nullif(p->>'ambang', '')::numeric else ambang end,
    kadaluarsa = case when p ? 'kadaluarsa' and sumber = 'manual' then nullif(p->>'kadaluarsa', '')::timestamptz else kadaluarsa end,
    catatan = case when p ? 'catatan' then nullif(trim(p->>'catatan'), '') else catatan end,
    aktif = coalesce((p->>'aktif')::boolean, aktif),
    cek_terakhir = case when sumber = 'manual' then now() else cek_terakhir end,
    diubah = now()
  where id = coalesce(r.id, (p->>'id')::bigint) returning * into r;
  return jsonb_build_object('ok', r.id is not null, 'id', r.id);
end $$;

-- Hasil cek otomatis dari server (mis. Fonnte /device).
create or replace function public.ngi_langganan_auto(p_kode text, p jsonb)
returns void language sql security definer set search_path = public as $$
  update ngi_langganan set
    paket = coalesce(nullif(p->>'paket', ''), paket),
    kuota_sisa = case when p ? 'kuota_sisa' then nullif(p->>'kuota_sisa', '')::numeric else kuota_sisa end,
    kadaluarsa = case when p ? 'kadaluarsa' then coalesce(nullif(p->>'kadaluarsa', '')::timestamptz, kadaluarsa) else kadaluarsa end,
    status_teks = nullif(p->>'status_teks', ''),
    cek_terakhir = now(), diubah = now()
  where auto_kode = p_kode;
$$;

revoke all on function public.hub_layanan_performa() from public, anon, authenticated;
revoke all on function public.hub_langganan() from public, anon, authenticated;
revoke all on function public.hub_langganan_simpan(jsonb) from public, anon, authenticated;
revoke all on function public.ngi_langganan_auto(text, jsonb) from public, anon, authenticated;

-- ── 9. Detail per layanan (isi paket, tidak termasuk, estimasi, syarat, pembayaran) — 5 Des 2026 ──
alter table public.nadi_layanan add column if not exists detail jsonb;
update public.nadi_layanan set detail = '{"cocok_untuk": "Usaha yang baru mulai online dan butuh website profil yang rapi dan bisa dihubungi lewat WhatsApp.", "termasuk": ["Website responsif s.d. 5 halaman (mis. Beranda, Tentang, Layanan/Produk, Galeri, Kontak)", "Desain dari template premium, disesuaikan logo & warna brand", "1 fitur sederhana: katalog produk atau tombol booking ke WhatsApp", "Tombol WhatsApp & peta lokasi (Google Maps)", "SEO dasar: judul & deskripsi halaman, sitemap, kecepatan", "Setup domain, hosting, dan SSL (bersama layanan bulanan)", "2 kali revisi & 1 sesi pelatihan online", "Garansi perbaikan bug 30 hari setelah live"], "tidak_termasuk": ["Penulisan konten/copywriting (materi teks & foto dari klien)", "CMS untuk mengubah isi sendiri", "Payment gateway / transaksi online", "Biaya domain, hosting & SSL bulanan (lihat Layanan bulanan)"], "estimasi": "14 hari kerja setelah materi lengkap", "syarat": "Klien menyiapkan logo, teks, dan foto; satu kontak penanggung jawab untuk revisi.", "pembayaran": "DP 50% saat persetujuan, pelunasan 50% saat siap live."}'::jsonb, diubah = now() where kode = 'web-esensial';
update public.nadi_layanan set detail = '{"cocok_untuk": "Usaha yang ingin mendapat pelanggan dari Google dan bisa memperbarui isi website sendiri.", "termasuk": ["Website responsif s.d. 10 halaman", "CMS: ubah teks, foto, katalog/galeri sendiri tanpa coding", "Blog / artikel untuk SEO", "SEO per halaman + setup Google Business Profile, Google Analytics, Search Console", "Copywriting untuk 5 halaman utama", "Katalog/galeri yang bisa diedit", "3 kali revisi & 1 sesi pelatihan", "Gratis Maintenance Basic 3 bulan"], "tidak_termasuk": ["Booking berjadwal, admin panel kustom, payment gateway (paket Pro)", "Penulisan artikel blog rutin (lihat SEO bulanan — coming soon)", "Biaya domain, hosting & SSL bulanan"], "estimasi": "±3 minggu setelah materi lengkap", "syarat": "Klien menyiapkan logo, foto, dan informasi usaha; akses akun Google untuk setup Business Profile.", "pembayaran": "DP 50% saat persetujuan, pelunasan 50% saat siap live."}'::jsonb, diubah = now() where kode = 'web-bisnis';
update public.nadi_layanan set detail = '{"cocok_untuk": "Usaha yang ingin menerima booking atau transaksi otomatis langsung dari website.", "termasuk": ["Website s.d. 20 halaman, dua bahasa (Indonesia & Inggris)", "Booking berjadwal (pilih tanggal/jam, notifikasi)", "Admin panel untuk kelola booking/pesanan", "Payment gateway (Midtrans/Xendit atas nama usaha klien)", "CMS + blog", "SEO lanjutan + laporan awal", "Copywriting semua halaman", "5 kali revisi & 2 sesi pelatihan", "Gratis Maintenance Standard 3 bulan"], "tidak_termasuk": ["Biaya transaksi payment gateway (dipotong penyedia)", "Fitur di luar ruang lingkup penawaran (dihitung sebagai sistem kustom)", "Biaya domain, hosting & SSL bulanan"], "estimasi": "±4–5 minggu setelah materi lengkap", "syarat": "Akun payment gateway atas nama usaha klien (KTP/NIB sesuai syarat penyedia); materi dua bahasa atau persetujuan terjemahan oleh NADI.", "pembayaran": "DP 50% saat persetujuan, pelunasan 50% saat siap live."}'::jsonb, diubah = now() where kode = 'web-pro';
update public.nadi_layanan set detail = '{"cocok_untuk": "Usaha atau lembaga yang prosesnya unik dan tidak cocok dengan aplikasi jadi (mis. stok, pesanan, absensi, keanggotaan).", "termasuk": ["Analisis kebutuhan & alur proses bersama klien", "Aplikasi web dengan login multi-peran (mis. admin, staf, manajer)", "3–5 modul untuk harga mulai (mis. data master, transaksi, laporan)", "Ekspor laporan ke Excel/PDF", "Uji coba bersama pengguna (UAT) sebelum serah terima", "Panduan penggunaan & 1 sesi pelatihan", "Garansi bug 30 hari"], "tidak_termasuk": ["Aplikasi mobile native (Android/iOS)", "Integrasi ke sistem pihak ketiga yang tidak punya API", "Hosting & pemeliharaan setelah garansi (layanan bulanan/maintenance)"], "estimasi": "4–8 minggu tergantung jumlah modul", "syarat": "Satu penanggung jawab dari klien untuk keputusan & UAT; contoh data/format laporan yang dipakai sekarang.", "pembayaran": "DP 50%, pelunasan 50% setelah UAT disetujui (proyek besar bisa dibagi per tahap)."}'::jsonb, diubah = now() where kode = 'sistem-custom';
update public.nadi_layanan set detail = '{"cocok_untuk": "Usaha yang kewalahan menjawab chat WhatsApp berulang (harga, jam buka, cara pesan).", "termasuk": ["Chatbot AI yang menjawab dari knowledge base usaha Anda (FAQ, harga, layanan)", "Serah terima ke admin manusia untuk keluhan, nego, atau pertanyaan di luar KB", "Rekap percakapan & kontak ke Google Sheets atau dashboard", "Saklar on/off bot per chat", "Penyusunan KB awal bersama klien", "Uji coba 3 hari sebelum aktif penuh"], "tidak_termasuk": ["Biaya Fonnte / WhatsApp Business API (dibayar langsung ke penyedia)", "Biaya pemakaian AI (biasanya puluhan ribu rupiah/bulan untuk UMKM)", "Broadcast/blast massal ke kontak yang belum pernah menghubungi"], "estimasi": "5–7 hari kerja", "syarat": "Nomor WhatsApp khusus bisnis yang terhubung ke Fonnte atau WhatsApp Cloud API; daftar pertanyaan & jawaban yang sering muncul.", "pembayaran": "Setup dibayar di muka 100%; kelola bulanan dibayar per bulan."}'::jsonb, diubah = now() where kode = 'otomasi-wa';
update public.nadi_layanan set detail = '{"cocok_untuk": "Klien chatbot WhatsApp yang ingin bot tetap akurat tanpa repot.", "termasuk": ["Pembaruan knowledge base (harga, promo, jam buka) s.d. 4 kali/bulan", "Pemantauan jawaban bot & perbaikan jawaban yang keliru", "Laporan bulanan: jumlah chat, pertanyaan terbanyak, serah terima", "Bantuan teknis jam kerja lewat WhatsApp"], "tidak_termasuk": ["Biaya Fonnte/WhatsApp API & pemakaian AI", "Fitur baru di luar bot (dihitung terpisah)"], "estimasi": "Berjalan bulanan", "syarat": "Sudah memakai Chatbot WhatsApp AI dari NADI.", "pembayaran": "Dibayar di muka per bulan lewat portal klien (QRIS/VA/e-wallet) atau transfer."}'::jsonb, diubah = now() where kode = 'otomasi-wa-kelola';
update public.nadi_layanan set detail = '{"cocok_untuk": "Usaha yang masih memindahkan data manual antar aplikasi (form, spreadsheet, CRM, email, WhatsApp).", "termasuk": ["1 alur kerja otomatis per harga (mis. form → spreadsheet → notifikasi WA/email)", "Integrasi via API/webhook (n8n)", "Penanganan error & notifikasi bila alur gagal", "Dokumentasi alur & serah terima akses", "Garansi perbaikan 30 hari"], "tidak_termasuk": ["Biaya langganan aplikasi pihak ketiga", "Aplikasi tanpa API/webhook", "Alur kompleks multi-cabang (dihitung per penawaran)"], "estimasi": "3–7 hari kerja per alur", "syarat": "Akses akun aplikasi yang akan disambungkan.", "pembayaran": "100% di muka untuk 1 alur; beberapa alur sekaligus: DP 50%."}'::jsonb, diubah = now() where kode = 'otomasi';
update public.nadi_layanan set detail = '{"cocok_untuk": "Pemilik usaha yang ingin melihat angka penjualan/iklan/website dalam satu laporan visual.", "termasuk": ["1 dashboard Looker Studio dari Google Sheets, GA4, atau Google Ads", "S.d. 10 grafik/indikator (KPI)", "Filter tanggal & kategori", "2 kali revisi", "Akses penuh di akun Google Anda"], "tidak_termasuk": ["Pembersihan data yang berantakan dalam jumlah besar", "Sumber data yang butuh konektor berbayar"], "estimasi": "3–5 hari kerja", "syarat": "Data di Google Sheets/GA4/Ads dan akses akun Google.", "pembayaran": "100% di muka.", "catatan": "Coming soon — untuk sekarang tawarkan Dashboard web kustom."}'::jsonb, diubah = now() where kode = 'dashboard-looker';
update public.nadi_layanan set detail = '{"cocok_untuk": "Usaha dengan beberapa cabang/tim yang perlu memantau angka harian secara aman.", "termasuk": ["Dashboard web berlogin (multi-pengguna)", "Data langsung dari database/sistem/spreadsheet", "Grafik & indikator utama, filter periode & cabang", "Ekspor ke Excel/PDF", "1 sesi pelatihan & garansi 30 hari"], "tidak_termasuk": ["Pembuatan sistem input data baru (lihat Sistem kustom)", "Hosting setelah garansi (layanan bulanan)"], "estimasi": "2–4 minggu", "syarat": "Akses ke sumber data dan contoh laporan yang dipakai sekarang.", "pembayaran": "DP 50% saat persetujuan, pelunasan 50% saat siap live."}'::jsonb, diubah = now() where kode = 'dashboard';
update public.nadi_layanan set detail = '{"cocok_untuk": "Semua website yang dibuat dan dikelola NADI.", "termasuk": ["Perpanjangan domain (.com/.id/.co.id standar)", "Hosting cepat (Vercel/server setara) & SSL (https)", "Backup & pemantauan website aktif", "Email notifikasi form ke email usaha"], "tidak_termasuk": ["Email bisnis berbayar (Google Workspace dll.)", "Perubahan isi/desain (lihat paket Maintenance)", "Domain premium"], "estimasi": "Aktif selama berlangganan", "syarat": "Wajib untuk website yang kami kelola.", "pembayaran": "Dibayar di muka per bulan lewat portal klien (QRIS/VA/e-wallet) atau transfer."}'::jsonb, diubah = now() where kode = 'hosting';
update public.nadi_layanan set detail = '{"cocok_untuk": "Website yang jarang berubah tapi ingin tetap aman dan terpantau.", "termasuk": ["Pembaruan keamanan & pemantauan uptime", "Perbaikan bug", "Perubahan kecil s.d. 2 permintaan/bulan (teks/foto)", "Laporan bulanan singkat"], "tidak_termasuk": ["Halaman/fitur baru", "Konten rutin (artikel, desain)"], "estimasi": "Respons 2 hari kerja", "syarat": "Website dibuat atau dimigrasikan ke NADI.", "pembayaran": "Dibayar di muka per bulan lewat portal klien (QRIS/VA/e-wallet) atau transfer."}'::jsonb, diubah = now() where kode = 'maint-basic';
update public.nadi_layanan set detail = '{"cocok_untuk": "Website aktif yang sering diperbarui.", "termasuk": ["Semua di Basic", "Perubahan s.d. 6 permintaan/bulan", "Pengecekan SEO & kecepatan bulanan", "Respons lebih cepat"], "tidak_termasuk": ["Fitur atau halaman baru di luar perubahan ringan"], "estimasi": "Respons 1 hari kerja", "syarat": "Website dibuat atau dimigrasikan ke NADI.", "pembayaran": "Dibayar di muka per bulan lewat portal klien (QRIS/VA/e-wallet) atau transfer."}'::jsonb, diubah = now() where kode = 'maint-standard';
update public.nadi_layanan set detail = '{"cocok_untuk": "Website penting bagi operasional (booking, transaksi).", "termasuk": ["Semua di Standard", "Perubahan s.d. 15 permintaan/bulan", "Prioritas penanganan masalah", "Laporan bulanan + rekomendasi perbaikan", "1 halaman/fitur kecil per bulan"], "tidak_termasuk": ["Pengembangan besar (dihitung per penawaran)"], "estimasi": "Respons di hari yang sama (jam kerja)", "syarat": "Website dibuat atau dimigrasikan ke NADI.", "pembayaran": "Dibayar di muka per bulan lewat portal klien (QRIS/VA/e-wallet) atau transfer."}'::jsonb, diubah = now() where kode = 'maint-pro';
update public.nadi_layanan set detail = '{"cocok_untuk": "Pemilik usaha yang ingin arahan digital sebelum mengeluarkan biaya besar.", "termasuk": ["Sesi online 60 menit (Zoom/Meet) dengan pendiri NADI", "Pembahasan kebutuhan, pilihan solusi, dan perkiraan biaya", "Ringkasan tertulis & langkah berikutnya"], "tidak_termasuk": ["Pengerjaan teknis"], "estimasi": "Jadwal Senin–Jumat 09.00–17.00 WIB", "syarat": "Brief singkat sebelum sesi. Brief awal 30 menit tetap gratis.", "pembayaran": "100% di muka."}'::jsonb, diubah = now() where kode = 'konsultasi';
update public.nadi_layanan set detail = '{"cocok_untuk": "Usaha yang sedang digitalisasi bertahap dan butuh pendamping rutin.", "termasuk": ["4 sesi online per bulan", "Tanya jawab WhatsApp di jam kerja", "Rencana kerja digital bulanan", "Review vendor/penawaran pihak lain"], "tidak_termasuk": ["Pengerjaan teknis (dihitung per layanan)"], "estimasi": "Berjalan bulanan", "syarat": "Satu penanggung jawab dari klien.", "pembayaran": "Dibayar di muka per bulan lewat portal klien (QRIS/VA/e-wallet) atau transfer."}'::jsonb, diubah = now() where kode = 'konsultasi-bulanan';
update public.nadi_layanan set detail = '{"cocok_untuk": "Usaha yang ingin tahu kondisi digitalnya sekarang dan apa yang perlu dibenahi dulu.", "termasuk": ["Pemeriksaan website (kecepatan, tampilan HP, SEO dasar)", "Pemeriksaan media sosial & Google Business Profile", "Perbandingan singkat dengan 2–3 pesaing", "Laporan tertulis + daftar prioritas perbaikan", "Sesi pembahasan 30 menit"], "tidak_termasuk": ["Perbaikan/pengerjaan (dapat dipesan terpisah)"], "estimasi": "3 hari kerja", "syarat": "Link website, akun medsos, dan nama usaha di Google.", "pembayaran": "100% di muka."}'::jsonb, diubah = now() where kode = 'audit-digital';
update public.nadi_layanan set detail = '{"cocok_untuk": "UMKM yang ingin akun Instagram/Facebook aktif dan rapi.", "termasuk": ["1 akun Instagram (cross-post ke Facebook)", "12 konten/bulan: 10 desain + 2 reels sederhana", "Caption & hashtag", "Jadwal posting", "Laporan bulanan"], "tidak_termasuk": ["Balas komentar & DM", "Saldo iklan", "Foto/video di lokasi"], "estimasi": "Kontrak minimal 3 bulan", "syarat": "Akses akun & bahan foto produk.", "pembayaran": "Dibayar di muka per bulan lewat portal klien (QRIS/VA/e-wallet) atau transfer.", "catatan": "Coming soon — belum dijual."}'::jsonb, diubah = now() where kode = 'medsos-starter';
update public.nadi_layanan set detail = '{"cocok_untuk": "Usaha yang ingin tumbuh di 2 platform dengan konten video.", "termasuk": ["2 platform (mis. Instagram+Facebook atau TikTok)", "20 konten/bulan termasuk 6 reels/video", "Rencana konten bulanan", "Balas komentar & DM di jam kerja", "Laporan bulanan"], "tidak_termasuk": ["Saldo iklan", "Produksi video di lokasi"], "estimasi": "Kontrak minimal 3 bulan", "syarat": "Akses akun & bahan foto/video.", "pembayaran": "Dibayar di muka per bulan lewat portal klien (QRIS/VA/e-wallet) atau transfer.", "catatan": "Coming soon — belum dijual."}'::jsonb, diubah = now() where kode = 'medsos-growth';
update public.nadi_layanan set detail = '{"cocok_untuk": "Brand yang aktif di banyak platform.", "termasuk": ["3 platform", "30 konten/bulan termasuk 10 video", "Community management harian", "Laporan + rekomendasi bulanan"], "tidak_termasuk": ["Saldo iklan", "Influencer/KOL"], "estimasi": "Kontrak minimal 3 bulan", "syarat": "Akses akun & bahan.", "pembayaran": "Dibayar di muka per bulan lewat portal klien (QRIS/VA/e-wallet) atau transfer.", "catatan": "Coming soon — belum dijual."}'::jsonb, diubah = now() where kode = 'medsos-pro';
update public.nadi_layanan set detail = '{"cocok_untuk": "Usaha yang ingin mendatangkan chat/pembeli lewat iklan Facebook & Instagram.", "termasuk": ["Riset audiens & setup kampanye", "Materi iklan (teks + desain)", "Pixel/konversi dasar", "Optimasi mingguan", "Laporan bulanan"], "tidak_termasuk": ["Saldo iklan (dibayar langsung ke Meta)"], "estimasi": "Kontrak minimal 3 bulan", "syarat": "Akun Business Manager & metode pembayaran iklan atas nama klien.", "pembayaran": "Dibayar di muka per bulan lewat portal klien (QRIS/VA/e-wallet) atau transfer.", "catatan": "Coming soon — belum dijual."}'::jsonb, diubah = now() where kode = 'iklan-meta';
update public.nadi_layanan set detail = '{"cocok_untuk": "Usaha lokal (toko, klinik, bengkel) yang ingin muncul di Google Maps.", "termasuk": ["Optimasi Google Business Profile", "4 posting Google Business/bulan", "1 artikel/bulan", "Cek teknis website", "Laporan bulanan"], "tidak_termasuk": ["Jaminan ranking tertentu", "Backlink berbayar"], "estimasi": "Kontrak minimal 3 bulan; hasil umumnya terlihat 3–6 bulan", "syarat": "Akses Google Business Profile & website.", "pembayaran": "Dibayar di muka per bulan lewat portal klien (QRIS/VA/e-wallet) atau transfer.", "catatan": "Coming soon — belum dijual."}'::jsonb, diubah = now() where kode = 'seo-lokal';
update public.nadi_layanan set detail = '{"cocok_untuk": "Usaha yang ingin trafik organik dari beberapa kata kunci.", "termasuk": ["10 kata kunci target", "4 artikel/bulan", "Optimasi on-page", "Backlink direktori lokal", "Laporan bulanan"], "tidak_termasuk": ["Jaminan ranking", "Backlink berbayar"], "estimasi": "Kontrak minimal 3 bulan", "syarat": "Akses website & Search Console.", "pembayaran": "Dibayar di muka per bulan lewat portal klien (QRIS/VA/e-wallet) atau transfer.", "catatan": "Coming soon — belum dijual."}'::jsonb, diubah = now() where kode = 'seo-growth';
update public.nadi_layanan set detail = '{"cocok_untuk": "Usaha dengan persaingan kata kunci tinggi.", "termasuk": ["25 kata kunci", "8 artikel/bulan", "Technical SEO", "Backlink", "Dashboard GA4/Search Console"], "tidak_termasuk": ["Jaminan ranking"], "estimasi": "Kontrak minimal 3 bulan", "syarat": "Akses website, GA4, Search Console.", "pembayaran": "Dibayar di muka per bulan lewat portal klien (QRIS/VA/e-wallet) atau transfer.", "catatan": "Coming soon — belum dijual."}'::jsonb, diubah = now() where kode = 'seo-pro';
update public.nadi_layanan set detail = '{"cocok_untuk": "Lembaga diklat/pelatihan dan panitia acara.", "termasuk": ["Presensi QR + tanda tangan", "Kelas paralel, pre/post test", "Sertifikat terverifikasi", "Kuitansi honor narasumber", "Rekap 1 klik ke Excel, name tag/ID card", "Checklist panitia H-7 s/d H+1, pembagi kelompok, Mode Fasilitator"], "tidak_termasuk": ["Kustomisasi khusus lembaga (paket Custom)"], "estimasi": "Langsung aktif setelah daftar", "syarat": "—", "pembayaran": "Trial gratis 14 hari; Per Diklat Rp750.000; Basic Rp499.000/bln; Professional Rp1.490.000/bln; Agency mulai Rp25 jt/thn. Bayar via Midtrans.", "catatan": "Detail: edukit.nagaraku.id"}'::jsonb, diubah = now() where kode = 'edukit';
update public.nadi_layanan set detail = '{"cocok_untuk": "Usaha dengan karyawan yang perlu absensi lapangan.", "termasuk": ["Absensi GPS + selfie", "Data karyawan & rekap kehadiran"], "tidak_termasuk": [], "estimasi": "—", "syarat": "—", "pembayaran": "Harga langganan belum ditetapkan.", "catatan": "Harga belum diputuskan."}'::jsonb, diubah = now() where kode = 'hadir';
update public.nadi_layanan set detail = '{"cocok_untuk": "POS/kasir UMKM untuk berbagai jenis usaha.", "termasuk": [], "tidak_termasuk": [], "estimasi": "—", "syarat": "—", "pembayaran": "—", "catatan": "Belum tersedia untuk dijual."}'::jsonb, diubah = now() where kode = 'kasir';
update public.nadi_layanan set detail = '{"cocok_untuk": "Alat PDF & dokumen online.", "termasuk": [], "tidak_termasuk": [], "estimasi": "—", "syarat": "—", "pembayaran": "—", "catatan": "Belum tersedia untuk dijual."}'::jsonb, diubah = now() where kode = 'smartdocs';
update public.nadi_layanan set detail = '{"cocok_untuk": "Penjadwal posting media sosial.", "termasuk": [], "tidak_termasuk": [], "estimasi": "—", "syarat": "—", "pembayaran": "—", "catatan": "Belum tersedia untuk dijual."}'::jsonb, diubah = now() where kode = 'socialnest';
update public.nadi_layanan set detail = '{"cocok_untuk": "Helpdesk omnichannel (WA, email, web).", "termasuk": [], "tidak_termasuk": [], "estimasi": "—", "syarat": "—", "pembayaran": "—", "catatan": "Belum tersedia untuk dijual."}'::jsonb, diubah = now() where kode = 'supporthub';
update public.nadi_layanan set detail = '{"cocok_untuk": "Pembuat gambar & video dengan AI.", "termasuk": [], "tidak_termasuk": [], "estimasi": "—", "syarat": "—", "pembayaran": "—", "catatan": "Belum tersedia untuk dijual."}'::jsonb, diubah = now() where kode = 'vision';
update public.nadi_layanan set detail = '{"cocok_untuk": "Sistem informasi sekolah.", "termasuk": [], "tidak_termasuk": [], "estimasi": "—", "syarat": "—", "pembayaran": "—", "catatan": "Belum tersedia untuk dijual."}'::jsonb, diubah = now() where kode = 'eduverse';
update public.nadi_layanan set detail = '{"cocok_untuk": "Sistem manajemen hotel & guesthouse (reservasi, kamar).", "termasuk": [], "tidak_termasuk": [], "estimasi": "—", "syarat": "—", "pembayaran": "—", "catatan": "Belum tersedia untuk dijual."}'::jsonb, diubah = now() where kode = 'hotel';
update public.nadi_layanan set detail = '{"cocok_untuk": "Ide produk.", "termasuk": [], "tidak_termasuk": [], "estimasi": "—", "syarat": "—", "pembayaran": "—", "catatan": "Belum tersedia untuk dijual."}'::jsonb, diubah = now() where kode = 'kangsayur';
update public.nadi_layanan set detail = '{"cocok_untuk": "Ide produk.", "termasuk": [], "tidak_termasuk": [], "estimasi": "—", "syarat": "—", "pembayaran": "—", "catatan": "Belum tersedia untuk dijual."}'::jsonb, diubah = now() where kode = 'ruangkatering';
update public.nadi_layanan set detail = '{"cocok_untuk": "Ide produk.", "termasuk": [], "tidak_termasuk": [], "estimasi": "—", "syarat": "—", "pembayaran": "—", "catatan": "Belum tersedia untuk dijual."}'::jsonb, diubah = now() where kode = 'rumahbantu';
update public.nadi_layanan set detail = '{"cocok_untuk": "Ide produk.", "termasuk": [], "tidak_termasuk": [], "estimasi": "—", "syarat": "—", "pembayaran": "—", "catatan": "Belum tersedia untuk dijual."}'::jsonb, diubah = now() where kode = 'tukangtikung';

-- ── 10. Portal: tampilkan isi layanan (termasuk / belum termasuk) ──
-- klien_portal diperbarui: setiap item 'layanan' membawa 'termasuk' & 'tidak_termasuk' dari nadi_layanan.detail

create or replace function public.klien_portal(p_wa text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'akun', (select jsonb_build_object('wa', wa, 'nama', nama) from klien_akun where wa = p_wa),
    'proyek', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'kode', p.kode, 'nama', p.nama_usaha, 'jenis', p.jenis_proyek, 'status', p.status,
        'mulai', p.mulai, 'target', p.target_selesai, 'diubah', p.updated_at,
        'preview', case when p.status in ('uat', 'serah_terima', 'selesai') then p.preview_url end)
        order by p.created_at desc)
      from prod_projects p where p.no_wa = p_wa and p.status <> 'batal'), '[]'::jsonb),
    'penawaran', coalesce((select jsonb_agg(x order by x->>'tanggal' desc) from (
        select jsonb_build_object('sumber', 'kalkulator', 'judul', coalesce(q.project_title, 'Penawaran ' || q.number), 'nomor', q.number,
          'status', q.status, 'harga', coalesce(q.offer_price, q.price_final), 'berlaku', q.valid_until,
          'tanggal', coalesce(q.sent_at, q.created_at), 'token', q.share_token) x
        from sales_quotes q where q.client_wa = p_wa and q.status in ('terkirim', 'diterima', 'ditolak', 'kedaluwarsa')
        union all
        select jsonb_build_object('sumber', 'brief', 'judul', coalesce(b.jenis_proyek, 'Proyek') || ' — ' || b.nama_usaha, 'nomor', null,
          'status', b.status, 'harga', coalesce(b.harga_deal, b.harga_penawaran), 'berlaku', null,
          'tanggal', b.created_at, 'token', null)
        from project_briefs b where b.no_wa = p_wa and b.status in ('Penawaran Terkirim', 'Negosiasi', 'Deal')
      ) s), '[]'::jsonb),
    'tagihan', coalesce((select jsonb_agg(jsonb_build_object(
        'id', t.id, 'nomor', t.nomor, 'jenis', t.jenis, 'keterangan', t.keterangan, 'jumlah', t.jumlah,
        'status', t.status, 'jatuh_tempo', t.jatuh_tempo, 'dibayar_at', t.dibayar_at, 'metode', t.metode, 'dibuat', t.dibuat)
        order by (t.status = 'lunas'), t.dibuat desc)
      from klien_tagihan t where t.wa = p_wa and t.status <> 'batal'), '[]'::jsonb),
    'layanan', coalesce((select jsonb_agg(jsonb_build_object(
        'nama', l.nama, 'lini', l.lini, 'model', l.model, 'status', k.status, 'nilai', k.nilai,
        'mulai', k.mulai, 'berakhir', k.berakhir, 'url', l.url,
        'termasuk', coalesce(l.detail->'termasuk', '[]'::jsonb), 'tidak_termasuk', coalesce(l.detail->'tidak_termasuk', '[]'::jsonb))
        order by (k.status = 'aktif') desc, k.dibuat desc)
      from klien_layanan k join nadi_layanan l on l.kode = k.layanan_kode where k.wa = p_wa and k.status <> 'penawaran'), '[]'::jsonb)
  );
$$;
revoke all on function public.klien_portal(text) from public, anon, authenticated;

-- ── 11. SEO diaktifkan (siap jual) + detail lebih tegas, rekomendasi lintas paket (5 Des 2026) ──
update public.nadi_layanan set status = 'aktif', diubah = now() where kode in ('seo-lokal','seo-growth','seo-pro');
update public.nadi_layanan set detail = '{"cocok_untuk": "Usaha dengan lokasi fisik (toko, klinik, bengkel, salon, kuliner) yang ingin muncul di Google Maps dan pencarian \"dekat saya\".", "termasuk": ["Audit SEO lokal & riset 5 kata kunci lokal di bulan pertama", "Optimasi lengkap Google Business Profile: kategori, layanan, foto, jam buka, atribut", "4 posting Google Business Profile per bulan", "1 artikel SEO per bulan (±800 kata) di website Anda", "Konsistensi nama-alamat-telepon di 10 direktori lokal (bertahap)", "Pemantauan ulasan Google + saran balasan", "Laporan bulanan: posisi kata kunci, tampilan & klik di Maps/Search, telepon & rute dari Google"], "tidak_termasuk": ["Jaminan peringkat #1 (tidak ada pihak yang bisa menjaminnya secara jujur)", "Iklan Google berbayar (Google Ads)", "Pembuatan atau redesain website (lihat paket Website)"], "tahapan": ["Minggu 1: audit, riset kata kunci, pasang Search Console & Analytics", "Minggu 2–4: optimasi Google Business Profile & halaman utama", "Bulan 2–3: posting rutin, artikel, direktori lokal, ulasan", "Setiap bulan: laporan hasil + rencana bulan berikutnya"], "estimasi": "Hasil awal umumnya terlihat 2–3 bulan; kontrak minimal 3 bulan", "syarat": "Akses pengelola Google Business Profile dan website/CMS (atau website dikelola NADI); foto usaha terbaru.", "pembayaran": "Dibayar di muka per bulan lewat portal klien (QRIS/VA/e-wallet) atau transfer. Setelah masa minimum 3 bulan, berhenti cukup dengan pemberitahuan 30 hari.", "rekomendasi": ["web-bisnis"]}'::jsonb, diubah = now() where kode = 'seo-lokal';
update public.nadi_layanan set detail = '{"cocok_untuk": "Usaha yang sudah punya website dan ingin mendatangkan calon pelanggan dari pencarian Google secara konsisten.", "termasuk": ["Riset & target 10 kata kunci", "Audit teknis & on-page lengkap: judul, meta, struktur heading, kecepatan, schema", "Optimasi on-page 4 halaman per bulan", "4 artikel SEO per bulan (±1.000 kata)", "5 backlink white-hat per bulan dari direktori & profil bisnis yang relevan", "Optimasi Google Business Profile + 4 posting per bulan", "Laporan bulanan + sesi pembahasan 30 menit"], "tidak_termasuk": ["Jaminan peringkat tertentu", "Backlink berbayar / jaringan blog (PBN) — berisiko kena penalti Google", "Konten massal untuk toko online >50 produk (penawaran khusus)"], "tahapan": ["Bulan 1: audit teknis, riset kata kunci, perbaikan on-page prioritas", "Bulan 2: konten rutin + backlink, optimasi halaman layanan", "Bulan 3: evaluasi kata kunci, perluas konten yang sudah naik", "Setiap bulan: laporan + sesi pembahasan 30 menit"], "estimasi": "Kenaikan trafik umumnya mulai terlihat bulan ke-3–6; kontrak minimal 3 bulan", "syarat": "Akses website/CMS, Google Search Console, dan Analytics; satu kontak untuk persetujuan artikel.", "pembayaran": "Dibayar di muka per bulan lewat portal klien (QRIS/VA/e-wallet) atau transfer. Setelah masa minimum 3 bulan, berhenti cukup dengan pemberitahuan 30 hari.", "rekomendasi": ["web-bisnis", "maint-standard"]}'::jsonb, diubah = now() where kode = 'seo-growth';
update public.nadi_layanan set detail = '{"cocok_untuk": "Usaha dengan persaingan ketat atau beberapa cabang yang menjadikan Google sebagai sumber pelanggan utama.", "termasuk": ["Riset & target 25 kata kunci, termasuk strategi multi-lokasi/cabang", "Audit & perbaikan teknis: Core Web Vitals, indeks, schema, struktur URL", "Optimasi on-page 10 halaman per bulan", "8 artikel SEO per bulan + pembaruan konten lama", "2–4 backlink berkualitas per bulan lewat outreach ke situs relevan", "Optimasi Google Business Profile semua cabang", "Dashboard GA4 & Search Console yang selalu terbarui", "Laporan + rapat strategi bulanan"], "tidak_termasuk": ["Jaminan peringkat tertentu", "Biaya penempatan artikel berbayar di media (bila diminta, dihitung terpisah)", "Iklan Google berbayar"], "tahapan": ["Bulan 1: audit menyeluruh, roadmap 6 bulan, perbaikan teknis", "Bulan 2–3: produksi konten intensif + outreach backlink", "Bulan 4–6: perluasan kata kunci & halaman cabang", "Setiap bulan: dashboard, laporan, rapat strategi"], "estimasi": "Kontrak minimal 3 bulan (disarankan 6 bulan)", "syarat": "Akses website, GA4, Search Console, dan Google Business Profile semua cabang.", "pembayaran": "Dibayar di muka per bulan lewat portal klien (QRIS/VA/e-wallet) atau transfer. Setelah masa minimum 3 bulan, berhenti cukup dengan pemberitahuan 30 hari.", "rekomendasi": ["web-pro", "maint-pro"]}'::jsonb, diubah = now() where kode = 'seo-pro';
update public.nadi_layanan set detail = jsonb_set(coalesce(detail,'{}'::jsonb), '{rekomendasi}', '["seo-lokal", "maint-basic"]'::jsonb), diubah = now() where kode = 'web-esensial';
update public.nadi_layanan set detail = jsonb_set(coalesce(detail,'{}'::jsonb), '{rekomendasi}', '["seo-lokal", "seo-growth"]'::jsonb), diubah = now() where kode = 'web-bisnis';
update public.nadi_layanan set detail = jsonb_set(coalesce(detail,'{}'::jsonb), '{rekomendasi}', '["seo-growth", "maint-standard"]'::jsonb), diubah = now() where kode = 'web-pro';
update public.nadi_layanan set detail = jsonb_set(coalesce(detail,'{}'::jsonb), '{rekomendasi}', '["seo-lokal", "seo-growth"]'::jsonb), diubah = now() where kode = 'audit-digital';
update public.nadi_layanan set detail = jsonb_set(coalesce(detail,'{}'::jsonb), '{rekomendasi}', '["seo-lokal"]'::jsonb), diubah = now() where kode = 'maint-standard';
update public.nadi_layanan set detail = jsonb_set(detail, '{tidak_termasuk}', '["Penulisan konten/copywriting (materi teks & foto dari klien)", "CMS untuk mengubah isi sendiri", "Payment gateway / transaksi online", "SEO berkelanjutan setelah live (tersedia paket SEO Lokal mulai Rp1,25 jt/bulan)", "Biaya domain, hosting & SSL bulanan (lihat Layanan bulanan)"]'::jsonb), diubah = now() where kode = 'web-esensial';
update public.nadi_layanan set detail = jsonb_set(detail, '{tidak_termasuk}', '["Booking berjadwal, admin panel kustom, payment gateway (paket Pro)", "Artikel & optimasi SEO rutin setelah live (tersedia paket SEO Lokal / SEO Growth)", "Biaya domain, hosting & SSL bulanan"]'::jsonb), diubah = now() where kode = 'web-bisnis';
update public.nadi_layanan set detail = jsonb_set(detail, '{tidak_termasuk}', '["Biaya transaksi payment gateway (dipotong penyedia)", "Fitur di luar ruang lingkup penawaran (dihitung sebagai sistem kustom)", "Artikel & optimasi SEO rutin setelah live (tersedia paket SEO Growth / SEO Pro)", "Biaya domain, hosting & SSL bulanan"]'::jsonb), diubah = now() where kode = 'web-pro';
update public.nadi_layanan set deskripsi = 'Google Business Profile + 4 posting/bln, 1 artikel/bln, direktori lokal, laporan. Min. 3 bulan' where kode = 'seo-lokal';
update public.nadi_layanan set deskripsi = '10 kata kunci, audit teknis, 4 artikel/bln, 5 backlink/bln, laporan + sesi bulanan. Min. 3 bulan' where kode = 'seo-growth';
update public.nadi_layanan set deskripsi = '25 kata kunci, perbaikan teknis, 8 artikel/bln, outreach backlink, dashboard GA4/GSC, rapat bulanan. Min. 3 bulan' where kode = 'seo-pro';
