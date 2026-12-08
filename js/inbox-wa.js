/* Inbox WA NADI — halaman `inbox-wa` (menu Sales NADI). Tampilan seperti aplikasi chat:
 * daftar percakapan di kiri, isi chat di kanan, saklar Nara global & per chat, balas manual.
 * Data: GET /api/office/wa-inbox[?wa=|?cari=] · Aksi: POST /api/office/wa-inbox {op: kirim|chat|setelan}
 * Diperbarui otomatis tiap 8 detik selama halaman terbuka. */
(function () {
  const S = { data: null, wa: null, thread: null, filter: 'semua', cari: '', timer: null, kirim: false, mobileThread: false };
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  async function api(path, opts = {}) {
    const r = await fetch(path, { credentials: 'same-origin', cache: 'no-store', ...opts, headers: { 'content-type': 'application/json', ...(opts.headers || {}) } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
    return j;
  }
  const jam = (iso) => new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
  function waktuList(iso) {
    const d = new Date(iso), now = new Date();
    const hari = (x) => x.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta' });
    if (hari(d) === hari(now)) return jam(iso);
    const kemarin = new Date(now - 864e5);
    if (hari(d) === hari(kemarin)) return 'Kemarin';
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' });
  }
  function labelHari(iso) {
    const d = new Date(iso), now = new Date();
    const f = (x) => x.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta' });
    if (f(d) === f(now)) return 'Hari ini';
    if (f(d) === f(new Date(now - 864e5))) return 'Kemarin';
    return d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });
  }
  const namaChat = (c) => c.lead_nama || c.nama || ('+' + c.wa);
  const inisial = (s) => String(s || '?').replace(/^\+/, '').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';
  const jedaAktif = (c) => c && c.jeda_sampai && new Date(c.jeda_sampai) > new Date();
  function statusNara(c, global) {
    if (!global) return { k: 'mati', t: 'Nara mati (global)' };
    if (c.nara_aktif === false) return { k: 'mati', t: 'Nara mati di chat ini' };
    if (jedaAktif(c)) {
      const hariIni = new Date(c.jeda_sampai).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta' }) === new Date().toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta' });
      return { k: 'jeda', t: 'Nara diam s/d ' + (hariIni ? '' : waktuList(c.jeda_sampai) + ' ') + jam(c.jeda_sampai) };
    }
    return { k: 'on', t: 'Nara aktif' };
  }

  function css() {
    if ($('ibx-css')) return;
    const st = document.createElement('style'); st.id = 'ibx-css';
    st.textContent = `
    .ibx-top{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:12px}
    .ibx-kpi{background:var(--sand-card);border:1px solid var(--sand-border);border-radius:10px;padding:8px 14px;font-size:12px;color:var(--sand-text2)}
    .ibx-kpi b{display:block;font-size:18px;color:var(--sand-text);font-family:'Space Grotesk',inherit}
    .ibx-global{margin-left:auto;display:flex;gap:10px;align-items:center;background:var(--sand-card);border:1px solid var(--sand-border);border-radius:10px;padding:8px 12px;font-size:12px;color:var(--sand-text)}
    .ibx-global select{border:1px solid var(--sand-border);border-radius:6px;padding:3px 6px;font:inherit;font-size:12px;background:#fff}
    .ibx-sw{position:relative;width:38px;height:22px;border-radius:11px;background:#cfc6b8;border:0;cursor:pointer;flex:none;transition:background .15s}
    .ibx-sw::after{content:'';position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:left .15s;box-shadow:0 1px 2px rgba(0,0,0,.2)}
    .ibx-sw.on{background:#25a95b}.ibx-sw.on::after{left:19px}
    .ibx-app{display:grid;grid-template-columns:340px 1fr;height:calc(100vh - 230px);min-height:520px;border:1px solid var(--sand-border);border-radius:14px;overflow:hidden;background:#fff}
    .ibx-side{display:flex;flex-direction:column;border-right:1px solid var(--sand-border);min-height:0;background:#fff}
    .ibx-search{padding:10px;border-bottom:1px solid var(--sand-border)}
    .ibx-search input{width:100%;box-sizing:border-box;border:1px solid var(--sand-border);border-radius:20px;padding:8px 14px;font:inherit;font-size:13px;background:#f6f2ec;outline:none}
    .ibx-fil{display:flex;gap:6px;padding:8px 10px;border-bottom:1px solid var(--sand-border);flex-wrap:wrap}
    .ibx-fil button{border:1px solid var(--sand-border);background:#fff;border-radius:14px;padding:3px 10px;font:inherit;font-size:11.5px;color:var(--sand-text2);cursor:pointer}
    .ibx-fil button.active{background:var(--ink);color:#fff;border-color:var(--ink)}
    .ibx-list{overflow-y:auto;flex:1}
    .ibx-it{display:flex;gap:10px;padding:10px 12px;cursor:pointer;border-bottom:1px solid #f1ece4;align-items:center}
    .ibx-it:hover{background:#faf7f2}.ibx-it.active{background:#f3ede4}
    .ibx-av{width:42px;height:42px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;color:#fff;background:var(--brand-gradient);position:relative}
    .ibx-av i{position:absolute;right:-1px;bottom:-1px;width:12px;height:12px;border-radius:50%;border:2px solid #fff;background:#25a95b}
    .ibx-av i.jeda{background:#f5a623}.ibx-av i.mati{background:#b9b0a3}
    .ibx-it-b{flex:1;min-width:0}
    .ibx-it-r1{display:flex;gap:6px;align-items:baseline}.ibx-it-r1 b{flex:1;font-size:13.5px;color:var(--sand-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .ibx-it-r1 span{font-size:11px;color:var(--sand-text2)}.ibx-it-r1 span.unread{color:#25a95b;font-weight:700}
    .ibx-it-r2{display:flex;gap:6px;align-items:center;margin-top:2px}
    .ibx-it-r2 p{flex:1;margin:0;font-size:12.5px;color:var(--sand-text2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .ibx-badge{background:#25a95b;color:#fff;border-radius:10px;font-size:11px;font-weight:700;padding:1px 7px;min-width:8px;text-align:center}
    .ibx-flag{background:#fde4e4;color:#b42318;border-radius:6px;font-size:10.5px;font-weight:700;padding:1px 6px}
    .ibx-main{display:flex;flex-direction:column;min-height:0;min-width:0;background:#efe7dc url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='80'%3E%3Cpath d='M0 40h12l4-10 6 20 4-10h14' fill='none' stroke='%23e2d6c5' stroke-width='1.2'/%3E%3C/svg%3E")}
    .ibx-head{display:flex;gap:10px;align-items:center;padding:9px 14px;background:#fff;border-bottom:1px solid var(--sand-border);flex-wrap:wrap}
    .ibx-head .ibx-av{width:38px;height:38px;font-size:13px}
    .ibx-head-n{flex:1;min-width:140px}.ibx-head-n b{display:block;font-size:14px;color:var(--sand-text)}.ibx-head-n small{font-size:11.5px;color:var(--sand-text2)}
    .ibx-head .ibx-ctl{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
    .ibx-btn{border:1px solid var(--sand-border);background:#fff;border-radius:8px;padding:5px 10px;font:inherit;font-size:12px;color:var(--sand-text);cursor:pointer;text-decoration:none;white-space:nowrap}
    .ibx-btn:hover{background:#faf7f2}.ibx-btn:disabled{opacity:.5;cursor:default}
    .ibx-back{display:none}
    .ibx-bar{display:flex;gap:8px;align-items:center;padding:7px 14px;font-size:12px;border-bottom:1px solid var(--sand-border)}
    .ibx-bar.on{background:#e8f7ee;color:#17663a}.ibx-bar.jeda{background:#fff4e0;color:#8a5a00}.ibx-bar.mati{background:#f1ece4;color:#6d6458}.ibx-bar.serah{background:#fde4e4;color:#b42318}
    .ibx-bar span{flex:1}.ibx-bar button{border:0;background:rgba(0,0,0,.07);border-radius:6px;padding:3px 9px;font:inherit;font-size:11.5px;cursor:pointer;color:inherit}
    .ibx-msgs{flex:1;overflow-y:auto;padding:14px 6%;display:flex;flex-direction:column;gap:3px}
    .ibx-day{align-self:center;background:#fff;color:#6d6458;font-size:11px;border-radius:7px;padding:3px 10px;margin:10px 0 6px;box-shadow:0 1px 0 rgba(0,0,0,.06)}
    .ibx-b{max-width:68%;padding:6px 9px 4px;border-radius:9px;font-size:13.5px;line-height:1.42;white-space:pre-wrap;word-wrap:break-word;box-shadow:0 1px 0 rgba(0,0,0,.07);position:relative}
    .ibx-b.in{align-self:flex-start;background:#fff;color:#1f1f1f;border-top-left-radius:2px}
    .ibx-b.out{align-self:flex-end;background:#d9fdd3;color:#14261a;border-top-right-radius:2px}
    .ibx-b.out.nara{background:#e6f0ff;color:#13223d}
    .ibx-b.gap{margin-top:7px}
    .ibx-b .who{display:block;font-size:11px;font-weight:700;margin-bottom:1px}
    .ibx-b.nara .who{color:#3b6fd8}.ibx-b.pemilik .who{color:#1b8a4a}.ibx-b.sistem .who{color:#8a6d00}
    .ibx-b small{float:right;font-size:10.5px;color:rgba(0,0,0,.45);margin:6px 0 0 10px}
    .ibx-b a{color:#3b6fd8}
    .ibx-comp{display:flex;gap:8px;align-items:flex-end;padding:9px 12px;background:#f6f2ec;border-top:1px solid var(--sand-border)}
    .ibx-comp textarea{flex:1;resize:none;border:0;border-radius:20px;padding:9px 14px;font:inherit;font-size:13.5px;max-height:140px;outline:none;line-height:1.4}
    .ibx-send{width:42px;height:42px;border-radius:50%;border:0;background:#25a95b;color:#fff;cursor:pointer;flex:none;display:flex;align-items:center;justify-content:center}
    .ibx-send:disabled{background:#b9b0a3;cursor:default}
    .ibx-hint{font-size:11px;color:var(--sand-text2);padding:0 14px 7px;background:#f6f2ec}
    .ibx-empty{margin:auto;text-align:center;color:var(--sand-text2);font-size:13px;padding:30px;max-width:380px;line-height:1.55}
    .ibx-empty h3{font-family:'Space Grotesk',inherit;color:var(--sand-text);margin:8px 0}
    .ibx-err{background:#fde4e4;color:#b42318;border-radius:8px;padding:8px 12px;font-size:12px;margin-bottom:10px;display:none}
    @media (max-width: 820px){
      .ibx-app{grid-template-columns:1fr;height:calc(100vh - 200px)}
      .ibx-app.thread .ibx-side{display:none}.ibx-app:not(.thread) .ibx-main{display:none}
      .ibx-back{display:inline-block}.ibx-msgs{padding:12px 3%}.ibx-b{max-width:85%}
    }`;
    document.head.appendChild(st);
  }

  function kerangka() {
    const root = $('page-inbox-wa'); if (!root || root.dataset.siap) return;
    root.dataset.siap = '1';
    root.innerHTML = `
      <div class="ibx-err" id="ibx-err"></div>
      <div data-sec="ringkasan">
        <div class="ibx-top">
          <div class="ibx-kpi"><b id="ibx-k-unread">–</b>Belum dibaca</div>
          <div class="ibx-kpi"><b id="ibx-k-serah">–</b>Perlu Anda</div>
          <div class="ibx-kpi"><b id="ibx-k-7">–</b>Pesan 7 hari</div>
        </div>
        <div id="rk-list-inbox-wa"></div>
      </div>
      <div data-sec="percakapan">
      <div class="ibx-top">
        <div class="ibx-global">
          <span>🤖 Nara balas otomatis</span>
          <button class="ibx-sw" id="ibx-g-sw" title="Saklar global Nara" onclick="ibxSetGlobal()"></button>
          <span style="color:var(--sand-text2)">Diam setelah Anda balas:</span>
          <select id="ibx-g-jeda" onchange="ibxSetJeda(this.value)">${[1, 3, 6, 12, 24, 48].map((h) => `<option value="${h}">${h} jam</option>`).join('')}</select>
        </div>
      </div>
      <div class="ibx-app" id="ibx-app">
        <div class="ibx-side">
          <div class="ibx-search"><input id="ibx-cari" placeholder="Cari nama atau nomor…" oninput="ibxCari(this.value)"></div>
          <div class="ibx-fil" id="ibx-fil"></div>
          <div class="ibx-list" id="ibx-list"><div class="ibx-empty">Memuat…</div></div>
        </div>
        <div class="ibx-main" id="ibx-main"></div>
      </div>
      </div>`;
    if (window.ccTerapkanTab) window.ccTerapkanTab('inbox-wa');
  }

  function renderTop() {
    const d = S.data || {}, r = d.ringkas || {}, s = d.setelan || { aktif: true, jeda_jam: 12 };
    $('ibx-k-unread').textContent = r.belum_dibaca ?? 0;
    $('ibx-k-serah').textContent = r.serah ?? 0;
    $('ibx-k-7').textContent = r.pesan_7_hari ?? 0;
    $('ibx-g-sw').classList.toggle('on', !!s.aktif);
    $('ibx-g-jeda').value = String(s.jeda_jam || 12);
    const b = document.getElementById('crm-convo-badge');
    if (b) { const n = Number(r.belum_dibaca || 0); b.textContent = n; b.style.display = n ? '' : 'none'; }
  }

  function renderList() {
    const d = S.data || { percakapan: [] }, g = !!(d.setelan || {}).aktif;
    const all = d.percakapan || [];
    const F = [['semua', 'Semua', all.length], ['unread', 'Belum dibaca', all.filter((c) => c.belum_dibaca > 0).length],
      ['serah', 'Perlu Anda', all.filter((c) => c.serah_at).length], ['nara', 'Dibalas Nara', all.filter((c) => statusNara(c, g).k === 'on').length],
      ['manual', 'Manual', all.filter((c) => statusNara(c, g).k !== 'on').length]];
    $('ibx-fil').innerHTML = F.map(([k, l, n]) => `<button class="${S.filter === k ? 'active' : ''}" onclick="ibxFilter('${k}')">${l} ${n}</button>`).join('');
    const list = all.filter((c) => S.filter === 'semua' || (S.filter === 'unread' && c.belum_dibaca > 0) || (S.filter === 'serah' && c.serah_at)
      || (S.filter === 'nara' && statusNara(c, g).k === 'on') || (S.filter === 'manual' && statusNara(c, g).k !== 'on'));
    if (!list.length) {
      $('ibx-list').innerHTML = `<div class="ibx-empty">${all.length ? 'Tidak ada chat di filter ini.' : S.cari ? 'Tidak ada yang cocok.' : 'Belum ada WhatsApp masuk. Chat muncul di sini begitu webhook Fonnte nomor NADI diarahkan ke Command Center.'}</div>`;
      return;
    }
    $('ibx-list').innerHTML = list.map((c) => {
      const st = statusNara(c, g), n = namaChat(c);
      const awal = c.arah_terakhir === 'out' ? (c.oleh_terakhir === 'nara' ? '🤖 ' : c.oleh_terakhir === 'pemilik' ? 'Anda: ' : '✓ ') : '';
      return `<div class="ibx-it ${S.wa === c.wa ? 'active' : ''}" onclick="ibxBuka('${c.wa}')">
        <div class="ibx-av">${esc(inisial(n))}<i class="${st.k}" title="${esc(st.t)}"></i></div>
        <div class="ibx-it-b">
          <div class="ibx-it-r1"><b>${esc(n)}</b><span class="${c.belum_dibaca > 0 ? 'unread' : ''}">${waktuList(c.waktu_terakhir)}</span></div>
          <div class="ibx-it-r2"><p>${esc(awal + String(c.pesan_terakhir || '').split('\n')[0])}</p>
            ${c.serah_at ? '<span class="ibx-flag">Perlu Anda</span>' : ''}${c.belum_dibaca > 0 ? `<span class="ibx-badge">${c.belum_dibaca}</span>` : ''}</div>
        </div></div>`;
    }).join('');
  }

  function renderThread() {
    const box = $('ibx-main'); if (!box) return;
    $('ibx-app').classList.toggle('thread', !!S.wa);
    if (!S.wa) {
      box.innerHTML = `<div class="ibx-empty"><div style="font-size:38px">💬</div><h3>Inbox WhatsApp NADI</h3>
        Semua WA yang masuk ke nomor NADI terdokumentasi di sini. Nara membalas otomatis; begitu Anda membalas dari sini, Nara diam di chat itu.<br><br>Pilih chat di kiri.</div>`;
      return;
    }
    const t = S.thread, row = (S.data?.percakapan || []).find((c) => c.wa === S.wa) || {};
    if (!t || t.wa !== S.wa) { box.innerHTML = '<div class="ibx-empty">Memuat chat…</div>'; return; }
    const chat = t.chat || {}, lead = t.lead, g = !!(S.data?.setelan || {}).aktif;
    const c = { ...row, ...chat, nara_aktif: chat.nara_aktif ?? true };
    const n = (lead && lead.name) || chat.nama || row.nama || ('+' + S.wa);
    const st = statusNara(c, g);
    const sub = ['+' + S.wa, chat.nama && lead && chat.nama !== lead.name ? '~' + chat.nama : '', lead ? (lead.product === 'edukit' ? 'EduKit' : 'NADI') + ' · ' + ((typeof CRM_STATUS !== 'undefined' && CRM_STATUS[lead.status]) || lead.status) : 'Belum ada di CRM', t.tiket ? 'Tiket #' + t.tiket.number : ''].filter(Boolean).join(' · ');
    let bar;
    if (c.serah_at) bar = `<div class="ibx-bar serah"><span>🔔 Nara menyerahkan chat ini ke Anda: <b>${esc(c.serah_alasan || '')}</b></span><button onclick="ibxChat('selesai')">Tandai sudah ditangani</button></div>`;
    else if (st.k === 'on') bar = `<div class="ibx-bar on"><span>🤖 Nara membalas otomatis di chat ini.</span></div>`;
    else if (st.k === 'jeda') bar = `<div class="ibx-bar jeda"><span>${esc(st.t)}${c.jeda_alasan ? ' — ' + esc(c.jeda_alasan) : ''}</span><button onclick="ibxChat('lanjut')">Nara lanjut sekarang</button></div>`;
    else bar = `<div class="ibx-bar mati"><span>${esc(st.t)} — semua balasan manual.</span></div>`;
    if (c.serah_at && st.k === 'jeda') bar += `<div class="ibx-bar jeda"><span>${esc(st.t)}</span><button onclick="ibxChat('lanjut')">Nara lanjut sekarang</button></div>`;
    if (t.tiket) bar += `<div class="ibx-bar mati"><span>🎫 Klien dengan tiket helpdesk terbuka — Nara tidak membalas, tangani lewat Helpdesk.</span><button onclick="showPage('helpdesk')">Buka Helpdesk</button></div>`;

    let html = '', hariLalu = '', lalu = null;
    for (const m of t.pesan || []) {
      const h = labelHari(m.waktu);
      if (h !== hariLalu) { html += `<div class="ibx-day">${esc(h)}</div>`; hariLalu = h; lalu = null; }
      const kls = m.arah === 'out' ? 'out ' + (m.oleh || 'sistem') : 'in';
      const who = m.arah === 'out' ? ({ nara: '🤖 Nara', pemilik: 'Anda', sistem: 'Sistem / outreach' }[m.oleh] || 'Keluar') : '';
      const gap = !lalu || lalu.arah !== m.arah || lalu.oleh !== m.oleh;
      const lamp = m.lampiran && /^https?:\/\//.test(m.lampiran) ? `<br><a href="${esc(m.lampiran)}" target="_blank" rel="noopener noreferrer">📎 Buka lampiran</a>` : '';
      html += `<div class="ibx-b ${kls}${gap ? ' gap' : ''}">${gap && who ? `<span class="who">${who}</span>` : ''}${esc(m.isi)}${lamp}<small>${jam(m.waktu)}</small></div>`;
      lalu = m;
    }
    const diblok = lead && lead.status === 'jangan_hubungi';
    const jj = (S.data?.setelan || {}).jeda_jam || 12;
    const keep = $('ibx-input') ? $('ibx-input').value : '';
    box.innerHTML = `
      <div class="ibx-head">
        <button class="ibx-btn ibx-back" onclick="ibxTutup()">←</button>
        <div class="ibx-av">${esc(inisial(n))}</div>
        <div class="ibx-head-n"><b>${esc(n)}</b><small>${esc(sub)}</small></div>
        <div class="ibx-ctl">
          <span style="font-size:12px;color:var(--sand-text2)">Nara</span>
          <button class="ibx-sw ${c.nara_aktif !== false ? 'on' : ''}" title="Saklar Nara untuk chat ini" onclick="ibxChat('${c.nara_aktif !== false ? 'off' : 'on'}')"></button>
          ${lead ? `<button class="ibx-btn" onclick="ibxPenawaran(${lead.id})">Buat penawaran</button><button class="ibx-btn" onclick="hdFromLead && hdFromLead(${lead.id})">Jadikan tiket</button>` : ''}
          <a class="ibx-btn" href="https://wa.me/${esc(S.wa)}" target="_blank" rel="noopener noreferrer">Buka di WA ↗</a>
        </div>
      </div>
      ${bar}
      <div class="ibx-msgs" id="ibx-msgs">${html || '<div class="ibx-empty">Belum ada pesan.</div>'}</div>
      <div class="ibx-comp">
        <textarea id="ibx-input" rows="1" ${diblok ? 'disabled placeholder="Kontak ini membalas STOP — tidak bisa dikirimi pesan."' : 'placeholder="Ketik balasan… (Enter kirim, Shift+Enter baris baru)"'} oninput="ibxGrow(this)" onkeydown="ibxKey(event)">${esc(keep)}</textarea>
        <button class="ibx-send" id="ibx-send" onclick="ibxKirim()" ${diblok ? 'disabled' : ''} title="Kirim lewat Fonnte">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M2 21l21-9L2 3v7l15 2-15 2z"/></svg></button>
      </div>
      <div class="ibx-hint">Dikirim dari nomor NADI lewat Fonnte. ${st.k === 'on' ? `Setelah Anda membalas, Nara diam ${jj} jam di chat ini.` : ''}</div>`;
    const ms = $('ibx-msgs'); if (ms) ms.scrollTop = ms.scrollHeight;
    const inp = $('ibx-input'); if (inp && keep) ibxGrow(inp);
  }

  function err(msg) { const e = $('ibx-err'); if (!e) return; e.textContent = msg || ''; e.style.display = msg ? '' : 'none'; }

  async function muatList() {
    try {
      S.data = await api('/api/office/wa-inbox' + (S.cari ? '?cari=' + encodeURIComponent(S.cari) : ''));
      err(''); renderTop(); renderList();
    } catch (e) { err('Gagal memuat inbox: ' + e.message); }
  }
  async function muatThread(tandai) {
    if (!S.wa) return;
    const wa = S.wa;
    try {
      const t = await api('/api/office/wa-inbox?wa=' + encodeURIComponent(wa));
      if (S.wa !== wa) return;
      const n0 = S.thread && S.thread.wa === wa ? (S.thread.pesan || []).length : -1;
      const ch0 = JSON.stringify(S.thread?.chat || null);
      S.thread = t;
      const fokus = document.activeElement && document.activeElement.id === 'ibx-input';
      if (n0 !== (t.pesan || []).length || ch0 !== JSON.stringify(t.chat || null) || !fokus) renderThread();
      if (fokus && $('ibx-input')) $('ibx-input').focus();
      const row = (S.data?.percakapan || []).find((c) => c.wa === wa);
      if (tandai || (row && row.belum_dibaca > 0)) {
        await api('/api/office/wa-inbox', { method: 'POST', body: JSON.stringify({ op: 'chat', wa, aksi: 'dibaca' }) });
        if (row) row.belum_dibaca = 0;
        renderList();
      }
    } catch (e) { err('Gagal memuat chat: ' + e.message); }
  }

  function mulai() {
    clearInterval(S.timer);
    S.timer = setInterval(() => {
      if (document.hidden || !$('page-inbox-wa')?.classList.contains('active')) return;
      muatList(); muatThread(false);
    }, 8000);
  }

  // ── API global (dipanggil dari HTML) ──
  window.ibxInit = function () { css(); kerangka(); renderThread(); muatList().then(() => { if (S.wa) muatThread(true); }); mulai(); };
  window.ibxStop = function () { clearInterval(S.timer); S.timer = null; };
  window.ibxBuka = function (wa) { S.wa = wa; S.thread = null; renderList(); renderThread(); muatThread(true); };
  window.ibxTutup = function () { S.wa = null; S.thread = null; renderList(); renderThread(); };
  window.ibxFilter = function (k) { S.filter = k; renderList(); };
  let tCari = null;
  window.ibxCari = function (v) { clearTimeout(tCari); tCari = setTimeout(() => { S.cari = v.trim(); muatList(); }, 300); };
  window.ibxGrow = function (el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 140) + 'px'; };
  window.ibxKey = function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ibxKirim(); } };
  window.ibxKirim = async function () {
    const inp = $('ibx-input'); if (!inp || S.kirim) return;
    const pesan = inp.value.trim(); if (!pesan || !S.wa) return;
    S.kirim = true; $('ibx-send').disabled = true;
    try {
      await api('/api/office/wa-inbox', { method: 'POST', body: JSON.stringify({ op: 'kirim', wa: S.wa, pesan }) });
      inp.value = ''; ibxGrow(inp);
      await muatThread(false); muatList();
    } catch (e) { err('Gagal mengirim: ' + e.message); }
    finally { S.kirim = false; if ($('ibx-send')) $('ibx-send').disabled = false; }
  };
  window.ibxChat = async function (aksi) {
    if (!S.wa) return;
    if (aksi === 'on' && !(S.data?.setelan || {}).aktif && !confirm('Saklar global Nara sedang mati. Nara baru membalas setelah saklar global dinyalakan. Lanjutkan?')) return;
    try { await api('/api/office/wa-inbox', { method: 'POST', body: JSON.stringify({ op: 'chat', wa: S.wa, aksi }) }); S.thread = null; await muatList(); await muatThread(false); }
    catch (e) { err('Gagal: ' + e.message); }
  };
  window.ibxSetGlobal = async function () {
    const s = S.data?.setelan || { aktif: true };
    try { const r = await api('/api/office/wa-inbox', { method: 'POST', body: JSON.stringify({ op: 'setelan', setelan: { aktif: !s.aktif } }) }); S.data.setelan = r.setelan; renderTop(); renderList(); renderThread(); }
    catch (e) { err('Gagal menyimpan: ' + e.message); }
  };
  window.ibxSetJeda = async function (v) {
    try { const r = await api('/api/office/wa-inbox', { method: 'POST', body: JSON.stringify({ op: 'setelan', setelan: { jeda_jam: Number(v) } }) }); S.data.setelan = r.setelan; renderThread(); }
    catch (e) { err('Gagal menyimpan: ' + e.message); }
  };
  window.ibxPenawaran = function (leadId) {
    const t = S.thread; if (!t || !t.lead || typeof qtFromLead !== 'function') return;
    qtFromLead({ id: leadId, name: t.lead.name, wa: S.wa, product: t.lead.product, city: t.lead.city, segment: t.lead.segment });
  };
})();
