/* Tab "Laporan SEO klien" (menu Sales NADI, halaman `seo-klien`).
 * - Situs klien SEO: properti Search Console + GA4, kata kunci dipantau, tanggal mulai & bulan pembanding
 * - Data bulanan (sinkron Google otomatis tiap sore + tombol Sinkron) dan isian Google Business Profile (manual)
 * - Laporan bulanan: tulis → pratinjau PDF → terbitkan (opsi kabari klien via WA) → klien lihat di klien.nagaraku.id
 * - (7 Des 2026) lead telepon & formulir, halaman teratas, kesehatan website (PageSpeed + indeks), draf laporan oleh Claude
 * Data: GET /api/office/seo[?id=] (RPC hub_seo) · Aksi: POST /api/office/seo {op} (hub_seo_aksi / lib/seo.js) */
(function () {
  const S = { d: null, id: null, det: null, bulan: null, form: null, gbp: null, err: null, info: null, sibuk: false };
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => (n == null ? '—' : Math.round(Number(n)).toLocaleString('id-ID'));
  const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
  const blnTeks = (d) => (d ? `${BLN[+String(d).slice(5, 7) - 1]} ${String(d).slice(0, 4)}` : '');
  const skorKelas = (n) => (n == null ? '' : n >= 90 ? 'ok' : n >= 50 ? 'draf' : 'no');
  const ms = (n) => (n == null ? '—' : (n / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' dtk');
  const lead = (r) => (!r || (r.wa_klik == null && r.telp_klik == null && r.form_kirim == null) ? null : (r.wa_klik || 0) + (r.telp_klik || 0) + (r.form_kirim || 0));
  const jalur = (u) => { try { const x = new URL(u); return x.pathname + x.search || '/'; } catch { return u; } };
  const waktu = (d) => (d ? new Date(d).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) : 'belum pernah');
  const bulanLalu = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7) + '-01'; };
  async function api(method, body, q) {
    const r = await fetch('/api/office/seo' + (q || ''), { method, credentials: 'same-origin', cache: 'no-store', headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
    return j;
  }

  function css() {
    if ($('sx-css')) return;
    const st = document.createElement('style'); st.id = 'sx-css';
    st.textContent = `
    #page-seo-klien{color:var(--sand-text)}
    .sx-kk span{color:var(--sand-text)}
    .sx-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px}
    .sx-kpi{background:var(--sand-card);border:1px solid var(--sand-border);border-radius:12px;padding:12px 14px;font-size:12px;color:var(--sand-text2)}
    .sx-kpi b{display:block;font-family:'Space Grotesk',inherit;font-size:20px;color:var(--sand-text);margin-bottom:2px}
    .sx-sec{background:var(--sand-card);border:1px solid var(--sand-border);border-radius:12px;padding:16px;margin-bottom:16px}
    .sx-sec h3{margin:0 0 4px;font-family:'Space Grotesk',inherit;font-size:16px;color:var(--sand-text)}
    .sx-sub{font-size:12px;color:var(--sand-text2);margin-bottom:12px;line-height:1.5}
    .sx-tbl{width:100%;border-collapse:collapse;font-size:12.5px}
    .sx-tbl th{text-align:left;font-size:11px;color:var(--sand-text2);font-weight:600;padding:6px 8px;border-bottom:1px solid var(--sand-border);white-space:nowrap}
    .sx-tbl td{padding:8px;border-bottom:1px solid #f0ebe2;vertical-align:top;color:var(--sand-text)}
    .sx-tbl .r{text-align:right}
    .sx-chip{display:inline-block;background:#f3ede4;border-radius:8px;padding:1px 7px;font-size:11px;margin:0 4px 3px 0}
    .sx-chip.ok{background:#e8f7ee;color:#17663a}.sx-chip.no{background:#fde4e4;color:#b42318}.sx-chip.draf{background:#fff1e0;color:#a14d00}
    .sx-btn{border:1px solid var(--sand-border);background:#fff;border-radius:8px;padding:5px 10px;font:inherit;font-size:12px;cursor:pointer;color:var(--sand-text);white-space:nowrap;margin:0 4px 4px 0}
    .sx-btn.pri{background:var(--ink);border-color:var(--ink);color:#fff}.sx-btn.mer{background:#E11D2C;border-color:#E11D2C;color:#fff}
    .sx-btn:disabled{opacity:.5;cursor:default}
    .sx-form{background:#faf7f2;border:1px solid var(--sand-border);border-radius:10px;padding:12px;margin:8px 0 12px;display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px;align-items:end}
    .sx-form label{font-size:11px;color:var(--sand-text2);display:block;line-height:1.4}
    .sx-form input,.sx-form select,.sx-form textarea{width:100%;box-sizing:border-box;border:1px solid var(--sand-border);border-radius:6px;padding:7px 8px;font:inherit;font-size:12.5px;background:#fff;margin-top:3px;color:var(--sand-text)}
    .sx-form textarea{min-height:64px;resize:vertical;line-height:1.45}
    .sx-form .full{grid-column:1/-1}.sx-form .dua{grid-column:span 2}
    .sx-err{background:#fde4e4;color:#b42318;border-radius:8px;padding:8px 12px;font-size:12px;margin-bottom:10px}
    .sx-ok{background:#e8f7ee;color:#17663a;border-radius:8px;padding:8px 12px;font-size:12px;margin-bottom:10px}
    .sx-head{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:12px}
    .sx-head h2{margin:0;font-family:'Space Grotesk',inherit;font-size:20px;color:var(--sand-text);flex:1}
    .sx-kk{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:6px 16px;font-size:12.5px}
    .sx-kk div{display:flex;justify-content:space-between;border-bottom:1px solid #f0ebe2;padding:4px 0}
    .sx-p1{background:#e8f7ee;color:#17663a;font-weight:700;border-radius:8px;padding:0 6px}
    @media (max-width:900px){.sx-kpis{grid-template-columns:repeat(2,1fr)}.sx-tbl{display:block;overflow-x:auto}.sx-form .dua{grid-column:auto}}`;
    document.head.appendChild(st);
  }

  // ── daftar ──
  function renderDaftar(root) {
    const d = S.d, list = d.situs || [];
    const aktif = list.filter((s) => s.aktif), gagal = aktif.filter((s) => s.sinkron_ok === false).length;
    const terbit = aktif.filter((s) => s.laporan && s.laporan.status === 'terbit' && s.laporan.bulan === bulanLalu()).length;
    const barisSitus = (s) => `<tr style="${s.aktif ? '' : 'opacity:.55'}"><td><b>${esc(s.nama || '-')}</b><br><span style="color:var(--sand-text2)">${esc(s.domain)} · +${esc(s.wa)}</span></td>`;
    root.innerHTML = `
      ${pesan()}
      <div data-sec="ringkasan">
        <div class="sx-kpis">
          <div class="sx-kpi"><b>${aktif.length}</b>Situs SEO aktif</div>
          <div class="sx-kpi"><b>${terbit} / ${aktif.length}</b>Laporan ${blnTeks(bulanLalu())} terbit</div>
          <div class="sx-kpi"><b>${gagal}</b>Sinkron Google bermasalah</div>
          <div class="sx-kpi"><b>17.00</b>Sinkron otomatis tiap hari (WIB)</div>
        </div>
        <div id="rk-list-seo-klien"></div>
      </div>
      <div data-sec="situs" class="sx-sec">
        <div class="sx-head"><h3 style="flex:1">Situs klien SEO</h3><button class="sx-btn pri" onclick="sxForm()">+ Situs SEO</button></div>
        <div class="sx-sub">Lead = chat WA + klik telepon + kirim formulir dari website (GA4). Skor HP = skor PageSpeed terendah di halaman penting. Data Search Console & GA4 masuk otomatis setelah klien menambahkan email akun layanan NADI ke properti mereka. Data Google Maps (telepon, rute, ulasan) diisi manual tiap bulan. Klien hanya melihat laporan yang sudah <b>terbit</b>, di klien.nagaraku.id.</div>
        ${S.form ? formSitus() : ''}
        ${list.length ? `<table class="sx-tbl"><thead><tr><th>Klien & situs</th><th>Sumber data</th><th>Sinkron terakhir</th><th class="r">Lead / klik terakhir</th><th>Skor HP</th><th>Laporan terakhir</th><th></th></tr></thead><tbody>
        ${list.map((s) => `${barisSitus(s)}
          <td><span class="sx-chip ${s.gsc ? 'ok' : ''}">Search Console</span><span class="sx-chip ${s.ga4 ? 'ok' : ''}">GA4</span></td>
          <td>${waktu(s.sinkron_at)}${s.sinkron_ok === false ? `<br><span class="sx-chip no" title="${esc(s.sinkron_info)}">gagal — buka detail</span>` : ''}</td>
          <td class="r">${s.akhir ? `${num(s.akhir.lead ?? s.akhir.wa_klik)} / ${num(s.akhir.klik)}<br><span style="color:var(--sand-text2)">${blnTeks(s.akhir.bulan)}</span>` : '—'}</td>
          <td>${s.skor_hp != null ? `<span class="sx-chip ${skorKelas(s.skor_hp)}">${s.skor_hp}</span>` : '<span style="color:var(--sand-text2)">—</span>'}</td>
          <td>${s.laporan ? `${blnTeks(s.laporan.bulan)} <span class="sx-chip ${s.laporan.status === 'terbit' ? 'ok' : 'draf'}">${s.laporan.status}</span>` : '<span style="color:var(--sand-text2)">belum ada</span>'}</td>
          <td><button class="sx-btn pri" onclick="sxBuka(${s.id})">Buka</button></td></tr>`).join('')}
        </tbody></table>` : '<div class="sx-sub">Belum ada situs. Tambahkan situs untuk klien yang membeli paket SEO.</div>'}
      </div>
      <div data-sec="bulanan" class="sx-sec">
        <h3>Data bulanan terakhir</h3>
        <div class="sx-sub">Angka bulan terakhir yang sudah tersimpan per situs. Rincian lengkap ada setelah situs dibuka.</div>
        ${list.some((s) => s.akhir) ? `<table class="sx-tbl"><thead><tr><th>Situs</th><th>Bulan</th><th class="r">Klik</th><th class="r">Chat WA</th><th class="r">Lead</th></tr></thead><tbody>
          ${list.filter((s) => s.akhir).map((s) => `<tr><td><b>${esc(s.nama || s.domain)}</b></td><td>${blnTeks(s.akhir.bulan)}</td><td class="r">${num(s.akhir.klik)}</td><td class="r">${num(s.akhir.wa_klik)}</td><td class="r">${num(s.akhir.lead)}</td></tr>`).join('')}
        </tbody></table>` : '<div class="sx-sub">Belum ada data bulanan.</div>'}
      </div>
      <div data-sec="laporan" class="sx-sec">
        <h3>Laporan terakhir</h3>
        ${list.some((s) => s.laporan) ? `<table class="sx-tbl"><thead><tr><th>Situs</th><th>Bulan</th><th>Status</th><th></th></tr></thead><tbody>
          ${list.filter((s) => s.laporan).map((s) => `<tr><td><b>${esc(s.nama || s.domain)}</b></td><td>${blnTeks(s.laporan.bulan)}</td><td><span class="sx-chip ${s.laporan.status === 'terbit' ? 'ok' : 'draf'}">${esc(s.laporan.status)}</span></td><td><button class="sx-btn" onclick="sxBuka(${s.id})">Buka</button></td></tr>`).join('')}
        </tbody></table>` : '<div class="sx-sub">Belum ada laporan.</div>'}
      </div>`;
    if (window.ccTerapkanTab) window.ccTerapkanTab('seo-klien');
  }

  function formSitus() {
    const f = S.form, klien = S.d.klien || [];
    return `<div class="sx-form">
      ${klien.length && !f.id ? `<label class="dua">Ambil dari layanan SEO klien<select onchange="sxPilihKlien(this.value)"><option value="">— pilih (opsional) —</option>${klien.map((k, i) => `<option value="${i}">${esc(k.nama || k.wa)} · ${esc(k.layanan)}</option>`).join('')}</select></label>` : ''}
      <label>No. WhatsApp klien<input id="sx-wa" value="${esc(f.wa || '')}" placeholder="0811…"></label>
      <label>Nama usaha (di laporan)<input id="sx-nama" value="${esc(f.nama || '')}"></label>
      <label>Domain<input id="sx-domain" value="${esc(f.domain || '')}" placeholder="contoh.com"></label>
      <label>Properti Search Console<input id="sx-gsc" value="${esc(f.gsc_property || '')}" placeholder="sc-domain:contoh.com"></label>
      <label>ID properti GA4 (angka)<input id="sx-ga4" value="${esc(f.ga4_property || '')}" placeholder="412345678"></label>
      <label>SEO mulai<input id="sx-mulai" type="date" value="${esc(f.mulai || '')}"></label>
      <label>Bulan pembanding (baseline)<input id="sx-base" type="month" value="${esc((f.baseline_bulan || '').slice(0, 7))}"></label>
      ${f.id ? `<label>Status<select id="sx-aktif"><option value="true" ${f.aktif !== false ? 'selected' : ''}>Aktif</option><option value="false" ${f.aktif === false ? 'selected' : ''}>Berhenti</option></select></label>` : ''}
      <label class="full">Kata kunci dipantau (satu per baris, maks 50)<textarea id="sx-kk" rows="4" placeholder="paket umroh surabaya">${esc((f.kata_kunci || []).join('\n'))}</textarea></label>
      <label class="dua">Domain klik keluar = chat WA (regex)<input id="sx-pola" value="${esc(f.wa_pola || 'wa.me|api.whatsapp.com|whatsapp.com')}"></label>
      <label class="dua">Halaman penting dicek kecepatan & indeks (URL lengkap, satu per baris, maks 5 — kosong = beranda)<textarea id="sx-hal" rows="3" placeholder="https://contoh.com/&#10;https://contoh.com/paket">${esc((f.halaman_penting || []).join('\n'))}</textarea></label>
      <label>Kota target (posisi lokal, tahap 2)<input id="sx-kota" value="${esc(f.kota || '')}" placeholder="Surabaya"></label>
      <label>Domain pesaing (tahap 2, satu per baris)<textarea id="sx-pes" rows="3" placeholder="pesaing.com">${esc((f.pesaing || []).join('\n'))}</textarea></label>
      <div class="full"><button class="sx-btn pri" onclick="sxSimpanSitus()" ${S.sibuk ? 'disabled' : ''}>Simpan situs</button><button class="sx-btn" onclick="sxForm(false)">Batal</button>
        <span class="sx-sub" style="margin-left:6px">Baseline = bulan sebelum SEO dimulai; semua angka laporan dibandingkan ke bulan ini.</span></div>
    </div>`;
  }

  // ── detail situs ──
  function ringkas(det, bulan) {
    const s = det.situs, bl = det.bulanan || [], kk = det.kata_kunci || [];
    const cari = (b) => { const r = bl.find((x) => String(x.bulan).slice(0, 10) === b); return r || null; };
    const lalu = (() => { const d = new Date(bulan + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 10); })();
    const base = s.baseline_bulan ? String(s.baseline_bulan).slice(0, 10) : null;
    const dariBulan = (() => { const d = new Date(bulan + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 5); return d.toISOString().slice(0, 10); })();
    const tren = bl.filter((r) => r.bulan >= dariBulan && r.bulan <= bulan).sort((a, b) => a.bulan.localeCompare(b.bulan))
      .map((r) => ({ bulan: r.bulan, klik: r.klik, tayangan: r.tayangan, wa_klik: r.wa_klik, telp_klik: r.telp_klik, form_kirim: r.form_kirim, lead: lead(r), maps: (r.maps_telepon || 0) + (r.maps_rute || 0) }));
    const kkIni = kk.filter((k) => String(k.bulan).slice(0, 10) === bulan).map((k) => {
      const a = base && kk.find((x) => String(x.bulan).slice(0, 10) === base && x.kata_kunci === k.kata_kunci);
      return { kata_kunci: k.kata_kunci, posisi: k.posisi, klik: k.klik, posisi_awal: a ? a.posisi : null };
    }).sort((a, b) => (a.posisi ?? 999) - (b.posisi ?? 999));
    const halaman = (det.halaman || []).filter((h) => String(h.bulan).slice(0, 10) === bulan).sort((a, b) => (b.klik || 0) - (a.klik || 0)).slice(0, 5);
    return { bulan, ini: cari(bulan), lalu: cari(lalu), baseline: base ? cari(base) : null, tren, kata_kunci: kkIni, kata_kunci_dipantau: (s.kata_kunci || []).length, halaman, teknis: det.teknis || [] };
  }
  const lap = () => (S.det.laporan || []).find((l) => String(l.bulan).slice(0, 10) === S.bulan) || null;
  const baris = (v) => String(v || '').split('\n').map((x) => x.trim()).filter(Boolean);

  function renderDetail(root) {
    const det = S.det, s = det.situs, bl = det.bulanan || [], L = lap() || {};
    const kkTerakhir = (() => { const b = (det.kata_kunci || [])[0]; return b ? String(b.bulan).slice(0, 10) : null; })();
    const kkData = kkTerakhir ? ringkas(det, kkTerakhir).kata_kunci : [];
    const isi = (arr, f) => (arr || []).map(f).join('\n');
    const terakhir = bl.slice().sort((a, b) => String(b.bulan).localeCompare(String(a.bulan)))[0] || null;
    root.innerHTML = `
      ${pesan()}
      <div data-sec="ringkasan">
        <div class="sx-kpis">
          <div class="sx-kpi"><b>${esc(s.nama || s.domain)}</b>${esc(s.domain)}</div>
          ${terakhir ? `<div class="sx-kpi"><b>${num(terakhir.klik)}</b>Klik ${blnTeks(terakhir.bulan)}</div>${terakhir.posisi != null ? `<div class="sx-kpi"><b>${terakhir.posisi}</b>Posisi rata-rata</div>` : ''}<div class="sx-kpi"><b>${num(terakhir.wa_klik)}</b>Chat WA</div>${lead(terakhir) != null && (terakhir.telp_klik != null || terakhir.form_kirim != null) ? `<div class="sx-kpi"><b>${num(lead(terakhir))}</b>Lead (WA + telepon + formulir)</div>` : ''}` : ''}
        </div>
        ${terakhir ? '' : '<div class="sx-sub">Belum ada data bulanan untuk situs ini.</div>'}
        <div class="sx-sub">Sinkron terakhir: ${waktu(s.sinkron_at)}${s.sinkron_info ? ' — ' + esc(s.sinkron_info) : ''}. SEO mulai ${esc(s.mulai || '—')} · pembanding ${blnTeks(s.baseline_bulan) || '—'} · ${(s.kata_kunci || []).length} kata kunci dipantau.</div>
        <div id="rk-list-seo-klien"></div>
      </div>
      <div data-sec="situs">
      <div class="sx-head"><button class="sx-btn" onclick="sxKembali()">← Semua situs</button><h2>${esc(s.nama || s.domain)} <span style="font-size:13px;color:var(--sand-text2);font-weight:400">${esc(s.domain)} · +${esc(s.wa)}</span></h2>
        <button class="sx-btn" onclick="sxForm(true)">Ubah situs</button><button class="sx-btn pri" onclick="sxSinkron(${s.id})" ${S.sibuk ? 'disabled' : ''}>Sinkron Google sekarang</button></div>
      ${S.form ? formSitus() : ''}
      </div>

      <div data-sec="bulanan" class="sx-sec"><h3>Data bulanan</h3>
        <div class="sx-sub">Klik, tayangan, posisi, % HP: Search Console. Chat WA, telepon web, formulir, sesi organik: GA4 (telepon & formulir butuh event GA4 — kosong = belum dipasang). Telepon Maps, rute, ulasan: isi dari Google Business Profile › Performa, tiap awal bulan.</div>
        ${S.gbp ? formGbp() : ''}
        <table class="sx-tbl"><thead><tr><th>Bulan</th><th class="r">Klik</th><th class="r">Tayangan</th><th class="r">Posisi</th><th class="r">% HP</th><th class="r">Chat WA</th><th class="r">Telp web</th><th class="r">Form</th><th class="r">Sesi organik</th><th class="r">Telp Maps</th><th class="r">Rute</th><th class="r">Ulasan</th><th></th></tr></thead><tbody>
        ${bl.length ? bl.map((r) => `<tr><td>${blnTeks(r.bulan)}${String(r.bulan).slice(0, 10) === String(s.baseline_bulan || '').slice(0, 10) ? ' <span class="sx-chip">baseline</span>' : ''}</td><td class="r">${num(r.klik)}</td><td class="r">${num(r.tayangan)}</td><td class="r">${r.posisi ?? '—'}</td><td class="r">${r.klik_hp != null && r.klik ? Math.round(r.klik_hp / r.klik * 100) + '%' : '—'}</td><td class="r">${num(r.wa_klik)}</td><td class="r">${num(r.telp_klik)}</td><td class="r">${num(r.form_kirim)}</td><td class="r">${num(r.sesi_organik)}</td><td class="r">${num(r.maps_telepon)}</td><td class="r">${num(r.maps_rute)}</td><td class="r">${num(r.ulasan_jumlah)}${r.ulasan_rating ? ' ★' + r.ulasan_rating : ''}</td>
          <td><button class="sx-btn" onclick="sxGbp('${String(r.bulan).slice(0, 10)}')">Isi Maps</button></td></tr>`).join('') : '<tr><td colspan="13" style="color:var(--sand-text2)">Belum ada data. Isi properti GSC/GA4 lalu klik Sinkron, atau isi data Maps.</td></tr>'}
        </tbody></table>
        <button class="sx-btn" style="margin-top:8px" onclick="sxGbp('${bulanLalu()}')">+ Isi data Maps bulan lain</button>
      </div>

      ${kkData.length ? `<div class="sx-sec" data-sec="bulanan"><h3>Posisi kata kunci · ${blnTeks(kkTerakhir)}</h3><div class="sx-sub">Posisi 1–10 = halaman pertama. Angka dalam kurung = posisi di bulan pembanding.</div>
        <div class="sx-kk">${kkData.map((k) => `<div><span>${esc(k.kata_kunci)}</span><span>${k.posisi_awal != null ? `<span style="color:var(--sand-text2)">(${Math.round(k.posisi_awal)})</span> ` : ''}<span class="${k.posisi <= 10 ? 'sx-p1' : ''}">${Math.round(k.posisi)}</span></span></div>`).join('')}</div></div>` : ''}

      ${halSec(det)}
      ${teknisSec(det)}

      <div data-sec="laporan" class="sx-sec"><h3>Laporan bulanan</h3>
        <div class="sx-sub">Angka diambil otomatis dari data bulanan. Tulis narasinya, lihat pratinjau PDF, lalu terbitkan. Setelah terbit, klien melihatnya di portal (menu Laporan SEO) dan bisa mengunduh PDF.</div>
        <div class="sx-form">
          <label>Bulan laporan<input type="month" value="${S.bulan.slice(0, 7)}" onchange="sxBulan(this.value)"></label>
          <div class="dua" style="font-size:12.5px">${L.id ? `Status: <span class="sx-chip ${L.status === 'terbit' ? 'ok' : 'draf'}">${L.status}</span>${L.terbit_at ? ' sejak ' + waktu(L.terbit_at) : ''}` : '<span style="color:var(--sand-text2)">Belum ada laporan untuk bulan ini.</span>'}</div>
          <label class="full">Ringkasan (2–3 kalimat, hasil terpenting dulu)<textarea id="sx-ring" rows="3">${esc(L.ringkasan || '')}</textarea></label>
          <label class="full">Yang mendorong hasil bulan ini (satu per baris, maks 3)<textarea id="sx-sor" rows="3">${esc(isi(L.sorotan, (x) => x))}</textarea></label>
          <label class="dua">Pekerjaan selesai (format "Kategori: isi", satu per baris)<textarea id="sx-pek" rows="5" placeholder="Artikel: Biaya Umroh 2027 · Syarat Umroh 2027">${esc(isi(L.pekerjaan, (p) => (p.kategori ? p.kategori + ': ' : '') + p.isi))}</textarea></label>
          <label class="dua">Rencana bulan depan (format "Judul: isi")<textarea id="sx-ren" rows="5" placeholder="Halaman Sidoarjo: menangkap pencarian travel umroh sidoarjo">${esc(isi(L.rencana, (p) => (p.judul || '') + (p.isi ? ': ' + p.isi : '')))}</textarea></label>
          <label class="dua">Target kerja (format "Label | selesai | target")<textarea id="sx-tgt" rows="4" placeholder="Artikel terbit | 4 | 4">${esc(isi(L.target, (t) => `${t.label} | ${t.selesai} | ${t.target}`))}</textarea></label>
          <label class="dua">Catatan (satu per baris)<textarea id="sx-cat" rows="4">${esc(isi(L.catatan, (x) => x))}</textarea></label>
          <label class="dua">Perlu keputusan klien (opsional)<textarea id="sx-kep" rows="2">${esc(L.keputusan || '')}</textarea></label>
          <label class="dua">Sesi pembahasan (opsional)<input id="sx-sesi" value="${esc(L.sesi || '')}" placeholder="Rabu, 9 Des 2026 · 10.00 WIB · Google Meet"></label>
          <div class="full">
            <button class="sx-btn pri" onclick="sxSimpanLaporan()" ${S.sibuk ? 'disabled' : ''}>Simpan draf</button>
            <button class="sx-btn" onclick="sxPratinjau()">Pratinjau PDF</button>
            ${!L.id || L.status === 'draf' ? `<button class="sx-btn" onclick="sxDrafAi()" ${S.sibuk ? 'disabled' : ''} title="Claude menulis ringkasan, sorotan, rencana dari data bulan ini. Pekerjaan, target, keputusan, sesi tidak diubah.">Draf dengan Claude</button>` : ''}
            ${L.id && L.status === 'draf' ? `<label style="display:inline-flex;gap:5px;align-items:center;margin:0 8px;font-size:12px;color:var(--sand-text)"><input type="checkbox" id="sx-kirim" style="width:auto;margin:0"> kabari klien via WA</label><button class="sx-btn mer" onclick="sxTerbit(${L.id})" ${S.sibuk ? 'disabled' : ''}>Terbitkan ke portal klien</button>` : ''}
            ${L.id && L.status === 'terbit' ? `<button class="sx-btn" onclick="sxTarik(${L.id})" ${S.sibuk ? 'disabled' : ''}>Tarik dari portal</button>` : ''}
          </div>
        </div>
        ${(det.laporan || []).length ? `<table class="sx-tbl" style="margin-top:6px"><thead><tr><th>Bulan</th><th>Status</th><th>Terbit</th><th></th></tr></thead><tbody>${det.laporan.map((l) => `<tr><td>${blnTeks(l.bulan)}</td><td><span class="sx-chip ${l.status === 'terbit' ? 'ok' : 'draf'}">${l.status}</span></td><td>${l.terbit_at ? waktu(l.terbit_at) : '—'}</td><td><button class="sx-btn" onclick="sxBulan('${String(l.bulan).slice(0, 7)}')">Buka</button></td></tr>`).join('')}</tbody></table>` : ''}
      </div>`;
    if (window.ccTerapkanTab) window.ccTerapkanTab('seo-klien');
  }

  function halSec(det) {
    const h = det.halaman || [];
    if (!h.length) return '';
    const b = String(h[0].bulan).slice(0, 10), top = h.filter((x) => String(x.bulan).slice(0, 10) === b).slice(0, 10);
    return `<div data-sec="kesehatan" class="sx-sec"><h3>Halaman teratas · ${blnTeks(b)}</h3><div class="sx-sub">Halaman yang paling banyak diklik dari Google (Search Console).</div>
      <table class="sx-tbl"><thead><tr><th>Halaman</th><th class="r">Klik</th><th class="r">Tayangan</th><th class="r">Posisi</th></tr></thead><tbody>
      ${top.map((x) => `<tr><td><a href="${esc(x.url)}" target="_blank" rel="noopener" style="color:var(--sand-text)">${esc(jalur(x.url))}</a></td><td class="r">${num(x.klik)}</td><td class="r">${num(x.tayangan)}</td><td class="r">${x.posisi ?? '—'}</td></tr>`).join('')}
      </tbody></table></div>`;
  }
  function teknisSec(det) {
    const t = det.teknis || [], s = det.situs;
    return `<div data-sec="kesehatan" class="sx-sec"><div class="sx-head" style="margin-bottom:4px"><h3 style="flex:1">Kesehatan website</h3><button class="sx-btn" onclick="sxTeknis(${s.id})" ${S.sibuk ? 'disabled' : ''}>Cek kesehatan sekarang</button></div>
      <div class="sx-sub">PageSpeed Insights (HP & desktop) + status indeks Google untuk halaman penting. Dicek otomatis bergilir tiap pagi, tiap halaman maks seminggu sekali. Skor ≥90 baik, 50–89 perlu perbaikan, &lt;50 buruk. LCP baik ≤2,5 dtk · INP ≤200 ms · CLS ≤0,1.</div>
      ${t.length ? `<table class="sx-tbl"><thead><tr><th>Halaman</th><th>Perangkat</th><th class="r">Skor</th><th class="r">LCP</th><th class="r">INP</th><th class="r">CLS</th><th>Indeks Google</th><th>Dicek</th></tr></thead><tbody>
      ${t.map((x) => `<tr><td>${esc(jalur(x.url))}</td><td>${x.perangkat === 'hp' ? 'HP' : 'Desktop'}</td><td class="r">${x.skor != null ? `<span class="sx-chip ${skorKelas(x.skor)}">${x.skor}</span>` : '—'}</td>
        <td class="r">${ms(x.lcp_ms)}</td><td class="r">${x.inp_ms != null ? x.inp_ms + ' ms' : '—'}</td><td class="r">${x.cls ?? '—'}</td>
        <td>${esc(x.indeks_status || (x.perangkat === 'hp' ? '—' : ''))}${x.galat ? `<br><span class="sx-chip no" title="${esc(x.galat)}">galat</span>` : ''}</td>
        <td>${esc(String(x.tanggal || '').slice(0, 10))}${x.sumber === 'lab' ? ' <span class="sx-chip" title="Belum ada data pengguna Chrome untuk halaman ini — angka dari uji lab">lab</span>' : ''}</td></tr>`).join('')}
      </tbody></table>` : '<div class="sx-sub">Belum dicek. Isi halaman penting di "Ubah situs" (atau biarkan kosong untuk beranda), lalu klik Cek kesehatan sekarang.</div>'}
    </div>`;
  }

  function formGbp() {
    const b = S.gbp, r = (S.det.bulanan || []).find((x) => String(x.bulan).slice(0, 10) === b) || {};
    return `<div class="sx-form">
      <label>Bulan<input id="gb-bulan" type="month" value="${b.slice(0, 7)}"></label>
      <label>Panggilan telepon<input id="gb-telp" type="number" min="0" value="${r.maps_telepon ?? ''}"></label>
      <label>Permintaan rute<input id="gb-rute" type="number" min="0" value="${r.maps_rute ?? ''}"></label>
      <label>Tayangan profil<input id="gb-tay" type="number" min="0" value="${r.maps_tayangan ?? ''}"></label>
      <label>Jumlah ulasan (total)<input id="gb-ul" type="number" min="0" value="${r.ulasan_jumlah ?? ''}"></label>
      <label>Rating<input id="gb-rat" type="number" min="1" max="5" step="0.1" value="${r.ulasan_rating ?? ''}"></label>
      <div class="full"><button class="sx-btn pri" onclick="sxSimpanGbp()">Simpan data Maps</button><button class="sx-btn" onclick="sxGbp(null)">Batal</button></div>
    </div>`;
  }

  function pesan() {
    return (S.err ? `<div class="sx-err">${esc(S.err)}</div>` : '') + (S.info ? `<div class="sx-ok">${esc(S.info)}</div>` : '');
  }
  function render() {
    css();
    const root = $('page-seo-klien'); if (!root) return;
    if (!S.d && !S.det) {
      root.innerHTML = `<div data-sec="ringkasan">${S.err ? `<div class="sx-err">${esc(S.err)}</div>` : '<div class="sx-sub">Memuat…</div>'}</div><div data-sec="situs"></div><div data-sec="bulanan"></div><div data-sec="laporan"></div>`;
      if (window.ccTerapkanTab) window.ccTerapkanTab('seo-klien');
      return;
    }
    if (S.id && S.det) renderDetail(root); else renderDaftar(root);
  }
  async function muat() {
    try {
      if (S.id) S.det = await api('GET', null, '?id=' + S.id);
      else S.d = await api('GET');
    } catch (e) { S.err = e.message; }
    render();
  }
  async function jalankan(body, sukses) {
    S.sibuk = true; S.err = null; S.info = null; render();
    try { const r = await api('POST', body); S.info = typeof sukses === 'function' ? sukses(r) : sukses; return r; }
    catch (e) { S.err = e.message; return null; }
    finally { S.sibuk = false; await muat(); }
  }

  // ── aksi (global untuk onclick) ──
  window.seoInit = function () { S.err = null; S.info = null; render(); muat(); };
  window.sxBuka = function (id) { S.id = id; S.det = null; S.form = null; S.gbp = null; S.err = null; S.info = null; S.bulan = bulanLalu(); render(); muat(); };
  window.sxKembali = function () { S.id = null; S.det = null; S.form = null; S.err = null; S.info = null; render(); muat(); };
  window.sxForm = function (edit) {
    if (edit === false) { S.form = null; return render(); }
    S.form = edit && S.det ? { ...S.det.situs } : {}; render();
  };
  window.sxPilihKlien = function (i) {
    const k = (S.d.klien || [])[+i]; if (!k) return;
    S.form = { ...S.form, wa: k.wa, nama: k.nama, layanan_id: k.layanan_id }; render();
  };
  window.sxSimpanSitus = async function () {
    const f = S.form || {}, v = (id) => ($(id) ? $(id).value.trim() : '');
    const base = v('sx-base');
    const body = { op: 'situs_simpan', id: f.id || null, layanan_id: f.layanan_id || null, wa: v('sx-wa'), nama: v('sx-nama'), domain: v('sx-domain'),
      gsc_property: v('sx-gsc'), ga4_property: v('sx-ga4'), mulai: v('sx-mulai'), baseline_bulan: base ? base + '-01' : '',
      kata_kunci: baris(v('sx-kk')), wa_pola: v('sx-pola'), halaman_penting: baris(v('sx-hal')), kota: v('sx-kota'), pesaing: baris(v('sx-pes')), aktif: $('sx-aktif') ? $('sx-aktif').value === 'true' : undefined };
    const r = await jalankan(body, 'Situs disimpan.');
    if (r) { S.form = null; if (!S.id && r.id) { S.id = r.id; S.bulan = bulanLalu(); await muat(); } }
  };
  window.sxSinkron = function (id) {
    jalankan({ op: 'sinkron', id }, (r) => {
      const h = (r.hasil || [])[0];
      if (!r.ok && !h) throw new Error(r.info || 'Sinkron gagal');
      return h ? (h.ok ? `Sinkron selesai: ${h.info}` : `Sinkron sebagian gagal: ${h.info}`) : r.info;
    });
  };
  window.sxGbp = function (b) { S.gbp = b; render(); };
  window.sxSimpanGbp = async function () {
    const v = (id) => $(id).value.trim();
    const r = await jalankan({ op: 'gbp_simpan', situs_id: S.id, bulan: v('gb-bulan') + '-01', maps_telepon: v('gb-telp'), maps_rute: v('gb-rute'),
      maps_tayangan: v('gb-tay'), ulasan_jumlah: v('gb-ul'), ulasan_rating: v('gb-rat') }, 'Data Maps disimpan.');
    if (r) S.gbp = null, render();
  };
  window.sxBulan = function (ym) { if (!ym) return; S.bulan = ym.slice(0, 7) + '-01'; render(); };
  function isiLaporan() {
    const v = (id) => $(id).value;
    const bagi = (t) => { const i = t.indexOf(':'); return i > 0 && i < 40 ? [t.slice(0, i).trim(), t.slice(i + 1).trim()] : ['', t]; };
    return {
      situs_id: S.id, bulan: S.bulan, ringkasan: v('sx-ring').trim(), sorotan: baris(v('sx-sor')).slice(0, 3),
      pekerjaan: baris(v('sx-pek')).map((t) => { const [k, i] = bagi(t); return { kategori: k, isi: i }; }),
      rencana: baris(v('sx-ren')).map((t) => { const [j, i] = bagi(t); return j ? { judul: j, isi: i } : { judul: i, isi: '' }; }),
      target: baris(v('sx-tgt')).map((t) => { const p = t.split('|').map((x) => x.trim()); return { label: p[0], selesai: Number(p[1]) || 0, target: Number(p[2]) || 0 }; }).filter((t) => t.label),
      catatan: baris(v('sx-cat')), keputusan: v('sx-kep').trim(), sesi: v('sx-sesi').trim(),
    };
  }
  window.sxSimpanLaporan = function () { return jalankan({ op: 'laporan_simpan', ...isiLaporan() }, 'Draf laporan disimpan.'); };
  window.sxPratinjau = function () {
    if (!window.NadiLaporanSeo) { S.err = 'Template laporan belum termuat. Muat ulang halaman.'; return render(); }
    const s = S.det.situs, l = isiLaporan();
    window.NadiLaporanSeo.buka({ situs: { nama: s.nama || s.domain, domain: s.domain, mulai: s.mulai, baseline_bulan: s.baseline_bulan }, laporan: l, data: ringkas(S.det, S.bulan) }, { pratinjau: true });
  };
  window.sxTerbit = async function (id) {
    const kirim = !!($('sx-kirim') && $('sx-kirim').checked);   // baca sebelum simpan (simpan menggambar ulang form)
    if (!(await window.sxSimpanLaporan())) return;
    jalankan({ op: 'laporan_terbit', id, kirim_wa: kirim }, (r) => 'Laporan terbit di portal klien.' + (kirim ? (r.wa_terkirim ? ' WA pemberitahuan terkirim.' : ' WA gagal: ' + (r.wa_error || '')) : ''));
  };
  window.sxTeknis = function (id) {
    jalankan({ op: 'teknis', id }, (r) => {
      const h = r.hasil || [];
      if (!h.length) return 'Semua halaman sudah dicek dalam 7 hari terakhir.';
      const gagal = h.filter((x) => x.galat).length;
      return `Dicek ${h.length} halaman×perangkat` + (gagal ? ` — ${gagal} bermasalah (lihat tanda galat)` : '.');
    });
  };
  window.sxDrafAi = async function () {
    const L = lap();
    if (L && L.ringkasan && !confirm('Ringkasan, sorotan, dan rencana yang sudah ada akan diganti draf Claude. Lanjutkan?')) return;
    if (!(await window.sxSimpanLaporan())) return;                          // simpan isian manual (pekerjaan, target) dulu agar dipakai Claude
    jalankan({ op: 'draf_ai', situs_id: S.id, bulan: S.bulan }, 'Draf dari Claude siap. Periksa angka & kalimatnya sebelum menerbitkan.');
  };
  window.sxTarik = function (id) { jalankan({ op: 'laporan_tarik', id }, 'Laporan ditarik dari portal (kembali menjadi draf).'); };
})();
