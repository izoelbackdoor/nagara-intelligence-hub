# Nagara Command Center (repo: nagara-intelligence-hub)

Dashboard internal Nagara Group Indonesia (NGI): CRM calon klien, inbox WA/email,
"Virtual Office" karyawan AI, dan antrean persetujuan. Dulu bernama Nagara Intelligence Hub.
Pemilik & satu-satunya user: Aa Imam. Bahasa UI, pesan error, komentar, dan commit: **Bahasa Indonesia**.

- Production: https://nagara-intelligence-hub.vercel.app (login wajib)
- Deploy: Vercel project `nagara-intelligence-hub`, auto-deploy dari branch default — **push = rilis ke production**
- Database: Supabase project `nagara-command-center` (tabel `office_*`, `crm_*`)
- Data lama/sumber prospek: Airtable (Nagara CRM `apprX0HpneI5lcqOP`, EduKit Pipeline `appo57WuaPrR0zICH`)

## Struktur

| Path | Isi |
|---|---|
| `index.html` | Seluruh dashboard (±10.000 baris, HTML+CSS+JS vanilla, tanpa build step) |
| `js/quote-calc.js` | Kalkulator harga NADI (murni, browser + server) — port dari `Kalkulator_Harga_Website_NADI.xlsx`. Tes: `js/quote-calc.test.js` |
| `js/sales-ui.js` | UI halaman **Penawaran & Kalkulator** dan **Helpdesk** (dimuat index.html) |
| `js/outreach-wa-ui.js` | Halaman **Outreach WA**: jadwal 30 hari & riwayat Bot Nadin / Bot Nara |
| `js/penawaran-paket.js` | Generator dokumen penawaran per paket layanan (A4, surat pengantar opsional) — dipakai tab Klien & layanan |
| `js/seo-ui.js` · `js/seo-laporan.js` | Tab **Laporan SEO klien** (Sales NADI) + template laporan PDF A4 (salinan di nadi-international `klien/seo-laporan.js`) |
| `js/iklan-ui.js` | Tab **Iklan Meta & 11 Page FB** (halaman `marketing-content`): data iklan Meta langsung + Analis Meta Ads |
| `office/` | Virtual Office hasil build (statis). **Jangan edit langsung** — sumbernya `office-src/` |
| `office-src/` | Vite + React + TS, fork Claude Office (MIT). Build: `npm install && npm run build`, salin `dist/*` ke `../office/` (pertahankan `office/3d.html` & `LICENSE-claude-office.txt`) |
| `api/` | Vercel Node functions (CommonJS, `module.exports = async (req, res)`) |
| `lib/` | Helper server: `session.js` (auth), `supabase.js` (REST), `wa.js` (Fonnte), `leads.js` (skor prospek), `inbound.js` (WA masuk → CRM/helpdesk), `sales.js` (penawaran + halaman klien), `helpdesk.js` (tiket, SLA, triase), `nadi-progress.js` (halaman Outreach & Brief NADI, hanya baca), `agents/` |
| `supabase/migrations/` | SQL migrasi, dijalankan manual di Supabase SQL Editor (aditif, aman diulang) |
| `kb/` | Knowledge base untuk AI draft balasan (`api/inbox/ai-draft.js` membaca file ini) |
| `docs/` | Cara agen (n8n/Hermes) lapor ke Virtual Office; workflow n8n siap import |
| `scripts/` | Utilitas lokal: `setup-secrets.js` / `hash-password.js` (DASH_PASS_HASH), import kontak ke Airtable |
| `TASKS.md` | Roadmap proyek client Content Automation (Phase 4 = integrasi panel ke Command Center) |

## Aturan penting

- **Batas Vercel Hobby: 12 serverless functions.** Saat ini 11 file di `api/` (file berawalan `_` tidak dihitung). Jangan tambah file function baru — tambahkan aksi ke router yang ada (`api/office/state.js?action=…`, `api/agents/run.js?agent=…`, `api/auth.js?action=…`) dan daftarkan route di `vercel.json`.
- Setiap route baru wajib ditambahkan di `vercel.json` → `routes`, **sebelum** catch-all `/(.*)` → `index.html`.
- File JS statis baru (`js/*.js`) wajib didaftarkan **dua kali** di `vercel.json`: di `builds` (`@vercel/static`) **dan** di `routes` (`/js/<file>.js`). Tanpa route, file itu dijawab dengan `index.html` oleh catch-all → script gagal dimuat dan tombol halaman tidak bisa diklik (pernah terjadi pada `hari-ini.js` & `produksi-ui.js`).
- Auth: cookie HMAC `ngi_session` (`lib/session.js`). Endpoint untuk dashboard pakai `requireAuth`/`withAuth`. Endpoint mesin-ke-mesin pakai Bearer token + `safeEqual` (`OFFICE_INGEST_TOKEN`, `WA_INBOUND_TOKEN`, `CRON_SECRET`), minimal 32/16 karakter.
- Secret hanya di env Vercel. Jangan menulis token/API key di kode, HTML, atau localStorage. `.env*` di-ignore.
- Supabase diakses hanya dari server dengan service role (`lib/supabase.js`), lewat PostgREST. Nilai dari user harus di-`encodeURIComponent` atau divalidasi (int/enum) sebelum masuk query string.
- Respon JSON pakai `sendJson(res, status, body)` dari `lib/session.js`.

