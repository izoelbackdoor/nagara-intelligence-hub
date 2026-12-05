-- Inbox WA NADI (5 Des 2026): semua WA masuk/keluar nomor NADI tampil seperti aplikasi chat di
-- dashboard (Sales NADI → Inbox WA), tersambung ke Nara (balasan otomatis) dengan saklar per chat.
-- Pesan tetap disimpan di crm_messages (lead_id boleh null). Tabel ini hanya pengaturan per nomor.
-- Aditif & aman diulang.

create table if not exists public.wa_chat (
  wa            text primary key,               -- 628xxx
  nama          text,                            -- nama WhatsApp pengirim (dari Fonnte)
  nara_aktif    boolean not null default true,   -- saklar Nara per chat (pemilik)
  jeda_sampai   timestamptz,                     -- Nara diam sementara (balas manual / serah terima)
  jeda_alasan   text,
  serah_at      timestamptz,                     -- Nara minta Zul turun tangan (belum ditangani)
  serah_alasan  text,
  dibaca_sampai timestamptz,                     -- pemilik terakhir membuka chat ini
  dibuat        timestamptz not null default now(),
  diubah        timestamptz not null default now()
);
alter table public.wa_chat enable row level security;   -- hanya service role (server)

create index if not exists crm_messages_wa_waktu_idx on public.crm_messages (wa, created_at desc);

-- Pengaturan global Nara di Inbox WA (kunci di sales_settings).
insert into public.sales_settings (key, value)
values ('nara_wa', '{"aktif": true, "jeda_jam": 12}'::jsonb)
on conflict (key) do nothing;

-- Daftar percakapan (satu baris per nomor), terbaru di atas.
create or replace function public.hub_wa_inbox(p_cari text default null, p_limit int default 200)
returns jsonb language sql stable security definer set search_path = public as $$
  with terakhir as (
    select distinct on (m.wa) m.wa, m.id, m.direction, m.body, m.created_at, m.meta, m.lead_id
    from crm_messages m
    where m.wa is not null
    order by m.wa, m.created_at desc, m.id desc
  ), baris as (
    select t.wa, t.body as pesan_terakhir, t.direction as arah_terakhir, t.created_at as waktu_terakhir,
           coalesce(t.meta->>'oleh', case when t.direction = 'out' then 'sistem' end) as oleh_terakhir,
           c.nama, coalesce(c.nara_aktif, true) as nara_aktif, c.jeda_sampai, c.jeda_alasan, c.serah_at, c.serah_alasan,
           l.id as lead_id, l.name as lead_nama, l.status as lead_status, l.product,
           (select count(*) from crm_messages x where x.wa = t.wa and x.direction = 'in'
              and x.created_at > coalesce(c.dibaca_sampai, '-infinity'::timestamptz)) as belum_dibaca
    from terakhir t
    left join wa_chat c on c.wa = t.wa
    left join lateral (select id, name, status, product from crm_leads where wa = t.wa order by id limit 1) l on true
    where p_cari is null or p_cari = ''
       or (regexp_replace(p_cari, '\D', '', 'g') <> '' and t.wa like '%' || regexp_replace(p_cari, '\D', '', 'g') || '%')
       or c.nama ilike '%' || p_cari || '%' or l.name ilike '%' || p_cari || '%'
    order by t.created_at desc
    limit greatest(1, least(coalesce(p_limit, 200), 500))
  )
  select jsonb_build_object(
    'setelan', (select value from sales_settings where key = 'nara_wa'),
    'percakapan', coalesce((select jsonb_agg(to_jsonb(b) order by b.waktu_terakhir desc) from baris b), '[]'::jsonb),
    'ringkas', jsonb_build_object(
      'belum_dibaca', (select coalesce(sum(belum_dibaca), 0) from baris),
      'serah', (select count(*) from baris where serah_at is not null),
      'pesan_7_hari', (select count(*) from crm_messages where created_at > now() - interval '7 days'))
  );
$$;

-- Satu percakapan lengkap (maks 500 pesan terakhir).
create or replace function public.hub_wa_thread(p_wa text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'wa', p_wa,
    'chat', (select to_jsonb(c) from wa_chat c where c.wa = p_wa),
    'lead', (select jsonb_build_object('id', id, 'name', name, 'status', status, 'product', product, 'city', city, 'segment', segment)
               from crm_leads where wa = p_wa order by id limit 1),
    'tiket', (select jsonb_build_object('id', id, 'number', number, 'status', status) from hd_tickets
               where wa = p_wa and status not in ('selesai', 'ditutup') order by id desc limit 1),
    'pesan', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'arah', direction, 'isi', body, 'waktu', created_at,
               'oleh', coalesce(meta->>'oleh', case when direction = 'out' then 'sistem' end),
               'lampiran', meta->>'url', 'kanal', channel) order by created_at, id)
             from (select * from crm_messages where wa = p_wa order by created_at desc, id desc limit 500) m), '[]'::jsonb)
  );
$$;

revoke all on function public.hub_wa_inbox(text, int) from public, anon, authenticated;
revoke all on function public.hub_wa_thread(text) from public, anon, authenticated;
