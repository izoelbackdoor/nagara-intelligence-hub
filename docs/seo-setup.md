# Laporan SEO klien — cara menyambungkan Google

Menu **Sales NADI › Laporan SEO klien** membaca data Google tiap sore (17.00 WIB, ikut cron `arah`) atau saat tombol
**Sinkron Google sekarang** diklik. Tiap pagi (07.00 WIB) cron mengecek kesehatan teknis halaman penting secara bergilir
(PageSpeed + status indeks); tiap tanggal 3 pagi Claude membuat **draf** laporan bulan lalu (tidak pernah terbit sendiri). Klien melihat laporan yang sudah **terbit** di klien.nagaraku.id › Laporan SEO.

## Sekali saja (NADI)

1. Buka https://console.cloud.google.com → buat project, mis. `nadi-seo`.
2. **APIs & Services › Library** → aktifkan **Google Search Console API**, **Google Analytics Data API**, dan
   **PageSpeed Insights API**.
3. **IAM & Admin › Service Accounts** → buat akun layanan `nadi-seo` (tanpa peran project) → **Keys › Add key › JSON** → unduh.
4. Vercel project `nagara-intelligence-hub` → **Settings › Environment Variables** → tambah `GOOGLE_SA_JSON`
   berisi seluruh isi file JSON tadi (boleh juga versi base64). Redeploy.
5. Catat email akun layanan (mis. `nadi-seo@nadi-seo.iam.gserviceaccount.com`) — ini yang diberikan ke klien.
6. (Disarankan) **APIs & Services › Credentials › Create credentials › API key** → batasi ke PageSpeed Insights API →
   simpan di Vercel sebagai `PAGESPEED_API_KEY`. Tanpa kunci, PageSpeed tetap jalan tapi kuotanya sangat kecil.

Jangan menaruh file kunci di repo, chat, atau database.

## Per klien SEO

1. **Search Console** milik klien → Setelan › Pengguna dan izin → **Tambahkan pengguna** → email akun layanan, izin **Terbatas**.
   Nama properti: `sc-domain:contoh.com` (properti domain) atau `https://contoh.com/` (awalan URL).
2. **GA4** milik klien → Admin › Pengelolaan akses properti → tambah email akun layanan, peran **Viewer**.
   ID properti = angka di Admin › Detail properti (mis. `412345678`).
3. Chat WhatsApp dihitung dari klik keluar ke `wa.me` / `api.whatsapp.com` (Enhanced measurement GA4 › Klik keluar harus aktif),
   atau dari event kustom bernama mengandung `whatsapp`, `klik_wa`, atau `wa_click` (diutamakan bila ada).
   **Telepon** = event kustom bernama mengandung `telp`, `telepon`, `phone`, atau `call` (pasang lewat Google Tag Manager:
   klik link `tel:` → event `klik_telepon`). **Formulir** = event `generate_lead` atau `form_submit` (Enhanced measurement ›
   Interaksi formulir). Selama event belum ada, kolom telepon/formulir kosong (bukan 0) dan laporan memakai chat WA saja.
4. Di Command Center: **+ Situs SEO** → isi nomor WA klien, domain, properti GSC, ID GA4, tanggal mulai, bulan pembanding
   (bulan sebelum SEO dimulai), kata kunci yang dipantau (maks 50), dan **halaman penting** (maks 5 URL; kosong = beranda).
   Klik **Sinkron Google sekarang**, lalu **Cek kesehatan sekarang**. Kota & pesaing disimpan untuk tahap 2 (DataForSEO).
5. Tiap awal bulan isi **Isi Maps** dari Google Business Profile › Performa (telepon, rute, tayangan, ulasan, rating).
   API Business Profile butuh persetujuan Google, jadi untuk sekarang manual.

## Laporan bulanan

Isi pekerjaan & target → **Draf dengan Claude** (menulis ringkasan, sorotan, rencana dari angka bulan itu; pekerjaan,
target, keputusan, sesi tidak diubah) → periksa & perbaiki → **Pratinjau PDF** → **Terbitkan ke portal klien**
(centang "kabari klien via WA" bila ingin klien menerima WA). **Tarik dari portal** mengembalikannya ke draf.
Template PDF: `js/seo-laporan.js` — salinannya di repo nadi-international `klien/seo-laporan.js`; ubah keduanya.
Sejak 7 Des 2026 template menampilkan "Calon pelanggan dari website" (WA + telepon + formulir) bila event terpasang, dan
halaman 4 "Halaman & kesehatan website" bila datanya ada. Data lama tetap tampil seperti sebelumnya.
