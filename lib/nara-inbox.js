/**
 * Inbox WA NADI + Nara (5 Des 2026).
 *
 * Alur pesan masuk (api/inbox/webhook-wa.js → lib/inbound.js → prosesNara di sini):
 *   1. Pesan disimpan di crm_messages (lead_id boleh null) — semua WA ke nomor NADI terdokumentasi.
 *   2. Nara membalas otomatis hanya jika: saklar global aktif (sales_settings.nara_wa), saklar chat aktif
 *      (wa_chat.nara_aktif), tidak sedang dijeda, bukan STOP, bukan kontak jangan_hubungi, bukan klien
 *      dengan tiket helpdesk terbuka, dan bukan nomor admin.
 *   3. Jawaban diminta ke "otak" Nara di nagaraku.id (POST /api/nara-wa?mode=otak — KB & persona ada di
 *      repo nadi-international), lalu dikirim dari sini lewat Fonnte dan dicatat (meta.oleh = 'nara').
 *   4. Nara minta serah terima → Nara diam JEDA jam untuk nomor itu, chat ditandai "perlu Anda",
 *      nomor admin dikabari lewat WA.
 * Balasan manual dari dashboard → Nara otomatis diam JEDA jam di chat itu (meta.oleh = 'pemilik').
 *
 * Pengecualian tertulis dari prinsip "tidak ada pesan tanpa persetujuan" (CLAUDE.md): Nara hanya MEMBALAS
 * orang yang lebih dulu menghubungi nomor NADI, dan bisa dimatikan global atau per chat. Outreach tetap
 * lewat antrean persetujuan.
 *
 * Env: NARA_WA_SECRET (sama dengan di project nadi-international), NARA_OTAK_URL (opsional,
 *      default https://nagaraku.id/api/nara-wa), NARA_ADMIN_WA (opsional, pisahkan koma), FONNTE_TOKEN.
 */
const { sb } = require('./supabase');
const { normWa } = require('./leads');
const { sendWa } = require('./wa');
const { logOutbound, STOP_RE } = require('./inbound');

const SETELAN_DEFAULT = { aktif: true, jeda_jam: 12 };
const ADMIN = () => String(process.env.NARA_ADMIN_WA || '6285220884757').split(',').map(normWa).filter(Boolean);
const enc = encodeURIComponent;
const nowIso = () => new Date().toISOString();

async function setelan() {
  const rows = await sb('sales_settings?select=value&key=eq.nara_wa').catch(() => []);
  return { ...SETELAN_DEFAULT, ...((rows && rows[0] && rows[0].value) || {}) };
}
async function simpanSetelan(patch) {
  const lama = await setelan();
  const value = {
    aktif: typeof patch.aktif === 'boolean' ? patch.aktif : lama.aktif,
    jeda_jam: Math.min(Math.max(parseInt(patch.jeda_jam ?? lama.jeda_jam, 10) || 12, 1), 168),
  };
  await sb('sales_settings?on_conflict=key', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal',
    body: { key: 'nara_wa', value, updated_at: nowIso() } });
  return value;
}

async function chat(wa) {
  const rows = await sb(`wa_chat?select=*&wa=eq.${enc(wa)}`);
  return (rows && rows[0]) || null;
}
async function ubahChat(wa, patch) {
  await sb('wa_chat?on_conflict=wa', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal',
    body: { wa, ...patch, diubah: nowIso() } });
}
const jedaAktif = c => !!(c && c.jeda_sampai && new Date(c.jeda_sampai) > new Date());
const event = (level, message) => sb('office_events', { method: 'POST', prefer: 'return=minimal',
  body: { unit_key: 'sales', desk_key: 'sales-responder', level, message: String(message).slice(0, 500) } }).catch(() => {});

/** Riwayat untuk Nara: 16 pesan terakhir, masuk = user, keluar = assistant. */
async function riwayat(wa) {
  const rows = await sb(`crm_messages?select=direction,body&wa=eq.${enc(wa)}&order=created_at.desc,id.desc&limit=16`);
  return (rows || []).reverse().map(m => ({ role: m.direction === 'in' ? 'user' : 'assistant', content: m.body }));
}

/**
 * Ringkasan CRM untuk otak Nara (hanya yang boleh diketahui klien: tidak ada skor, tarif, atau margin).
 * Murni, supaya bisa diuji. Penawaran draf / menunggu kirim tidak ikut karena klien belum melihatnya.
 */