## Karyawan AI (lib/agents)

- Model: `claude-haiku-4-5-20251001` lewat fetch langsung ke Messages API (`CLAUDE_API_KEY`). Biaya dicatat di `office_costs`; batas harian per meja $0.5.
- **Arah** (Chief of Staff): brief pagi/sore via Vercel Cron (00:00 & 10:00 UTC = 07:00 & 17:00 WIB), opsional email ke pemilik.
- **Usul** (outreach): menyusun draf WA perkenalan dari `crm_leads` → `office_approvals`. Jika AI gagal → draf template (`templateMessage`).
- **Rawat** (helpdesk, meja Studio NADI): `/api/agents/rawat` {ticket_id} → ringkasan, saran kategori/prioritas, draf balasan dari `kb/` (tanpa `pricing.md` — angka hanya dari penawaran klien). Draf hanya mengisi kotak balasan.
- Prinsip tidak bisa ditawar: **tidak ada pesan ke klien tanpa persetujuan pemilik.** Kirim WA hanya terjadi di `decideApproval` (klik "Setujui & kirim"). Batas: 20 draf/hari, 20 antrean, 20 kirim/hari. Setiap pesan outreach wajib berakhir dengan opsi menolak yang sopan (`OPT_OUT` di `usul.js`, mis. "Kalau belum perlu, kabari saja ya"). Balasan STOP atau penolakan sopan ("belum perlu", "nanti dulu", `isDecline` di `lib/inbound.js`, hanya prospek tahap outreach, pesan pendek tanpa tanda tanya) → `jangan_hubungi`, follow-up berhenti, Nara membalas sekali dengan sopan.
- Agen tidak boleh mengarang klaim/harga/testimoni di luar `OFFERS` di `usul.js`.
- Semua aksi agen dicatat di `office_events` (level: info · teknis · peringatan · bahaya).

## Penawaran (lib/sales.js)

- Angka selalu dihitung ulang di server dengan `js/quote-calc.js`; asumsi di tabel `sales_settings` (key `kalkulator`), snapshot asumsi disimpan per penawaran.
- **Tarif per jam, jam kerja, biaya dasar & margin tidak boleh masuk dokumen klien** — dokumen hanya memakai `result.client` (`clientView`).
- Alur: draf → `op: send` membuat approval `kind: penawaran` (desk `usul`) → pemilik "Setujui & kirim WA" → `terkirim` → klien buka `/penawaran/<token 64 hex>` (publik, `noindex`, CSP) → setujui online → `diterima` + lead `deal`.
- Hanya draf yang bisa diedit; selain itu duplikat. Draf/menunggu kirim tidak bisa dibuka lewat link publik.

## Helpdesk (lib/helpdesk.js)

- WA masuk dari lead berstatus `deal` atau nomor dengan tiket terbuka → tiket (`routeInbound`, dipanggil `lib/inbound.js`, error tidak boleh menggagalkan webhook). STOP tidak jadi tiket.
- SLA = batas balasan kita berikutnya sejak pesan klien terakhir (urgent 2j · tinggi 4j · normal 24j · rendah 48j); dikosongkan saat kita membalas / menunggu klien.
- Balasan WA/email hanya lewat klik pemilik (`op: reply`); kontak `jangan_hubungi` diblok.

## Struktur menu (wajib diikuti semua tim)

Menu samping digabung per tim/area (24 Okt 2026). **Jangan menambah menu samping baru untuk hal yang sudah punya tempat** — tambahkan sebagai halaman/tab di grup yang sesuai.

| Menu samping | Halaman (tab di atas halaman) |
|---|---|
| Hari Ini | `hari-ini` — semua keputusan dari semua tim |
| Overview NGI | `overview` Ringkasan · `portfolio` Portfolio produk · `business-unit` Per business unit · `legal-compliance` Lisensi & UU PDP · `langganan` Langganan & kuota |
| Kantor AI | `ai-orchestration` Daftar agen & log (Kantor visual `virtual-office` disembunyikan 5 Des 2026; file `office/` tetap ada, link lama dialihkan) |
| Sales NADI | `inbox-wa` Inbox WA (halaman pembuka menu) · `outreach-wa` Outreach WA · `outreach-nadi` Outreach & brief · `crm-pipeline` CRM & calon klien · `penawaran` Penawaran & kalkulator · `klien-layanan` Klien & layanan · `seo-klien` Laporan SEO klien |
| Tim Produksi | `produksi` |
| Studio Desain | `desain` |
| Konten & Marketing | `konten` Konten NADI · `marketing-content` Iklan Meta & 11 Page FB · `sumber-klien` Sumber klien |
| Helpdesk | `helpdesk` |

