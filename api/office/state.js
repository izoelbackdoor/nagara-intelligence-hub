/**
 * Virtual Office — database kantor (Supabase project nagara-command-center).
 *
 * GET  /api/office/state   → keadaan kantor (wajib login dashboard)
 * POST /api/office/state   → laporan dari agen AI (n8n/Hermes), wajib header
 *                            Authorization: Bearer <OFFICE_INGEST_TOKEN>
 *   body: { desk:"hermes", type:"event"|"approval"|"heartbeat",
 *           level?:"info"|"teknis"|"peringatan"|"bahaya", message?:string,
 *           kind?:string, summary?:string, meta?:object }
 *
 * Penawaran:  GET quote-settings | POST quote-settings | GET quotes[?id] | POST quote {op?: save|status|send|duplicate}
 *             GET/POST /penawaran/<token> → quote-view (publik, untuk klien)
 * Helpdesk:   GET tickets[?id] | POST ticket {op?: create|update|reply|from-lead}
 * Outreach NADI (n8n): GET nadi-progress[?lead=<id>] → ringkasan, calon klien, brief, aktivitas / percakapan
 * Konten NADI: GET konten[?id] (hub_konten / hub_konten_detail) | POST konten {op} (hub_konten_aksi)
 * Studio Desain: GET desain[?id] | GET desain-aset?id (HTML mockup, CSP sandbox) | POST desain-aksi {op: buat|putuskan|ulang}
 * Outreach WA: GET outreach-jadwal | POST outreach-jadwal-update (jadwal & draf Nadin/Nara, tanpa kirim WA)
 *
 * Env (server saja): SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OFFICE_INGEST_TOKEN
 */
const { requireAuth, safeEqual, sendJson } = require('../../lib/session');
const { sb } = require('../../lib/supabase');
const { scoreLead, scoreEdukit, normWa, pickWa } = require('../../lib/leads');
const { sendWa } = require('../../lib/wa');
const { handleInbound, logOutbound } = require('../../lib/inbound');
const sales = require('../../lib/sales');
const hd = require('../../lib/helpdesk');
const nadi = require('../../lib/nadi-progress');
const narainbox = require('../../lib/nara-inbox');
const seo = require('../../lib/seo');
const outreachJadwal = require('../../lib/outreach-jadwal');

const LEVELS = ['info', 'teknis', 'peringatan', 'bahaya'];
const clip = (s, n) => String(s ?? '').slice(0, n);

async function readState(res) {
  const units = await sb('office_units?select=key,name,color,zone,description,sort&active=is.true&order=sort');
  const keys = units.map(u => u.key);
  const inList = `in.(${keys.map(k => encodeURIComponent(k)).join(',')})`;
  const [desks, agents, events, approvals] = keys.length ? await Promise.all([
    sb(`office_desks?select=key,unit_key,name,role,kind,tenant,model,supervisor,jobdesc,status,agent_id,last_seen_at,sort&unit_key=${inList}&order=sort`),
    sb('office_agents?select=id,desk_key,name,model,tools,daily_budget_usd,needs_approval,status'),
    sb(`office_events?select=id,unit_key,desk_key,level,message,created_at&unit_key=${inList}&order=created_at.desc&limit=40`),
    sb('office_approvals?select=id,desk_key,kind,summary,status,payload,lead_id,created_at&status=eq.menunggu&order=created_at'),
  ]) : [[], [], [], []];
  const deskKeys = new Set(desks.map(d => d.key));
  return sendJson(res, 200, {
    generated_at: new Date().toISOString(),
    units, desks,
    agents: agents.filter(a => deskKeys.has(a.desk_key)),
    events, approvals: approvals.filter(a => !a.desk_key || deskKeys.has(a.desk_key)),
  });
}

async function ingest(req, res) {
  const token = process.env.OFFICE_INGEST_TOKEN || '';
  const got = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (token.length < 32 || !safeEqual(got, token)) return sendJson(res, 401, { error: 'Token agen tidak valid' });
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  b = b || {};
  const desk = clip(b.desk, 40);
  const rows = await sb(`office_desks?select=key,unit_key,status&key=eq.${encodeURIComponent(desk)}`);
  if (!rows.length) return sendJson(res, 404, { error: `Meja "${desk}" tidak ada` });
  const d = rows[0];
  const now = new Date().toISOString();
  await sb(`office_desks?key=eq.${encodeURIComponent(desk)}`, { method: 'PATCH', body: { last_seen_at: now }, prefer: 'return=minimal' });
  const type = b.type || 'event';
  if (type === 'heartbeat') return sendJson(res, 200, { ok: true });
  if (type === 'approval') {
    if (!b.summary) return sendJson(res, 400, { error: 'summary wajib untuk approval' });
    await sb('office_approvals', { method: 'POST', prefer: 'return=minimal', body: { desk_key: desk, kind: clip(b.kind || 'lainnya', 40), summary: clip(b.summary, 500) } });
    await sb('office_events', { method: 'POST', prefer: 'return=minimal', body: { unit_key: d.unit_key, desk_key: desk, level: 'info', message: clip(`Minta persetujuan (${b.kind || 'lainnya'}): ${b.summary}`, 500) } });
    return sendJson(res, 200, { ok: true });
  }
  if (!b.message) return sendJson(res, 400, { error: 'message wajib' });
  const meta = b.meta && typeof b.meta === 'object' && JSON.stringify(b.meta).length < 4000 ? b.meta : {};
  await sb('office_events', { method: 'POST', prefer: 'return=minimal', body: { unit_key: d.unit_key, desk_key: desk, level: LEVELS.includes(b.level) ? b.level : 'info', message: clip(b.message, 500), meta } });
  return sendJson(res, 200, { ok: true });
}

// ── CRM: calon klien ─────────────────────────────────────────────
const LEAD_STATUS = ['baru', 'draft', 'dihubungi', 'membalas', 'tertarik', 'deal', 'tidak_tertarik', 'jangan_hubungi'];
const DAILY_SEND_CAP = 20;

