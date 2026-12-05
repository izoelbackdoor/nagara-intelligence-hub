# Laporan SEO klien — cara menyambungkan Google

Menu **Sales NADI › Laporan SEO klien** membaca data Google tiap sore (17.00 WIB, ikut cron `arah`) atau saat tombol
**Sinkron Google sekarang** diklik. Klien melihat laporan yang sudah **terbit** di klien.nagaraku.id › Laporan SEO.

## Sekali saja (NADI)

1. Buka https://console.cloud.google.com → buat project, mis. `nadi-seo`.
2. **APIs & Services › Library** → aktifkan **Google Search Console API** dan **Google Analytics Data API**.
3. **IAM & Admin › Service Accounts** → buat akun layanan `nadi-seo` (tanpa peran project) → **Keys › Add key › JSON** → unduh.
4. Vercel project `nagara-intelligence-hub` → **Settings › Environment Variables** → tambah `GOOGLE_SA_JSON`
   berisi seluruh isi file JSON tadi (boleh juga versi base64). Redeploy.
5. Catat email akun layanan (mis. `nadi-seo@nadi-seo.iam.gserviceaccount.com`) — ini yang diberikan ke klien.

Jangan menaruh file kunci di repo, chat, atau database.

## Per klien SEO

1. **Search Console** milik klien → Setelan › Pengguna dan izin → **Tambahkan pengguna** → email akun layanan, izin **Terbatas**.
   Nama properti: `sc-domain:contoh.com` (properti domain) atau `https://contoh.com/` (awalan URL).
2. **GA4** milik klien → Admin › Pengelolaan akses properti → tambah email akun layanan, peran **Viewer**.
   ID properti = angka di Admin › Detail properti (mis. `412345678`).
3. Chat WhatsApp dihitung dari klik keluar ke `wa.me` / `api.whatsapp.com` (Enhanced measurement GA4 › Klik keluar harus aktif),
   atau dari event kustom bernama mengandung `whatsapp`, `klik_wa`, atau `wa_click` (diutamakan bila ada).
4. Di Command Center: **+ Situs SEO** → isi nomor WA klien, domain, properti GSC, ID GA4, tanggal mulai, bulan pembanding
   (bulan sebelum SEO dimulai), dan kata kunci yang dipantau (maks 50). Klik **Sinkron Google sekarang**.
5. Tiap awal bulan isi **Isi Maps** dari Google Business Profile › Performa (telepon, rute, tayangan, ulasan, rating).
   API Business Profile butuh persetujuan Google, jadi untuk sekarang manual.

## Laporan bulanan

Tulis ringkasan, sorotan, pekerjaan, rencana, target, catatan → **Pratinjau PDF** → **Terbitkan ke portal klien**
(centang "kabari klien via WA" bila ingin klien menerima WA). **Tarik dari portal** mengembalikannya ke draf.
Template PDF: `js/seo-laporan.js` — salinannya di repo nadi-international `klien/seo-laporan.js`; ubah keduanya.
