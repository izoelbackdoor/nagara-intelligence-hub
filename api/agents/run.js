/**
 * Router karyawan AI (satu serverless function supaya tetap di bawah batas 12 fungsi Vercel Hobby).
 *   /api/agents/arah  → brief Chief of Staff (cron CRON_SECRET atau login)
 *   /api/agents/usul  → draf WA perkenalan ke antrean persetujuan (login saja), body { product, n }
 *   /api/agents/rawat → triase tiket helpdesk + draf balasan (login saja), body { ticket_id }
 *   /api/agents/iklan → Analis Meta Ads: analisis 7 hari sekarang (login saja, POST). Cron arah juga
 *                       mengerjakan analisis jadwal Senin yang masih antre (bila n8n NADI 7 belum aktif),
 *                       lalu sinkron data Google klien SEO (lib/seo.js): sore = sinkron GSC/GA4; pagi = cek kesehatan
 *                       teknis bergilir (PageSpeed), dan tiap tanggal 3 pagi = draf laporan SEO bulan lalu oleh Claude.
 */
const { sendJson } = require('../../lib/session');
const { whoCalls } = require('../../lib/agents/common');
const runArah = require('../../lib/agents/arah');
const runUsul = require('../../lib/agents/usul');
const runRawat = require('../../lib/agents/rawat');
const runIklan = require('../../lib/agents/iklan');
const seo = require('../../lib/seo');

module.exports = async (req, res) => {
  const who = whoCalls(req);
  if (!who) return sendJson(res, 401, { error: 'Tidak diizinkan' });
  if (!process.env.CLAUDE_API_KEY) return sendJson(res, 500, { error: 'CLAUDE_API_KEY belum di-set' });
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return sendJson(res, 500, { error: 'Database kantor belum terhubung' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  const agent = (req.query && req.query.agent) || '';
  if (agent === 'arah') {
    if (who === 'cron') {
      try {
        const r = await runIklan.jalankanTertunda(35000);
        if (r) console.log('[iklan] analisis tertunda:', r.info);
      } catch (e) { console.error('[iklan] analisis tertunda gagal:', e.message); }
      if (new Date().getUTCHours() >= 6) try {                             // cron sore (17.00 WIB): sinkron data Google klien SEO
        const r = await seo.sinkronSemua({ batasMs: 20000 });
        if (r.hasil && r.hasil.length) console.log('[seo] sinkron:', r.hasil.map((h) => `${h.domain}:${h.ok ? 'ok' : h.info}`).join(' | '));
      } catch (e) { console.error('[seo] sinkron gagal:', e.message); }
      else if (new Date().getUTCDate() === 3) try {                         // cron pagi tanggal 3: draf laporan SEO bulan lalu (Claude)
        const r = await seo.drafBulanan({ batasMs: 18000 });
        if (r.hasil.length) console.log('[seo] draf laporan:', r.hasil.map((h) => `${h.domain}:${h.ok ? 'ok' : h.info}`).join(' | '));
      } catch (e) { console.error('[seo] draf laporan gagal:', e.message); }
      else try {                                                            // cron pagi lain: cek kesehatan teknis bergilir
        const r = await seo.cekTeknis({ batasMs: 18000, limit: 3 });
        if (r.hasil.length) console.log('[seo] teknis:', r.hasil.map((h) => `${h.url} ${h.perangkat}:${h.galat || h.skor}`).join(' | '));
      } catch (e) { console.error('[seo] teknis gagal:', e.message); }
    }
    return runArah(who, res, sendJson);
  }
  if (agent === 'iklan') {
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'Gunakan POST' });
    return runIklan(who, body || {}, res, sendJson);
  }
  if (agent === 'usul') {
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'Gunakan POST' });
    return runUsul(who, body || {}, res, sendJson);
  }
  if (agent === 'rawat') {
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'Gunakan POST' });
    return runRawat(who, body || {}, res, sendJson);
  }
  return sendJson(res, 404, { error: 'Agen tidak dikenal' });
};