const PRODUCTS = ['nadi', 'edukit'];
async function readLeads(req, res) {
  const q = req.query || {};
  const product = PRODUCTS.includes(q.product) ? q.product : 'nadi';
  const limit = Math.min(Math.max(parseInt(q.limit) || 50, 1), 200);
  const offset = Math.max(parseInt(q.offset) || 0, 0);
  const f = ['select=id,product,name,wa,email,city,category,segment,priority,data_quality,website,contact_person,score,score_reason,has_website,prospect_level,status,last_contacted_at',
    `product=eq.${product}`, 'order=score.desc,id.asc', `limit=${limit}`, `offset=${offset}`];
  if (q.status && LEAD_STATUS.includes(q.status)) f.push(`status=eq.${q.status}`);
  if (q.category) f.push(`or=(category.eq.${encodeURIComponent(q.category)},segment.eq.${encodeURIComponent(q.category)})`);
  if (q.q) { const t = encodeURIComponent(`*${String(q.q).replace(/[*,()]/g, ' ').slice(0, 60)}*`); f.push(`and=(or(name.ilike.${t},city.ilike.${t}))`); }
  const since = new Date(Date.now() - 864e5).toISOString();
  const [rows, stats, made, queued] = await Promise.all([sb('crm_leads?' + f.join('&')), sb(`crm_product_stats?select=category,status,n,avg_score&product=eq.${product}`),
    sb(`office_approvals?select=id&kind=eq.outreach&created_at=gte.${since}`), sb('office_approvals?select=id&kind=eq.outreach&status=eq.menunggu')]);
  // Sama dengan batas di lib/agents/usul.js (20 draf/24 jam, 20 menunggu).
  const capacity = { made_24h: made.length, queued: queued.length, room: Math.max(0, Math.min(20 - made.length, 20 - queued.length)) };
  return sendJson(res, 200, { product, rows, stats, limit, offset, capacity });
}

async function airtableAll(token, base, table, onRecord) {
  let offset;
  do {
    const u = new URL(`https://api.airtable.com/v0/${base}/${table}`);
    u.searchParams.set('pageSize', '100'); if (offset) u.searchParams.set('offset', offset);
    const r = await fetch(u, { headers: { Authorization: `Bearer ${token}` } });
    const j = await r.json();
    if (!r.ok) throw new Error(`Airtable ${base} ${r.status}: ${j.error?.message || j.error?.type || j.error || 'gagal'}`);
    for (const rec of j.records || []) await onRecord(rec);
    offset = j.offset;
  } while (offset);
}

// Sumber data calon klien. NADI = UMKM (Nagara CRM); EduKit = lembaga training (Nagara EduKit — Pipeline Prospek).
const SOURCES = {
  nadi: () => ({ base: process.env.CRM_AIRTABLE_BASE || 'apprX0HpneI5lcqOP', table: process.env.CRM_AIRTABLE_TABLE || 'tbl7HTgx2LtFt6j9V',
    map: (rec) => {
      const f = rec.fields || {};
      const name = String(f['Nama'] || f['Perusahaan / Bisnis'] || '').trim();
      if (!name) return null;
      return { name, wa: normWa(f['No WA']), phone_raw: f['No WA'] ? String(f['No WA']).slice(0, 120) : null, email: f['Email Kontak'] || null,
        business: f['Perusahaan / Bisnis'] || null, city: f['Kota'] || null, category: f['Kategori Blast'] || null,
        notes: String(f['Catatan'] || '').slice(0, 1000),
        ...scoreLead({ notes: f['Catatan'] || '', category: f['Kategori Blast'] || '', wa: f['No WA'], city: f['Kota'] || '' }) };
    } }),
  edukit: () => ({ base: process.env.EDUKIT_AIRTABLE_BASE || 'appo57WuaPrR0zICH', table: process.env.EDUKIT_AIRTABLE_TABLE || 'tblYDHGjCyk9tNrmH',
    map: (rec) => {
      const f = rec.fields || {};
      const name = String(f['Nama Lembaga'] || '').trim();
      if (!name) return null;
      const phoneRaw = String(f['Telepon/WA'] || '');
      const wa = pickWa(phoneRaw);
      const notes = String(f['Catatan'] || '');
      return { name, wa, phone_raw: phoneRaw.slice(0, 120) || null, email: f['Email'] || null, business: name,
        city: f['Kota'] || null, category: f['Segmen'] || null, segment: f['Segmen'] || null, priority: f['Prioritas'] || null,
        data_quality: f['Kualitas Data'] || null, website: f['Website'] || null, contact_person: f['Contact Person'] || null,
        has_website: f['Website'] ? true : null, notes: notes.slice(0, 1000),
        ...scoreEdukit({ priority: f['Prioritas'], quality: f['Kualitas Data'], segment: f['Segmen'], wa, email: f['Email'], contact: f['Contact Person'], notes, phoneRaw }) };
    } }),
};

async function syncLeads(b, res) {
  const token = process.env.AIRTABLE_API_KEY || process.env.AIRTABLE_TOKEN;
  if (!token) return sendJson(res, 500, { error: 'Token Airtable belum di-set' });
  const which = PRODUCTS.includes(b.product) ? [b.product] : PRODUCTS;
  const result = {}, errors = {};
  for (const product of which) {
    const src = SOURCES[product]();
    let total = 0, batch = [];
    const flush = async () => {
      if (!batch.length) return;
      await sb('crm_leads?on_conflict=airtable_id', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: batch });
      total += batch.length; batch = [];
    };
    try {
      await airtableAll(token, src.base, src.table, async (rec) => {
        const row = src.map(rec); if (!row) return;
        row.name = row.name.slice(0, 200);
        batch.push({ airtable_id: rec.id, product, source_base: src.base, ...row, updated_at: new Date().toISOString() });
        if (batch.length >= 500) await flush();
      });
      await flush();
      result[product] = total;
    } catch (e) { errors[product] = e.message; }
  }
  const label = { nadi: 'NADI', edukit: 'EduKit' };
  const msg = Object.entries(result).map(([k, n]) => `${label[k]} ${n}`).join(', ');
  await sb('office_events', { method: 'POST', prefer: 'return=minimal', body: { unit_key: 'inti', level: Object.keys(errors).length ? 'peringatan' : 'info',
    message: `Sinkron calon klien dari Airtable: ${msg || '0'} kontak diperbarui & diberi skor.${Object.keys(errors).length ? ' Gagal: ' + Object.keys(errors).map(k => label[k]).join(', ') : ''}`.slice(0, 500) } });
  return sendJson(res, Object.keys(result).length ? 200 : 502, { ok: !Object.keys(errors).length, result, errors });
}

