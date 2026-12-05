/**
 * Sinkron data SEO klien dari Google (server saja):
 *  - Google Search Console: klik, tayangan, CTR, posisi rata-rata per bulan + posisi kata kunci yang dipantau
 *  - Google Analytics 4: chat WhatsApp dari website (klik keluar ke wa.me / event kustom) + sesi organik per bulan
 * Login memakai akun layanan Google (service account) di env GOOGLE_SA_JSON (isi file JSON kuncinya, boleh base64).
 * Klien menambahkan email akun layanan itu sebagai pengguna di Search Console (Terbatas) dan GA4 (Viewer).
 * Google Business Profile tidak disinkron (API-nya butuh persetujuan Google): diisi pemilik di Command Center.
 * Hasil disimpan lewat RPC seo_ingest (kolom yang tidak dikirim tidak menimpa data lama).
 */
const crypto = require('crypto');
const { sb } = require('./supabase');

const rpc = (fn, body) => sb(`rpc/${fn}`, { method: 'POST', body: body || {} });
const SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly https://www.googleapis.com/auth/analytics.readonly';

function akunLayanan() {
  let raw = process.env.GOOGLE_SA_JSON || '';
  if (!raw) return null;
  if (!raw.trim().startsWith('{')) raw = Buffer.from(raw, 'base64').toString('utf8');
  const j = JSON.parse(raw);
  if (!j.client_email || !j.private_key) throw new Error('GOOGLE_SA_JSON tidak berisi client_email/private_key');
  return { email: j.client_email, key: j.private_key.replace(/\\n/g, '\n') };
}