- Semua menu samping memakai dropdown yang sama (`MENU_GROUPS` + `ccToggleGroup` + `ccInitNav`). Anak dropdown = halaman, bukan bagian dalam halaman. Tab di `#cc-subnav` (`PAGE_TABS`, `ccPilihTab`) memecah **halaman yang sedang terbuka**; tab pertama selalu `ringkasan` dan jadi tampilan default. Jangan kembalikan tab halaman (Inbox WA, Laporan SEO, dll.) ke atas konten. Id halaman tidak berubah, jadi `showPage('<id>')` dan link `/#<id>` tetap jalan. Halaman baru: tambah ke `MENU_GROUPS` dan `PAGE_TABS`.
- Halaman tim baru: buat `<div id="page-<id>" class="page-section">`, daftarkan di `PAGE_META` + loader di `showPage`, lalu **masukkan ke grup** di `MENU_GROUPS`. Menu samping baru hanya untuk tim yang benar-benar baru (mis. Keuangan, Legal) — satu tim satu menu.
- Sebelum membuat halaman, cek dulu apakah isinya beririsan dengan halaman yang ada (daftar agen, biaya token, approval, meeting, penawaran, konten). Kalau beririsan, perluas halaman yang ada.
- Keputusan pemilik selalu tampil di **Hari Ini** (lewat `cc_tim_nadi()` / `hub_hari_ini()`), bukan dibuat ulang per menu.
- Halaman lama tersembunyi (`page-nadi`, `page-agent-ai`, `page-finance`, `page-crm`, `page-legal`, `page-marketing`, `page-inbox`, dll.) tidak ada di menu; jangan dihidupkan lagi tanpa digabung ke grup.

## Hari Ini (js/hari-ini.js) — halaman pembuka setelah login

- Satu tempat untuk semua yang menunggu keputusan pemilik dari semua tim (standar: Project doc `claude/standar-command-center.md` — satu pintu, tidak ada subdomain per tim).
- Data: `GET /api/office/hari-ini` → RPC `hub_hari_ini()` = `cc_tim_nadi()` + `keputusan` (approval Produksi + follow-up Sales yang menunggu persetujuan).
- Keputusan di halaman: `POST /api/office/putuskan {sumber: prod|followup, id, aksi, nilai?, pesan?}`. Produksi dijalankan RPC `prod_aksi` (logika sama dengan link Telegram); follow-up dikirim via Fonnte dari server lalu dicatat `sales_followup_result`.
- `decideApproval`: approval berproyek (`project_id`) **wajib** lewat `prod_aksi` — jangan hanya ditandai disetujui.
- Tim lain (desain, konten, penawaran) tampil di "Menunggu Anda di tim lain" dengan tombol ke halaman review masing-masing. Link Telegram Produksi & follow-up mengarah ke `<hub_url>/#hari-ini` (`nadi_config.cfg.hub_url`). URL `/#<halaman>` membuka halaman itu setelah login.

## Tim Produksi (js/produksi-ui.js)

- Menu **Tim Produksi** (Studio NADI): alur kerja 7 tahap dengan jumlah proyek per tahap, tim & jobdesk (dari `office_desks`/`office_agents`, termasuk system prompt), daftar proyek + detail (rencana PM, tugas & hasil kerja, laporan uji per putaran, bug, keputusan, pesan WA), aktivitas.
- Data: `GET /api/office/produksi[?id=<uuid>]` → RPC `hub_produksi(p_id)`. Hanya baca; keputusan tetap di **Hari Ini**.
- Tim lain menambah menu dengan pola yang sama (satu file `js/<tim>-ui.js` + satu RPC `hub_<tim>()` + satu aksi di `state.js`).

## Konten NADI (js/konten.js)

