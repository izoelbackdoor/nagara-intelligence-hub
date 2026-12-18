/**
 * Pesan WA masuk → CRM. Dipakai oleh webhook Fonnte (api/inbox/webhook-wa.js)
 * dan oleh wacrm / WhatsApp Cloud API lewat POST /api/office/wa-inbound.
 *  - simpan ke crm_messages (riwayat percakapan per calon klien)
 *  - "STOP" atau penolakan sopan ("belum perlu", "nanti dulu") → status jangan_hubungi + batalkan draf yang menunggu
 *  - balasan lain dari kontak yang sudah dihubungi → status "membalas"
 *  - pesan dari klien berstatus "deal" / nomor dengan tiket terbuka → tiket helpdesk (lib/helpdesk.js)
 */
const { sb } = require('./supabase');
const { normWa } = require('./leads');
const { routeInbound } = require('./helpdesk');

const STOP_RE = /^\s*(stop|berhenti|unsubscribe|jangan\s+hubungi)\b/i;

// Penolakan sopan. Sengaja konservatif: pesan pendek, bukan pertanyaan, dan diawali ungkapan menolak.
const DECLINE_RE = /^\s*(maaf[\s,.]*)?(ya[\s,.]*)?(kak[\s,.]*)?((kami|saya|kita|untuk saat ini|saat ini)\s+)*(belum|tidak|nggak|gak|ga|enggak)\s+(perlu|butuh|membutuhkan|tertarik|berminat|minat)\b|^\s*(maaf[\s,.]*)?(nanti\s+dulu|tidak\s+usah|nggak\s+usah|gak\s+usah|belum\s+dulu)\b/i;
const DECLINE_MAX = 120;
function isDecline(text) {
  const t = String(text || '').trim();
  return t.length > 0 && t.length <= DECLINE_MAX && !t.includes('?') && DECLINE_RE.test(t);
}
// Status prospek yang masih tahap perkenalan: penolakan di sini menghentikan follow-up. Klien (deal) tidak ikut.
const TAHAP_OUTREACH = ['baru', 'draft', 'dihubungi', 'membalas'];

async function handleInbound({ wa, text, channel = 'fonnte', meta = {} }) {
  const num = normWa(wa);
  const body = String(text || '').trim().slice(0, 2000);
  if (!num || !body) return { ok: false, reason: 'nomor/pesan kosong' };
  const leads = await sb(`crm_leads?select=id,name,status,product&wa=eq.${num}&order=id&limit=1`);
  const lead = leads[0] || null;
  await sb('crm_messages', { method: 'POST', prefer: 'return=minimal', body: { lead_id: lead?.id || null, wa: num, direction: 'in', channel, body, meta } });
  // Klien (status deal) atau nomor yang punya tiket terbuka → helpdesk. Gagal di sini tidak boleh menggagalkan webhook.
  const declined = !!lead && TAHAP_OUTREACH.includes(lead.status) && isDecline(body);
  let ticket = null;
  if (!STOP_RE.test(body) && !declined) {
    try { ticket = await routeInbound({ wa: num, text: body, lead, channel }); }
    catch (e) { await sb('office_events', { method: 'POST', prefer: 'return=minimal', body: { unit_key: 'studio', desk_key: 'rawat', level: 'teknis', message: `Gagal meneruskan WA ke helpdesk: ${String(e.message).slice(0, 200)}` } }).catch(() => {}); }
  }
  if (ticket) return { ok: true, matched: !!lead, lead_id: lead?.id || null, ticket };
  if (!lead) return { ok: true, matched: false };
  const now = new Date().toISOString();
  let status = lead.status;
  if (STOP_RE.test(body) || declined) {
    status = 'jangan_hubungi';
    await sb(`office_approvals?lead_id=eq.${lead.id}&status=eq.menunggu`, { method: 'PATCH', prefer: 'return=minimal', body: { status: 'ditolak', note: declined ? 'Kontak menolak dengan sopan' : 'Kontak membalas STOP', decided_at: now } });
  } else if (['baru', 'draft', 'dihubungi'].includes(lead.status)) {
    status = 'membalas';
  }
  if (status !== lead.status) await sb(`crm_leads?id=eq.${lead.id}`, { method: 'PATCH', prefer: 'return=minimal', body: { status, updated_at: now } });
  const msg = status === 'jangan_hubungi' && lead.status !== 'jangan_hubungi'
    ? `${lead.name} ${declined ? 'menolak dengan sopan' : 'membalas STOP'} — ditandai jangan dihubungi.`
    : `${lead.name} membalas WA: "${body.slice(0, 120)}"`;
  await sb('office_events', { method: 'POST', prefer: 'return=minimal', body: { unit_key: 'studio', desk_key: 'usul', level: status === 'jangan_hubungi' ? 'peringatan' : 'info', message: msg.slice(0, 500) } });
  return { ok: true, matched: true, lead_id: lead.id, status, declined };
}

async function logOutbound({ lead_id, wa, text, channel = 'fonnte', meta = {} }) {
  await sb('crm_messages', { method: 'POST', prefer: 'return=minimal', body: { lead_id, wa, direction: 'out', channel, body: String(text).slice(0, 2000), meta } });
}

module.exports = { handleInbound, logOutbound, STOP_RE, isDecline };
