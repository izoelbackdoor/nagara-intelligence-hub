/**
 * Inbox WA Nagara Umroh / Nagara Digital Ads (18 Des 2026). Nomor 0858-1711-1320, token FONNTE_TOKEN_UMROH.
 *
 * Alur (api/inbox/webhook-wa.js?unit=umroh → terimaWebhook → prosesUmroh):
 *   1. Pesan disimpan di umroh_pesan, profil kontak (travel / calon jamaah) di umroh_kontak.data.
 *   2. Nara membalas HANYA bila env NARA_UMROH_AKTIF=1 (saklar utama, default mati), saklar kontak aktif,
 *      tidak dijeda, bukan STOP, bukan nomor pemilik. Otak Nara (persona Umroh) ada di repo nadi-international
 *      (POST /api/nara-wa?mode=otak, unit=umroh) dan hanya mengembalikan {reply, handoff, profil}.
 *   3. Negosiasi / angka dari mitra → serah terima: Nara diam, pemilik dikabari lewat WA ke NARA_ADMIN_WA_UMROH
 *      (nomor pemilik, BUKAN nomor Umroh sendiri).
 * Pengecualian tertulis ada di CLAUDE.md (keputusan pemilik 18 Des 2026). Tidak ada pesan keluar lain dari sini:
 * Nara tidak menghubungi mitra duluan (itu belum diizinkan).
 *
 * Env: FONNTE_TOKEN_UMROH, NARA_WA_SECRET, NARA_OTAK_URL (opsional), NARA_ADMIN_WA_UMROH, NARA_UMROH_AKTIF.
 */
const { sb } = require('./supabase');
const { normWa } = require('./leads');
const { sendWa } = require('./wa');
const { STOP_RE, isDecline } = require('./inbound');

const enc = encodeURIComponent;
const nowIso = () => new Date().toISOString();
const JEDA_JAM = 12;
const SEGMEN = ['ekonomis', 'kenyamanan_lansia', 'dp_ringan_cabang', 'umroh_plus_haji_khusus'];
const PERAN = ['travel', 'jamaah', 'lain'];
const BALASAN_TOLAK = 'Baik Kak, terima kasih sudah dibalas. Kalau suatu saat butuh, kabari kami ya.';
const ADMIN = () => String(process.env.NARA_ADMIN_WA_UMROH || '').split(',').map(normWa).filter(Boolean);
// Nomor pribadi pemilik yang tidak boleh dicatat maupun dibalas (env NARA_UMROH_ABAIKAN, pisah koma).
const ABAIKAN = () => String(process.env.NARA_UMROH_ABAIKAN || '').split(',').map(normWa).filter(Boolean);
// Nomor ini juga menerima chat pribadi. Kontak yang belum pernah kita balas hanya diproses bila pesan pertamanya
// menyebut topik umroh / kerja sama travel; selain itu diabaikan total (tidak dicatat, tidak dibalas).
// Sapaan umum ("halo", salam, "info", "tertarik") ikut lolos supaya calon jamaah dari iklan dibalas sopan (keputusan pemilik
// 18 Des 2026); persona Nara sendiri yang memutuskan [[DIAM]] bila ternyata obrolan pribadi.
const TOPIK_RE = /umro[h]?|umrah|haji|jam[a]?[a]?ah|jemaah|travel|ppiu|mitra|kemitraan|kerja ?sama|komisi|brosur|manasik|keberangkatan|makkah|mekah|madinah|nagara|\b(halo|hallo|hai|hi)\b|assalam|permisi|selamat (pagi|siang|sore|malam)|info|tanya|paket|harga|tertarik|minat|daftar/i;

