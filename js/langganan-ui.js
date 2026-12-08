/* Tab "Langganan & kuota" (menu Overview NGI, halaman `langganan`).
 * Semua alat/layanan pihak ketiga yang dipakai NGI/NADI: paket, biaya, kuota sisa, kedaluwarsa, peringatan.
 * Fonnte dicek otomatis lewat API (/device) tiap 30 menit saat halaman dibuka; lainnya diisi manual.
 * Data: GET /api/office/langganan[?cek=1] (RPC hub_langganan) · Simpan: POST /api/office/langganan (RPC hub_langganan_simpan) */
(function () {
  const S = { d: null, edit: null, err: '' };
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => Number(n).toLocaleString('id-ID');
  const rp = (n) => 'Rp' + Math.round(Number(n)).toLocaleString('id-ID');
  const tgl = (d) => (d ? new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }) : '');
  const lalu = (d) => { if (!d) return 'belum pernah'; const m = Math.round((Date.now() - new Date(d)) / 60000); return m < 1 ? 'baru saja' : m < 60 ? m + ' menit lalu' : m < 1440 ? Math.round(m / 60) + ' jam lalu' : tgl(d); };
  const KAT = { whatsapp: 'WhatsApp', ai: 'AI', hosting: 'Hosting', database: 'Database', domain: 'Domain', pembayaran: 'Pembayaran', otomasi: 'Otomasi', konten: 'Konten', lain: 'Lainnya' };
  const PER = { kedaluwarsa: ['#b42318', '#fde4e4', 'Kedaluwarsa'], segera_habis: ['#a14d00', '#fff1e0', 'Segera habis'], kuota_menipis: ['#a14d00', '#fff1e0', 'Kuota menipis'], terputus: ['#b42318', '#fde4e4', 'Terputus'] };

  async function api(method, body, q) {
    const r = await fetch('/api/office/langganan' + (q || ''), { method, credentials: 'same-origin', cache: 'no-store', headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
    return j;
  }
  function css() {
    if ($('lg-css')) return;
    const st = document.createElement('style'); st.id = 'lg-css';
    st.textContent = `
    .lg-top{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px}
    .lg-kpi{background:var(--sand-card);border:1px solid var(--sand-border);border-radius:12px;padding:12px 14px;font-size:12px;color:var(--sand-text2)}
    .lg-kpi b{display:block;font-family:'Space Grotesk',inherit;font-size:20px;color:var(--sand-text);margin-bottom:2px}
    .lg-warn{background:#fff1e0;border:1px solid #f3d3a8;color:#7a3d00;border-radius:12px;padding:12px 14px;margin-bottom:16px;font-size:13px}
    .lg-warn b{display:block;margin-bottom:4px}
    .lg-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
    .lg-card{background:var(--sand-card);border:1px solid var(--sand-border);border-radius:12px;padding:14px;position:relative}
    .lg-card.w{border-color:#f3c088}
    .lg-card h4{margin:0 0 2px;font-size:14px;color:var(--sand-text);padding-right:90px}
    .lg-meta{font-size:11.5px;color:var(--sand-text2)}
    .lg-tag{position:absolute;top:12px;right:12px;font-size:10px;font-weight:700;border-radius:10px;padding:2px 8px;background:#f3ede4;color:var(--sand-text2)}
    .lg-row{display:flex;justify-content:space-between;gap:8px;font-size:12.5px;margin-top:8px;color:var(--sand-text)}
    .lg-row span:first-child{color:var(--sand-text2)}
    .lg-bar{height:6px;background:#efe7db;border-radius:3px;margin-top:6px;overflow:hidden}
    .lg-bar i{display:block;height:100%;background:#25a95b;border-radius:3px}
    .lg-bar i.w{background:#e08a1e}.lg-bar i.r{background:#d64545}
    .lg-act{margin-top:10px;display:flex;gap:6px;flex-wrap:wrap}
    .lg-btn{border:1px solid var(--sand-border);background:#fff;border-radius:8px;padding:4px 10px;font:inherit;font-size:11.5px;cursor:pointer;color:var(--sand-text);text-decoration:none}
    .lg-btn.pri{background:var(--ink);border-color:var(--ink);color:#fff}
    .lg-form{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px;background:#faf7f2;border-radius:8px;padding:10px}
    .lg-form label{font-size:11px;color:var(--sand-text2)}
    .lg-form input,.lg-form select{width:100%;box-sizing:border-box;border:1px solid var(--sand-border);border-radius:6px;padding:5px 7px;font:inherit;font-size:12px;margin-top:2px;background:#fff}
    .lg-form .f{grid-column:1/-1}
    .lg-err{background:#fde4e4;color:#b42318;border-radius:8px;padding:8px 12px;font-size:12px;margin-bottom:10px}
    @media (max-width:900px){.lg-top{grid-template-columns:repeat(2,1fr)}}`;
    document.head.appendChild(st);
  }

  function kartu(x) {
    const p = PER[x.peringatan];
    const pct = x.kuota_sisa != null && x.kuota_total ? Math.max(0, Math.min(100, (x.kuota_sisa / x.kuota_total) * 100)) : null;
    const kls = x.peringatan === 'kuota_menipis' ? 'w' : pct != null && pct < 10 ? 'r' : '';
    const exp = x.kadaluarsa ? `${tgl(x.kadaluarsa)} <b style="color:${x.hari_lagi <= 14 ? '#a14d00' : 'inherit'}">(${x.hari_lagi < 0 ? 'lewat ' + -x.hari_lagi + ' hari' : x.hari_lagi + ' hari lagi'})</b>` : '<span style="color:var(--sand-text2)">belum diisi</span>';
    const editing = S.edit === x.id;
    return `<div class="lg-card ${p ? 'w' : ''}">
      <span class="lg-tag" ${p ? `style="background:${p[1]};color:${p[0]}"` : ''}>${p ? p[2] : (x.sumber === 'otomatis' ? 'Otomatis' : KAT[x.kategori] || x.kategori)}</span>
      <h4>${esc(x.nama)}</h4>
      <div class="lg-meta">${esc([x.vendor, x.dipakai_untuk].filter(Boolean).join(' · '))}</div>
      <div class="lg-row"><span>Paket</span><span>${esc(x.paket || '—')}${x.biaya ? ' · ' + rp(x.biaya) + (x.siklus === 'bulanan' ? '/bln' : x.siklus === 'tahunan' ? '/thn' : '') : ''}</span></div>
      <div class="lg-row"><span>Kuota sisa</span><span>${x.kuota_sisa != null ? `<b>${num(x.kuota_sisa)}</b> ${esc(x.satuan || '')}${x.kuota_total ? ' dari ' + num(x.kuota_total) : ''}` : '—'}</span></div>
      ${pct != null ? `<div class="lg-bar"><i class="${kls}" style="width:${pct}%"></i></div>` : ''}
      <div class="lg-row"><span>Kedaluwarsa</span><span>${exp}</span></div>
      ${x.status_teks ? `<div class="lg-row"><span>Status</span><span>${esc(x.status_teks)}</span></div>` : ''}
      ${x.catatan ? `<div class="lg-meta" style="margin-top:8px">${esc(x.catatan)}</div>` : ''}
      <div class="lg-meta" style="margin-top:6px">${x.sumber === 'otomatis' ? 'Dicek otomatis' : 'Diperbarui'} ${lalu(x.cek_terakhir)}</div>
      <div class="lg-act">
        ${x.sumber === 'otomatis' ? '<button class="lg-btn pri" onclick="lgCek()">Cek sekarang</button>' : ''}
        <button class="lg-btn" onclick="lgEdit(${editing ? 'null' : x.id})">${editing ? 'Tutup' : 'Ubah'}</button>
        ${x.url ? `<a class="lg-btn" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">Buka dashboard ↗</a>` : ''}
      </div>
      ${editing ? formHtml(x) : ''}
    </div>`;
  }
  function formHtml(x) {
    const v = (k) => esc(x[k] ?? '');
    const manual = x.sumber !== 'otomatis';
    const d = x.kadaluarsa ? new Date(x.kadaluarsa).toISOString().slice(0, 10) : '';
    return `<div class="lg-form" data-id="${x.id}">
      <div><label>Paket<input name="paket" value="${v('paket')}"></label></div>
      <div><label>Biaya (Rp)<input name="biaya" inputmode="numeric" value="${v('biaya')}"></label></div>
      <div><label>Siklus<select name="siklus">${['', 'bulanan', 'tahunan', 'sekali', 'pemakaian', 'gratis'].map((o) => `<option ${o === (x.siklus || '') ? 'selected' : ''} value="${o}">${o || '—'}</option>`).join('')}</select></label></div>
      <div><label>Satuan kuota<input name="satuan" value="${v('satuan')}" placeholder="pesan, kredit, USD"></label></div>
      ${manual ? `<div><label>Kuota sisa<input name="kuota_sisa" inputmode="decimal" value="${v('kuota_sisa')}"></label></div>` : ''}
      <div><label>Kuota total<input name="kuota_total" inputmode="decimal" value="${v('kuota_total')}"></label></div>
      <div><label>Peringatan bila sisa ≤<input name="ambang" inputmode="decimal" value="${v('ambang')}"></label></div>
      ${manual ? `<div><label>Kedaluwarsa / perpanjangan<input name="kadaluarsa" type="date" value="${d}"></label></div>` : ''}
      <div class="f"><label>Catatan<input name="catatan" value="${v('catatan')}"></label></div>
      <div class="f"><button class="lg-btn pri" onclick="lgSimpan(${x.id})">Simpan</button> ${manual ? '' : '<span class="lg-meta">Kuota & kedaluwarsa diisi otomatis dari API.</span>'}</div>
    </div>`;
  }
  function render() {
    const root = $('page-langganan'); if (!root) return;
    const d = S.d;
    if (!d) { root.innerHTML = '<div class="lg-meta">Memuat…</div>'; return; }
    const L = d.daftar || [];
    const warn = L.filter((x) => x.peringatan);
    const bulanan = L.reduce((a, x) => a + (x.siklus === 'bulanan' ? Number(x.biaya || 0) : x.siklus === 'tahunan' ? Number(x.biaya || 0) / 12 : 0), 0);
    const kosong = L.filter((x) => x.sumber === 'manual' && !x.kadaluarsa && !x.paket).length;
    root.innerHTML = `
      ${S.err ? `<div class="lg-err">${esc(S.err)}</div>` : ''}
      <div data-sec="ringkasan">
      <div class="lg-top">
        <div class="lg-kpi"><b>${L.length}</b>Alat & langganan dipantau</div>
        <div class="lg-kpi"><b style="color:${warn.length ? '#a14d00' : 'inherit'}">${warn.length}</b>Perlu perhatian</div>
        <div class="lg-kpi"><b>${rp(bulanan)}</b>Biaya tetap / bulan (yang terisi)</div>
        <div class="lg-kpi"><b>$${Number(d.biaya_ai_30_hari || 0).toFixed(2)}</b>Biaya AI karyawan 30 hari · hari ini $${Number(d.biaya_ai_hari_ini || 0).toFixed(2)}</div>
      </div>
      ${warn.length ? `<div class="lg-warn"><b>Perlu perhatian</b>${warn.map((x) => {
        const bag = [];
        if (x.peringatan && x.peringatan !== 'kuota_menipis') bag.push(PER[x.peringatan][2].toLowerCase() + (x.kadaluarsa && x.peringatan !== 'terputus' ? ` (${tgl(x.kadaluarsa)})` : ''));
        if (x.kuota_sisa != null && x.ambang != null && Number(x.kuota_sisa) <= Number(x.ambang)) bag.push(`kuota menipis: sisa ${num(x.kuota_sisa)} ${esc(x.satuan || '')}`);
        return `${esc(x.nama)} — ${bag.join(' · ')}`;
      }).join('<br>')}</div>` : ''}
      ${kosong ? `<div class="lg-meta" style="margin-bottom:10px">${kosong} langganan belum diisi paket/kedaluwarsanya — klik "Ubah" supaya peringatan bisa jalan. Saldo Anthropic, Vercel, Supabase, domain tidak bisa dibaca otomatis tanpa token admin; isi manual dari dashboard masing-masing.</div>` : ''}
      <div id="rk-list-langganan"></div>
      </div>
      <div data-sec="daftar">
      <div class="lg-grid">${L.map(kartu).join('')}</div>
      <div style="margin-top:14px"><button class="lg-btn" onclick="lgBaru()">+ Tambah langganan</button></div>
      </div>`;
    if (window.ccTerapkanTab) window.ccTerapkanTab('langganan');
  }
  async function muat(q) {
    try { S.d = await api('GET', null, q); S.err = ''; } catch (e) { S.err = 'Gagal memuat: ' + e.message; S.d = S.d || { daftar: [] }; }
    render();
  }
  window.lgInit = function () { css(); render(); muat(); };
  window.lgCek = function () { muat('?cek=1'); };
  window.lgEdit = function (id) { S.edit = id; render(); };
  window.lgSimpan = async function (id) {
    const f = document.querySelector(`.lg-form[data-id="${id}"]`); if (!f) return;
    const body = { id };
    f.querySelectorAll('input,select').forEach((el) => { body[el.name] = ['biaya', 'kuota_sisa', 'kuota_total', 'ambang'].includes(el.name) ? el.value.replace(/[^\d.]/g, '') : el.value; });
    try { await api('POST', body); S.edit = null; await muat(); } catch (e) { S.err = 'Gagal menyimpan: ' + e.message; render(); }
  };
  window.lgBaru = async function () {
    const nama = prompt('Nama alat / langganan (mis. Canva Pro, Google Workspace):'); if (!nama) return;
    try { const r = await api('POST', { nama, kategori: 'lain' }); await muat(); S.edit = r.id; render(); } catch (e) { S.err = e.message; render(); }
  };
})();