let cacheToken = null;
async function tokenGoogle() {
  if (cacheToken && cacheToken.exp > Date.now() + 60000) return cacheToken.token;
  const sa = akunLayanan();
  if (!sa) throw Object.assign(new Error('Akun layanan Google belum diatur (env GOOGLE_SA_JSON).'), { status: 503 });
  const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const isi = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: sa.email, scope: SCOPE, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
  const sig = crypto.createSign('RSA-SHA256').update(isi).sign(sa.key).toString('base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${isi}.${sig}` }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`Login Google gagal: ${j.error_description || j.error || r.status}`);
  cacheToken = { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return cacheToken.token;
}

async function google(url, body) {
  const token = await tokenGoogle();
  const r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const m = (j.error && j.error.message) || `HTTP ${r.status}`;
    throw new Error(r.status === 403 ? `Akses ditolak: tambahkan email akun layanan ke properti ini (${m})` : m);
  }
  return j;
}

// ── helper murni (diuji di lib/seo.test.js) ──
const ymd = (d) => d.toISOString().slice(0, 10);
const awalBulan = (s) => `${String(s).slice(0, 7)}-01`;
/** Rentang tanggal sinkron: pertama kali dari bulan baseline (maks 16 bulan, batas GSC), selanjutnya dari awal bulan lalu. */
function rentang(situs, hariIni = new Date()) {
  const akhir = new Date(hariIni.getTime() - 2 * 864e5);                     // data GSC tertunda ±2 hari
  const batas = new Date(Date.UTC(hariIni.getUTCFullYear(), hariIni.getUTCMonth() - 15, 1));
  const bulanLalu = new Date(Date.UTC(hariIni.getUTCFullYear(), hariIni.getUTCMonth() - 1, 1));
  let mulai = situs.sinkron_at ? bulanLalu : situs.baseline_bulan ? new Date(`${awalBulan(situs.baseline_bulan)}T00:00:00Z`) : bulanLalu;
  if (mulai < batas) mulai = batas;
  if (!situs.sinkron_at && situs.baseline_bulan && mulai > bulanLalu) mulai = bulanLalu;
  return { mulai: ymd(mulai), akhir: ymd(akhir) };
}
/** Daftar bulan (YYYY-MM-01) dalam rentang. */
function daftarBulan(mulai, akhir) {
  const out = []; let y = +mulai.slice(0, 4), m = +mulai.slice(5, 7);
  const ya = +akhir.slice(0, 4), ma = +akhir.slice(5, 7);
  while (y < ya || (y === ya && m <= ma)) { out.push(`${y}-${String(m).padStart(2, '0')}-01`); m++; if (m > 12) { m = 1; y++; } }
  return out;
}
/** Baris harian GSC → total per bulan; posisi = rata-rata tertimbang tayangan. */
function gabungBulanan(rows) {
  const per = {};
  for (const r of rows || []) {
    const b = awalBulan(r.keys[0]);
    const o = per[b] || (per[b] = { bulan: b, klik: 0, tayangan: 0, _pos: 0 });
    o.klik += r.clicks || 0; o.tayangan += r.impressions || 0; o._pos += (r.position || 0) * (r.impressions || 0);
  }
  return Object.values(per).map((o) => ({
    bulan: o.bulan, klik: Math.round(o.klik), tayangan: Math.round(o.tayangan),
    ctr: o.tayangan ? +(o.klik / o.tayangan).toFixed(4) : 0, posisi: o.tayangan ? +(o._pos / o.tayangan).toFixed(1) : null,
  })).sort((a, b) => a.bulan.localeCompare(b.bulan));
}
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const regexKataKunci = (list) => `^(${list.map((k) => escRe(String(k).toLowerCase().trim())).join('|')})$`;
/** Laporan GA4 [yearMonth, linkDomain] → klik WA per bulan, hanya domain yang cocok dengan pola. */
function waDariGa4(rows, pola) {
  const re = new RegExp(pola || 'wa.me|whatsapp.com', 'i'), per = {};
  for (const r of rows || []) {
    const ym = r.dimensionValues[0].value, dom = r.dimensionValues[1] ? r.dimensionValues[1].value : '';
    if (!re.test(dom)) continue;
    const b = `${ym.slice(0, 4)}-${ym.slice(4, 6)}-01`;
    per[b] = (per[b] || 0) + Number(r.metricValues[0].value || 0);
  }
  return per;
}

// ── sinkron ──
async function ambilGsc(s, mulai, akhir) {
  const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(s.gsc_property)}/searchAnalytics/query`;
  const harian = await google(url, { startDate: mulai, endDate: akhir, dimensions: ['date'], rowLimit: 25000, dataState: 'final' });
  const bulanan = gabungBulanan(harian.rows);
  const kata = [];
  const kk = (s.kata_kunci || []).slice(0, 50);
  if (kk.length) {
    for (const b of daftarBulan(mulai, akhir)) {
      const akhirBulan = ymd(new Date(Date.UTC(+b.slice(0, 4), +b.slice(5, 7), 0)));
      const j = await google(url, {
        startDate: b < mulai ? mulai : b, endDate: akhirBulan > akhir ? akhir : akhirBulan, dimensions: ['query'], rowLimit: 100,
        dimensionFilterGroups: [{ filters: [{ dimension: 'query', operator: 'includingRegex', expression: regexKataKunci(kk) }] }],
      });
      for (const r of j.rows || []) kata.push({ bulan: b, kata_kunci: r.keys[0], klik: Math.round(r.clicks || 0), tayangan: Math.round(r.impressions || 0), posisi: +(r.position || 0).toFixed(1) });
    }
  }
  return { bulanan, kata };
}

async function ambilGa4(s, mulai, akhir) {
  const url = `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(s.ga4_property)}:runReport`;
  const range = [{ startDate: mulai, endDate: akhir }];
  const [klik, kustom, organik] = await Promise.all([
    google(url, { dateRanges: range, dimensions: [{ name: 'yearMonth' }, { name: 'linkDomain' }], metrics: [{ name: 'eventCount' }],
      dimensionFilter: { filter: { fieldName: 'eventName', stringFilter: { value: 'click' } } }, limit: 10000 }),
    google(url, { dateRanges: range, dimensions: [{ name: 'yearMonth' }, { name: 'eventName' }], metrics: [{ name: 'eventCount' }],
      dimensionFilter: { filter: { fieldName: 'eventName', stringFilter: { matchType: 'PARTIAL_REGEXP', value: '(?i)(whatsapp|klik_wa|wa_click)', caseSensitive: false } } }, limit: 1000 }),
    google(url, { dateRanges: range, dimensions: [{ name: 'yearMonth' }], metrics: [{ name: 'sessions' }],
      dimensionFilter: { filter: { fieldName: 'sessionDefaultChannelGroup', stringFilter: { value: 'Organic Search' } } } }),
  ]);
  const keluar = waDariGa4(klik.rows, s.wa_pola);
  const ev = waDariGa4(kustom.rows, '.');                                   // event kustom: semua yang lolos filter
  const out = {};
  for (const b of daftarBulan(mulai, akhir)) out[b] = { bulan: b, wa_klik: ev[b] ? ev[b] : (keluar[b] || 0) }; // event kustom diutamakan agar tidak dobel
  for (const r of organik.rows || []) {
    const ym = r.dimensionValues[0].value, b = `${ym.slice(0, 4)}-${ym.slice(4, 6)}-01`;
    (out[b] || (out[b] = { bulan: b })).sesi_organik = Number(r.metricValues[0].value || 0);
  }
  return Object.values(out);
}

async function sinkronSitus(s) {
  const { mulai, akhir } = rentang(s);
  const per = {}, catat = [];
  let kata = [], ok = true;
  if (s.gsc_property) {
    try { const g = await ambilGsc(s, mulai, akhir); g.bulanan.forEach((b) => { per[b.bulan] = { ...(per[b.bulan] || {}), ...b }; }); kata = g.kata; catat.push(`GSC ${g.bulanan.length} bln`); }
    catch (e) { ok = false; catat.push(`GSC: ${e.message}`); }
  }
  if (s.ga4_property) {
    try { const a = await ambilGa4(s, mulai, akhir); a.forEach((b) => { per[b.bulan] = { ...(per[b.bulan] || {}), ...b }; }); catat.push(`GA4 ${a.length} bln`); }
    catch (e) { ok = false; catat.push(`GA4: ${e.message}`); }
  }
  const r = await rpc('seo_ingest', { p: { situs_id: s.id, ok, info: `${mulai} s.d. ${akhir} · ${catat.join(' · ')}`.slice(0, 500), bulanan: Object.values(per), kata_kunci: kata } });
  return { id: s.id, domain: s.domain, ok, info: catat.join(' · '), simpan: r };
}

/** Sinkron semua situs aktif (yang paling lama belum disinkron lebih dulu), berhenti sebelum batas waktu. */
async function sinkronSemua({ id = null, batasMs = 40000 } = {}) {
  if (!process.env.GOOGLE_SA_JSON) return { ok: false, info: 'GOOGLE_SA_JSON belum di-set — sinkron Google dilewati.', hasil: [] };
  const mulai = Date.now();
  const daftar = (await rpc('seo_situs_sinkron')) || [];
  const hasil = [];
  for (const s of daftar) {
    if (id && Number(s.id) !== Number(id)) continue;
    if (Date.now() - mulai > batasMs) break;
    try { hasil.push(await sinkronSitus(s)); }
    catch (e) { hasil.push({ id: s.id, domain: s.domain, ok: false, info: e.message }); }
  }
  if (id && !hasil.length) return { ok: false, info: 'Situs tidak aktif atau belum diisi properti GSC/GA4', hasil };
  return { ok: hasil.every((h) => h.ok), hasil };
}

module.exports = { sinkronSemua, sinkronSitus, _uji: { rentang, daftarBulan, gabungBulanan, regexKataKunci, waDariGa4 } };