async function updateLead(b, res) {
  const id = parseInt(b.id); if (!id || !LEAD_STATUS.includes(b.status)) return sendJson(res, 400, { error: 'id/status tidak valid' });
  await sb(`crm_leads?id=eq.${id}`, { method: 'PATCH', prefer: 'return=minimal', body: { status: b.status, updated_at: new Date().toISOString() } });
  return sendJson(res, 200, { ok: true });
}

// ── Hari Ini: semua yang menunggu keputusan pemilik, dari semua tim ──
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const rpc = (fn, body) => sb(`rpc/${fn}`, { method: 'POST', body: body || {} });

// Approval Produksi (office_approvals berproyek) dijalankan oleh prod_aksi di database — satu logika
// yang sama dengan link Telegram, supaya status proyek, tugas, dan antrean WA ikut bergerak.
async function decideProd(id, aksi, nilai) {
  if (!UUID_RE.test(String(id))) return { status: 400, body: { error: 'id tidak valid' } };
  if (!['setuju', 'tolak'].includes(aksi)) return { status: 400, body: { error: 'aksi harus setuju/tolak' } };
  const a = (await sb(`office_approvals?select=id,token,project_id&id=eq.${id}`))[0];
  if (!a || !a.project_id) return { status: 404, body: { error: 'Persetujuan produksi tidak ditemukan' } };
  const r = await rpc('prod_aksi', { p_id: a.id, p_token: a.token, p_aksi: aksi, p_nilai: nilai ? String(nilai).slice(0, 4000) : null });
  return { status: r?.ok ? 200 : 409, body: r?.ok ? { ok: true, info: r.info } : { error: r?.info || 'Gagal' } };
}

// Follow-up Sales: kirim WA langsung dari server (Fonnte), lalu catat hasilnya lewat RPC yang sama dengan n8n.
async function decideFollowup(id, aksi, pesan) {
  const fid = parseInt(id);
  if (!fid || !['kirim', 'lewati'].includes(aksi)) return { status: 400, body: { error: 'id/aksi tidak valid' } };
  const f = (await sb(`sales_followups?select=id,approve_token,status&id=eq.${fid}`))[0];
  if (!f) return { status: 404, body: { error: 'Follow-up tidak ditemukan' } };
  if (f.status !== 'menunggu_persetujuan') return { status: 409, body: { error: 'Follow-up ini sudah berstatus ' + f.status } };
  if (aksi === 'kirim' && pesan != null && String(pesan).trim()) await rpc('hub_followup_ubah', { p_id: fid, p_pesan: String(pesan) });
  const r = await rpc('sales_followup_aksi', { p_id: fid, p_token: f.approve_token, p_aksi: aksi });
  if (!r?.ok) return { status: 409, body: { error: r?.info || 'Gagal' } };
  if (!r.kirim) return { status: 200, body: { ok: true, info: r.info } };
  let sent;
  try { sent = await sendWa(r.wa, r.pesan); }
  catch (e) {
    await rpc('sales_followup_result', { p_id: fid, p_ok: false, p_pesan: r.pesan, p_ref: null, p_reason: String(e.message).slice(0, 300) });
    return { status: 502, body: { error: 'Gagal kirim WA: ' + e.message } };
  }
  await rpc('sales_followup_result', { p_id: fid, p_ok: true, p_pesan: r.pesan, p_ref: String(sent?.id?.[0] ?? sent?.id ?? '').slice(0, 80) || null, p_reason: null });
  return { status: 200, body: { ok: true, info: r.info } };
}

// ── Konten NADI (tim Marketing): minta materi, keputusan draf, tandai terbit ──
const KONTEN_OP = ['minta', 'setujui', 'revisi', 'tolak', 'setujui_semua', 'terbit', 'mulai_minggu', 'arahan', 'buffer', 'buffer_channel'];
async function kontenAksi(b, res) {
  if (!KONTEN_OP.includes(b.op)) return sendJson(res, 400, { error: 'Aksi tidak dikenal' });
  if (JSON.stringify(b).length > 8000) return sendJson(res, 413, { error: 'Isian terlalu panjang' });
  if (b.op === 'buffer_channel') {                                   // id = channelId Buffer, bukan uuid
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(String(b.id || ''))) return sendJson(res, 400, { error: 'id channel tidak valid' });
  } else for (const k of ['id', 'rencana_id']) if (b[k] != null && !UUID_RE.test(String(b[k]))) return sendJson(res, 400, { error: k + ' tidak valid' });
  const r = await rpc('hub_konten_aksi', { p: b });
  return sendJson(res, r?.ok ? 200 : 409, r?.ok ? r : { error: r?.info || 'Gagal' });
}

// ── Iklan Meta (RPC hub_iklan*, migrasi 20261024_iklan_meta.sql) — hanya baca dari Meta; keputusan dicatat ──
const IKLAN_OP = ['analisis', 'rekomendasi', 'peringatan', 'budget', 'pixel'];
async function iklanAksi(b, res) {
  if (!IKLAN_OP.includes(b.op)) return sendJson(res, 400, { error: 'Aksi tidak dikenal' });
  if (JSON.stringify(b).length > 2000) return sendJson(res, 413, { error: 'Isian terlalu panjang' });
  if (b.op === 'rekomendasi') {
    if (!UUID_RE.test(String(b.id || ''))) return sendJson(res, 400, { error: 'id tidak valid' });
    if (!Number.isInteger(Number(b.idx)) || !['dijalankan', 'diabaikan', 'batal'].includes(b.status)) return sendJson(res, 400, { error: 'Isian tidak valid' });
  }
  if (b.op === 'peringatan' && !/^\d{1,12}$/.test(String(b.id || ''))) return sendJson(res, 400, { error: 'id tidak valid' });
  if (b.op === 'pixel' && (!/^\d{0,20}$/.test(String(b.pixel_id ?? '')) || !/^[A-Za-z0-9]{0,20}$/.test(String(b.test_event_code ?? '')))) return sendJson(res, 400, { error: 'Pixel ID harus angka; kode uji huruf/angka' });
  const r = await rpc('hub_iklan_aksi', { p: b });
  return sendJson(res, r?.ok ? 200 : 409, r?.ok ? r : { error: r?.info || 'Gagal' });
}