/** Pecah balasan Nara jadi beberapa pesan pendek (pemisah: baris "---"); maks 4 pesan. Murni (diuji). */
function bagiPesan(teks) {
  const bagian = String(teks || '').split(/\n\s*-{3,}\s*\n/).map(x => x.trim()).filter(Boolean);
  if (bagian.length <= 4) return bagian;
  return [...bagian.slice(0, 3), bagian.slice(3).join('\n\n')];
}
const JEDA_ANTAR_PESAN_MS = 1500;
const tunggu = ms => new Promise(r => setTimeout(r, ms));
const aktif = () => process.env.NARA_UMROH_AKTIF === '1';
const event = (level, message) => sb('office_events', { method: 'POST', prefer: 'return=minimal',
  body: { unit_key: 'sales', desk_key: 'sales-responder', level, message: String(message).slice(0, 500) } }).catch(() => {});

const teks = (v, n) => (typeof v === 'string' ? v.replace(/[\r\n]+/g, ' ').trim().slice(0, n) : '');

/** Profil dari otak Nara: hanya kunci dikenal, nilai dipendekkan. Murni (diuji). */
function bersihkanProfil(p) {
  const out = {};
  if (!p || typeof p !== 'object') return out;
  if (PERAN.includes(p.peran)) out.peran = p.peran;
  if (SEGMEN.includes(p.segmen)) out.segmen = p.segmen;
  for (const [k, n] of [['nama_travel', 80], ['kota', 60], ['ppiu', 40], ['kontak_nama', 60], ['paket', 300], ['catatan', 300],
    ['rencana_berangkat', 60], ['daerah_berangkat', 60]]) {
    const v = teks(p[k], n);
    if (v) out[k] = v;
  }
  const km = Math.round(Number(p.komisi_ditawarkan));
  if (km > 0 && km < 1e9) out.komisi_ditawarkan = km;
  return out;
}

/** Normalisasi payload webhook Fonnte → bentuk seragam, atau {abaikan} bila bukan pesan pribadi. Murni (diuji). */
function bacaWebhook(body) {
  const b = body || {};
  const sender = String(b.sender || b.from || '');
  if (!sender || /@g\.us|status@broadcast/.test(sender) || b.isgroup === true || b.member) return { abaikan: 'grup/status/tanpa pengirim' };
  const fileUrl = String(b.url || '');
  const fileName = String(b.filename || '');
  let text = String(b.message || b.text || b.pesan || '').trim();
  if (!text && (fileUrl || fileName)) text = `[lampiran${fileName ? ': ' + fileName : ''}]`;
  if (!text) return { abaikan: 'pesan kosong' };
  return {
    wa: sender.replace(/[^0-9]/g, '').replace(/^0/, '62'),
    nama: String(b.name || b.pushname || '').slice(0, 80),
    text: text.slice(0, 4000), fileUrl: fileUrl || undefined,
    inboxid: String(b.inboxid || b.id || '').slice(0, 80) || undefined,
    device: String(b.device || ''),
  };
}

async function kontak(wa) {
  const rows = await sb(`umroh_kontak?select=*&wa=eq.${enc(wa)}`);
  return (rows && rows[0]) || null;
}
async function ubahKontak(wa, patch) {
  await sb('umroh_kontak?on_conflict=wa', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal',
    body: { wa, ...patch, diubah: nowIso() } });
}
const jedaAktif = c => !!(c && c.jeda_sampai && new Date(c.jeda_sampai) > new Date());
const catat = (wa, arah, isi, meta) => sb('umroh_pesan', { method: 'POST', prefer: 'return=minimal',
  body: { wa, arah, isi: String(isi).slice(0, 4000), meta: meta || {} } });

async function riwayat(wa) {
  const rows = await sb(`umroh_pesan?select=arah,isi&wa=eq.${enc(wa)}&order=dibuat.desc,id.desc&limit=16`);
  return (rows || []).reverse().map(m => ({ role: m.arah === 'in' ? 'user' : 'assistant', content: m.isi }));
}

