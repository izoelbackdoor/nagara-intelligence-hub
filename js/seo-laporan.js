/* Laporan SEO bulanan NADI — dokumen A4 siap cetak / simpan PDF.
 * SALINAN YANG SAMA ada di repo nadi-international (klien/seo-laporan.js) untuk portal klien: ubah keduanya bersamaan.
 * Input = bentuk hasil RPC klien_seo: { situs, laporan, data } (data = seo_ringkas).
 * (7 Des 2026) Lead = WA + telepon + formulir bila event GA4 terpasang; halaman 4 "Halaman & kesehatan website" bila ada datanya.
 * Data lama tanpa kolom baru tetap tampil seperti sebelumnya.
 * API: window.NadiLaporanSeo.buka(input, { pratinjau }) → tab baru; .html(input, opsi) → string dokumen. */
(function () {
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var BLN3 = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
  var bulanPanjang = function (d) { return d ? BLN[+String(d).slice(5, 7) - 1] + ' ' + String(d).slice(0, 4) : ''; };
  var bulanPendek = function (d) { return d ? BLN3[+String(d).slice(5, 7) - 1] : ''; };
  var angka = function (n) { return n == null ? '—' : Math.round(Number(n)).toLocaleString('id-ID'); };
  var ribu = function (n) { return n == null ? '—' : n >= 10000 ? (n / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' rb' : angka(n); };
  var WA_NADI = '0858-8777-9036';

  function selisih(kini, awal) {
    if (kini == null || awal == null) return '';
    if (!awal) return kini > 0 ? '<span class="up">baru</span>' : '';
    var p = Math.round((kini - awal) / awal * 100);
    return '<span class="' + (p >= 0 ? 'up' : 'down') + '">' + (p >= 0 ? '+' : '') + p + '%</span>';
  }
  function adaLead(b) { return !!b && (b.telp_klik != null || b.form_kirim != null); }
  function lead(b) { return !b || (b.wa_klik == null && b.telp_klik == null && b.form_kirim == null) ? null : (b.wa_klik || 0) + (b.telp_klik || 0) + (b.form_kirim || 0); }
  function ringkasAngka(x) {
    var d = x.data || {}, ini = d.ini || {}, pb = d.baseline || d.lalu || {}, kk = d.kata_kunci || [];
    var lbl = d.baseline ? bulanPendek(d.baseline.bulan) + ' (awal)' : d.lalu ? 'bulan lalu' : '';
    var maps = function (b) { return b && (b.maps_telepon != null || b.maps_rute != null) ? (b.maps_telepon || 0) + (b.maps_rute || 0) : null; };
    var h1 = kk.filter(function (k) { return k.posisi != null && k.posisi <= 10; }).length;
    var h1a = d.baseline ? kk.filter(function (k) { return k.posisi_awal != null && k.posisi_awal <= 10; }).length : null;
    var pakaiLead = adaLead(ini);
    var bagian = pakaiLead ? [angka(ini.wa_klik) + ' WA', ini.telp_klik != null ? angka(ini.telp_klik) + ' telepon' : '', ini.form_kirim != null ? angka(ini.form_kirim) + ' formulir' : ''].filter(Boolean).join(' · ') : '';
    var out = [
      pakaiLead ? { l: 'Calon pelanggan dari website', v: angka(lead(ini)), s: lead(pb) != null ? selisih(lead(ini), lead(pb)) + ' dari ' + angka(lead(pb)) + ' · ' + lbl : bagian, utama: true, ada: true } :
      { l: 'Chat WhatsApp dari website', v: angka(ini.wa_klik), s: ini.wa_klik != null && pb.wa_klik != null ? selisih(ini.wa_klik, pb.wa_klik) + ' dari ' + angka(pb.wa_klik) + ' · ' + lbl : '', utama: true, ada: ini.wa_klik != null },
      { l: 'Klik dari Google', v: angka(ini.klik), s: pb.klik != null ? selisih(ini.klik, pb.klik) + ' dari ' + angka(pb.klik) : '', ada: ini.klik != null },
      { l: 'Telepon + rute dari Maps', v: angka(maps(ini)), s: maps(pb) != null ? selisih(maps(ini), maps(pb)) + ' dari ' + angka(maps(pb)) : '', ada: maps(ini) != null },
      { l: 'Kata kunci di halaman 1', v: h1 + '<small> / ' + (d.kata_kunci_dipantau || kk.length) + '</small>', s: h1a != null ? '<span class="up">' + (h1 - h1a >= 0 ? '+' : '') + (h1 - h1a) + '</span> dari ' + h1a : '', ada: kk.length > 0 },
      { l: 'Ulasan Google', v: angka(ini.ulasan_jumlah) + (ini.ulasan_rating ? '<small> ★ ' + String(ini.ulasan_rating).replace('.', ',') + '</small>' : ''), s: pb.ulasan_jumlah != null && ini.ulasan_jumlah != null ? '<span class="up">' + (ini.ulasan_jumlah - pb.ulasan_jumlah >= 0 ? '+' : '') + (ini.ulasan_jumlah - pb.ulasan_jumlah) + '</span> dari ' + pb.ulasan_jumlah : '', ada: ini.ulasan_jumlah != null },
      { l: 'Tayangan di Google', v: ribu(ini.tayangan), s: pb.tayangan != null ? selisih(ini.tayangan, pb.tayangan) + ' dari ' + ribu(pb.tayangan) : '', ada: ini.tayangan != null },
    ];
    return out.filter(function (k) { return k.ada; });
  }

  function grafikGaris(tren, mulai) {
    var t = (tren || []).filter(function (r) { return r.klik != null; });
    if (t.length < 2) return '<p class="cat">Grafik muncul setelah ada data minimal dua bulan.</p>';
    var W = 682, H = 196, L = 44, R = 18, T = 22, B = 172;
    var maks = Math.max.apply(null, t.map(function (r) { return r.klik; })), step = Math.pow(10, Math.floor(Math.log10(maks || 1)));
    var atas = Math.ceil(maks * 1.1 / step) * step || 10;
    var x = function (i) { return L + i * (W - L - R) / (t.length - 1); }, y = function (v) { return B - v / atas * (B - T); };
    var grid = [0, 0.25, 0.5, 0.75, 1].map(function (f) { var v = atas * f; return '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#EFE7DC"/><text x="' + (L - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end" class="ax">' + angka(v) + '</text>'; }).join('');
    var pts = t.map(function (r, i) { return x(i) + ',' + y(r.klik); }).join(' ');
    var garisMulai = '';
    if (mulai) {
      var mb = String(mulai).slice(0, 7) + '-01', i = t.findIndex(function (r) { return String(r.bulan).slice(0, 10) >= mb; });
      if (i > 0) { var gx = (x(i - 1) + x(i)) / 2; garisMulai = '<line x1="' + gx + '" x2="' + gx + '" y1="' + T + '" y2="' + B + '" stroke="#9A8E80" stroke-dasharray="4 4"/><text x="' + (gx + 6) + '" y="' + (T + 10) + '" class="ax">SEO dimulai</text>'; }
    }
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Klik dari Google per bulan">' + grid + garisMulai +
      '<polygon points="' + x(0) + ',' + B + ' ' + pts + ' ' + x(t.length - 1) + ',' + B + '" fill="#FF7A2E" fill-opacity=".14"/>' +
      '<polyline points="' + pts + '" fill="none" stroke="#E11D2C" stroke-width="3" stroke-linejoin="round"/>' +
      t.map(function (r, i) { var akhir = i === t.length - 1; return '<circle cx="' + x(i) + '" cy="' + y(r.klik) + '" r="' + (akhir ? 5.5 : 4) + '" fill="' + (akhir ? '#E11D2C' : '#fff') + '" stroke="#E11D2C" stroke-width="2.5"/><text x="' + (i === 0 ? x(i) + 6 : x(i)) + '" y="' + (y(r.klik) - 11) + '" text-anchor="' + (i === 0 ? 'start' : akhir ? 'end' : 'middle') + '" class="vl">' + angka(r.klik) + '</text><text x="' + x(i) + '" y="' + (H - 6) + '" text-anchor="middle" class="ax">' + bulanPendek(r.bulan) + '</text>'; }).join('') + '</svg>';
  }
  function grafikBatang(tren, kunci, judul) {
    var t = (tren || []).filter(function (r) { return r[kunci] != null && (kunci !== 'maps' || r.maps > 0); }).slice(-4);
    if (!t.length) return '';
    var maks = Math.max.apply(null, t.map(function (r) { return r[kunci]; })) || 1;
    return '<div class="bt"><div class="btj">' + judul + '</div><div class="bars">' + t.map(function (r, i) {
      var warna = i === t.length - 1 ? '#E11D2C' : i === t.length - 2 ? '#FF7A2E' : '#E8D9C6';
      return '<div class="btg"><b>' + angka(r[kunci]) + '</b><i style="height:' + Math.max(4, Math.round(r[kunci] / maks * 70)) + 'px;background:' + warna + '"></i><span>' + bulanPendek(r.bulan) + '</span></div>';
    }).join('') + '</div></div>';
  }

  function html(x, opsi) {
    opsi = opsi || {};
    var s = x.situs || {}, l = x.laporan || {}, d = x.data || {}, bln = bulanPanjang(l.bulan || d.bulan);
    var kpi = ringkasAngka(x), kk = (d.kata_kunci || []).slice(0, 10);
    var sorotan = (l.sorotan || []).filter(Boolean), pekerjaan = (l.pekerjaan || []).filter(function (p) { return p && p.isi; });
    var rencana = (l.rencana || []).filter(function (p) { return p && (p.judul || p.isi); }), target = (l.target || []).filter(function (t) { return t && t.label; });
    var catatan = (l.catatan || []).filter(Boolean);
    var tanda = opsi.pratinjau ? '<span class="tanda">PRATINJAU · BELUM TERBIT</span>' : '';
    var kepala = '<div class="kp2"><span><b>NADI</b> · Laporan SEO ' + esc(bln) + '</span>' + tanda + '<span>' + esc(s.domain || '') + '</span></div>';
    var kaki = function (n) { return '<div class="kaki"><span>NADI — Nagara Digital Lab Indonesia · nagaraku.id</span><span>Halaman ' + n + '</span></div>'; };

    var hal1 = '<section class="hal">' +
      '<header class="sampul"><div class="logo"><svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><rect width="30" height="30" rx="8" fill="#E11D2C"/><path d="M5 16h5l2.5-6 4 11 3-8 1.8 3H25" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><b>NADI</b><span>Nagara Digital Lab Indonesia</span>' + tanda + '</div>' +
      '<div class="lbl">LAPORAN SEO BULANAN</div><h1>' + esc(bln) + '</h1><div class="sub">' + esc(s.nama || '') + ' · ' + esc(s.domain || '') + '</div></header>' +
      '<div class="isi">' +
      (l.ringkasan ? '<h2>Ringkasan</h2><p class="lead">' + esc(l.ringkasan) + '</p>' : '') +
      (kpi.length ? '<h2>Angka utama</h2><div class="kpi">' + kpi.map(function (k) { return '<div class="k' + (k.utama ? ' u' : '') + '"><span class="kl">' + k.l + '</span><span class="kn">' + k.v + '</span><span class="ks">' + (k.s || '&nbsp;') + '</span></div>'; }).join('') + '</div>' : '') +
      (sorotan.length ? '<h2>Yang mendorong hasil bulan ini</h2><div class="sor">' + sorotan.map(function (t, i) { return '<div><span>' + (i + 1) + '</span><p>' + esc(t) + '</p></div>'; }).join('') + '</div>' : '') +
      (l.keputusan ? '<div class="kep"><div>PERLU KEPUTUSAN ANDA</div><p>' + esc(l.keputusan) + '</p></div>' : '') +
      '</div>' + kaki(1) + '</section>';

    var hal2 = '<section class="hal">' + kepala + '<div class="isi">' +
      '<h2>Klik dari Google per bulan</h2>' + grafikGaris(d.tren, s.mulai) +
      '<div class="dua">' + (adaLead(d.ini) ? grafikBatang(d.tren, 'lead', 'Calon pelanggan dari website (WA + telepon + formulir)') : grafikBatang(d.tren, 'wa_klik', 'Chat WhatsApp dari website')) + grafikBatang(d.tren, 'maps', 'Telepon + rute dari Google Maps') + '</div>' +
      (kk.length ? '<h2>Posisi kata kunci di Google</h2><p class="cat">Posisi 1–10 berarti tampil di halaman pertama.</p><table class="tb"><thead><tr><th>Kata kunci</th><th class="r">' + (d.baseline ? 'Awal (' + bulanPendek(d.baseline.bulan) + ')' : 'Awal') + '</th><th class="r">' + esc(bulanPendek(d.bulan)) + '</th><th class="r">Perubahan</th></tr></thead><tbody>' +
        kk.map(function (k) {
          var a = k.posisi_awal, b = k.posisi, ub = a == null ? 'baru' : Math.round(a - b) > 0 ? '▲ ' + Math.round(a - b) : Math.round(a - b) < 0 ? '▼ ' + Math.round(b - a) : 'tetap';
          return '<tr><td>' + esc(k.kata_kunci) + '</td><td class="r m">' + (a == null ? '> 50' : Math.round(a)) + '</td><td class="r"><span class="' + (b <= 10 ? 'p1' : 'p') + '">' + Math.round(b) + '</span></td><td class="r ' + (ub.charAt(0) === '▼' ? 'down' : 'up') + '">' + ub + '</td></tr>';
        }).join('') + '</tbody></table>' : '') +
      '<p class="cat">Sumber: Google Search Console, Google Analytics 4, Google Business Profile.</p>' +
      '</div>' + kaki(2) + '</section>';

    var hal3 = '<section class="hal">' + kepala + '<div class="isi">' +
      (target.length ? '<h2>Target kerja bulan ini</h2><div class="tg">' + target.map(function (t) {
        var p = t.target ? Math.min(100, Math.round((Number(t.selesai) || 0) / Number(t.target) * 100)) : 0;
        return '<div><div class="tgr"><span>' + esc(t.label) + '</span><b>' + esc(t.selesai) + ' / ' + esc(t.target) + '</b></div><i><em style="width:' + p + '%;background:' + (p >= 100 ? '#1F7A4D' : '#E08A00') + '"></em></i></div>';
      }).join('') + '</div>' : '') +
      (pekerjaan.length ? '<h2>Pekerjaan yang selesai</h2><div class="pk">' + pekerjaan.map(function (p) { return '<div><span>' + esc(p.kategori || '') + '</span><p>' + esc(p.isi) + '</p></div>'; }).join('') + '</div>' : '') +
      (rencana.length ? '<h2>Rencana bulan depan</h2><div class="rc">' + rencana.map(function (r) { return '<div><b>' + esc(r.judul || '') + '</b>' + (r.isi ? '<p>' + esc(r.isi) + '</p>' : '') + '</div>'; }).join('') + '</div>' : '') +
      (catatan.length ? '<h2>Catatan</h2><ul class="ct">' + catatan.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>' : '') +
      '<div class="akhir">' + (l.sesi ? '<div class="sesi"><div>SESI PEMBAHASAN</div><b>' + esc(l.sesi) + '</b></div>' : '') +
      '<div class="kontak"><div>KONTAK NADI</div><p>WhatsApp ' + WA_NADI + '<br>klien.nagaraku.id — dashboard SEO terbaru</p></div></div>' +
      '</div>' + kaki(3) + '</section>';

    var hal = (d.halaman || []).slice(0, 5), tek = d.teknis || [];
    var hal4 = '';
    if (hal.length || tek.length) {
      var jalur = function (u) { try { var a = new URL(u); return (a.pathname + a.search) || '/'; } catch (e) { return u; } };
      var kelas = function (n) { return n == null ? '' : n >= 90 ? 'p1' : n >= 50 ? 'sk' : 'sb'; };
      var perUrl = {};
      tek.forEach(function (t) { (perUrl[t.url] = perUrl[t.url] || {})[t.perangkat] = t; });
      var ms = function (n) { return n == null ? '—' : (n / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' dtk'; };
      hal4 = '<section class="hal">' + kepala + '<div class="isi">' +
        (hal.length ? '<h2>Halaman yang paling banyak dikunjungi dari Google</h2><table class="tb"><thead><tr><th>Halaman</th><th class="r">Klik</th><th class="r">Tayangan</th><th class="r">Posisi</th></tr></thead><tbody>' +
          hal.map(function (h) { return '<tr><td>' + esc(jalur(h.url)) + '</td><td class="r">' + angka(h.klik) + '</td><td class="r">' + ribu(h.tayangan) + '</td><td class="r m">' + (h.posisi == null ? '—' : String(h.posisi).replace('.', ',')) + '</td></tr>'; }).join('') + '</tbody></table>' : '') +
        (tek.length ? '<h2>Kesehatan website</h2><p class="cat">Skor kecepatan Google PageSpeed (0–100): 90 ke atas baik, 50–89 perlu perbaikan, di bawah 50 buruk. Waktu muat = berapa lama konten utama tampil (baik di bawah 2,5 detik).</p>' +
          '<table class="tb"><thead><tr><th>Halaman</th><th class="r">Skor HP</th><th class="r">Skor desktop</th><th class="r">Waktu muat HP</th><th>Terdaftar di Google</th></tr></thead><tbody>' +
          Object.keys(perUrl).map(function (u) { var hp = perUrl[u].hp || {}, ds = perUrl[u].desktop || {};
            return '<tr><td>' + esc(jalur(u)) + '</td><td class="r"><span class="' + kelas(hp.skor) + '">' + (hp.skor == null ? '—' : hp.skor) + '</span></td><td class="r"><span class="' + kelas(ds.skor) + '">' + (ds.skor == null ? '—' : ds.skor) + '</span></td><td class="r">' + ms(hp.lcp_ms) + '</td><td>' + esc(hp.indeks_status || '—') + '</td></tr>'; }).join('') + '</tbody></table>' : '') +
        '<p class="cat">Sumber: Google Search Console, Google PageSpeed Insights.</p>' +
        '</div>' + kaki(4) + '</section>';
    }

    return '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">' +
      '<title>Laporan SEO ' + esc(bln) + ' — ' + esc(s.domain || '') + '</title>' +
      '<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet"><style>' + CSS + '</style></head><body>' +
      '<div class="bar"><span>Laporan SEO ' + esc(bln) + '</span><button onclick="window.print()">Cetak / simpan PDF</button></div>' +
      hal1 + hal2 + hal3 + hal4 + '</body></html>';
  }

  var CSS = '@page{size:A4;margin:0}*{box-sizing:border-box}' +
    'body{margin:0;background:#e9e4dc;font-family:Manrope,system-ui,sans-serif;color:#241E1A;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
    '.bar{position:sticky;top:0;z-index:5;background:#241E1A;color:#fff;padding:10px 18px;display:flex;gap:12px;align-items:center;font-size:13px}.bar span{flex:1}' +
    '.bar button{background:#E11D2C;color:#fff;border:0;padding:9px 16px;font:inherit;font-weight:700;cursor:pointer;border-radius:8px}' +
    '.hal{width:210mm;min-height:297mm;margin:16px auto;background:#fff;position:relative;padding-bottom:20mm;break-after:page;page-break-after:always;box-shadow:0 2px 14px rgba(0,0,0,.08)}.hal:last-child{break-after:auto;page-break-after:auto}' +
    '.sampul{background:#241E1A;color:#fff;padding:34px 56px 26px;position:relative}.sampul::after{content:"";position:absolute;left:0;right:0;bottom:0;height:6px;background:linear-gradient(90deg,#E11D2C,#FF7A2E)}' +
    '.logo{display:flex;align-items:center;gap:10px}.logo b{font-family:"Space Grotesk",sans-serif;font-size:18px}.logo span{font-size:12px;color:#D9CFC2;flex:1}' +
    '.tanda{flex:none!important;font-size:11px!important;font-weight:700;color:#241E1A!important;background:#FFD27A;padding:4px 9px;border-radius:6px;letter-spacing:.05em}' +
    '.lbl{margin-top:22px;font-size:13px;color:#FF9B5E;font-weight:700;letter-spacing:.12em}.sampul h1{font-family:"Space Grotesk",sans-serif;font-size:38px;margin:6px 0 0;line-height:1.05}.sampul .sub{margin-top:10px;font-size:15px;color:#E8DFD2}' +
    '.kp2{margin:0 56px;padding:34px 0 10px;border-bottom:3px solid #E11D2C;display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:12px;color:#5F564F}.kp2 b{font-family:"Space Grotesk",sans-serif;color:#241E1A;font-size:14px}' +
    '.isi{padding:22px 56px 0}h2{font-family:"Space Grotesk",sans-serif;font-size:18px;margin:16px 0 8px}.isi>h2:first-child{margin-top:4px}' +
    '.lead{margin:0;font-size:15px;line-height:1.55}.cat{font-size:12px;color:#5F564F;margin:4px 0 8px}' +
    '.kpi{display:grid;grid-template-columns:repeat(3,1fr);gap:11px}.k{border:1px solid #E8DFD2;border-radius:12px;padding:10px 14px;display:flex;flex-direction:column;gap:3px}.k.u{background:#FFF4EC;border-color:#FFD3B5}' +
    '.kl{font-size:12px;font-weight:600;color:#5F564F}.kn{font-family:"Space Grotesk",sans-serif;font-size:28px;font-weight:700;line-height:1.1}.kn small{font-size:16px;color:#5F564F}.ks{font-size:12px;color:#5F564F}' +
    '.up{color:#1F7A4D;font-weight:700}.down{color:#B42318;font-weight:700}' +
    '.sor{display:flex;flex-direction:column;gap:7px}.sor div{display:flex;gap:13px;align-items:flex-start}.sor span{flex:none;width:27px;height:27px;border-radius:99px;background:#E11D2C;color:#fff;font-weight:700;font-size:13px;display:flex;align-items:center;justify-content:center}.sor p{margin:3px 0 0;font-size:14px;line-height:1.5}' +
    '.kep{background:#FDECEC;border-radius:12px;padding:13px 16px;margin-top:16px}.kep div{font-size:12px;font-weight:700;color:#9B111C;letter-spacing:.08em}.kep p{margin:5px 0 0;font-size:14px;line-height:1.5;color:#5A0A10}' +
    '.ax{font-size:12px;fill:#5F564F}.vl{font-size:12px;font-weight:700;fill:#241E1A}' +
    '.dua{display:flex;gap:16px;margin-top:10px}.bt{flex:1;border:1px solid #E8DFD2;border-radius:12px;padding:13px 15px}.btj{font-size:13px;font-weight:700}' +
    '.bars{display:flex;align-items:flex-end;gap:12px;height:104px;margin-top:6px}.btg{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;justify-content:flex-end;height:100%}.btg b{font-size:12px}.btg i{display:block;width:100%;border-radius:4px 4px 0 0}.btg span{font-size:12px;color:#5F564F}' +
    '.tb{width:100%;border-collapse:collapse}.tb th{font-size:12px;color:#5F564F;text-align:left;padding:7px 9px;border-bottom:1.5px solid #241E1A}.tb td{padding:4px 9px;border-bottom:1px solid #E8DFD2;font-size:12.5px}.tb td:first-child{font-weight:600}.r{text-align:right!important}.m{color:#5F564F}' +
    '.p1{background:#E3F2EA;color:#145C38;font-weight:700;padding:2px 8px;border-radius:99px}.p{font-weight:600}' +
    '.sk{background:#FFF1E0;color:#8A4A00;font-weight:700;padding:2px 8px;border-radius:99px}.sb{background:#FDECEC;color:#9B111C;font-weight:700;padding:2px 8px;border-radius:99px}' +
    '.tg{display:grid;grid-template-columns:1fr 1fr;gap:10px 22px}.tgr{display:flex;justify-content:space-between;font-size:13.5px}.tg i{display:block;height:7px;background:#F1EAE0;border-radius:99px;margin-top:5px}.tg em{display:block;height:7px;border-radius:99px}' +
    '.pk{border:1px solid #E8DFD2;border-radius:12px;padding:14px 17px;display:flex;flex-direction:column;gap:9px}.pk div{display:flex;gap:12px;font-size:14px;line-height:1.5}.pk span{flex:none;width:112px;font-size:11.5px;font-weight:700;color:#5F564F;text-transform:uppercase;letter-spacing:.04em;padding-top:2px}.pk p{margin:0}' +
    '.rc{display:grid;grid-template-columns:1fr 1fr;gap:11px}.rc div{background:#FFF4EC;border-radius:12px;padding:13px 15px}.rc b{font-size:14px}.rc p{margin:4px 0 0;font-size:13px;line-height:1.5;color:#4A423C}' +
    '.ct{margin:0;padding-left:18px;font-size:14px;line-height:1.55}.ct li+li{margin-top:5px}' +
    '.akhir{display:flex;gap:14px;margin-top:22px}.akhir>div{flex:1;border-radius:12px;padding:16px 19px}.akhir>div>div{font-size:12px;font-weight:700;letter-spacing:.08em}' +
    '.sesi{background:#241E1A;color:#fff}.sesi div{color:#FF9B5E}.sesi b{display:block;font-family:"Space Grotesk",sans-serif;font-size:17px;margin-top:6px;font-weight:600}' +
    '.kontak{border:1px solid #E8DFD2}.kontak div{color:#5F564F}.kontak p{margin:6px 0 0;font-size:14px;line-height:1.6}' +
    '.kaki{position:absolute;left:56px;right:56px;bottom:12mm;display:flex;justify-content:space-between;font-size:12px;color:#5F564F;border-top:1px solid #E8DFD2;padding-top:9px}' +
    '@media print{body{background:#fff}.bar{display:none}.hal{margin:0;box-shadow:none}}' +
    '@media (max-width:820px){.hal{width:auto;min-height:0;margin:10px}.isi,.sampul{padding-left:22px;padding-right:22px}.kp2,.kaki{margin:0 22px;left:22px;right:22px}.kpi,.rc,.tg{grid-template-columns:1fr 1fr}.dua{flex-direction:column}}';

  function buka(x, opsi) {
    var w = (opsi && opsi.jendela) || window.open('', '_blank'); // jendela boleh dibuka lebih dulu (saat klik) agar tidak diblok pop-up
    if (!w) { alert('Izinkan pop-up untuk membuka laporan.'); return; }
    w.document.open(); w.document.write(html(x, opsi || {})); w.document.close();
  }
  window.NadiLaporanSeo = { html: html, buka: buka, ringkasAngka: ringkasAngka, grafikGaris: grafikGaris, grafikBatang: grafikBatang, CSS: CSS };
})();