// ── Sumber klien / link pelacak (RPC hub_sumber*, migrasi 20261024_link_pelacak.sql) ──
const SUMBER_OP = ['buat', 'nonaktif', 'aktif'];
const TGL_RE = /^\d{4}-\d{2}-\d{2}$/;
async function sumberAksi(b, res) {
  if (!SUMBER_OP.includes(b.op)) return sendJson(res, 400, { error: 'Aksi tidak dikenal' });
  if (JSON.stringify(b).length > 2000) return sendJson(res, 413, { error: 'Isian terlalu panjang' });
  if (b.op !== 'buat' && !/^\d{1,12}$/.test(String(b.id || ''))) return sendJson(res, 400, { error: 'id tidak valid' });
  const r = await rpc('hub_sumber_aksi', { p: b });
  return sendJson(res, r?.ok ? 200 : 409, r?.ok ? r : { error: r?.info || 'Gagal' });
}

// ── Studio Desain (RPC hub_desain*, migrasi 20261023_hub_04_desain.sql) ──
// HTML mockup buatan agen disajikan dengan CSP sandbox: skripnya jalan, tapi di origin terisolasi
// sehingga tidak bisa membaca cookie sesi dashboard.
async function desainAset(id, res) {
  if (!UUID_RE.test(String(id || ''))) return sendJson(res, 400, { error: 'id tidak valid' });
  const r = await rpc('hub_desain_aset', { p_asset: id });
  res.statusCode = r?.ok ? 200 : 404;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.setHeader('Content-Security-Policy', 'sandbox allow-scripts allow-popups');
  return res.end(r?.ok ? String(r.html || '') : '<!doctype html><meta charset="utf-8"><p style="font-family:sans-serif">Aset tidak ditemukan.</p>');
}

const DESAIN_JENIS = ['uiux', 'brand', 'konten', 'motion'];
async function desainAksi(b, res) {
  const op = String(b.op || '');
  if (op === 'buat') {
    const j = b.job || {};
    const jenis = (Array.isArray(j.jenis) ? j.jenis : []).filter(x => DESAIN_JENIS.includes(x));
    if (!jenis.length) return sendJson(res, 400, { error: 'Pilih minimal satu jenis pekerjaan.' });
    const deskripsi = clip(j.deskripsi, 3000).trim();
    if (deskripsi.length < 10) return sendJson(res, 400, { error: 'Tulis permintaan detail (minimal 10 karakter).' });
    if (j.brief_id && !UUID_RE.test(String(j.brief_id))) return sendJson(res, 400, { error: 'Brief tidak valid' });
    const wa = j.no_wa ? normWa(j.no_wa) : null;
    if (j.no_wa && !wa) return sendJson(res, 400, { error: 'Nomor WA klien tidak valid' });
    const r = await rpc('hub_desain_aksi', { p: { op: 'buat', job: {
      jenis, brief_id: j.brief_id || null, judul: clip(j.judul, 160) || null, nama_usaha: clip(j.nama_usaha, 120) || null,
      nama_klien: clip(j.nama_klien, 120) || null, no_wa: wa,
      input: { deskripsi, referensi: clip(j.referensi, 500), platform_ukuran: clip(j.platform, 300),
               jumlah: clip(j.jumlah, 300), tenggat: /^\d{4}-\d{2}-\d{2}$/.test(String(j.tenggat || '')) ? j.tenggat : '' },
    } } });
    return r?.ok ? sendJson(res, 200, { ok: true, id: r.job_id, kode: r.kode, info: `${r.kode} masuk antrean Art Director.` })
      : sendJson(res, 400, { error: r?.pesan || 'Gagal membuat job' });
  }
  if (!UUID_RE.test(String(b.id || ''))) return sendJson(res, 400, { error: 'id tidak valid' });
  if (op === 'ulang') {
    const r = await rpc('hub_desain_aksi', { p: { op, id: b.id } });
    return r?.ok ? sendJson(res, 200, { ok: true, info: r.pesan }) : sendJson(res, 409, { error: r?.pesan || 'Gagal' });
  }
  if (op !== 'putuskan' || !['setujui', 'revisi', 'tolak'].includes(b.aksi)) return sendJson(res, 400, { error: 'aksi tidak valid' });
  const r = await rpc('hub_desain_aksi', { p: { op, id: b.id, aksi: b.aksi, catatan: clip(b.catatan, 2000) } });
  if (!r?.ok) return sendJson(res, 409, { error: r?.pesan || 'Gagal' });
  // Disetujui + ada nomor klien → kirim link pratinjau via Fonnte dari server (pesan sudah tercatat di crm_messages oleh RPC)
  if (r.wa && r.pesan_wa) {
    try { await sendWa(r.wa, r.pesan_wa); }
    catch (e) {
      await sb('office_events', { method: 'POST', prefer: 'return=minimal', body: { unit_key: 'desain', desk_key: 'desain-ad', level: 'peringatan', message: `${r.kode}: disetujui, tapi WA ke klien gagal: ${e.message}`.slice(0, 500) } });
      return sendJson(res, 200, { ok: true, info: `${r.kode} disetujui, tapi WA gagal terkirim (${e.message}). Kirim link klien manual.` });
    }
  }
  return sendJson(res, 200, { ok: true, info: r.pesan });
}

async function putuskan(b, res) {
  const r = b.sumber === 'prod' ? await decideProd(b.id, b.aksi, b.nilai)
    : b.sumber === 'followup' ? await decideFollowup(b.id, b.aksi, b.pesan)
      : { status: 400, body: { error: 'sumber tidak dikenal' } };
  return sendJson(res, r.status, r.body);
}