- Menu **Konten NADI** untuk tim Marketing (`mkt-*`) + Studio Desain: form **Minta materi** (langsung ke penulis per kanal, maks 8 materi, satu per hari), review draf (setujui / revisi / tolak / setujui semua), detail isi siap salin, tandai sudah diposting, rencana mingguan + arahan Kepala Marketing, status agen.
- Data: `GET /api/office/konten[?id=<uuid>]` → RPC `hub_konten()` / `hub_konten_detail(p_id)`. Aksi: `POST /api/office/konten {op}` → `hub_konten_aksi(p)`; keputusan draf memakai logika `tim_aksi` yang sama dengan halaman n8n.
- `mkt_rencana.jenis`: `mingguan` (unik per minggu, dibuat `mkt_mulai_minggu`) atau `permintaan` (dari menu ini). Migrasi: `supabase/migrations/20261023_hub_konten.sql`.
- Penulis dijalankan workflow n8n **NADI 7 - Marketing & Sales**; tanpa workflow itu permintaan hanya mengantre (halaman menampilkan peringatan).
- **Buffer** (kartu "Posting via Buffer"): konten `siap_terbit` dijadwalkan ke channel Buffer sesuai kanal (`ig_fb` → Instagram+Facebook, `tiktok` → TikTok+YouTube, `linkedin`). Tabel `mkt_buffer_channel` / `mkt_buffer_post`, fungsi `buffer_*`, pengaturan `cfg.tim.marketing.buffer` (default mati). Panggilan API Buffer dilakukan workflow n8n **NADI 7c - Buffer** (credential `Buffer NADI`, tidak ada token di repo/database). Gagal di Buffer → Telegram + kembali ke paket manual. Aksi `buffer` / `buffer_channel` di `POST /api/office/konten`. Migrasi: `supabase/migrations/20261023_buffer.sql`.

## Studio Desain (js/desain-ui.js)

- Menu **Studio Desain** (unit `desain`: Art Director + UI/UX, Brand, Social & Ads, Motion): alur kerja 7 tahap, tim & jobdesk (termasuk system prompt), **Job & hasil** (mockup HTML di iframe, galeri gambar/video, caption, arah kreatif, review Art Director, jejak kerja + biaya), form **Job baru**, aktivitas.
- Data: `GET /api/office/desain[?id=<uuid>]` → RPC `hub_desain(p_id)`. Aksi: `POST /api/office/desain-aksi {op: buat|putuskan|ulang}` → `hub_desain_aksi(p)` (memakai `desain_buat_job` / `desain_putuskan`). Setujui + ada nomor klien → link pratinjau dikirim via Fonnte dari server.
- Mockup HTML: `GET /api/office/desain-aset?id=` (wajib login) disajikan dengan `Content-Security-Policy: sandbox allow-scripts allow-popups` — skrip agen tidak bisa membaca cookie dashboard. Jangan hapus header ini.
- Link Telegram & "Menunggu Anda" di Hari Ini → `<hub_url>/#desain`. Link klien (hanya lihat) masih halaman webhook n8n `desain-lihat` sampai `klien.nagaraku.id` dibuat.
- Mesin: workflow n8n **NADI 6 - Studio Desain** (Claude + Higgsfield). Migrasi: `supabase/migrations/20261023_hub_04_desain.sql`.
- **Video final (Remotion, gratis):** folder `video-nadi/` (template `VideoNADI` 1080×1920) dirender oleh GitHub Actions `.github/workflows/render-video.yml` (workflow_dispatch dari n8n, input `payload`). Tanpa secret di GitHub: hasil diunggah ke bucket Storage publik `desain` lewat signed upload URL, lalu laporan ke RPC `desain_render_hasil` (anon, dicek token per render). Aset `Video Final` (`media.endpoint = 'remotion'`) dibuat dari field `edit` Motion Designer dan baru dikirim setelah klip/keyframe di tugas yang sama tuntas; klip gagal → keyframe sumbernya. Migrasi: `supabase/migrations/20261024_desain_render_video.sql`. `video-nadi/` diabaikan Vercel (`.vercelignore`). Lisensi Remotion gratis selama NADI ≤3 karyawan.

## Outreach WA (js/outreach-wa-ui.js)

- Halaman **Outreach WA** (`#outreach-wa`, menu Sales NADI): jadwal 30 hari (22 Des 2026–20 Jan 2027) dan riwayat Bot Nadin (NADI, 0858-8777-9036) serta Bot Nara (Nagara Umroh, 0858-1711-1320). Tab: Ringkasan · Jadwal 30 hari · Riwayat. Halaman lama `#outreach-nadi` tetap ada.
- Data: tabel `outreach_jadwal` (`bot` nadin|nara, status terjadwal/sudah_dihubungi/terkirim/dibalas/dilewati/berhenti). `GET /api/office/outreach-jadwal` (filter `bot`, `status`, `tanggal`, `hari_ke`, `kategori`, `q`, `tampilan`, `limit`, `offset`, atau `id`) → KPI + strip hari 1–30 + daftar. `POST /api/office/outreach-jadwal-update` mengubah status/jadwal/draf/catatan atau menambah kontak. Logika di `lib/outreach-jadwal.js`. Wajib login.
- **Tidak mengirim WhatsApp.** Tidak memanggil Fonnte. Hanya perencanaan, tinjauan draf, dan pemantauan status.