async function tanyaOtak(pesan, nama, c) {
  const secret = process.env.NARA_WA_SECRET;
  if (!secret) throw new Error('NARA_WA_SECRET belum di-set di Vercel Command Center');
  const base = (process.env.NARA_OTAK_URL || 'https://nagaraku.id/api/nara-wa').replace(/\?.*$/, '');
  const r = await fetch(`${base}?mode=otak&k=${enc(secret)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pesan, nama, unit: 'umroh', konteks: c ? { peran: c.peran || undefined, data: c.data || {} } : undefined }),
    signal: AbortSignal.timeout(40000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `otak Nara HTTP ${r.status}`);
  return { reply: String(j.reply || '').trim(), handoff: j.handoff || null, profil: j.profil || null, diam: !!j.diam };
}

async function kabariPemilik(teksPesan) {
  const a = ADMIN();
  if (!a.length) { await event('peringatan', 'NARA_ADMIN_WA_UMROH belum di-set: notifikasi Umroh tidak terkirim.'); return; }
  for (const n of a) { try { await sendWa(n, teksPesan, 'umroh'); } catch (e) { await event('peringatan', 'Notifikasi Umroh gagal: ' + e.message); } }
}

/** Alasan Nara TIDAK membalas (null = boleh). */
function alasanDiam({ wa, text, c }) {
  if (!aktif()) return 'Nara Umroh belum diaktifkan (NARA_UMROH_AKTIF)';
  if (!process.env.NARA_WA_SECRET) return 'NARA_WA_SECRET belum di-set';
  if (ADMIN().includes(wa)) return 'nomor pemilik';
  if (STOP_RE.test(text)) return 'STOP';
  if (c && c.nara_aktif === false) return 'Nara dimatikan untuk kontak ini';
  if (jedaAktif(c)) return 'Nara sedang dijeda';
  return null;
}

async function prosesUmroh({ wa, nama, text, fileUrl, inboxid }) {
  const num = normWa(wa);
  if (!num) return { dibalas: false, alasan: 'nomor tidak valid' };
  if (ABAIKAN().includes(num)) return { dibalas: false, alasan: 'nomor diabaikan (pribadi)' };
  if (!TOPIK_RE.test(text || '')) {
    const pernah = await sb(`umroh_pesan?select=id&wa=eq.${enc(num)}&arah=eq.out&limit=1`).catch(() => []);
    if (!(pernah && pernah.length)) return { dibalas: false, alasan: 'bukan topik umroh/kerja sama (kontak baru, diabaikan)' };
  }
  if (inboxid) {
    const dup = await sb(`umroh_pesan?select=id&meta->>inboxid=eq.${enc(inboxid)}&limit=1`).catch(() => []);
    if (dup && dup.length) return { dibalas: false, alasan: 'duplikat' };
  }
  await catat(num, 'in', text, { inboxid, url: fileUrl, nama: nama || undefined });
  let c = await kontak(num);
  if (!c) { await ubahKontak(num, { nama: nama || null }); c = { wa: num, nama, data: {} }; }
  else if (nama && c.nama !== nama) { await ubahKontak(num, { nama }); c.nama = nama; }

  const diam = alasanDiam({ wa: num, text, c });
  if (diam) {
    await event('teknis', `Nara Umroh diam untuk +${num}: ${diam}`);
    return { dibalas: false, alasan: diam };
  }

  if (isDecline(text)) {
    await sendWa(num, BALASAN_TOLAK, 'umroh');
    await catat(num, 'out', BALASAN_TOLAK, { oleh: 'nara', alasan: 'penolakan' });
    await ubahKontak(num, { nara_aktif: false, jeda_alasan: 'menolak dengan sopan' });
    await event('info', `Nara Umroh membalas penolakan sopan +${num}; kontak dihentikan.`);
    return { dibalas: true, penolakan: true };
  }

  let hasil;
  try {
    const pesan = await riwayat(num);
    if (!pesan.length || pesan[pesan.length - 1].role !== 'user') pesan.push({ role: 'user', content: text });
    hasil = await tanyaOtak(pesan, nama, c);
  } catch (e) {
    // Notifikasi ke pemilik dibatasi: satu kali per kontak per 3 jam, agar gangguan teknis tidak membanjiri WA pemilik.
    const barusan = c && c.serah_at && (Date.now() - new Date(c.serah_at).getTime()) < 3 * 3600 * 1000;
    await ubahKontak(num, { serah_at: nowIso(), serah_alasan: 'Nara gagal menjawab: mohon balas manual' });
    await event('peringatan', `Nara Umroh gagal membalas +${num}: ${e.message}`);
    if (!barusan) await kabariPemilik(`⚠️ Nara Umroh gagal membalas wa.me/${num}${nama ? ` (${nama})` : ''}: "${text.slice(0, 200)}". Mohon dibalas manual.`);
    return { dibalas: false, alasan: 'Nara gagal: ' + e.message };
  }

  // Pesan tidak relevan (bukan soal umroh / kerja sama travel): Nara diam, tidak membalas dan tidak mengabari pemilik.
  if (hasil.diam) {
    await event('teknis', `Nara Umroh menilai pesan +${num} tidak relevan, tidak dibalas: "${text.slice(0, 120)}"`);
    return { dibalas: false, alasan: 'pesan tidak relevan' };
  }

  const pesanKirim = bagiPesan(hasil.reply || 'Baik Kak, saya catat dan saya teruskan ke tim kami ya.');
  for (let i = 0; i < pesanKirim.length; i++) {
    if (i > 0) await tunggu(JEDA_ANTAR_PESAN_MS);
    try { await sendWa(num, pesanKirim[i], 'umroh'); }
    catch (e) {
      // Pengiriman Fonnte gagal (token, kuota, perangkat terputus): catat, tandai, kabari pemilik (maks 1 per 3 jam).
      const barusan = c && c.serah_at && (Date.now() - new Date(c.serah_at).getTime()) < 3 * 3600 * 1000;
      await ubahKontak(num, { serah_at: nowIso(), serah_alasan: 'Kirim WA gagal: mohon balas manual' });
      await event('peringatan', `Nara Umroh gagal MENGIRIM ke +${num}: ${e.message}`);
      if (!barusan) await kabariPemilik(`⚠️ Nara sudah menyusun balasan tetapi gagal mengirim ke wa.me/${num}${nama ? ` (${nama})` : ''}: ${String(e.message).slice(0, 150)}. Mohon dibalas manual.`);
      return { dibalas: false, alasan: 'kirim gagal: ' + e.message };
    }
    await catat(num, 'out', pesanKirim[i], { oleh: 'nara' });
  }

  const profil = bersihkanProfil(hasil.profil);
  if (Object.keys(profil).length) {
    const { peran, ...data } = profil;
    await ubahKontak(num, { ...(peran ? { peran } : {}), data: { ...((c && c.data) || {}), ...data } });
  }
  if (hasil.handoff) {
    const alasan = String(hasil.handoff.reason || 'perlu pemilik').slice(0, 200);
    await ubahKontak(num, { jeda_sampai: new Date(Date.now() + JEDA_JAM * 3600e3).toISOString(), jeda_alasan: 'serah terima: ' + alasan,
      serah_at: nowIso(), serah_alasan: alasan });
    await event('info', `Nara Umroh menyerahkan +${num} ke pemilik: ${alasan}`);
    await kabariPemilik(`🔔 *Nara Umroh: perlu keputusan Anda*\nDari: ${nama || '-'} (wa.me/${num})\nAlasan: ${alasan}\nPesan: "${text.slice(0, 300)}"\n\nNara diam ${JEDA_JAM} jam untuk nomor ini.`);
  }
  return { dibalas: true, handoff: hasil.handoff || null };
}

/** Dipanggil webhook (?unit=umroh). Tidak pernah melempar: webhook harus selalu menjawab 200. */
async function terimaWebhook(body) {
  const p = bacaWebhook(body);
  if (p.abaikan) return { status: 'ignored', reason: p.abaikan };
  try { return { status: 'ok', nara: await prosesUmroh(p) }; }
  catch (e) {
    console.error('[umroh-inbox] error:', e.message);
    await event('peringatan', `Nara Umroh error proses +${p.wa}: ${e.message}`);
    return { status: 'error', message: 'gagal proses' };
  }
}

module.exports = { terimaWebhook, prosesUmroh, bersihkanProfil, bacaWebhook, alasanDiam, TOPIK_RE, bagiPesan };