async function decideApproval(b, res) {
  const rows = await sb(`office_approvals?select=id,desk_key,kind,summary,status,payload,lead_id,project_id&id=eq.${encodeURIComponent(b.id)}`);
  const a = rows[0];
  if (!a) return sendJson(res, 404, { error: 'Persetujuan tidak ditemukan' });
  if (a.status !== 'menunggu') return sendJson(res, 409, { error: 'Sudah diputuskan sebelumnya' });
  // Approval Produksi: jangan sekadar ditandai disetujui — jalankan aksinya (DP, kirim WA, UAT, dst.)
  if (a.project_id) {
    const r = await decideProd(a.id, b.decision === 'tolak' ? 'tolak' : b.decision === 'setuju' ? 'setuju' : '', b.value || b.note);
    return sendJson(res, r.status, r.body);
  }
  const now = new Date().toISOString();
  const unit = ['outreach', 'penawaran'].includes(a.kind) ? 'studio' : null;
  if (b.decision === 'tolak') {
    await sb(`office_approvals?id=eq.${a.id}`, { method: 'PATCH', prefer: 'return=minimal', body: { status: 'ditolak', note: String(b.note || '').slice(0, 300), decided_at: now } });
    if (a.lead_id && a.kind === 'outreach') await sb(`crm_leads?id=eq.${a.lead_id}`, { method: 'PATCH', prefer: 'return=minimal', body: { status: b.block ? 'jangan_hubungi' : 'baru', updated_at: now } });
    if (a.kind === 'penawaran' && a.payload?.quote_id) await sales.markBackToDraft(a.payload.quote_id);
    await sb('office_events', { method: 'POST', prefer: 'return=minimal', body: { unit_key: unit, desk_key: a.desk_key, level: 'info', message: `Ditolak Anda: ${a.summary}`.slice(0, 500) } });
    return sendJson(res, 200, { ok: true, status: 'ditolak' });
  }
  if (b.decision !== 'setuju') return sendJson(res, 400, { error: 'decision harus setuju/tolak' });
  if (a.kind === 'outreach') {
    const since = new Date(Date.now() - 864e5).toISOString();
    const sent = await sb(`office_approvals?select=id&kind=eq.outreach&status=eq.disetujui&decided_at=gte.${since}`);
    if (sent.length >= DAILY_SEND_CAP) return sendJson(res, 429, { error: `Batas kirim harian ${DAILY_SEND_CAP} pesan tercapai — lanjut besok supaya nomor WA aman.` });
    const lead = a.lead_id ? (await sb(`crm_leads?select=id,wa,status&id=eq.${a.lead_id}`))[0] : null;
    if (!lead || !lead.wa) return sendJson(res, 400, { error: 'Nomor WA calon klien tidak valid' });
    if (lead.status === 'jangan_hubungi') return sendJson(res, 400, { error: 'Kontak ini ditandai jangan dihubungi' });
    const message = String(b.message || a.payload?.message || '').trim().slice(0, 1000);
    if (!message) return sendJson(res, 400, { error: 'Pesan kosong' });
    try { await sendWa(lead.wa, message); }
    catch (e) {
      await sb('office_events', { method: 'POST', prefer: 'return=minimal', body: { unit_key: unit, desk_key: a.desk_key, level: 'peringatan', message: `Gagal kirim WA: ${e.message}`.slice(0, 500) } });
      return sendJson(res, 502, { error: 'Gagal kirim WA: ' + e.message });
    }
    await sb(`office_approvals?id=eq.${a.id}`, { method: 'PATCH', prefer: 'return=minimal', body: { status: 'disetujui', decided_at: now, payload: { ...(a.payload || {}), message, sent_at: now } } });
    await sb(`crm_leads?id=eq.${lead.id}`, { method: 'PATCH', prefer: 'return=minimal', body: { status: 'dihubungi', last_contacted_at: now, updated_at: now } });
    await logOutbound({ lead_id: lead.id, wa: lead.wa, text: message, channel: 'fonnte', meta: { approval_id: a.id } });
    await sb('office_events', { method: 'POST', prefer: 'return=minimal', body: { unit_key: unit, desk_key: a.desk_key, level: 'info', message: `Disetujui & terkirim via WA: ${a.summary}`.slice(0, 500) } });
    return sendJson(res, 200, { ok: true, status: 'terkirim' });
  }
  if (a.kind === 'penawaran') {
    const wa = normWa(a.payload?.wa);
    if (!wa) return sendJson(res, 400, { error: 'Nomor WA klien tidak valid' });
    if (a.lead_id) {
      const l = (await sb(`crm_leads?select=status&id=eq.${a.lead_id}`))[0];
      if (l?.status === 'jangan_hubungi') return sendJson(res, 400, { error: 'Kontak ini ditandai jangan dihubungi' });
    }
    const message = String(b.message || a.payload?.message || '').trim().slice(0, 1500);
    if (!message) return sendJson(res, 400, { error: 'Pesan kosong' });
    try { await sendWa(wa, message); }
    catch (e) {
      await sb('office_events', { method: 'POST', prefer: 'return=minimal', body: { unit_key: unit, desk_key: a.desk_key, level: 'peringatan', message: `Gagal kirim penawaran via WA: ${e.message}`.slice(0, 500) } });
      return sendJson(res, 502, { error: 'Gagal kirim WA: ' + e.message });
    }
    await sb(`office_approvals?id=eq.${a.id}`, { method: 'PATCH', prefer: 'return=minimal', body: { status: 'disetujui', decided_at: now, payload: { ...(a.payload || {}), message, sent_at: now } } });
    await sales.markSent(a.payload.quote_id, now);
    if (a.lead_id) {
      await sb(`crm_leads?id=eq.${a.lead_id}&status=in.(baru,draft,dihubungi,membalas)`, { method: 'PATCH', prefer: 'return=minimal', body: { status: 'tertarik', last_contacted_at: now, updated_at: now } });
      await logOutbound({ lead_id: a.lead_id, wa, text: message, channel: 'fonnte', meta: { approval_id: a.id, quote_id: a.payload.quote_id } });
    }
    await sb('office_events', { method: 'POST', prefer: 'return=minimal', body: { unit_key: unit, desk_key: a.desk_key, level: 'info', message: `Disetujui & terkirim via WA: ${a.summary}`.slice(0, 500) } });
    return sendJson(res, 200, { ok: true, status: 'terkirim' });
  }
  await sb(`office_approvals?id=eq.${a.id}`, { method: 'PATCH', prefer: 'return=minimal', body: { status: 'disetujui', decided_at: now, note: String(b.note || '').slice(0, 300) } });
  await sb('office_events', { method: 'POST', prefer: 'return=minimal', body: { unit_key: unit, desk_key: a.desk_key, level: 'info', message: `Disetujui Anda: ${a.summary}`.slice(0, 500) } });
  return sendJson(res, 200, { ok: true, status: 'disetujui' });
}