## Outreach & Brief NADI (n8n)

- Halaman **Outreach & Brief NADI** (`js/sales-ui.js`, `on*`) membaca `GET /api/office/nadi-progress[?lead=id]` → view `nadi_v_ringkasan`, `nadi_v_progres`, `nadi_v_penawaran` (`supabase/migrations/20261022_nadi_progres_views.sql`) + `crm_messages`.
- Hanya baca. Outreach WA dari 0858, balasan bot, dan kirim penawaran berjalan di n8n (n8n.nagaraku.id, workflow NADI 2/3/4) + form brief.nagaraku.id — bukan lewat antrean persetujuan dashboard.

## Iklan Meta (js/iklan-ui.js, lib/agents/iklan.js) — tim Marketing NADI

- Tab **Iklan Meta & 11 Page FB** (menu Konten & Marketing, halaman `marketing-content`): kampanye/ad set/iklan dengan status, belanja, impresi, klik, CTR, CPC, hasil, biaya per hasil (7 hari · 30 hari · seumur), grafik harian 30 hari, peringatan, rekomendasi analis. Bagian "11 Facebook Page" di bawahnya tidak berubah (`mc*`).
- Data: `GET /api/office/iklan` → RPC `hub_iklan()`; aksi `POST /api/office/iklan {op: rekomendasi|peringatan|budget}` → `hub_iklan_aksi`. Tabel `mkt_iklan_entitas`, `mkt_iklan_harian` (per iklan per hari), `mkt_iklan_sinkron`, `mkt_iklan_peringatan`, `mkt_iklan_analisis` (migrasi `20261024_iklan_meta.sql`).
- Sinkron: workflow n8n **NADI 7b - Iklan Meta** tiap 6 jam (`mkt_iklan_sinkron_mulai` → GET Graph API → `mkt_iklan_ingest`). Akun = `nadi_config.cfg.tim.marketing.ads.act_id`. Token Meta **hanya** di credential n8n "Meta NADI" (`ads_read`), tidak di database/kode/env Vercel.
- **Hanya baca.** Tidak ada kode yang menulis ke akun iklan. Rekomendasi hanya ditandai "sudah dijalankan/diabaikan"; eksekusi oleh pemilik di Ads Manager.
- Peringatan (`mkt_iklan_cek_peringatan`, pg_cron tiap jam + setiap ingest): kampanye berhenti / ACTIVE tapi tidak tayang N hari, iklan ditolak/bermasalah/tertahan pembayaran, belanja kemarin > `ads.budget_bulanan`/30, biaya per hasil naik > `ads.cpr_naik_persen` (30%) dari rata-rata 7 hari, token kedaluwarsa (kode 190), sinkron macet > 13 jam. Tampil di **Hari Ini** (`cc_tim_nadi` → tim "Iklan Meta") + Telegram saat baru.
- Analis Meta Ads (meja `mkt-ads`, model dari `office_agents`): pg_cron Senin 06.30 WIB → `mkt_iklan_mulai_analisis` (office_task jenis `iklan_analisis`). Dikerjakan n8n NADI 7 (`tim_antrian`) atau, bila masih antre > 20 menit, oleh cron `arah`; tombol "Analisis sekarang" = `POST /api/agents/iklan` (login). Hasil: maks 5 rekomendasi (alasan berangka) + 3 variasi teks iklan (dicek `tim_cek_teks`); variasi yang perlu visual → satu job Studio Desain internal. Biaya token dicatat `tim_selesai` → `office_costs`.

## Inbox WA NADI + Nara (js/inbox-wa.js, lib/nara-inbox.js) — 5 Des 2026

