/* Generator dokumen penawaran per paket layanan NADI (dari katalog `nadi_layanan` + kolom `detail`).
 * Dipakai tab Klien & layanan: tombol "Buat penawaran" di pop-up layanan, dan "Cetak penawaran semua paket".
 * Dokumen dibuka di tab baru (A4, siap cetak / simpan PDF). Opsi: dengan / tanpa surat pengantar,
 * untuk klien tertentu atau versi umum. Tidak menyimpan apa pun ke database — penawaran formal yang
 * bisa disetujui online tetap lewat tab "Penawaran & kalkulator".
 * API global: window.NadiPenawaran.buka(items, opsi) */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rp = (n) => 'Rp' + Math.round(Number(n)).toLocaleString('id-ID');
  const tglPanjang = (d) => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });
  const WA_NADI = '0858-8777-9036';
  // Biaya berjalan yang selalu menyertai paket tertentu (ditampilkan di tabel investasi).
  const TERKAIT = {
    'web-esensial': ['hosting'], 'web-bisnis': ['hosting'], 'web-pro': ['hosting'],
    'sistem-custom': ['hosting'], 'dashboard': ['hosting'], 'otomasi-wa': ['otomasi-wa-kelola'],
  };
  const SATUAN = { bulanan: '/bulan', langganan: '/bulan' };

  function nomor(kode) {
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    return `PNW-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${String(kode).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10)}`;
  }

  function suratPengantar(o, items) {
    const kepada = o.nama_usaha || 'Calon Klien NADI';
    const pic = String(o.pic || '').trim();
    const sapaan = !pic ? 'Bapak/Ibu' : /^(bapak|ibu|pak|bu|bpk|sdr|saudara)\b/i.test(pic) ? esc(pic) : `Bapak/Ibu ${esc(pic)}`;
    const daftar = items.map((k) => esc(k.nama)).join(', ');
    return `<section class="hal surat">
      ${kop()}
      <div class="meta2"><div>Bandung, ${tglPanjang(new Date())}</div><div>Nomor: ${esc(items.length === 1 ? nomor(items[0].kode) : nomor('PAKET'))}</div></div>
      <div class="kpd">Kepada Yth.<br><b>${esc(kepada)}</b>${o.pic ? `<br>u.p. ${esc(o.pic)}` : ''}<br>di tempat</div>
      <p><b>Perihal: Penawaran ${items.length === 1 ? esc(items[0].nama) : 'Layanan Digital NADI'}</b></p>
      <p>Dengan hormat,</p>
      <p>Terima kasih atas kesempatan yang diberikan kepada NADI — Nagara Digital Lab Indonesia${o.kebutuhan ? ` untuk membantu ${esc(o.kebutuhan)}` : ' untuk membantu digitalisasi usaha Anda'}.
        Bersama surat ini kami sampaikan penawaran untuk <b>${daftar}</b>, lengkap dengan ruang lingkup pekerjaan, yang belum termasuk, estimasi waktu, dan ketentuan pembayaran.</p>
      <p>NADI adalah partner solusi IT untuk usaha dan lembaga di Bandung dan sekitarnya. Kami mengutamakan hasil yang jelas, harga yang transparan, dan
        proses kerja yang bisa Anda pantau langsung lewat portal klien (klien.nagaraku.id).</p>
      <p>Penawaran ini berlaku 14 hari sejak tanggal surat. Harga final mengikuti ruang lingkup yang disepakati bersama. Bila ada kebutuhan yang belum tercakup,
        kami dengan senang hati menyesuaikannya.</p>
      <p>Atas perhatian dan kepercayaan ${sapaan}, kami ucapkan terima kasih.</p>
      ${ttd(o)}
    </section>`;
  }

  function kop() {
    return `<header class="kop"><div class="logo">NADI<span>Nagara Digital Lab Indonesia</span></div>
      <div class="kontak">nagaraku.id · WA ${WA_NADI}<br>izoelbackdoor@gmail.com · Kopo, Bandung 40228</div></header>`;
  }
  function ttd(o) {
    return `<div class="ttd"><div>Hormat kami,</div><div class="sp"></div><div><b>${esc(o.penanda || 'Imam Zoel')}</b><br>Founder, NADI — Nagara Digital Lab Indonesia</div></div>`;
  }

  function halamanPaket(k, o, katalog) {
    const d = k.detail || {};
    const harga = o.harga != null && o.harga !== '' && o.single ? Number(o.harga) : k.harga_mulai;
    const terkait = (TERKAIT[k.kode] || []).map((kd) => katalog.find((x) => x.kode === kd)).filter(Boolean);
    const baris = [[k.nama, harga, k.model, true]].concat(terkait.map((t) => [t.nama, t.harga_mulai, t.model, false]));
    const li = (arr) => (arr || []).map((x) => `<li>${esc(x)}</li>`).join('');
    const kv = [['Estimasi pengerjaan', d.estimasi], ['Yang perlu disiapkan', d.syarat], ['Pembayaran', d.pembayaran]].filter((x) => x[1] && x[1] !== '—');
    // Layanan pendamping yang disarankan (opsional) — hanya yang siap jual dan bukan biaya berjalan wajib di atas.
    const rek = (d.rekomendasi || []).map((kd) => katalog.find((x) => x.kode === kd))
      .filter((x) => x && x.status === 'aktif' && !terkait.some((t) => t.kode === x.kode));
    return `<section class="hal">
      ${kop()}
      <div class="judul"><div class="lbl">Penawaran</div><h1>${esc(k.nama)}</h1>
        <div class="meta"><span>No. ${esc(nomor(k.kode))}</span><span>${tglPanjang(new Date())}</span><span>Berlaku 14 hari</span>
        ${o.nama_usaha ? `<span>Untuk: <b>${esc(o.nama_usaha)}</b></span>` : ''}</div></div>
      ${k.status !== 'aktif' ? '<div class="peringatan">Layanan ini berstatus coming soon — belum dijual. Dokumen ini hanya draf internal.</div>' : ''}
      ${d.cocok_untuk ? `<p class="lead">${esc(d.cocok_untuk)}</p>` : ''}
      <div class="kolom">
        ${(d.termasuk || []).length ? `<div><h2>Yang Anda dapatkan</h2><ul class="ya">${li(d.termasuk)}</ul></div>` : ''}
        ${(d.tidak_termasuk || []).length ? `<div><h2>Belum termasuk</h2><ul class="tdk">${li(d.tidak_termasuk)}</ul></div>` : ''}
      </div>
      ${(d.tahapan || []).length ? `<h2>Tahapan kerja</h2><ol class="tahap">${li(d.tahapan)}</ol>` : ''}
      <h2>Investasi</h2>
      <table class="inv"><thead><tr><th>Item</th><th>Jenis</th><th class="r">Harga</th></tr></thead><tbody>
        ${baris.map(([n, h, m, utama]) => `<tr${utama ? ' class="utama"' : ''}><td>${esc(n)}</td><td>${m === 'sekali' || m === 'khusus' ? 'Sekali bayar' : 'Berjalan'}</td>
          <td class="r">${h ? (utama && o.single && o.harga ? '' : 'mulai ') + rp(h) + (SATUAN[m] || '') : 'Sesuai penawaran'}</td></tr>`).join('')}
      </tbody></table>
      <div class="cat">${o.single && o.harga ? 'Harga paket di atas berlaku untuk ruang lingkup yang tercantum.' : 'Harga "mulai" adalah harga untuk ruang lingkup di atas.'} Harga final ditetapkan setelah kebutuhan dipastikan bersama dan dituangkan dalam kesepakatan tertulis.</div>
      ${rek.length ? `<h2>Layanan pendamping yang disarankan <small>(opsional)</small></h2><table class="rek">${rek.map((x) => `<tr><td><b>${esc(x.nama)}</b>${x.deskripsi ? ` — ${esc(x.deskripsi)}` : ''}</td>
        <td class="r">${x.harga_mulai ? 'mulai ' + rp(x.harga_mulai) + (SATUAN[x.model] || '') : 'Sesuai penawaran'}</td></tr>`).join('')}</table>` : ''}
      ${kv.length ? `<h2>Ketentuan</h2><table class="kv">${kv.map(([a, b]) => `<tr><td>${a}</td><td>${esc(b)}</td></tr>`).join('')}</table>` : ''}
      <h2>Langkah berikutnya</h2>
      <ol class="langkah"><li>Konfirmasi paket & kebutuhan lewat WhatsApp ${WA_NADI}.</li><li>NADI mengirim tagihan DP; pembayaran bisa lewat QRIS, transfer bank (VA), atau e-wallet di klien.nagaraku.id.</li>
        <li>Pengerjaan dimulai setelah DP diterima; progres bisa dipantau di portal klien.</li></ol>
      ${o.surat ? '' : ttd(o)}
      <footer>NADI — Nagara Digital Lab Indonesia · nagaraku.id · Dokumen ini dibuat ${tglPanjang(new Date())}</footer>
    </section>`;
  }

  const CSS = `
    @page{size:A4;margin:0}
    *{box-sizing:border-box}
    body{margin:0;background:#e9ebef;font-family:Inter,system-ui,sans-serif;color:#111827;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .bar{position:sticky;top:0;background:#070e1a;color:#fff;padding:10px 18px;display:flex;gap:10px;align-items:center;z-index:5;font-size:13px}
    .bar button{background:#ef4530;color:#fff;border:0;padding:8px 14px;font:inherit;font-weight:600;cursor:pointer}
    .bar .g{background:transparent;border:1px solid rgba(255,255,255,.3)}
    .hal{width:210mm;min-height:297mm;margin:16px auto;background:#fff;padding:13mm 16mm 18mm;position:relative;page-break-after:always;box-shadow:0 2px 12px rgba(0,0,0,.08)}
    .hal:last-child{page-break-after:auto}
    .kop{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #ef4530;padding-bottom:9px;margin-bottom:14px}
    .logo{font-family:Montserrat,system-ui,sans-serif;font-weight:800;font-size:26px;letter-spacing:.02em;color:#070e1a;line-height:1}
    .logo span{display:block;font-size:10px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:#64748b;margin-top:4px}
    .kontak{text-align:right;font-size:10px;color:#64748b;line-height:1.5}
    .judul .lbl{font-size:10px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#ef4530}
    h1{font-family:Montserrat,system-ui,sans-serif;font-size:24px;margin:4px 0 8px;color:#070e1a}
    .meta{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:11px;color:#64748b;margin-bottom:11px}
    .lead{font-size:12.5px;line-height:1.55;background:#f8fafc;border-left:3px solid #ef4530;padding:7px 12px;margin:0 0 8px}
    h2{font-family:Montserrat,system-ui,sans-serif;font-size:12.5px;margin:10px 0 4px;color:#070e1a;text-transform:uppercase;letter-spacing:.04em}
    .kolom{display:grid;grid-template-columns:1.4fr 1fr;gap:18px}
    ul{margin:0;padding:0;list-style:none}
    ul li{font-size:11.5px;line-height:1.42;padding:1px 0 1px 18px;position:relative}
    ul.ya li::before{content:'✓';position:absolute;left:0;color:#15803d;font-weight:700}
    ul.tdk li{color:#475569}ul.tdk li::before{content:'–';position:absolute;left:3px;color:#94a3b8}
    table{width:100%;border-collapse:collapse;font-size:12px}
    .inv th{background:#070e1a;color:#fff;text-align:left;padding:7px 10px;font-weight:600}
    .inv td{padding:6px 10px;border-bottom:1px solid #e5e7eb}
    .inv tr.utama td{font-weight:700}
    .r{text-align:right;white-space:nowrap}
    .kv td{padding:4px 0;vertical-align:top;border-bottom:1px solid #f1f5f9}.kv td:first-child{width:150px;color:#64748b}
    .cat{font-size:10.5px;color:#64748b;margin-top:6px;line-height:1.5}
    .tahap{margin:0;padding-left:18px;font-size:11.5px;line-height:1.45;columns:2;column-gap:22px}.tahap li{break-inside:avoid;padding:1px 0}
    h2 small{font-size:10px;font-weight:500;text-transform:none;letter-spacing:0;color:#64748b}
    .rek td{padding:3px 0;font-size:11px;line-height:1.35;border-bottom:1px solid #f1f5f9;vertical-align:top;color:#334155}.rek td.r{padding-left:12px;font-weight:600;color:#070e1a}
    .langkah{margin:0;padding-left:18px;font-size:11.5px;line-height:1.5}
    .peringatan{background:#fff4e0;color:#8a5a00;padding:8px 12px;font-size:12px;margin-bottom:12px}
    .ttd{margin-top:12px;font-size:12px;line-height:1.5}.ttd .sp{height:34px}
    footer{position:absolute;left:18mm;right:18mm;bottom:10mm;font-size:9.5px;color:#94a3b8;border-top:1px solid #e5e7eb;padding-top:6px}
    .surat p{font-size:12.5px;line-height:1.7;margin:0 0 10px;text-align:justify}
    .surat .meta2{display:flex;justify-content:space-between;font-size:12px;margin-bottom:16px}
    .surat .kpd{font-size:12.5px;line-height:1.6;margin-bottom:16px}
    @media print{body{background:#fff}.bar{display:none}.hal{margin:0;box-shadow:none}}`;

  function buka(items, opsi, katalog) {
    const o = { ...(opsi || {}) };
    o.single = items.length === 1;
    const judul = items.length === 1 ? `Penawaran ${items[0].nama}${o.nama_usaha ? ' — ' + o.nama_usaha : ''}` : `Penawaran Layanan NADI${o.nama_usaha ? ' — ' + o.nama_usaha : ''}`;
    const html = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>${esc(judul)}</title>
      <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@700;800&family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
      <style>${CSS}</style></head><body>
      <div class="bar"><span style="flex:1">${esc(judul)} · ${items.length} paket${o.surat ? ' + surat pengantar' : ''}</span>
        <button onclick="window.print()">Cetak / Simpan PDF</button><button class="g" onclick="window.close()">Tutup</button></div>
      ${o.surat ? suratPengantar(o, items) : ''}
      ${items.map((k) => halamanPaket(k, o, katalog || items)).join('')}
      </body></html>`;
    const w = window.open('', '_blank');
    if (!w) { alert('Pop-up diblokir browser. Izinkan pop-up untuk Command Center lalu coba lagi.'); return; }
    w.document.open(); w.document.write(html); w.document.close();
  }

  window.NadiPenawaran = { buka, nomor };
})();