// ── Percakapan WA ────────────────────────────────────────────────
const CONVO_STATUS = ['dihubungi', 'membalas', 'tertarik', 'deal', 'tidak_tertarik', 'jangan_hubungi'];
async function readConversations(req, res) {
  const q = req.query || {};
  const f = [`select=id,product,name,wa,city,category,segment,status,score,last_contacted_at,updated_at,contact_person`,
    `status=in.(${CONVO_STATUS.join(',')})`, 'order=updated_at.desc', 'limit=100'];
  if (['nadi', 'edukit'].includes(q.product)) f.push(`product=eq.${q.product}`);
  const leads = await sb('crm_leads?' + f.join('&'));
  const ids = leads.map(l => l.id);
  const msgs = ids.length ? await sb(`crm_messages?select=id,lead_id,direction,channel,body,created_at&lead_id=in.(${ids.join(',')})&order=created_at&limit=2000`) : [];
  const byLead = {};
  for (const m of msgs) (byLead[m.lead_id] = byLead[m.lead_id] || []).push(m);
  const unmatched = await sb('crm_messages?select=id,wa,direction,channel,body,created_at&lead_id=is.null&direction=eq.in&order=created_at.desc&limit=30');
  return sendJson(res, 200, {
    channels: {
      fonnte: { connected: !!process.env.FONNTE_TOKEN, role: 'Outreach awal (lewat antrean persetujuan)' },
      cloud_api: { connected: !!process.env.WACRM_URL, url: process.env.WACRM_URL || null, role: 'Percakapan lanjutan & inbound iklan (wacrm · WhatsApp Cloud API)' },
    },
    conversations: leads.map(l => ({ ...l, messages: byLead[l.id] || [] })),
    unmatched,
  });
}

// ── Langganan & kuota alat NGI (js/langganan-ui.js). Fonnte dicek otomatis lewat API /device (token device). ──
async function cekFonnte() {
  const token = process.env.FONNTE_TOKEN;
  if (!token) return { status_teks: 'FONNTE_TOKEN belum di-set' };
  const r = await fetch('https://api.fonnte.com/device', { method: 'POST', headers: { Authorization: token }, signal: AbortSignal.timeout(8000) });
  const j = await r.json().catch(() => ({}));
  if (!j.status) return { status_teks: 'Gagal cek: ' + clip(j.reason || 'HTTP ' + r.status, 80) };
  let exp = null;
  if (j.expired) {
    const e = String(j.expired).trim();
    const d = /^\d{9,11}$/.test(e) ? new Date(Number(e) * 1000) : new Date(e);
    if (!isNaN(d)) exp = d.toISOString();
  }
  const kuota = /^\d+$/.test(String(j.quota ?? '').trim()) ? String(j.quota).trim() : '';
  return {
    paket: clip(j.package || '', 60), kuota_sisa: kuota, kadaluarsa: exp || '',
    status_teks: clip([j.device_status, j.device ? '+' + j.device : '', kuota ? '' : (j.quota ? 'kuota: ' + j.quota : '')].filter(Boolean).join(' · '), 120),
  };
}
async function langganan(req, res) {
  let d = await rpc('hub_langganan');
  const f = (d.daftar || []).find((x) => x.auto_kode === 'fonnte');
  const basi = !f || !f.cek_terakhir || Date.now() - new Date(f.cek_terakhir).getTime() > 30 * 60 * 1000;
  if (f && (basi || req.query?.cek === '1')) {
    try { await rpc('ngi_langganan_auto', { p_kode: 'fonnte', p: await cekFonnte() }); }
    catch (e) { await rpc('ngi_langganan_auto', { p_kode: 'fonnte', p: { status_teks: 'Gagal cek: ' + clip(e.message, 80) } }).catch(() => {}); }
    d = await rpc('hub_langganan');
  }
  return sendJson(res, 200, d);
}

// ── Klien & layanan + portal klien (js/klien-ui.js) ──
const KLIEN_OPS = ['tagihan_buat', 'tagihan_batal', 'tagihan_lunas_manual', 'layanan_simpan', 'akun'];
async function klienAksi(b, res) {
  if (!KLIEN_OPS.includes(b.op)) return sendJson(res, 400, { error: 'op tidak dikenal' });
  const p = { ...b };
  if (p.wa) p.wa = normWa(p.wa);
  delete p.kirim_wa;
  const r = await rpc('hub_klien_aksi', { p });
  if (!r || !r.ok) return sendJson(res, 400, { error: (r && r.info) || 'Gagal menyimpan' });
  // Kirim pemberitahuan tagihan hanya bila pemilik mencentang "kirim WA" (klik pemilik = persetujuan).
  if (b.op === 'tagihan_buat' && b.kirim_wa && r.tagihan) {
    const t = r.tagihan;
    const url = process.env.KLIEN_PORTAL_URL || 'https://klien.nagaraku.id';
    const teks = `Halo ${t.nama_klien}, tagihan NADI *${t.nomor}* sudah tersedia:\n${t.keterangan} — Rp${Number(t.jumlah).toLocaleString('id-ID')}\n\nLihat & bayar (QRIS, VA, e-wallet) di ${url}\nMasuk dengan nomor WhatsApp ini.`;
    try { await sendWa(t.wa, teks); await logOutbound({ lead_id: null, wa: t.wa, text: teks, meta: { oleh: 'pemilik', jenis: 'tagihan' } }); r.wa_terkirim = true; }
    catch (e) { r.wa_terkirim = false; r.wa_error = e.message; }
  }
  return sendJson(res, 200, r);
}