function bentukKonteks({ lead, pesanPertama, penawaran }) {
  const k = {};
  if (lead) {
    k.status = lead.status || undefined;
    k.produk = lead.product || undefined;
    if (lead.city && lead.city !== '-') k.kota = String(lead.city).split('/')[0].trim();
    if (lead.segment) k.bidang = String(lead.segment).slice(0, 80);
  }
  if (pesanPertama === 'out') k.asal = 'dihubungi duluan lewat outreach NADI';
  else if (pesanPertama === 'in') k.asal = 'menghubungi nomor NADI lebih dulu';
  if (penawaran) {
    k.penawaran_terakhir = {
      nomor: penawaran.number || undefined,
      status: penawaran.status,
      judul: penawaran.project_title || undefined,
      harga: Number(penawaran.offer_price) > 0 ? Number(penawaran.offer_price) : undefined,
      berlaku_sampai: penawaran.valid_until || undefined,
    };
  }
  return Object.keys(k).length ? k : null;
}

/** Ambil konteks dari Supabase. Gagal = null; konteks tidak boleh menggagalkan balasan Nara. */
async function konteks(num) {
  try {
    const leads = await sb(`crm_leads?select=id,status,product,city,segment&wa=eq.${enc(num)}&order=id&limit=1`);
    const lead = (leads && leads[0]) || null;
    const [awal, penawaran] = await Promise.all([
      sb(`crm_messages?select=direction&wa=eq.${enc(num)}&order=created_at.asc,id.asc&limit=1`),
      lead ? sb(`sales_quotes?select=number,status,project_title,offer_price,valid_until&lead_id=eq.${lead.id}&status=in.(terkirim,diterima,ditolak,kedaluwarsa)&order=created_at.desc&limit=1`) : [],
    ]);
    return bentukKonteks({ lead, pesanPertama: awal && awal[0] && awal[0].direction, penawaran: penawaran && penawaran[0] });
  } catch { return null; }
}

const BALASAN_TOLAK = 'Baik Kak, terima kasih sudah dibalas. Kalau suatu saat butuh, kabari kami ya.';