- Halaman **Inbox WA** (menu Sales NADI): tampilan seperti aplikasi chat — daftar per nomor (cari, filter Belum dibaca/Perlu Anda/Dibalas Nara/Manual), isi chat dengan label pengirim (Nara · Anda · Sistem/outreach), balas manual, saklar Nara global + per chat, tombol Buat penawaran / Jadikan tiket. Polling 8 detik selama halaman terbuka. Tab lama "Percakapan WA" di CRM dihapus (tombolnya kini membuka Inbox WA).
- Semua pesan tetap di `crm_messages` (lead_id boleh null); `meta.oleh` = `nara` | `pemilik` (kosong = sistem/outreach), `meta.inboxid` untuk anti-duplikat, `meta.url` lampiran. Pengaturan per nomor: tabel `wa_chat` (nara_aktif, jeda_sampai, serah_at, dibaca_sampai). Setelan global: `sales_settings` key `nara_wa` {aktif, jeda_jam}. RPC `hub_wa_inbox(p_cari,p_limit)` / `hub_wa_thread(p_wa)`. Migrasi `20261205_inbox_wa.sql`.
- API: `GET /api/office/wa-inbox[?wa=|?cari=]`, `POST /api/office/wa-inbox {op: kirim|chat|setelan}` (login). Tidak ada function baru.
- Masuk: webhook Fonnte nomor NADI → `/api/inbox/webhook-wa[?k=WA_WEBHOOK_SECRET]` → `handleInbound` → `prosesNara`. `WA_FORWARD_URL` (opsional) meneruskan salinan payload ke n8n lama.
- Nara: otak (KB + persona) tetap di repo `nadi-international` → `POST https://nagaraku.id/api/nara-wa?mode=otak&k=<NARA_WA_SECRET>` hanya mengembalikan `{reply, handoff}`; kirim Fonnte, catat, jeda dilakukan di sini. Tanpa `NARA_WA_SECRET` Nara diam (inbox tetap mencatat).
- Nara **tidak** membalas: saklar global/chat mati, sedang dijeda, STOP, `jangan_hubungi`, klien dengan tiket helpdesk terbuka, nomor admin (`NARA_ADMIN_WA`). Balasan manual pemilik → Nara diam `jeda_jam` di chat itu. Serah terima → jeda + tanda "Perlu Anda" + WA ke admin. Nara gagal → tanda "Perlu Anda" + WA ke admin.
- **Pengecualian tertulis** dari prinsip "tidak ada pesan tanpa persetujuan": Nara hanya MEMBALAS orang yang lebih dulu menghubungi nomor NADI (keputusan pemilik 5 Des 2026), bisa dimatikan global/per chat. Outreach tetap lewat antrean persetujuan.
- **Pengecualian tertulis nomor Umroh** (keputusan pemilik 18 Des 2026): Nara juga boleh MEMBALAS orang yang lebih dulu menghubungi nomor Nagara Umroh (0858-1711-1320, token `FONNTE_TOKEN_UMROH`, unit `umroh`) dengan persona sempit: menggali informasi mitra travel, bertanya asal dan rencana berangkat calon jamaah. Tanpa janji harga, seat, jadwal, atau visa. Komisi di bawah Rp1,5 juta per jamaah, atau mitra meminta angka, wajib dikonfirmasi pemilik (notifikasi ke nomor pemilik, bukan ke nomor Umroh); Nara tidak menyepakati apa pun secara final. Keputusan pemilik 18 Des 2026 (review balasan): Nara boleh menghubungi mitra travel AKTIF lewat WA untuk menanyakan jawaban atas pertanyaan calon jamaah yang belum terjawab (fase 3, **belum dibangun**; saat dibangun wajib: hanya mitra aktif, hanya soal pertanyaan jamaah itu tanpa data pribadi jamaah di luar yang perlu, batas harian, tercatat di `umroh_pesan`).
- **Inbox Umroh (`lib/umroh-inbox.js`, migrasi `20261218_umroh_inbox.sql`):** webhook Fonnte nomor Umroh → `/api/inbox/webhook-wa?unit=umroh&k=<WA_WEBHOOK_SECRET>` → `prosesUmroh` → otak Nara (`nadi-international`, `mode=otak`, `unit=umroh`) → kirim `sendWa(...,'umroh')` (token `FONNTE_TOKEN_UMROH`) → tabel `umroh_kontak` / `umroh_pesan`. Env: `NARA_UMROH_AKTIF=1` (default mati: hanya mencatat), `NARA_WA_SECRET` (sama persis di kedua project), `NARA_OTAK_URL` (opsional), `NARA_ADMIN_WA_UMROH` (notifikasi ke pemilik), `NARA_UMROH_ABAIKAN` (nomor pribadi, tidak dicatat/dibalas). Semua pesan pribadi dicatat di `umroh_kontak` / `umroh_pesan` (termasuk balasan outreach: salam, "betul", "bisa kami bantu", lampiran/foto). `TOPIK_RE` hanya menahan auto-reply Nara untuk kontak baru yang pesannya jelas di luar topik; persona menandai pesan tak relevan `[[DIAM]]` (tidak dibalas, tidak ada notifikasi). Balasan Nara dipecah jadi beberapa pesan pendek (pemisah baris `---`, `bagiPesan`, maks 4, jeda 1,5 detik). Notifikasi gagal dibatasi 1 per kontak per 3 jam.
- Batasan: balasan yang Anda ketik langsung di aplikasi WhatsApp HP tidak tercatat (Fonnte tidak mengirim pesan keluar ke webhook) — balas dari Inbox WA agar terdokumentasi dan Nara ikut diam.

## Klien & layanan + portal klien (js/klien-ui.js) — 5 Des 2026

