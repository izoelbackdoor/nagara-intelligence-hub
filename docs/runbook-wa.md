# Runbook otomatisasi WA NADI

Tujuan: layanan WA tetap jalan tanpa sesi agen chat mana pun (Claude, Manus, Grok). Agen hanya membangun dan memperbaiki; yang menjalankan adalah server.

## Alur runtime (semua di server)

Fonnte (0858-8777-9036) → `/api/inbox/webhook-wa` (Vercel) → `lib/inbound.js` → Supabase `nagara-command-center` (`crm_messages`, `wa_chat`) → Nara (`lib/nara-inbox.js`) → balasan via Fonnte.
Outreach: antrean persetujuan (`office_approvals`), hanya terkirim saat pemilik klik "Setujui & kirim".
Otomatisasi lain: n8n.nagaraku.id + Supabase `nadi-otomasi` (`wa_messages`).

## Aturan slot Supabase (paket gratis, maks 2 project aktif)

Aktif tetap: `nagara-command-center` dan `nadi-otomasi`. Semua project lain dijeda.
Jangan memulihkan project ketiga tanpa menjeda salah satu yang lain, dan jangan menjeda dua project di atas.
Project gratis otomatis dijeda Supabase setelah 7 hari tanpa aktivitas. Cron `arah` (07:00 & 17:00 WIB) memanggil Supabase dua kali sehari, jadi Command Center tetap hidup. Untuk `nadi-otomasi`, pastikan ada workflow n8n terjadwal yang menulis atau membaca tiap hari.
Upgrade ke Pro hanya bila sudah ada klien berbayar.

## Jika Claude kehabisan limit

1. Layanan pelanggan tidak terpengaruh (runtime di server).
2. Agen pengganti (Manus/Grok) membaca berurutan: `CLAUDE.md` → `TASKS.md` → dokumen ini.
3. Satu agen satu branch. Merge hanya setelah `npm test` lulus. Push ke branch default = rilis production.
4. Sebelum berhenti, setiap agen menulis status ke `TASKS.md` (bagian "Status agen"): sudah, sedang, berikutnya, dan yang menunggu pemilik.

## Cek cepat saat ada masalah

- Supabase aktif? Dua project di atas harus ACTIVE_HEALTHY.
- Fonnte terhubung? Halaman Overview NGI → Langganan & kuota → "Cek sekarang".
- Nara diam? Periksa saklar global dan per chat di Inbox WA, `NARA_WA_SECRET` di env Vercel, dan jeda di `wa_chat`.
- Nomor WA dan peruntukannya: 0858-8777-9036 = NADI (Fonnte, Inbox WA + Nara); 0858-1711-1320 = Nagara Umroh Travel Agen (Fonnte, paket Super); 0852-2088-4757 = nomor pribadi/backup (Fonnte, terputus).

## Rencana berikutnya (belum dikerjakan)

- Failover model di Nara: Claude Haiku → API cadangan (Grok/Gemini) → template + tanda "Perlu Anda".
- Alarm Telegram bila Nara/Fonnte/Supabase tidak merespons.