// ── Laporan SEO klien — js/seo-ui.js (data Google: lib/seo.js; portal klien membaca klien_seo) ──
const SEO_OPS = ['situs_simpan', 'gbp_simpan', 'laporan_simpan', 'laporan_terbit', 'laporan_tarik', 'sinkron', 'teknis', 'draf_ai'];
async function seoAksi(b, res) {
  if (!SEO_OPS.includes(b.op)) return sendJson(res, 400, { error: 'op tidak dikenal' });
  if (b.op === 'teknis') {                                                   // PageSpeed + URL Inspection halaman penting situs ini
    const id = Number(b.id);
    if (!id) return sendJson(res, 400, { error: 'id situs wajib' });
    try { return sendJson(res, 200, await seo.cekTeknis({ situsId: id, limit: 6, batasMs: 50000 })); }
    catch (e) { return sendJson(res, e.status || 500, { error: e.message }); }
  }
  if (b.op === 'draf_ai') {                                                  // draf laporan oleh Claude — tetap draf, terbit = klik pemilik
    const id = Number(b.situs_id), bulan = String(b.bulan || '');
    if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(bulan)) return sendJson(res, 400, { error: 'situs_id & bulan (YYYY-MM-01) wajib' });
    try { return sendJson(res, 200, await seo.drafLaporan(id, bulan)); }
    catch (e) { return sendJson(res, e.status || 500, { error: e.message }); }
  }
  if (b.op === 'sinkron') {
    const id = Number(b.id) || null;
    try { return sendJson(res, 200, await seo.sinkronSemua({ id, batasMs: 45000 })); }
    catch (e) { return sendJson(res, e.status || 500, { error: e.message }); }
  }
  const p = { ...b };
  delete p.kirim_wa;
  if (p.op === 'situs_simpan') {
    p.wa = normWa(p.wa);
    for (const k of ['kata_kunci', 'halaman_penting', 'pesaing']) {
      if (typeof p[k] === 'string') p[k] = p[k].split(/\n|,/).map((x) => x.trim()).filter(Boolean);
    }
  }
  if (p.op === 'laporan_simpan') delete p.hanya_draf;                       // hanya untuk draf otomatis dari server
  const r = await rpc('hub_seo_aksi', { p });
  if (!r || !r.ok) return sendJson(res, 400, { error: (r && r.info) || 'Gagal menyimpan' });
  // Kabari klien hanya bila pemilik mencentang "kirim WA" saat menerbitkan (klik pemilik = persetujuan).
  if (b.op === 'laporan_terbit' && b.kirim_wa && r.situs && r.laporan) {
    const url = process.env.KLIEN_PORTAL_URL || 'https://klien.nagaraku.id';
    const bln = new Date(r.laporan.bulan).toLocaleDateString('id-ID', { month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });
    const teks = `Halo ${r.situs.nama || ''}, laporan SEO ${r.situs.domain} bulan ${bln} sudah tersedia.\n\nLihat di ${url} (menu Laporan SEO) — masuk dengan nomor WhatsApp ini. Laporan bisa diunduh sebagai PDF.`;
    try { await sendWa(r.situs.wa, teks); await logOutbound({ lead_id: null, wa: r.situs.wa, text: teks, meta: { oleh: 'pemilik', jenis: 'laporan_seo' } }); r.wa_terkirim = true; }
    catch (e) { r.wa_terkirim = false; r.wa_error = e.message; }
  }
  return sendJson(res, 200, r);
}

// ── Inbox WA NADI (+ Nara) — js/inbox-wa.js ──
async function waInbox(req, res) {
  const q = req.query || {};
  if (q.wa) {
    const wa = normWa(q.wa);
    if (!wa) return sendJson(res, 400, { error: 'Nomor tidak valid' });
    return sendJson(res, 200, await rpc('hub_wa_thread', { p_wa: wa }));
  }
  return sendJson(res, 200, await rpc('hub_wa_inbox', { p_cari: clip(q.cari || '', 60) || null, p_limit: 200 }));
}
async function waInboxAksi(b, res) {
  try {
    if (b.op === 'kirim') return sendJson(res, 200, await narainbox.kirimManual(b.wa, b.pesan));
    if (b.op === 'chat') return sendJson(res, 200, await narainbox.aturChat(b.wa, String(b.aksi || '')));
    if (b.op === 'setelan') return sendJson(res, 200, { ok: true, setelan: await narainbox.simpanSetelan(b.setelan || {}) });
    return sendJson(res, 400, { error: 'op tidak dikenal' });
  } catch (e) {
    return sendJson(res, e.status || 500, { error: e.message });
  }
}

async function waInbound(req, body, res) {
  const token = process.env.WA_INBOUND_TOKEN || process.env.OFFICE_INGEST_TOKEN || '';
  const got = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (token.length < 32 || !safeEqual(got, token)) return sendJson(res, 401, { error: 'Token tidak valid' });
  const b = body || {};
  const r = await handleInbound({ wa: b.from || b.wa || b.sender, text: b.text || b.message || b.body, channel: b.channel === 'fonnte' ? 'fonnte' : 'cloud_api', meta: { source: String(b.source || 'wacrm').slice(0, 40) } });
  return sendJson(res, r.ok ? 200 : 400, r);
}

