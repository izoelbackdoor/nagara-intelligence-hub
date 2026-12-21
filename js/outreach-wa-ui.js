/* Halaman Outreach WA (`outreach-wa`, menu Sales NADI).
 * Jadwal 30 hari + riwayat Bot Nadin (NADI) dan Bot Nara (Nagara Umroh).
 * Data: GET /api/office/outreach-jadwal · Simpan: POST /api/office/outreach-jadwal-update
 * Halaman ini tidak mengirim WhatsApp. */
(function () {
  const S = {
    bot: '', tampilan: 'jadwal', status: '', kategori: '', hari_ke: '', tanggal: '', q: '',
    offset: 0, limit: 80, data: null, row: null, baru: false, busy: false, timer: null,
  };
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n = (x) => Number(x || 0).toLocaleString('id-ID');
  const BOT = {
    nadin: { nama: 'Nadin', unit: 'NADI', nomor: '0858-8777-9036' },
    nara: { nama: 'Nara', unit: 'Nagara Umroh', nomor: '0858-1711-1320' },
  };
  const STATUS = {
    terjadwal: 'Terjadwal', sudah_dihubungi: 'Sudah dihubungi', terkirim: 'Terkirim',
    dibalas: 'Dibalas', dilewati: 'Dilewati', berhenti: 'Berhenti',
  };
  const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  async function api(path, opts = {}) {
    const r = await fetch(path, { credentials: 'same-origin', cache: 'no-store', ...opts, headers: { 'content-type': 'application/json', ...(opts.headers || {}) } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
    return j;
  }
  function tglPendek(iso) {
    if (!iso) return '—';
    const [y, m, d] = String(iso).slice(0, 10).split('-');
    return Number(d) + ' ' + (BULAN[Number(m) - 1] || m);
  }
  function tglPanjang(iso) {
    if (!iso) return '—';
    return new Date(String(iso).slice(0, 10) + 'T12:00:00+07:00').toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' });
  }
  function waktu(iso) {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
  }
  function tanggalDariHari(h) {
    const n = Number(h);
    if (!Number.isInteger(n) || n < 1 || n > 30) return '';
    return new Date(Date.UTC(2026, 11, 21 + n)).toISOString().slice(0, 10);
  }
  function waTampil(wa) {
    const d = String(wa || '');
    if (d.startsWith('62')) return '0' + d.slice(2);
    return d || '—';
  }
  function toast(msg, gagal) {
    let el = $('ow-toast');
    if (!el) { el = document.createElement('div'); el.id = 'ow-toast'; document.body.appendChild(el); }
    el.className = 'ow-toast' + (gagal ? ' gagal' : '');
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.style.display = 'none'; }, 2600);
  }

  function css() {
    if ($('ow-css')) return;
    const st = document.createElement('style'); st.id = 'ow-css';
    st.textContent = `
    .ow-banner{background:#fbf3e8;border:1px solid rgba(255,122,46,.35);border-radius:10px;padding:10px 14px;margin-bottom:12px;font-size:13px;color:var(--ink);display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap;align-items:center}
    .ow-banner a{color:var(--brand-orange);font-weight:600;text-decoration:none}
    .ow-bot{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
    .ow-bot button{border:1px solid var(--sand-border);background:#fff;border-radius:12px;padding:8px 12px;font:inherit;cursor:pointer;text-align:left;min-width:150px}
    .ow-bot button.active{background:var(--ink);color:#fff;border-color:var(--ink)}
    .ow-bot b{display:block;font-size:13.5px}.ow-bot span{font-size:11.5px;opacity:.8}
    .ow-kpis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin-bottom:12px}
    .ow-kpi{background:var(--sand-card);border:1px solid var(--sand-border);border-radius:12px;padding:12px 14px}
    .ow-kpi b{display:block;font:600 22px 'Space Grotesk',sans-serif;color:var(--sand-text)}
    .ow-kpi span{font-size:12px;color:var(--sand-text2)}
    .ow-strip{display:flex;gap:6px;overflow-x:auto;padding:4px 0 12px;margin-bottom:8px}
    .ow-day{flex:0 0 62px;border:1px solid var(--sand-border);background:#fff;border-radius:10px;padding:6px 4px;cursor:pointer;text-align:center;font:inherit}
    .ow-day.active{border-color:var(--ink);background:var(--ink);color:#fff}
    .ow-day i{display:block;height:28px;margin:4px 8px 2px;background:#efe8da;border-radius:4px;position:relative;overflow:hidden}
    .ow-day.active i{background:rgba(255,255,255,.18)}
    .ow-day i b{position:absolute;left:0;right:0;bottom:0;background:var(--brand-orange);display:block}
    .ow-day small{display:block;font-size:10px;color:var(--sand-text2);line-height:1.2}
    .ow-day.active small{color:rgba(255,255,255,.75)}
    .ow-day strong{display:block;font-size:12px}
    .ow-filters{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}
    .ow-filters input,.ow-filters select{border:1px solid var(--sand-border);border-radius:8px;padding:6px 9px;font:inherit;font-size:12.5px;background:#fff;color:var(--ink)}
    .ow-filters input{flex:1 1 200px}
    .ow-tag{display:inline-block;font-size:10.5px;font-weight:700;padding:1px 7px;border-radius:10px;background:#f3ede4;color:var(--sand-text2)}
    .ow-tag.terjadwal{background:rgba(59,130,246,.14);color:#1d5fc2}
    .ow-tag.dibalas,.ow-tag.sudah_dihubungi,.ow-tag.terkirim{background:rgba(46,158,91,.15);color:#1f7a45}
    .ow-tag.dilewati,.ow-tag.berhenti{background:rgba(212,63,46,.12);color:#b0362a}
    .ow-table tr{cursor:pointer}.ow-table tr:hover td{background:#fbf8f3}
    .ow-pager{display:flex;gap:8px;align-items:center;margin-top:10px;font-size:12.5px;color:var(--sand-text2)}
    .ow-drawer-bg{position:fixed;inset:0;background:rgba(36,30,26,.45);z-index:220;display:none}
    .ow-drawer{position:fixed;top:0;right:0;width:min(520px,100%);height:100%;background:#fff;color:var(--ink);z-index:221;display:none;flex-direction:column;box-shadow:-8px 0 30px rgba(0,0,0,.18)}
    .ow-drawer h3,.ow-drawer label,.ow-drawer input,.ow-drawer select,.ow-drawer textarea{color:var(--ink)}
    .ow-drawer .vo-btn{color:var(--ink);border-color:var(--sand-border);background:#fff}
    #page-outreach-wa .vo-btn{color:var(--ink);border-color:var(--sand-border);background:#fff}
    .ow-drawer.open,.ow-drawer-bg.open{display:flex}
    .ow-drawer-bg.open{display:block}
    .ow-dh{display:flex;justify-content:space-between;gap:8px;align-items:flex-start;padding:14px 16px;border-bottom:1px solid var(--sand-border)}
    .ow-dh h3{margin:0;font:600 16px 'Space Grotesk',sans-serif}
    .ow-db{flex:1;overflow:auto;padding:14px 16px}
    .ow-df{display:flex;gap:8px;flex-wrap:wrap;padding:12px 16px;border-top:1px solid var(--sand-border);background:#fbf8f3}
    .ow-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .ow-grid label,.ow-full,label.ow-full{display:block;font-size:11.5px;font-weight:600;color:#5c5348;margin-bottom:8px}
    .ow-grid input,.ow-grid select,.ow-full input,.ow-full textarea,.ow-full select{width:100%;box-sizing:border-box;border:1px solid var(--sand-border);border-radius:8px;padding:7px 9px;font:inherit;font-size:13px;margin-top:3px;background:#fff;color:var(--ink)}
    .ow-full textarea{min-height:72px;resize:vertical}
    .ow-chat{background:#efe7dc;border-radius:12px;padding:12px;margin:8px 0 14px}
    .ow-b{background:#d9fdd3;color:#14261a;border-radius:9px;border-top-right-radius:2px;padding:8px 10px;margin:0 0 8px 18%;white-space:pre-wrap;font-size:13px;line-height:1.42;box-shadow:0 1px 0 rgba(0,0,0,.07)}
    .ow-b small{display:block;font-size:10.5px;color:#5b6b5e;margin-bottom:3px;font-weight:700}
    .ow-copy{border:0;background:rgba(0,0,0,.07);border-radius:6px;padding:2px 8px;font:inherit;font-size:11px;cursor:pointer;float:right}
    .ow-toast{position:fixed;right:20px;bottom:20px;background:var(--ink);color:#fff;padding:10px 14px;border-radius:10px;font-size:13px;z-index:240;display:none}
    .ow-toast.gagal{background:#b0362a}
    .ow-muted{font-size:12.5px;color:var(--sand-text2)}
    @media (max-width:900px){.ow-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.ow-grid{grid-template-columns:1fr}.ow-bot button{min-width:0;flex:1 1 140px}}
    `;
    document.head.appendChild(st);
  }

  function kerangka() {
    const root = $('page-outreach-wa');
    if (!root || root.dataset.siap) return;
    root.dataset.siap = '1';
    root.innerHTML = `
      <div id="ow-error" class="aio-mock-banner" style="display:none"></div>
      <div class="ow-banner">
        <div><b>Hanya perencanaan.</b> Halaman ini meninjau jadwal, draf pesan, dan riwayat. Tidak ada WhatsApp yang dikirim dari sini.</div>
        <a href="#outreach-nadi" onclick="showPage('outreach-nadi');return false;">Outreach &amp; brief NADI ↗</a>
      </div>
      <div class="ow-bot" id="ow-bot">
        <button type="button" data-bot="" class="active" onclick="owSetBot('')"><b>Semua</b><span>Nadin + Nara</span></button>
        <button type="button" data-bot="nadin" onclick="owSetBot('nadin')"><b>Nadin · NADI</b><span>0858-8777-9036</span></button>
        <button type="button" data-bot="nara" onclick="owSetBot('nara')"><b>Nara · Umroh</b><span>0858-1711-1320</span></button>
      </div>
      <div class="ow-kpis" id="ow-kpis"></div>
      <div class="ow-strip" id="ow-strip" aria-label="Jadwal 30 hari"></div>
      <div class="ow-filters">
        <input id="ow-q" type="search" placeholder="Cari nama / nomor WA / kota…" oninput="owCari()">
        <select id="ow-f-status" onchange="owFilter()"><option value="">Semua status</option></select>
        <select id="ow-f-kat" onchange="owFilter()"><option value="">Semua kategori</option></select>
        <select id="ow-f-hari" onchange="owFilter()"><option value="">Semua hari</option></select>
        <button type="button" class="vo-btn" onclick="owResetFilter()">Reset filter</button>
        <button type="button" class="aio-btn" onclick="owBaru()">+ Tambah kontak</button>
        <button type="button" class="vo-btn" onclick="owLoad()">↻ Muat ulang</button>
      </div>
      <div data-sec="ringkasan" class="rk-panel">
        <div id="ow-ringkas"></div>
        <div id="rk-list-outreach-wa"></div>
      </div>
      <div data-sec="jadwal">
        <h3 class="aio-h">Jadwal 30 hari <span class="crm-sub">— 22 Des 2026 s.d. 20 Jan 2027, diurutkan tanggal lalu jam</span></h3>
        <div class="pf-table-wrap"><table class="pf-table ow-table"><thead><tr><th>Kontak</th><th>Bot</th><th>Kategori</th><th>Jadwal</th><th>Jam</th><th>Status</th></tr></thead><tbody id="ow-jadwal-body"><tr><td colspan="6">Memuat…</td></tr></tbody></table></div>
        <div class="ow-pager" id="ow-pager-jadwal"></div>
      </div>
      <div data-sec="riwayat">
        <h3 class="aio-h">Riwayat sudah dihubungi <span class="crm-sub">— sudah dihubungi, terkirim, dibalas, dilewati, berhenti</span></h3>
        <div class="pf-table-wrap"><table class="pf-table ow-table"><thead><tr><th>Kontak</th><th>Bot</th><th>Kategori</th><th>Status</th><th>Kontak terakhir</th><th>Catatan</th></tr></thead><tbody id="ow-riwayat-body"><tr><td colspan="6">Memuat…</td></tr></tbody></table></div>
        <div class="ow-pager" id="ow-pager-riwayat"></div>
      </div>
      <div class="ow-drawer-bg" id="ow-drawer-bg" onclick="owTutup()"></div>
      <aside class="ow-drawer" id="ow-drawer" role="dialog" aria-modal="true" aria-labelledby="ow-drawer-judul"></aside>
    `;
    $('ow-f-status').innerHTML = '<option value="">Semua status</option>' + Object.entries(STATUS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
    $('ow-f-hari').innerHTML = '<option value="">Semua hari</option>' + Array.from({ length: 30 }, (_, i) => `<option value="${i + 1}">Hari ${i + 1}</option>`).join('');
  }

  function qs() {
    const p = new URLSearchParams({ tampilan: S.tampilan, limit: S.limit, offset: S.offset });
    if (S.bot) p.set('bot', S.bot);
    if (S.status) p.set('status', S.status);
    if (S.kategori) p.set('kategori', S.kategori);
    if (S.hari_ke) p.set('hari_ke', S.hari_ke);
    if (S.tanggal) p.set('tanggal', S.tanggal);
    if (S.q) p.set('q', S.q);
    return p.toString();
  }

  function gambarKpi(d) {
    const k = d.kpi || {};
    $('ow-kpis').innerHTML = [
      [n(k.terjadwal), 'terjadwal 30 hari'],
      [n(k.sudah_dihubungi), 'sudah dihubungi'],
      [n(k.dibalas), 'dibalas'],
      [n(k.kuota_hari_ini), 'kuota hari ini'],
      [n(k.kuota_besok), 'kuota besok'],
    ].map(([a, b]) => `<div class="ow-kpi"><b>${a}</b><span>${b}</span></div>`).join('');
    const max = Math.max(1, ...(d.hari || []).map((h) => h.n));
    $('ow-strip').innerHTML = (d.hari || []).map((h) => {
      const aktif = String(S.hari_ke) === String(h.hari_ke) ? ' active' : '';
      const tinggi = Math.round((h.n / max) * 28);
      return `<button type="button" class="ow-day${aktif}" onclick="owPilihHari(${h.hari_ke})" title="${esc(tglPanjang(h.tanggal))} · ${h.n} kontak">
        <small>Hari ${h.hari_ke}</small><strong>${h.n}</strong>
        <i><b style="height:${tinggi}px"></b></i>
        <small>${esc(tglPendek(h.tanggal))}</small>
      </button>`;
    }).join('');
    const kat = $('ow-f-kat');
    const cur = S.kategori;
    kat.innerHTML = '<option value="">Semua kategori</option>' + (d.kategori || []).map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
    kat.value = cur;
  }

  function gambarRingkas(d) {
    const p = d.per_bot || {};
    const baris = (bot) => {
      const x = p[bot] || {};
      const info = BOT[bot];
      return `<tr><td><b>${esc(info.nama)}</b><div class="ow-muted">${esc(info.unit)} · ${esc(info.nomor)}</div></td>
        <td class="num">${n(x.terjadwal)}</td><td class="num">${n(x.sudah_dihubungi)}</td><td class="num">${n(x.dibalas)}</td>
        <td class="num">${n(x.dilewati)}</td><td class="num">${n(x.total)}</td></tr>`;
    };
    $('ow-ringkas').innerHTML = `
      <p class="ow-muted">Ramp-up 30 hari: Nadin 15 → 18 → 20 kontak/hari, Nara 8 → 10 → 12. Klik batang hari untuk menyaring jadwal.</p>
      <div class="pf-table-wrap"><table class="pf-table"><thead><tr><th>Bot</th><th>Terjadwal</th><th>Sudah dihubungi</th><th>Dibalas</th><th>Dilewati</th><th>Total</th></tr></thead>
      <tbody>${baris('nadin')}${baris('nara')}</tbody></table></div>`;
    const rows = (d.hari || []).filter((h) => h.n).slice(0, 5);
    const box = $('rk-list-outreach-wa');
    if (box) {
      box.innerHTML = rows.length
        ? `<div class="rk-recent"><h3>Hari terdekat</h3>${rows.map((h) => `<div class="rk-item">Hari ${h.hari_ke} · ${esc(tglPanjang(h.tanggal))} · ${h.n} kontak</div>`).join('')}</div>`
        : '';
    }
  }

  function barisJadwal(r) {
    return `<tr onclick="owBuka(${r.id})">
      <td><b>${esc(r.nama)}</b><div class="ow-muted">${esc(waTampil(r.nomor_wa))}${r.kota ? ' · ' + esc(r.kota) : ''}</div></td>
      <td>${esc((BOT[r.bot] || {}).nama || r.bot)}</td>
      <td>${esc(r.kategori || '—')}</td>
      <td>${r.hari_ke ? 'Hari ' + r.hari_ke + ' · ' : ''}${esc(tglPendek(r.tanggal_jadwal))}</td>
      <td>${esc(r.jam_rencana || '—')}</td>
      <td><span class="ow-tag ${esc(r.status)}">${esc(STATUS[r.status] || r.status)}</span></td>
    </tr>`;
  }
  function barisRiwayat(r) {
    return `<tr onclick="owBuka(${r.id})">
      <td><b>${esc(r.nama)}</b><div class="ow-muted">${esc(waTampil(r.nomor_wa))}${r.kota ? ' · ' + esc(r.kota) : ''}</div></td>
      <td>${esc((BOT[r.bot] || {}).nama || r.bot)}</td>
      <td>${esc(r.kategori || '—')}</td>
      <td><span class="ow-tag ${esc(r.status)}">${esc(STATUS[r.status] || r.status)}</span></td>
      <td>${esc(waktu(r.kontak_terakhir_at))}</td>
      <td>${esc((r.catatan || '—').slice(0, 80))}</td>
    </tr>`;
  }
  function pager(id) {
    const d = S.data || {};
    const adaLagi = (d.rows || []).length >= S.limit;
    $(id).innerHTML = `<button type="button" class="vo-btn" onclick="owPage(-1)" ${S.offset ? '' : 'disabled'}>‹ Sebelumnya</button>
      <span>${(d.rows || []).length ? (S.offset + 1) + '–' + (S.offset + d.rows.length) : '0'}</span>
      <button type="button" class="vo-btn" onclick="owPage(1)" ${adaLagi ? '' : 'disabled'}>Berikutnya ›</button>`;
  }

  function gambarDaftar() {
    const rows = (S.data && S.data.rows) || [];
    if (S.tampilan === 'riwayat') {
      $('ow-riwayat-body').innerHTML = rows.length ? rows.map(barisRiwayat).join('') : '<tr><td colspan="6">Tidak ada riwayat untuk filter ini.</td></tr>';
      pager('ow-pager-riwayat');
    } else {
      $('ow-jadwal-body').innerHTML = rows.length ? rows.map(barisJadwal).join('') : '<tr><td colspan="6">Tidak ada jadwal untuk filter ini.</td></tr>';
      pager('ow-pager-jadwal');
    }
  }

  async function muat() {
    const err = $('ow-error');
    try {
      S.data = await api('/api/office/outreach-jadwal?' + qs());
      err.style.display = 'none';
    } catch (e) {
      err.textContent = 'Belum bisa membaca jadwal outreach — ' + e.message;
      err.style.display = 'block';
      return;
    }
    gambarKpi(S.data);
    gambarRingkas(S.data);
    gambarDaftar();
  }

  function bubble(label, teks, key) {
    const isi = teks || '';
    return `<div class="ow-b"><button type="button" class="ow-copy" onclick="owSalin('${key}')">Salin</button><small>${esc(label)}</small>${esc(isi) || '<i>Belum ada draf</i>'}</div>
      <label class="ow-full">Sunting ${esc(label)}<textarea id="ow-${key}">${esc(isi)}</textarea></label>`;
  }

  function gambarDrawer() {
    const r = S.row || {};
    const judul = S.baru ? 'Kontak baru' : (r.nama || 'Detail kontak');
    $('ow-drawer').innerHTML = `
      <div class="ow-dh"><div><h3 id="ow-drawer-judul">${esc(judul)}</h3><div class="ow-muted">${S.baru ? 'Tambah ke jadwal outreach' : esc(waTampil(r.nomor_wa)) + ' · ' + esc((BOT[r.bot] || {}).nama || r.bot || '')}</div></div>
        <button type="button" class="vo-btn" onclick="owTutup()">Tutup</button></div>
      <div class="ow-db">
        <div class="ow-grid">
          <label>Nama<input id="ow-nama" value="${esc(r.nama || '')}"></label>
          <label>Nomor WA<input id="ow-wa" value="${esc(r.nomor_wa || '')}" ${S.baru ? '' : ''}></label>
          <label>Bot<select id="ow-bot-edit" ${S.baru ? '' : 'disabled'}><option value="nadin">Nadin · NADI</option><option value="nara">Nara · Umroh</option></select></label>
          <label>Status<select id="ow-status">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
          <label>Kota<input id="ow-kota" value="${esc(r.kota || '')}"></label>
          <label>Kategori<input id="ow-kategori" value="${esc(r.kategori || '')}"></label>
          <label>Tanggal jadwal<input id="ow-tanggal" type="date" value="${esc(r.tanggal_jadwal || '')}" onchange="owSinkronHari()"></label>
          <label>Hari ke-<input id="ow-hari" type="number" min="1" max="30" value="${esc(r.hari_ke || '')}" onchange="owSinkronTanggal()"></label>
          <label>Jam rencana<input id="ow-jam" placeholder="09:00" value="${esc(r.jam_rencana || '')}"></label>
          <label>Sumber<input id="ow-sumber" value="${esc(r.sumber || '')}"></label>
        </div>
        <p class="ow-muted">Pratinjau seperti gelembung WhatsApp. Menyimpan hanya mengubah draf di database.</p>
        <div class="ow-chat">
          ${bubble('Pesan 1 · Sapaan', r.pesan_1, 'pesan_1')}
          ${bubble('Pesan 2 · Lanjutan', r.pesan_2, 'pesan_2')}
          ${bubble('Pesan 3 · Penutup / tanya minat', r.pesan_3, 'pesan_3')}
        </div>
        <label class="ow-full">Catatan<textarea id="ow-catatan">${esc(r.catatan || '')}</textarea></label>
        ${r.kontak_terakhir_at ? `<p class="ow-muted">Kontak terakhir: ${esc(waktu(r.kontak_terakhir_at))}</p>` : ''}
      </div>
      <div class="ow-df">
        <button type="button" class="aio-btn" onclick="owSimpan()">Simpan perubahan</button>
        <button type="button" class="vo-btn" onclick="owSalinSemua()">Salin 3 pesan</button>
        <button type="button" class="vo-btn" onclick="owTutup()">Batal</button>
      </div>`;
    $('ow-bot-edit').value = r.bot || S.bot || 'nadin';
    $('ow-status').value = r.status || 'terjadwal';
    $('ow-drawer').classList.add('open');
    $('ow-drawer-bg').classList.add('open');
  }

  async function buka(id) {
    try {
      const j = await api('/api/office/outreach-jadwal?id=' + encodeURIComponent(id));
      S.baru = false; S.row = j.row; gambarDrawer();
    } catch (e) { toast(e.message, true); }
  }
  function baru() {
    S.baru = true;
    const hari = S.hari_ke || 1;
    S.row = { bot: S.bot || 'nadin', status: 'terjadwal', sumber: 'dashboard', hari_ke: hari, tanggal_jadwal: S.tanggal || tanggalDariHari(hari), jam_rencana: '09:00' };
    gambarDrawer();
  }
  function tutup() {
    $('ow-drawer').classList.remove('open');
    $('ow-drawer-bg').classList.remove('open');
    S.row = null; S.baru = false;
  }
  async function salin(key) {
    const t = ($(key.indexOf('pesan_') === 0 ? 'ow-' + key : key) || {}).value || (S.row && S.row[key]) || '';
    try { await navigator.clipboard.writeText(t); toast('Pesan disalin'); }
    catch { toast('Tidak bisa menyalin otomatis', true); }
  }
  async function salinSemua() {
    const t = ['ow-pesan_1', 'ow-pesan_2', 'ow-pesan_3'].map((id) => ($(id) || {}).value || '').filter(Boolean).join('\n\n');
    try { await navigator.clipboard.writeText(t); toast('Tiga pesan disalin'); }
    catch { toast('Tidak bisa menyalin otomatis', true); }
  }
  async function simpan() {
    if (S.busy) return;
    S.busy = true;
    const body = {
      op: S.baru ? 'buat' : 'ubah',
      id: S.baru ? undefined : S.row.id,
      bot: $('ow-bot-edit').value,
      nama: $('ow-nama').value,
      nomor_wa: $('ow-wa').value,
      status: $('ow-status').value,
      kota: $('ow-kota').value,
      kategori: $('ow-kategori').value,
      sumber: $('ow-sumber').value,
      tanggal_jadwal: $('ow-tanggal').value || tanggalDariHari($('ow-hari').value),
      hari_ke: $('ow-hari').value,
      jam_rencana: $('ow-jam').value,
      pesan_1: $('ow-pesan_1').value,
      pesan_2: $('ow-pesan_2').value,
      pesan_3: $('ow-pesan_3').value,
      catatan: $('ow-catatan').value,
    };
    try {
      const j = await api('/api/office/outreach-jadwal-update', { method: 'POST', body: JSON.stringify(body) });
      toast('Tersimpan');
      S.baru = false; S.row = j.row; gambarDrawer();
      await muat();
    } catch (e) { toast(e.message, true); }
    finally { S.busy = false; }
  }

  window.owInit = async function () {
    css(); kerangka();
    S.tampilan = 'jadwal';
    await muat();
  };
  window.owSetBot = function (bot) {
    S.bot = bot; S.offset = 0;
    document.querySelectorAll('#ow-bot button').forEach((b) => b.classList.toggle('active', b.dataset.bot === bot));
    muat();
  };
  window.owCari = function () {
    clearTimeout(S.timer);
    S.timer = setTimeout(() => { S.q = ($('ow-q').value || '').trim(); S.offset = 0; muat(); }, 300);
  };
  window.owFilter = function () {
    S.status = $('ow-f-status').value;
    S.kategori = $('ow-f-kat').value;
    S.hari_ke = $('ow-f-hari').value;
    S.offset = 0;
    muat();
  };
  window.owResetFilter = function () {
    S.status = ''; S.kategori = ''; S.hari_ke = ''; S.tanggal = ''; S.q = ''; S.offset = 0;
    if ($('ow-q')) $('ow-q').value = '';
    if ($('ow-f-status')) $('ow-f-status').value = '';
    if ($('ow-f-kat')) $('ow-f-kat').value = '';
    if ($('ow-f-hari')) $('ow-f-hari').value = '';
    muat();
  };
  window.owPilihHari = function (h) {
    S.hari_ke = String(h); S.tanggal = ''; S.offset = 0; S.tampilan = 'jadwal';
    if ($('ow-f-hari')) $('ow-f-hari').value = String(h);
    if (window.ccPilihTab) ccPilihTab('outreach-wa', 'jadwal');
    muat();
  };
  window.owPage = function (d) {
    const next = S.offset + d * S.limit;
    if (next < 0) return;
    S.offset = next; muat();
  };
  window.owBuka = buka;
  window.owBaru = baru;
  window.owTutup = tutup;
  window.owSalin = salin;
  window.owSalinSemua = salinSemua;
  window.owSimpan = simpan;
  window.owLoad = muat;
  window.owSinkronTanggal = function () {
    const t = tanggalDariHari(($('ow-hari') || {}).value);
    if (t && $('ow-tanggal')) $('ow-tanggal').value = t;
  };
  window.owSinkronHari = function () {
    const t = ($('ow-tanggal') || {}).value;
    if (!t || !$('ow-hari')) return;
    const n = Math.round((Date.parse(t + 'T00:00:00Z') - Date.parse('2026-12-22T00:00:00Z')) / 864e5) + 1;
    $('ow-hari').value = n >= 1 && n <= 30 ? String(n) : '';
  };
  window.owTab = function (id) {
    S.tampilan = id === 'riwayat' ? 'riwayat' : 'jadwal';
    if (S.tampilan === 'riwayat') {
      if (S.status === 'terjadwal') {
        S.status = '';
        if ($('ow-f-status')) $('ow-f-status').value = '';
      }
      S.hari_ke = '';
      S.tanggal = '';
      if ($('ow-f-hari')) $('ow-f-hari').value = '';
    }
    S.offset = 0;
    if ($('page-outreach-wa') && $('page-outreach-wa').classList.contains('active')) muat();
  };
})();