- Katalog jasa NADI = tabel `nadi_layanan` (lini `studio` = jasa agensi, `platform` = SaaS; `status` aktif = **siap jual**, `akan_datang` = **coming soon**, `ide`). Harga "mulai" hasil riset pasar 5 Des 2026; sama dengan `kb/pricing.md` — ubah keduanya bersamaan. Medsos, iklan Meta, dashboard Looker = coming soon (jangan ditawarkan); SEO Lokal/Growth/Pro **siap jual** sejak 5 Des 2026. Kolom `detail` (jsonb: cocok_untuk, termasuk[], tidak_termasuk[], tahapan[], estimasi, syarat, pembayaran, catatan, rekomendasi[] = kode layanan pendamping) tampil sebagai pop-up saat kartu katalog diklik (+ tombol salin ringkasan WA) dan sebagai daftar "yang termasuk" di portal klien.
- **Penawaran per paket** (`js/penawaran-paket.js`, `window.NadiPenawaran.buka`): tombol "Buat penawaran" di pop-up layanan dan "Cetak penawaran semua paket siap jual" → dokumen A4 di tab baru (cetak/simpan PDF), dengan/tanpa surat pengantar, untuk klien tertentu atau versi umum; isi dari `nadi_layanan.detail` (termasuk bagian "Tahapan kerja") + biaya berjalan terkait (website/sistem/dashboard → hosting, chatbot → kelola) + tabel "Layanan pendamping yang disarankan (opsional)" dari `detail.rekomendasi` (hanya layanan siap jual). Satu paket = satu halaman A4 — cek ulang bila menambah isi detail. Hanya dokumen — tidak tersimpan di `sales_quotes`; penawaran resmi yang bisa disetujui online tetap lewat tab Penawaran & kalkulator.
- Layanan per klien `klien_layanan` (wa, layanan_kode, status penawaran/aktif/selesai/berhenti, nilai, mulai, berakhir). Performa per layanan: RPC `hub_layanan_performa()` (klien aktif, MRR, nilai kontrak, lunas, piutang — dari `klien_tagihan` yang terhubung `layanan_id`).
- Tagihan `klien_tagihan` (dp/pelunasan/bulanan/lain; nomor `INV-YYMM-0001`). Dibuat pemilik di tab ini (opsi kirim WA = klik pemilik). Lunas (Midtrans atau "Tandai lunas") → `klien_efek_lunas`: event + Telegram; **DP proyek lunas → `prod_aksi` approval `dp` otomatis disetujui** (produksi mulai).
- Portal klien **klien.nagaraku.id** dijalankan repo `nadi-international` (`api/klien.js` + `klien/index.html`), memakai DB ini lewat fungsi `klien_*` (service role saja). Login OTP WA (kode di-HMAC, 3/15 menit, 5 percobaan), cookie HMAC 30 hari dicek ulang `klien_sesi_sah` (blokir akun = naikkan `sesi_versi`). Yang boleh login: nomor dengan proyek, penawaran terkirim, brief berstatus penawaran, tagihan, layanan, atau situs SEO aktif (`klien_boleh_login`). Portal menyesuaikan isi dengan layanan klien: bagian kosong (tagihan/proyek/penawaran/layanan) disembunyikan, kartu Laporan SEO hanya muncul bila ada laporan terbit, kalimat pembuka mengikuti isi.
- API: `GET/POST /api/office/klien` (RPC `hub_klien`, `hub_klien_aksi`). Migrasi `20261205_portal_klien.sql`.

## Laporan SEO klien (js/seo-ui.js, lib/seo.js) — 5 Des 2026