module.exports = async (req, res) => {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY)
    return sendJson(res, 500, { error: 'Database kantor belum terhubung: set SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di Vercel.' });
  const action = (req.query && req.query.action) || 'state';
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); }
    catch { body = Object.fromEntries(new URLSearchParams(body)); } // form HTML (halaman penawaran klien)
  }
  try {
    if (action === 'state' && req.method === 'POST') return await ingest(req, res); // laporan agen (token)
    if (action === 'wa-inbound' && req.method === 'POST') return await waInbound(req, body, res); // webhook wacrm/n8n (token)
    if (action === 'quote-view' && ['GET', 'POST'].includes(req.method)) return await sales.publicQuote(req, res, req.query?.t, body || {}); // klien (token di URL)
    if (!requireAuth(req, res)) return;                                         // selebihnya wajib login
    if (action === 'state' && req.method === 'GET') return await readState(res);
    if (action === 'leads' && req.method === 'GET') return await readLeads(req, res);
    if (action === 'leads-sync' && req.method === 'POST') return await syncLeads(body || {}, res);
    if (action === 'lead' && req.method === 'POST') return await updateLead(body || {}, res);
    if (action === 'conversations' && req.method === 'GET') return await readConversations(req, res);
    if (action === 'klien' && req.method === 'GET') {                            // tab Klien & layanan (+ performa per layanan)
      const [d, performa] = await Promise.all([rpc('hub_klien'), rpc('hub_layanan_performa')]);
      return sendJson(res, 200, { ...d, performa });
    }
    if (action === 'langganan' && req.method === 'GET') return await langganan(req, res);  // tab Langganan & kuota
    if (action === 'langganan' && req.method === 'POST') {
      const r = await rpc('hub_langganan_simpan', { p: body || {} });
      return r && r.ok ? sendJson(res, 200, r) : sendJson(res, 400, { error: (r && r.info) || 'Gagal menyimpan' });
    }
    if (action === 'klien' && req.method === 'POST') return await klienAksi(body || {}, res);
    if (action === 'seo' && req.method === 'GET') {                              // tab Laporan SEO klien
      const id = Number(req.query?.id) || null;
      return sendJson(res, 200, await rpc('hub_seo', { p_id: id }));
    }
    if (action === 'seo' && req.method === 'POST') return await seoAksi(body || {}, res);
    if (action === 'wa-inbox' && req.method === 'GET') return await waInbox(req, res);           // Inbox WA (daftar / satu chat)
    if (action === 'wa-inbox' && req.method === 'POST') return await waInboxAksi(body || {}, res);  // kirim · saklar Nara · dibaca · setelan
    if (action === 'approval' && req.method === 'POST') return await decideApproval(body || {}, res);
    if (action === 'hari-ini' && req.method === 'GET') return sendJson(res, 200, await rpc('hub_hari_ini'));
    if (action === 'putuskan' && req.method === 'POST') return await putuskan(body || {}, res);
    if (action === 'produksi' && req.method === 'GET') {                       // halaman Tim Produksi
      const id = req.query?.id;
      if (id && !UUID_RE.test(String(id))) return sendJson(res, 400, { error: 'id tidak valid' });
      const r = await rpc('hub_produksi', { p_id: id || null });
      return r ? sendJson(res, 200, r) : sendJson(res, 404, { error: 'Proyek tidak ditemukan' });
    }
    if (action === 'konten' && req.method === 'GET') {
      if (req.query?.id) {
        if (!UUID_RE.test(String(req.query.id))) return sendJson(res, 400, { error: 'id tidak valid' });
        return sendJson(res, 200, await rpc('hub_konten_detail', { p_id: req.query.id }));
      }
      return sendJson(res, 200, await rpc('hub_konten'));
    }
    if (action === 'konten' && req.method === 'POST') return await kontenAksi(body || {}, res);
    if (action === 'desain' && req.method === 'GET') {                         // halaman Studio Desain
      const id = req.query?.id;
      if (id && !UUID_RE.test(String(id))) return sendJson(res, 400, { error: 'id tidak valid' });
      const r = await rpc('hub_desain', { p_id: id || null });
      return r ? sendJson(res, 200, r) : sendJson(res, 404, { error: 'Job desain tidak ditemukan' });
    }
    if (action === 'desain-aset' && req.method === 'GET') return await desainAset(req.query?.id, res);
    if (action === 'desain-aksi' && req.method === 'POST') return await desainAksi(body || {}, res);
    if (action === 'iklan' && req.method === 'GET') return sendJson(res, 200, await rpc('hub_iklan'));   // tab Iklan Meta
    if (action === 'iklan' && req.method === 'POST') return await iklanAksi(body || {}, res);
    if (action === 'sumber' && req.method === 'GET') {                          // tab Sumber klien
      const q = req.query || {};
      const dari = TGL_RE.test(String(q.dari || '')) ? q.dari : null, sampai = TGL_RE.test(String(q.sampai || '')) ? q.sampai : null;
      return sendJson(res, 200, await rpc('hub_sumber', { p_dari: dari, p_sampai: sampai, p_uji: q.uji === '1' }));
    }
    if (action === 'sumber' && req.method === 'POST') return await sumberAksi(body || {}, res);
    if (action === 'outreach-jadwal' && req.method === 'GET') return sendJson(res, 200, await outreachJadwal.bacaJadwal(req.query || {}));
    if (action === 'outreach-jadwal-update' && req.method === 'POST') return sendJson(res, 200, await outreachJadwal.simpanJadwal(body || {}));
    // ── Penawaran & kalkulator ──
    if (action === 'quote-settings' && req.method === 'GET') return sendJson(res, 200, await sales.getSettings());
    if (action === 'quote-settings' && req.method === 'POST') return sendJson(res, 200, { ok: true, settings: await sales.saveSettings(body?.settings) });
    if (action === 'quotes' && req.method === 'GET') {
      if (req.query?.id) {
        const q = await sales.getQuote(req.query.id);
        if (!q) return sendJson(res, 404, { error: 'Penawaran tidak ditemukan' });
        if (req.query.preview) { // pratinjau dokumen klien untuk pemilik (termasuk draf)
          res.statusCode = 200; res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
          return res.end(sales.renderQuotePage({ ...q, status: q.status === 'draf' || q.status === 'menunggu_kirim' ? 'pratinjau' : q.status }, q.status === 'draf' || q.status === 'menunggu_kirim' ? 'PRATINJAU — belum dikirim ke klien.' : null));
        }
        return sendJson(res, 200, { quote: q });
      }
      return sendJson(res, 200, { rows: await sales.listQuotes(req.query || {}) });
    }
    if (action === 'quote' && req.method === 'POST') {
      const b = body || {};
      if (b.op === 'status') return sendJson(res, 200, await sales.setQuoteStatus(b.id, b.status, b.note));
      if (b.op === 'send') return sendJson(res, 200, await sales.requestSend(req, b.id, b.message));
      if (b.op === 'duplicate') return sendJson(res, 200, { ok: true, quote: await sales.duplicateQuote(b.id) });
      return sendJson(res, 200, { ok: true, quote: await sales.saveQuote(b) });
    }
    // ── Outreach WA otomatis & brief NADI (hanya baca) ──
    if (action === 'nadi-progress' && req.method === 'GET') {
      if (req.query?.lead) return sendJson(res, 200, await nadi.readConversation(req.query.lead));
      return sendJson(res, 200, await nadi.readProgress());
    }
    // ── Helpdesk ──
    if (action === 'tickets' && req.method === 'GET') {
      if (req.query?.id) return sendJson(res, 200, await hd.getTicket(req.query.id));
      return sendJson(res, 200, await hd.listTickets(req.query || {}));
    }
    if (action === 'ticket' && req.method === 'POST') {
      const b = body || {};
      if (b.op === 'update') return sendJson(res, 200, await hd.updateTicket(b));
      if (b.op === 'reply') return sendJson(res, 200, await hd.replyTicket(b));
      if (b.op === 'from-lead') return sendJson(res, 200, { ok: true, ticket: await hd.ticketFromLead(b.lead_id) });
      return sendJson(res, 200, { ok: true, ticket: await hd.createTicket(b) });
    }
    return sendJson(res, 405, { error: 'Aksi tidak dikenal' });
  } catch (e) {
    if (e.status) return sendJson(res, e.status, { error: e.message });
    if (/(sales_|hd_)\w*: HTTP 404/.test(e.message) || /^\w+ (sales_|hd_)[\w]*: HTTP 404/.test(e.message))
      return sendJson(res, 503, { error: 'Tabel penawaran/helpdesk belum dibuat — jalankan supabase/migrations/20261014_penawaran_helpdesk.sql di Supabase SQL Editor.', code: 'migrasi' });
    return sendJson(res, 502, { error: 'Gagal mengakses database kantor: ' + e.message });
  }
};
