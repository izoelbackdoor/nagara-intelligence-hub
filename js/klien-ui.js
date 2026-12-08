/* Tab "Klien & layanan" (menu Sales NADI, halaman `klien-layanan`).
 * - Katalog semua jasa NADI (Studio = jasa, Platform = SaaS) dengan tanda Siap jual / Coming soon / Ide
 * - Klien: layanan yang dipakai, tagihan, akses portal klien.nagaraku.id
 * - Buat tagihan (DP / pelunasan / bulanan / lain) → klien bayar di portal (Midtrans); lunas DP → produksi mulai otomatis
 * Data: GET /api/office/klien (RPC hub_klien) · Aksi: POST /api/office/klien {op} (RPC hub_klien_aksi) */
(function () {
  const S = { d: null, lini: 'studio', buka: null, form: null };
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rp = (n) => (n == null || n === '' ? '—' : 'Rp' + Math.round(Number(n)).toLocaleString('id-ID'));
  const tgl = (d) => (d ? new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }) : '');
  const PORTAL = 'https://klien.nagaraku.id';
  async function api(method, body) {
    const r = await fetch('/api/office/klien', { method, credentials: 'same-origin', cache: 'no-store', headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
    return j;
  }

  function css() {
    if ($('kl-css')) return;
    const st = document.createElement('style'); st.id = 'kl-css';
    st.textContent = `
    .kl-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px}
    .kl-kpi{background:var(--sand-card);border:1px solid var(--sand-border);border-radius:12px;padding:12px 14px;font-size:12px;color:var(--sand-text2)}
    .kl-kpi b{display:block;font-family:'Space Grotesk',inherit;font-size:20px;color:var(--sand-text);margin-bottom:2px}
    .kl-sec{background:var(--sand-card);border:1px solid var(--sand-border);border-radius:12px;padding:16px;margin-bottom:16px}
    .kl-sec h3{margin:0 0 4px;font-family:'Space Grotesk',inherit;font-size:16px;color:var(--sand-text)}
    .kl-sub{font-size:12px;color:var(--sand-text2);margin-bottom:12px}
    .kl-tabs{display:flex;gap:6px;margin-bottom:12px;flex-wrap:wrap}
    .kl-tabs button{border:1px solid var(--sand-border);background:#fff;border-radius:16px;padding:4px 12px;font:inherit;font-size:12px;cursor:pointer;color:var(--sand-text2)}
    .kl-tabs button.on{background:var(--ink);border-color:var(--ink);color:#fff}
    .kl-grp{margin-top:14px}.kl-grp:first-child{margin-top:0}
    .kl-grp h4{margin:0 0 6px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--sand-text2)}
    .kl-cat{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}
    .kl-item{border:1px solid var(--sand-border);border-radius:10px;padding:10px 12px;background:#fff;position:relative}
    .kl-item.soon{background:#faf8f4;border-style:dashed}
    .kl-item b{display:block;font-size:13px;color:var(--sand-text);padding-right:86px}
    .kl-item p{margin:4px 0 6px;font-size:11.5px;color:var(--sand-text2);line-height:1.45}
    .kl-item .h{font-family:'Space Grotesk',inherit;font-weight:600;font-size:13.5px;color:var(--sand-text)}
    .kl-item .h small{font-size:11px;color:var(--sand-text2);font-weight:400}
    .kl-item .k{font-size:11px;color:var(--sand-text2);float:right;margin-top:2px}
    .kl-badge{position:absolute;top:9px;right:9px;font-size:10px;font-weight:700;border-radius:10px;padding:2px 8px}
    .kl-badge.aktif{background:#e8f7ee;color:#17663a}.kl-badge.akan_datang{background:#fff1e0;color:#a14d00}.kl-badge.ide{background:#efeaf9;color:#5a3ea8}
    .kl-tbl{width:100%;border-collapse:collapse;font-size:12.5px}
    .kl-tbl th{text-align:left;font-size:11px;color:var(--sand-text2);font-weight:600;padding:6px 8px;border-bottom:1px solid var(--sand-border)}
    .kl-tbl td{padding:9px 8px;border-bottom:1px solid #f0ebe2;vertical-align:top;color:var(--sand-text)}
    .kl-chip{display:inline-block;background:#f3ede4;border-radius:8px;padding:1px 7px;font-size:11px;margin:0 4px 3px 0}
    .kl-chip.aktif{background:#e8f7ee;color:#17663a}
    .kl-btn{border:1px solid var(--sand-border);background:#fff;border-radius:8px;padding:4px 9px;font:inherit;font-size:11.5px;cursor:pointer;color:var(--sand-text);white-space:nowrap;margin:0 4px 4px 0}
    .kl-btn.pri{background:var(--ink);border-color:var(--ink);color:#fff}
    .kl-btn:disabled{opacity:.5}
    .kl-form{background:#faf7f2;border:1px solid var(--sand-border);border-radius:10px;padding:12px;margin-top:8px;display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px;align-items:end}
    .kl-form label{font-size:11px;color:var(--sand-text2);display:block}
    .kl-form input,.kl-form select{width:100%;box-sizing:border-box;border:1px solid var(--sand-border);border-radius:6px;padding:6px 8px;font:inherit;font-size:12.5px;background:#fff;margin-top:3px}
    .kl-form .full{grid-column:1/-1}
    .kl-note{font-size:12px;margin-left:8px}
    .kl-tg{font-size:11.5px;margin-bottom:3px}
    .kl-tg .s-lunas{color:#17663a}.kl-tg .s-belum,.kl-tg .s-menunggu{color:#a14d00}
    .kl-err{background:#fde4e4;color:#b42318;border-radius:8px;padding:8px 12px;font-size:12px;margin-bottom:10px}
    .kl-item{cursor:pointer;transition:border-color .12s,box-shadow .12s}.kl-item:hover{border-color:#c9b89e;box-shadow:0 2px 8px rgba(36,30,26,.06)}
    .kl-ov{position:fixed;inset:0;background:rgba(20,16,12,.45);z-index:1000;display:flex;align-items:flex-start;justify-content:center;padding:5vh 16px;overflow-y:auto}
    .kl-md{background:#fff;border-radius:14px;max-width:640px;width:100%;padding:22px 24px;box-shadow:0 20px 60px rgba(0,0,0,.25);color:var(--sand-text)}
    .kl-md h2{margin:6px 0 2px;font-family:'Space Grotesk',inherit;font-size:20px}
    .kl-md .hg{font-family:'Space Grotesk',inherit;font-size:18px;font-weight:600;margin:6px 0 12px}
    .kl-md .hg small{font-size:12px;color:var(--sand-text2);font-weight:400}
    .kl-md h5{margin:16px 0 6px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--sand-text2)}
    .kl-md ul{margin:0;padding:0;list-style:none}.kl-md li{font-size:13px;line-height:1.5;padding:3px 0 3px 22px;position:relative}
    .kl-md li.y::before{content:'✓';position:absolute;left:2px;color:#17663a;font-weight:700}
    .kl-md li.n::before{content:'✕';position:absolute;left:3px;color:#b42318}
    .kl-md ol.th li{padding:2px 0 2px 2px}
    .kl-md .kv{display:grid;grid-template-columns:130px 1fr;gap:6px 12px;font-size:13px;margin-top:4px}.kl-md .kv span:nth-child(odd){color:var(--sand-text2)}
    .kl-md .nt{background:#fff1e0;color:#7a3d00;border-radius:8px;padding:8px 12px;font-size:12.5px;margin-top:12px}
    .kl-md .ft{display:flex;gap:8px;justify-content:flex-end;margin-top:18px;flex-wrap:wrap;align-items:center}
    @media (max-width:900px){.kl-kpis{grid-template-columns:repeat(2,1fr)}.kl-tbl{display:block;overflow-x:auto}}`;
    document.head.appendChild(st);
  }

  function render() {
    const root = $('page-klien-layanan'); if (!root) return;
    const d = S.d;
    if (!d) { root.innerHTML = '<div class="kl-sub">Memuat…</div>'; return; }
    const r = d.ringkas || {}, kat = d.katalog || [], per = Object.fromEntries((d.per_layanan || []).map((x) => [x.kode, x]));
    const siap = kat.filter((k) => k.status === 'aktif').length, soon = kat.filter((k) => k.status === 'akan_datang').length;
    const MODEL = { sekali: '', bulanan: '/bln', langganan: '/bln', khusus: '' };
    const LBL = { aktif: 'Siap jual', akan_datang: 'Coming soon', ide: 'Ide' };
    const daftar = kat.filter((k) => k.lini === S.lini);
    const grup = [...new Set(daftar.map((k) => k.kelompok))];
    root.innerHTML = `
      ${S.err ? `<div class="kl-err">${esc(S.err)}</div>` : ''}
      <div data-sec="ringkasan">
      <div class="kl-kpis">
        <div class="kl-kpi"><b>${(d.klien || []).length}</b>Klien & calon (punya penawaran/proyek)</div>
        <div class="kl-kpi"><b>${rp(r.belum_bayar)}</b>Tagihan belum dibayar</div>
        <div class="kl-kpi"><b>${rp(r.lunas_30_hari)}</b>Lunas 30 hari terakhir</div>
        <div class="kl-kpi"><b>${r.akun || 0}</b>Akun portal aktif · <a href="${PORTAL}" target="_blank" rel="noopener">buka portal ↗</a></div>
      </div>
      <div id="rk-list-klien-layanan"></div>
      </div>
      <div data-sec="performa">${perfHtml(d)}</div>
      <div class="kl-sec" data-sec="katalog">
        <h3>Katalog layanan NADI</h3>
        <div class="kl-sub">${siap} siap jual · ${soon} coming soon. Harga = harga "mulai"; angka final selalu dari penawaran. Sumber yang sama dipakai AI draft balasan (kb/pricing.md).</div>
        <div style="margin:-4px 0 10px"><button class="kl-btn" onclick="klFormPenawaranSemua()">Cetak penawaran semua paket siap jual</button><span class="kl-sub" style="margin-left:6px">Klik kartu layanan untuk detail & penawaran per paket.</span><div id="kl-pnw-semua"></div></div>
        <div class="kl-tabs">
          <button class="${S.lini === 'studio' ? 'on' : ''}" onclick="klLini('studio')">Studio NADI · jasa</button>
          <button class="${S.lini === 'platform' ? 'on' : ''}" onclick="klLini('platform')">NADI Platform · SaaS</button>
        </div>
        ${grup.map((g) => `<div class="kl-grp"><h4>${esc(g)}</h4><div class="kl-cat">${daftar.filter((k) => k.kelompok === g).map((k) => {
          const n = per[k.kode] || {};
          return `<div class="kl-item ${k.status !== 'aktif' ? 'soon' : ''}" role="button" tabindex="0" title="Lihat detail layanan" onclick="klDetail('${k.kode}')" onkeydown="if(event.key==='Enter')klDetail('${k.kode}')"><span class="kl-badge ${k.status}">${LBL[k.status] || k.status}</span>
            <b>${esc(k.nama)}</b>${k.deskripsi ? `<p>${esc(k.deskripsi)}</p>` : '<p></p>'}
            <span class="h">${k.harga_mulai ? rp(k.harga_mulai) + `<small>${MODEL[k.model] || ''}</small>` : '<small>Penawaran khusus</small>'}</span>
            <span class="k">${n.aktif || 0} klien aktif · <u>detail</u></span></div>`;
        }).join('')}</div></div>`).join('')}
      </div>
      <div class="kl-sec" data-sec="klien">
        <h3>Klien, layanan & tagihan</h3>
        <div class="kl-sub">Semua nomor yang punya proyek, penawaran terkirim, layanan, atau tagihan. Nomor-nomor ini bisa masuk ke portal dengan kode OTP WhatsApp.</div>
        ${(d.klien || []).length ? `<table class="kl-tbl"><thead><tr><th>Klien</th><th>Layanan</th><th>Tagihan</th><th>Portal</th><th></th></tr></thead><tbody>
        ${(d.klien || []).map((c) => `<tr>
          <td><b>${esc(c.nama || '-')}</b><br><span style="color:var(--sand-text2)">+${esc(c.wa)}</span>${(c.proyek || []).map((p) => `<br><span class="kl-chip">${esc(p.kode || '')} · ${esc(p.status)}</span>`).join('')}</td>
          <td>${(c.layanan || []).map((l) => `<span class="kl-chip ${l.status === 'aktif' ? 'aktif' : ''}" title="${esc(l.status)}">${esc(l.nama)}${l.nilai ? ' · ' + rp(l.nilai) : ''}</span>`).join('') || '<span style="color:var(--sand-text2)">—</span>'}</td>
          <td>${(c.tagihan || []).slice(0, 4).map((t) => `<div class="kl-tg">${esc(t.nomor)} · ${rp(t.jumlah)} · <span class="s-${t.status}">${esc(t.status)}</span>
            ${['belum', 'menunggu'].includes(t.status) ? `<button class="kl-btn" onclick="klTagihan(${t.id},'tagihan_lunas_manual')" title="Transfer di luar Midtrans">Tandai lunas</button><button class="kl-btn" onclick="klTagihan(${t.id},'tagihan_batal')">Batal</button>` : ''}</div>`).join('') || '<span style="color:var(--sand-text2)">—</span>'}</td>
          <td>${c.akun_aktif ? `<span style="color:#17663a">Aktif</span>${c.login_terakhir ? `<br><span style="color:var(--sand-text2)">login ${esc(tgl(c.login_terakhir))}</span>` : '<br><span style="color:var(--sand-text2)">belum pernah login</span>'}` : '<span style="color:#b42318">Diblokir</span>'}
            <br><button class="kl-btn" onclick="klAkun('${c.wa}', ${!c.akun_aktif})">${c.akun_aktif ? 'Blokir' : 'Aktifkan'}</button></td>
          <td><button class="kl-btn pri" onclick="klForm('${c.wa}','tagihan')">+ Tagihan</button><button class="kl-btn" onclick="klForm('${c.wa}','layanan')">+ Layanan</button></td>
        </tr>${S.buka === c.wa ? `<tr><td colspan="5">${formHtml(c)}</td></tr>` : ''}`).join('')}
        </tbody></table>` : '<div class="kl-sub">Belum ada klien. Klien muncul otomatis setelah penawaran terkirim atau proyek dibuat — atau tambahkan manual di bawah.</div>'}
        <div style="margin-top:12px"><button class="kl-btn" onclick="klForm('baru','layanan')">+ Klien baru (catat layanan)</button></div>
        ${S.buka === 'baru' ? formHtml(null) : ''}
      </div>`;
    if (window.ccTerapkanTab) window.ccTerapkanTab('klien-layanan');
  }

  function perfHtml(d) {
    const P = d.performa || [];
    const tot = P.reduce((a, x) => ({ mrr: a.mrr + Number(x.mrr || 0), p30: a.p30 + Number(x.pendapatan_30 || 0), p: a.p + Number(x.pendapatan || 0), piut: a.piut + Number(x.piutang || 0) }), { mrr: 0, p30: 0, p: 0, piut: 0 });
    const ada = P.filter((x) => Number(x.klien_total) > 0 || Number(x.pendapatan) > 0 || Number(x.piutang) > 0);
    const rows = S.perfSemua ? P.filter((x) => x.status === 'aktif' || ada.includes(x)) : ada;
    const LBL = { aktif: 'Siap jual', akan_datang: 'Coming soon', ide: 'Ide' };
    return `<div class="kl-sec">
      <h3>Performa per layanan</h3>
      <div class="kl-sub">Pendapatan dihitung dari tagihan lunas yang terhubung ke layanan klien. MRR = nilai bulanan/langganan yang sedang aktif.</div>
      <div class="kl-kpis" style="margin-bottom:12px">
        <div class="kl-kpi"><b>${rp(tot.mrr)}</b>Pendapatan berulang / bulan (MRR)</div>
        <div class="kl-kpi"><b>${rp(tot.p30)}</b>Lunas 30 hari (per layanan)</div>
        <div class="kl-kpi"><b>${rp(tot.p)}</b>Total pendapatan tercatat</div>
        <div class="kl-kpi"><b>${rp(tot.piut)}</b>Piutang per layanan</div>
      </div>
      <div class="kl-tabs"><button class="${S.perfSemua ? '' : 'on'}" onclick="klPerf(false)">Yang ada klien (${ada.length})</button><button class="${S.perfSemua ? 'on' : ''}" onclick="klPerf(true)">Semua layanan siap jual</button></div>
      ${rows.length ? `<table class="kl-tbl"><thead><tr><th>Layanan</th><th>Status</th><th>Klien aktif</th><th>Ditawarkan</th><th>MRR</th><th>Nilai kontrak</th><th>Lunas 30 hari</th><th>Total lunas</th><th>Piutang</th></tr></thead><tbody>
        ${rows.map((x) => `<tr><td><b>${esc(x.nama)}</b><br><span style="color:var(--sand-text2)">${x.lini === 'studio' ? 'Studio NADI' : 'NADI Platform'}</span></td>
          <td><span class="kl-badge ${x.status}" style="position:static">${LBL[x.status] || x.status}</span></td>
          <td>${x.klien_aktif}${Number(x.berhenti) ? ` <span style="color:#b42318">(${x.berhenti} berhenti)</span>` : ''}</td><td>${x.ditawarkan}</td>
          <td>${Number(x.mrr) ? rp(x.mrr) : '—'}</td><td>${Number(x.nilai_kontrak) ? rp(x.nilai_kontrak) : '—'}</td>
          <td>${Number(x.pendapatan_30) ? rp(x.pendapatan_30) : '—'}</td><td><b>${Number(x.pendapatan) ? rp(x.pendapatan) : '—'}</b></td><td>${Number(x.piutang) ? rp(x.piutang) : '—'}</td></tr>`).join('')}
      </tbody></table>` : '<div class="kl-sub">Belum ada data. Performa terisi setelah layanan dicatat ke klien (tombol "+ Layanan") dan tagihannya dibuat dari layanan itu.</div>'}
    </div>`;
  }

  function formHtml(c) {
    const kat = (S.d.katalog || []);
    const proj = c ? (c.proyek || []) : [];
    const lay = c ? (c.layanan || []) : [];
    const head = c ? '' : `<div><label>Nomor WA klien<input id="kl-f-wa" placeholder="0812…"></label></div><div><label>Nama usaha / klien<input id="kl-f-nama"></label></div>`;
    if (S.form === 'tagihan') {
      return `<div class="kl-form">
        <div><label>Jenis<select id="kl-f-jenis" onchange="klIsiKet()"><option value="dp">DP 50%</option><option value="pelunasan">Pelunasan</option><option value="bulanan">Bulanan</option><option value="lain">Lainnya</option></select></label></div>
        <div><label>Proyek (opsional)<select id="kl-f-proj"><option value="">—</option>${proj.map((p) => `<option value="${p.id}">${esc(p.kode || '')} · ${esc(p.jenis || '')}</option>`).join('')}</select></label></div>
        <div><label>Layanan (opsional)<select id="kl-f-lay" onchange="klIsiKet()"><option value="">—</option>${lay.map((l) => `<option value="${l.id}" data-nilai="${l.nilai || ''}" data-nama="${esc(l.nama)}">${esc(l.nama)}</option>`).join('')}</select></label></div>
        <div><label>Jumlah (Rp)<input id="kl-f-jumlah" inputmode="numeric" placeholder="2000000"></label></div>
        <div class="full"><label>Keterangan (tampil di portal & Midtrans)<input id="kl-f-ket" maxlength="300" placeholder="DP 50% Website Bisnis"></label></div>
        <div><label>Jatuh tempo<input id="kl-f-tempo" type="date"></label></div>
        <div><label style="display:flex;gap:6px;align-items:center;margin-top:18px"><input id="kl-f-kirim" type="checkbox" checked style="width:auto;margin:0"> Kirim WA ke klien</label></div>
        <div class="full"><button class="kl-btn pri" onclick="klSimpanTagihan('${c ? c.wa : ''}', ${JSON.stringify(c ? c.nama || '' : '').replace(/"/g, '&quot;')})">Buat tagihan</button><button class="kl-btn" onclick="klTutup()">Batal</button><span class="kl-note" id="kl-f-note"></span>
          <div class="kl-sub" style="margin:6px 0 0">Tagihan DP yang terhubung ke proyek: begitu lunas di portal, keputusan "DP sudah masuk" dijalankan otomatis dan produksi dimulai.</div></div>
      </div>`;
    }
    return `<div class="kl-form">${head}
      <div><label>Layanan<select id="kl-f-kode">${['studio', 'platform'].map((ln) => `<optgroup label="${ln === 'studio' ? 'Studio NADI' : 'NADI Platform'}">${kat.filter((k) => k.lini === ln).map((k) => `<option value="${k.kode}" data-harga="${k.harga_mulai || ''}">${esc(k.nama)}${k.status !== 'aktif' ? ' (coming soon)' : ''}</option>`).join('')}</optgroup>`).join('')}</select></label></div>
      <div><label>Status<select id="kl-f-status"><option value="aktif">Aktif</option><option value="penawaran">Ditawarkan</option><option value="selesai">Selesai</option><option value="berhenti">Berhenti</option></select></label></div>
      <div><label>Nilai (Rp)<input id="kl-f-nilai" inputmode="numeric" placeholder="harga deal / per bulan"></label></div>
      <div><label>Mulai<input id="kl-f-mulai" type="date"></label></div>
      <div><label>Berlaku s/d (bulanan)<input id="kl-f-akhir" type="date"></label></div>
      <div><label>Proyek (opsional)<select id="kl-f-proj"><option value="">—</option>${proj.map((p) => `<option value="${p.id}">${esc(p.kode || '')}</option>`).join('')}</select></label></div>
      <div class="full"><button class="kl-btn pri" onclick="klSimpanLayanan('${c ? c.wa : ''}', ${JSON.stringify(c ? c.nama || '' : '').replace(/"/g, '&quot;')})">Simpan layanan</button><button class="kl-btn" onclick="klTutup()">Batal</button><span class="kl-note" id="kl-f-note"></span></div>
    </div>`;
  }

  async function muat() {
    try { S.d = await api('GET'); S.err = ''; } catch (e) { S.err = 'Gagal memuat: ' + e.message; S.d = S.d || { katalog: [], klien: [], per_layanan: [], ringkas: {} }; }
    render();
  }
  const angka = (v) => String(v || '').replace(/\D/g, '');
  async function aksi(body, note) {
    const n = $('kl-f-note'); if (n) n.textContent = 'Menyimpan…';
    try { const r = await api('POST', body); S.buka = null; S.form = null; await muat(); return r; }
    catch (e) { if (n) n.textContent = 'Gagal: ' + e.message; else { S.err = e.message; render(); } return null; }
  }

  const MODEL_LBL = { sekali: 'sekali bayar', bulanan: '/bulan', langganan: '/bulan', khusus: 'penawaran khusus' };
  function ringkasWA(k) {
    const d = k.detail || {};
    const harga = k.harga_mulai ? `mulai ${rp(k.harga_mulai)}${k.model === 'bulanan' || k.model === 'langganan' ? '/bulan' : ''}` : 'sesuai penawaran';
    return [`*${k.nama}* — ${harga}`, d.cocok_untuk ? `Cocok untuk: ${d.cocok_untuk}` : '',
      (d.termasuk || []).length ? 'Termasuk:\n' + d.termasuk.map((x) => '• ' + x).join('\n') : '',
      (d.tidak_termasuk || []).length ? 'Belum termasuk:\n' + d.tidak_termasuk.map((x) => '• ' + x).join('\n') : '',
      (d.tahapan || []).length ? 'Tahapan kerja:\n' + d.tahapan.map((x, i) => `${i + 1}. ${x}`).join('\n') : '',
      d.estimasi && d.estimasi !== '—' ? `Estimasi: ${d.estimasi}` : '', d.pembayaran && d.pembayaran !== '—' ? `Pembayaran: ${d.pembayaran}` : '',
      'Harga final mengikuti penawaran tertulis setelah kebutuhan jelas.'].filter(Boolean).join('\n\n');
  }
  window.klDetail = function (kode) {
    const k = (S.d.katalog || []).find((x) => x.kode === kode); if (!k) return;
    const d = k.detail || {}, n = (S.d.per_layanan || []).find((x) => x.kode === kode) || {};
    const LBL = { aktif: 'Siap jual', akan_datang: 'Coming soon', ide: 'Ide' };
    const li = (arr, c) => (arr || []).map((x) => `<li class="${c}">${esc(x)}</li>`).join('');
    const kv = [['Estimasi', d.estimasi], ['Syarat dari klien', d.syarat], ['Pembayaran', d.pembayaran]].filter((x) => x[1] && x[1] !== '—');
    const rek = (d.rekomendasi || []).map((kd) => (S.d.katalog || []).find((x) => x.kode === kd)).filter((x) => x && x.status === 'aktif');
    const ov = document.createElement('div'); ov.className = 'kl-ov'; ov.id = 'kl-ov';
    ov.innerHTML = `<div class="kl-md" role="dialog" aria-modal="true" aria-label="Detail ${esc(k.nama)}">
      <span class="kl-badge ${k.status}" style="position:static">${LBL[k.status] || k.status}</span>
      <span style="font-size:11.5px;color:var(--sand-text2);margin-left:6px">${k.lini === 'studio' ? 'Studio NADI' : 'NADI Platform'} · ${esc(k.kelompok || '')}</span>
      <h2>${esc(k.nama)}</h2>
      <div class="hg">${k.harga_mulai ? 'mulai ' + rp(k.harga_mulai) + ` <small>${MODEL_LBL[k.model] || ''}</small>` : '<small>Penawaran khusus / belum ada harga</small>'}</div>
      ${d.cocok_untuk ? `<div style="font-size:13.5px;line-height:1.55">${esc(d.cocok_untuk)}</div>` : ''}
      ${(d.termasuk || []).length ? `<h5>Yang didapat</h5><ul>${li(d.termasuk, 'y')}</ul>` : ''}
      ${(d.tidak_termasuk || []).length ? `<h5>Belum termasuk</h5><ul>${li(d.tidak_termasuk, 'n')}</ul>` : ''}
      ${(d.tahapan || []).length ? `<h5>Tahapan kerja</h5><ol class="th" style="margin:0;padding-left:20px">${(d.tahapan || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
      ${kv.length ? `<h5>Ketentuan</h5><div class="kv">${kv.map(([a, b]) => `<span>${a}</span><span>${esc(b)}</span>`).join('')}</div>` : ''}
      ${rek.length ? `<h5>Layanan pendamping yang disarankan</h5><div style="display:flex;flex-wrap:wrap;gap:6px">${rek.map((x) => `<button class="kl-btn" onclick="klTutupDetail();klDetail('${x.kode}')">${esc(x.nama)} · ${x.harga_mulai ? rp(x.harga_mulai) + (x.model === 'bulanan' || x.model === 'langganan' ? '/bln' : '') : 'khusus'}</button>`).join('')}</div>` : ''}
      ${d.catatan ? `<div class="nt">${esc(d.catatan)}</div>` : ''}
      ${!d.cocok_untuk && !(d.termasuk || []).length ? '<div class="kl-sub" style="margin-top:12px">Detail layanan belum diisi.</div>' : ''}
      <div id="kl-pnw"></div>
      <div class="ft"><span class="kl-sub" style="margin:0;flex:1">${n.aktif || 0} klien aktif</span>
        ${k.url ? `<a class="kl-btn" href="${esc(k.url)}" target="_blank" rel="noopener noreferrer">Buka produk ↗</a>` : ''}
        <button class="kl-btn" id="kl-salin">Salin ringkasan untuk WA</button>
        <button class="kl-btn" onclick="klFormPenawaran('${k.kode}')">Buat penawaran</button>
        <button class="kl-btn pri" onclick="klTutupDetail()">Tutup</button></div>
    </div>`;
    ov.addEventListener('click', (e) => { if (e.target === ov) klTutupDetail(); });
    document.body.appendChild(ov);
    const b = $('kl-salin');
    b.onclick = () => navigator.clipboard.writeText(ringkasWA(k)).then(() => { b.textContent = '✓ Tersalin'; setTimeout(() => { b.textContent = 'Salin ringkasan untuk WA'; }, 1800); })
      .catch(() => { b.textContent = 'Gagal menyalin'; });
    document.addEventListener('keydown', escTutup);
    b.focus();
  };
  function escTutup(e) { if (e.key === 'Escape') klTutupDetail(); }
  window.klTutupDetail = function () { const o = $('kl-ov'); if (o) o.remove(); document.removeEventListener('keydown', escTutup); };

  // ── Penawaran per paket (js/penawaran-paket.js) ──
  function formPnw(single, k) {
    return `<div class="kl-form" style="margin-top:14px">
      <div class="full" style="font-weight:600;font-size:12.5px">${single ? 'Penawaran ' + esc(k.nama) : 'Penawaran semua paket siap jual'}</div>
      <div><label>Nama usaha / klien (kosongkan = versi umum)<input id="pn-usaha"></label></div>
      <div><label>Nama PIC (opsional)<input id="pn-pic"></label></div>
      ${single ? `<div><label>Harga penawaran (Rp)<input id="pn-harga" inputmode="numeric" placeholder="${k.harga_mulai || ''} (harga mulai)"></label></div>` : ''}
      <div><label>Penanda tangan<input id="pn-ttd" value="Imam Zoel"></label></div>
      <div class="full"><label>Kebutuhan klien (untuk surat pengantar, opsional)<input id="pn-kebutuhan" placeholder="mis. membuat website bengkel agar mudah ditemukan di Google"></label></div>
      <div class="full"><label style="display:flex;gap:6px;align-items:center"><input id="pn-surat" type="checkbox" checked style="width:auto;margin:0"> Sertakan surat pengantar</label></div>
      <div class="full"><button class="kl-btn pri" onclick="klBuatPenawaran(${single ? `'${k.kode}'` : 'null'})">Buat dokumen</button>
        <span class="kl-sub" style="margin:0 0 0 8px">Terbuka di tab baru, siap cetak / simpan PDF. Tidak tersimpan sebagai penawaran resmi.</span></div>
    </div>`;
  }
  window.klFormPenawaran = function (kode) {
    const el = $('kl-pnw'); if (!el) return;
    if (el.innerHTML) { el.innerHTML = ''; return; }
    const k = (S.d.katalog || []).find((x) => x.kode === kode);
    el.innerHTML = formPnw(true, k);
    $('pn-usaha').focus();
  };
  window.klFormPenawaranSemua = function () {
    const el = $('kl-pnw-semua'); if (!el) return;
    el.innerHTML = el.innerHTML ? '' : formPnw(false);
  };
  window.klBuatPenawaran = function (kode) {
    if (!window.NadiPenawaran) { alert('Modul penawaran belum termuat. Muat ulang halaman.'); return; }
    const kat = S.d.katalog || [];
    const items = kode ? kat.filter((x) => x.kode === kode) : kat.filter((x) => x.lini === 'studio' && x.status === 'aktif');
    const v = (id) => ($(id) ? $(id).value.trim() : '');
    window.NadiPenawaran.buka(items, {
      nama_usaha: v('pn-usaha'), pic: v('pn-pic'), harga: kode ? v('pn-harga').replace(/\D/g, '') : '',
      penanda: v('pn-ttd') || 'Imam Zoel', kebutuhan: v('pn-kebutuhan'), surat: $('pn-surat') ? $('pn-surat').checked : false,
    }, kat);
  };

  window.klInit = function () { css(); render(); muat(); };
  window.klLini = function (l) { S.lini = l; render(); };
  window.klPerf = function (v) { S.perfSemua = v; render(); };
  window.klForm = function (wa, jenis) { S.buka = wa; S.form = jenis; render(); };
  window.klTutup = function () { S.buka = null; S.form = null; render(); };
  window.klIsiKet = function () {
    const j = $('kl-f-jenis').value, sel = $('kl-f-lay'), opt = sel && sel.selectedOptions[0];
    const nama = opt && opt.dataset.nama ? opt.dataset.nama : '', nilai = opt && opt.dataset.nilai ? Number(opt.dataset.nilai) : 0;
    const label = { dp: 'DP 50%', pelunasan: 'Pelunasan 50%', bulanan: 'Biaya bulanan', lain: '' }[j];
    if (nama) $('kl-f-ket').value = [label, nama].filter(Boolean).join(' ');
    if (nilai) $('kl-f-jumlah').value = j === 'dp' || j === 'pelunasan' ? Math.round(nilai / 2) : nilai;
  };
  window.klSimpanTagihan = function (wa, nama) {
    aksi({ op: 'tagihan_buat', wa, nama, jenis: $('kl-f-jenis').value, project_id: $('kl-f-proj').value, layanan_id: $('kl-f-lay').value,
      jumlah: angka($('kl-f-jumlah').value), keterangan: $('kl-f-ket').value, jatuh_tempo: $('kl-f-tempo').value, kirim_wa: $('kl-f-kirim').checked })
      .then((r) => { if (r && r.wa_terkirim === false) { S.err = 'Tagihan dibuat, tapi WA gagal dikirim: ' + (r.wa_error || ''); render(); } });
  };
  window.klSimpanLayanan = function (wa, nama) {
    const w = wa || ($('kl-f-wa') && $('kl-f-wa').value), n = nama || ($('kl-f-nama') && $('kl-f-nama').value);
    aksi({ op: 'layanan_simpan', wa: w, nama: n, kode: $('kl-f-kode').value, status: $('kl-f-status').value, nilai: angka($('kl-f-nilai').value),
      mulai: $('kl-f-mulai').value, berakhir: $('kl-f-akhir').value, project_id: $('kl-f-proj').value });
  };
  window.klTagihan = function (id, op) {
    if (!confirm(op === 'tagihan_batal' ? 'Batalkan tagihan ini?' : 'Tandai lunas (sudah transfer di luar portal)? Jika ini DP proyek, produksi akan dimulai.')) return;
    aksi({ op, id });
  };
  window.klAkun = function (wa, aktif) {
    if (!aktif && !confirm('Blokir akses portal untuk nomor ini? Sesi yang sedang login ikut keluar.')) return;
    aksi({ op: 'akun', wa, aktif });
  };
})();