async function tanyaOtak(pesan, nama, konteksCrm) {
  const secret = process.env.NARA_WA_SECRET;
  if (!secret) throw new Error('NARA_WA_SECRET belum di-set di Vercel Command Center');
  const base = (process.env.NARA_OTAK_URL || 'https://nagaraku.id/api/nara-wa').replace(/\?.*$/, '');
  const r = await fetch(`${base}?mode=otak&k=${enc(secret)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pesan, nama, konteks: konteksCrm || undefined }), signal: AbortSignal.timeout(40000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `otak Nara HTTP ${r.status}`);
  return { reply: String(j.reply || '').trim(), handoff: j.handoff || null };
}

/** Alasan Nara TIDAK membalas (null = boleh membalas). */
async function alasanDiam({ wa, text, ticket, c, penolakan = false }) {
  if (!process.env.NARA_WA_SECRET) return 'Nara belum disambungkan (NARA_WA_SECRET belum di-set)';
  const s = await setelan();
  if (!s.aktif) return 'Nara dimatikan global';
  if (ADMIN().includes(wa)) return 'nomor admin';
  if (STOP_RE.test(text)) return 'STOP';
  if (c && c.nara_aktif === false) return 'Nara dimatikan untuk chat ini';
  if (jedaAktif(c)) return 'Nara sedang dijeda';
  if (ticket) return 'klien dengan tiket helpdesk';
  const leads = await sb(`crm_leads?select=status&wa=eq.${enc(wa)}&order=id&limit=1`);
  if (!penolakan && leads && leads[0] && leads[0].status === 'jangan_hubungi') return 'kontak jangan dihubungi';
  return null;
}

/**
 * Dipanggil setelah handleInbound menyimpan pesan masuk.
 * @returns {Promise<{dibalas:boolean, alasan?:string, handoff?:object}>}
 */
async function prosesNara({ wa, nama, text, lead_id, ticket, declined = false }) {
  const num = normWa(wa);
  if (!num) return { dibalas: false, alasan: 'nomor tidak valid' };
  let c = await chat(num);
  if (nama && (!c || c.nama !== nama)) { await ubahChat(num, { nama: String(nama).slice(0, 80) }); c = { ...(c || {}), nama }; }
  const diam = await alasanDiam({ wa: num, text, ticket, c, penolakan: declined });
  if (diam) return { dibalas: false, alasan: diam };

  // Penolakan sopan ("belum perlu"): satu balasan tetap, tanpa AI, lalu kontak sudah ditandai jangan_hubungi oleh handleInbound.
  if (declined) {
    await sendWa(num, BALASAN_TOLAK);
    await logOutbound({ lead_id: lead_id || null, wa: num, text: BALASAN_TOLAK, meta: { oleh: 'nara', alasan: 'penolakan' } });
    await event('info', `Nara membalas penolakan sopan +${num}; follow-up dihentikan.`);
    return { dibalas: true, penolakan: true };
  }

  const s = await setelan();
  let hasil;
  try {
    const pesan = await riwayat(num);
    if (!pesan.length || pesan[pesan.length - 1].role !== 'user') pesan.push({ role: 'user', content: text });
    hasil = await tanyaOtak(pesan, nama, await konteks(num));
  } catch (e) {
    await ubahChat(num, { serah_at: nowIso(), serah_alasan: 'Nara gagal menjawab — mohon balas manual' });
    await event('peringatan', `Nara gagal membalas +${num}: ${e.message}`);
    await kabariAdmin(`⚠️ Nara gagal membalas wa.me/${num}${nama ? ` (${nama})` : ''}: "${text.slice(0, 200)}". Mohon balas dari Inbox WA.`);
    return { dibalas: false, alasan: 'Nara gagal: ' + e.message };
  }

  const balasan = hasil.reply || 'Baik Kak, pertanyaan ini akan saya teruskan ke Zul ya.';
  await sendWa(num, balasan);
  await logOutbound({ lead_id: lead_id || null, wa: num, text: balasan, meta: { oleh: 'nara' } });

  if (hasil.handoff) {
    const alasan = String(hasil.handoff.reason || 'perlu Zul').slice(0, 200);
    await ubahChat(num, {
      jeda_sampai: new Date(Date.now() + s.jeda_jam * 3600e3).toISOString(), jeda_alasan: 'serah terima: ' + alasan,
      serah_at: nowIso(), serah_alasan: alasan,
    });
    await event('info', `Nara menyerahkan +${num} ke pemilik: ${alasan}`);
    await kabariAdmin(`🔔 *Nara serahkan ke Zul*\nDari: ${nama || '-'} (wa.me/${num})\nAlasan: ${alasan}\nPesan: "${text.slice(0, 300)}"\n\nNara diam ${s.jeda_jam} jam untuk nomor ini. Balas dari Inbox WA di Command Center.`);
  }
  return { dibalas: true, handoff: hasil.handoff || null };
}

async function kabariAdmin(teks) {
  for (const a of ADMIN()) { try { await sendWa(a, teks); } catch { /* notifikasi tidak boleh menggagalkan alur */ } }
}

/** Balasan manual pemilik dari dashboard → kirim, catat, jeda Nara di chat itu. */
async function kirimManual(wa, text) {
  const num = normWa(wa);
  const isi = String(text || '').trim().slice(0, 2000);
  if (!num) throw Object.assign(new Error('Nomor tidak valid'), { status: 400 });
  if (!isi) throw Object.assign(new Error('Pesan kosong'), { status: 400 });
  const leads = await sb(`crm_leads?select=id,status&wa=eq.${num}&order=id&limit=1`);
  const lead = leads && leads[0];
  if (lead && lead.status === 'jangan_hubungi') throw Object.assign(new Error('Kontak ini meminta tidak dihubungi (STOP).'), { status: 409 });
  await sendWa(num, isi);
  await logOutbound({ lead_id: lead ? lead.id : null, wa: num, text: isi, meta: { oleh: 'pemilik' } });
  const s = await setelan();
  await ubahChat(num, {
    jeda_sampai: new Date(Date.now() + s.jeda_jam * 3600e3).toISOString(), jeda_alasan: 'Anda membalas manual',
    serah_at: null, serah_alasan: null, dibaca_sampai: nowIso(),
  });
  return { ok: true, jeda_jam: s.jeda_jam };
}

/** Saklar per chat. aksi: on | off | lanjut (hapus jeda, Nara jalan lagi) | selesai (hapus tanda serah terima) | dibaca */
async function aturChat(wa, aksi) {
  const num = normWa(wa);
  if (!num) throw Object.assign(new Error('Nomor tidak valid'), { status: 400 });
  const patch = {
    on: { nara_aktif: true, jeda_sampai: null, jeda_alasan: null },
    off: { nara_aktif: false },
    lanjut: { jeda_sampai: null, jeda_alasan: null },
    selesai: { serah_at: null, serah_alasan: null },
    dibaca: { dibaca_sampai: nowIso() },
  }[aksi];
  if (!patch) throw Object.assign(new Error('Aksi tidak dikenal'), { status: 400 });
  await ubahChat(num, patch);
  return { ok: true };
}

module.exports = { prosesNara, kirimManual, aturChat, setelan, simpanSetelan, alasanDiam, bentukKonteks };