- Tab **Laporan SEO klien** (menu Sales NADI): situs klien SEO (`seo_situs`: wa, domain, `gsc_property`, `ga4_property`, kata kunci dipantau ≤50, `mulai`, `baseline_bulan`), data bulanan (`seo_bulanan`), posisi kata kunci (`seo_kata_kunci`), laporan bulanan (`seo_laporan`, draf → terbit). Migrasi `20261205_seo_klien.sql`.
- Sinkron Google di server: `lib/seo.js` login akun layanan (env `GOOGLE_SA_JSON`, JWT RS256 tanpa library) → Search Console (klik, tayangan, CTR, posisi per bulan + posisi kata kunci) dan GA4 Data API (chat WA = klik keluar ke domain `wa_pola` atau event kustom whatsapp/klik_wa/wa_click; sesi organik) → RPC `seo_ingest` (kolom kosong tidak menimpa; kolom Maps tidak disentuh). Otomatis di cron `arah` sore (10:00 UTC, maks 20 detik) + tombol "Sinkron Google sekarang". Tanpa `GOOGLE_SA_JSON` sinkron dilewati. Panduan: `docs/seo-setup.md`.
- Google Business Profile (telepon, rute, ulasan) **diisi manual** (`op: gbp_simpan`) — API-nya butuh persetujuan Google.
- API: `GET /api/office/seo[?id=]` → `hub_seo`; `POST /api/office/seo {op: situs_simpan|gbp_simpan|laporan_simpan|laporan_terbit|laporan_tarik|sinkron}` → `hub_seo_aksi` / `lib/seo.js`. Terbit + `kirim_wa` = WA pemberitahuan ke klien (klik pemilik = persetujuan). Laporan tidak bisa terbit tanpa ringkasan.
- **Tahap 1 dashboard SEO (7 Des 2026, migrasi `20261207_seo_dashboard.sql`, rancangan: doc "Rancangan Dashboard SEO NADI"):** `seo_bulanan` + `telp_klik`, `form_kirim` (event GA4 — kosong = belum dipasang, bukan 0), `klik_hp`, `klik_desktop`; tabel `seo_halaman` (10 halaman teratas/bulan, diganti per bulan saat ingest) dan `seo_teknis` (PageSpeed skor/LCP/INP/CLS + status URL Inspection, per halaman × hp/desktop per hari); `seo_situs` + `halaman_penting` (≤5 URL, kosong = beranda), `kota`, `pesaing` (tahap 2 DataForSEO), `gbp_lokasi`. Lead = WA + telepon + formulir.
- Cron `arah` pagi (00:00 UTC): tanggal 3 → `seo.drafBulanan` (Claude Haiku menulis draf laporan bulan lalu untuk situs yang punya data tapi belum punya laporan; biaya ke `office_costs` desk `usul`); hari lain → `seo.cekTeknis` (maks 3 halaman×perangkat paralel, yang belum dicek 7 hari, RPC `seo_teknis_berikut`). Tombol: `op: teknis` (Cek kesehatan sekarang) dan `op: draf_ai` (Draf dengan Claude). Draf **tidak pernah terbit sendiri**; `laporan_simpan` dengan `hanya_draf` (hanya dari server) menolak menimpa laporan terbit. Env opsional `PAGESPEED_API_KEY`.
- Portal klien membaca `klien_seo(p_wa, p_situs, p_bulan)` (hanya laporan **terbit** milik nomor itu) + `seo_ringkas()`; `klien_boleh_login` juga mengizinkan nomor dengan situs SEO aktif. Template PDF `js/seo-laporan.js` (`window.NadiLaporanSeo`) dipakai pratinjau CC dan portal — salinan identik di nadi-international `klien/seo-laporan.js`.

## Langganan & kuota (js/langganan-ui.js)

- Tabel `ngi_langganan`: alat pihak ketiga (Fonnte, Anthropic, Vercel, Supabase, domain, Midtrans, VPS, Higgsfield, ElevenLabs, …) — paket, biaya, kuota sisa/total, ambang, kedaluwarsa. Peringatan: kedaluwarsa, ≤14 hari, kuota ≤ ambang, Fonnte terputus.
- **Fonnte dicek otomatis** (`POST https://api.fonnte.com/device` dengan `FONNTE_TOKEN`) saat halaman dibuka bila cek terakhir > 30 menit, atau tombol "Cek sekarang" → `ngi_langganan_auto('fonnte')`. Lainnya manual (saldo Anthropic/Vercel/Supabase tidak terbaca tanpa token admin). Biaya AI karyawan dari `office_costs`.
- API: `GET /api/office/langganan[?cek=1]`, `POST /api/office/langganan` (RPC `hub_langganan`, `hub_langganan_simpan`).

## WhatsApp

- Fonnte = outreach awal (lewat antrean persetujuan) — `lib/wa.js` — dan nomor NADI untuk Inbox WA + Nara (lihat atas).
- wacrm / WhatsApp Cloud API = percakapan lanjutan & inbound → `POST /api/office/wa-inbound`.
- Inbox lama (`api/inbox/*`) masih menyimpan percakapan ke Airtable; CRM baru ada di Supabase (`crm_messages`).

## Tes

`npm test` → `node --test 'js/*.test.js' 'lib/*.test.js'` (data portofolio, kalkulator — termasuk contoh angka di panduan kalkulator, triase helpdesk, rentang & agregasi sinkron SEO). Alur API penawaran/helpdesk sudah diuji end-to-end terhadap Postgres + PostgREST lokal, tapi skrip ujinya belum masuk repo.

## Catatan teknis yang diketahui

- `api/robot/signal.js`: POST wajib `ROBOT_WEBHOOK_SECRET` (min. 16 karakter; tanpa env → 503, tidak ada secret default), GET wajib login. Sinyal masih disimpan di memori (hilang tiap cold start) — kandidat pindah ke Supabase.
- `api/openwa/proxy.js` meneruskan request ke URL dari header `X-OpenWA-URL` dengan CORS `*`; pastikan tetap di balik login.
- `api/inbox/*` campur gaya (Airtable, `https` manual); kode baru ikuti pola `lib/` (fetch + Supabase).
