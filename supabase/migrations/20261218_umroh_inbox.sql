-- Inbox WA Nagara Umroh / Nagara Digital Ads (18 Des 2026): nomor 0858-1711-1320, perangkat Fonnte terpisah dari NADI.
-- Sengaja tabel sendiri (tidak menyentuh crm_messages / wa_chat milik NADI). Aditif & aman diulang.
-- Webhook Fonnte nomor Umroh → /api/inbox/webhook-wa?unit=umroh&k=<WA_WEBHOOK_SECRET>

create table if not exists public.umroh_kontak (
  wa            text primary key,                -- 628xxx
  nama          text,                             -- nama WhatsApp pengirim
  peran         text check (peran in ('travel', 'jamaah', 'lain')),
  data          jsonb not null default '{}'::jsonb,  -- profil hasil gali Nara: nama_travel, kota, segmen, ppiu, paket, ...
  nara_aktif    boolean not null default true,    -- saklar Nara per kontak
  jeda_sampai   timestamptz,
  jeda_alasan   text,
  serah_at      timestamptz,
  serah_alasan  text,
  dibuat        timestamptz not null default now(),
  diubah        timestamptz not null default now()
);

create table if not exists public.umroh_pesan (
  id     bigserial primary key,
  wa     text not null,
  arah   text not null check (arah in ('in', 'out')),
  isi    text not null,
  meta   jsonb not null default '{}'::jsonb,       -- oleh: nara | pemilik, inboxid, url, alasan
  dibuat timestamptz not null default now()
);
create index if not exists umroh_pesan_wa_waktu_idx on public.umroh_pesan (wa, dibuat desc);
create index if not exists umroh_pesan_inboxid_idx on public.umroh_pesan ((meta->>'inboxid'));

alter table public.umroh_kontak enable row level security;   -- hanya service role (server)
alter table public.umroh_pesan  enable row level security;
