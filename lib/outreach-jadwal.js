/**
 * Jadwal & riwayat outreach WA Bot Nadin (NADI) dan Bot Nara (Nagara Umroh).
 * Tabel: public.outreach_jadwal. Hanya perencanaan, tinjauan, sunting draf, dan status.
 * Tidak memanggil Fonnte dan tidak mengirim WhatsApp.
 */
const { sb } = require('./supabase');
const { normWa } = require('./leads');

const BOTS = ['nadin', 'nara'];
const STATUS = ['sudah_dihubungi', 'terjadwal', 'terkirim', 'dibalas', 'dilewati', 'berhenti'];
const STATUS_RIWAYAT = ['sudah_dihubungi', 'terkirim', 'dibalas', 'dilewati', 'berhenti'];
const STATUS_KONTAK = ['sudah_dihubungi', 'terkirim', 'dibalas'];
const TAMPILAN = ['jadwal', 'riwayat', 'semua'];
const TGL_RE = /^\d{4}-\d{2}-\d{2}$/;
const JAM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const MULAI = '2026-12-22';
const SELESAI = '2027-01-20';
const SELECT = 'id,bot,nama,nomor_wa,kota,kategori,sumber,status,tanggal_jadwal,hari_ke,jam_rencana,pesan_1,pesan_2,pesan_3,catatan,kontak_terakhir_at,created_at,updated_at';
const SELECT_RINGKAS = 'id,bot,nama,nomor_wa,kota,status,tanggal_jadwal,hari_ke,kategori';

const clip = (s, n) => String(s ?? '').slice(0, n);
const err = (status, message) => { const e = new Error(message); e.status = status; return e; };

function wibHari(d = new Date()) {
  return new Date(d.getTime() + 7 * 3600e3).toISOString().slice(0, 10);
}
function tambahHari(iso, n) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
function hariKeTanggal(hari) {
  const n = Number(hari);
  if (!Number.isInteger(n) || n < 1 || n > 30) return null;
  return tambahHari(MULAI, n - 1);
}
function tanggalKeHari(tgl) {
  if (!TGL_RE.test(String(tgl || ''))) return null;
  const a = Date.parse(MULAI + 'T00:00:00Z');
  const b = Date.parse(tgl + 'T00:00:00Z');
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  const n = Math.round((b - a) / 864e5) + 1;
  return n >= 1 && n <= 30 ? n : null;
}

function teksCari(q) {
  return String(q || '').replace(/[*,()]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
}

function parseQuery(q = {}) {
  const bot = BOTS.includes(q.bot) ? q.bot : null;
  const status = STATUS.includes(q.status) ? q.status : null;
  const tanggal = TGL_RE.test(String(q.tanggal || '')) ? q.tanggal : null;
  const hariRaw = parseInt(q.hari_ke, 10);
  const hari_ke = Number.isInteger(hariRaw) && hariRaw >= 1 && hariRaw <= 30 ? hariRaw : null;
  const kategori = clip(q.kategori, 80).trim() || null;
  const tampilan = TAMPILAN.includes(q.tampilan) ? q.tampilan : (status ? 'semua' : 'jadwal');
  const limit = Math.min(Math.max(parseInt(q.limit, 10) || 80, 1), 200);
  const offset = Math.max(parseInt(q.offset, 10) || 0, 0);
  const id = parseInt(q.id, 10);
  return {
    id: Number.isInteger(id) && id > 0 ? id : null,
    bot, status, tanggal, hari_ke, kategori,
    q: teksCari(q.q),
    tampilan, limit, offset,
  };
}

function bangunFilter(parsed, { untukDaftar = true } = {}) {
  const f = ['select=' + (untukDaftar ? SELECT : SELECT_RINGKAS)];
  if (parsed.bot) f.push(`bot=eq.${parsed.bot}`);
  if (parsed.kategori) f.push(`kategori=eq.${encodeURIComponent(parsed.kategori)}`);
  if (parsed.q) {
    const t = encodeURIComponent(`*${parsed.q}*`);
    f.push(`or=(nama.ilike.${t},nomor_wa.ilike.${t},kota.ilike.${t})`);
  }
  if (!untukDaftar) return f;
  if (parsed.status) f.push(`status=eq.${parsed.status}`);
  else if (parsed.tampilan === 'jadwal') f.push('status=eq.terjadwal');
  else if (parsed.tampilan === 'riwayat') f.push(`status=in.(${STATUS_RIWAYAT.join(',')})`);
  if (parsed.tampilan !== 'riwayat' && parsed.tanggal) f.push(`tanggal_jadwal=eq.${parsed.tanggal}`);
  if (parsed.tampilan !== 'riwayat' && parsed.hari_ke) f.push(`hari_ke=eq.${parsed.hari_ke}`);
  if (parsed.tampilan === 'riwayat' && !parsed.status) f.push('order=kontak_terakhir_at.desc.nullslast,id.desc');
  else f.push('order=tanggal_jadwal.asc.nullslast,jam_rencana.asc.nullslast,id.asc');
  f.push(`limit=${parsed.limit}`, `offset=${parsed.offset}`);
  return f;
}

async function sbSemua(pathTanpaLimit) {
  const out = [];
  const limit = 1000;
  for (let offset = 0; ; offset += limit) {
    const rows = await sb(`${pathTanpaLimit}&limit=${limit}&offset=${offset}`);
    const batch = rows || [];
    out.push(...batch);
    if (batch.length < limit) break;
  }
  return out;
}

function kosongKpi() {
  return { terjadwal: 0, sudah_dihubungi: 0, dibalas: 0, terkirim: 0, dilewati: 0, berhenti: 0, riwayat: 0, total: 0 };
}

function hitungKpi(rows, { hariIni, besok }) {
  const kpi = kosongKpi();
  const perBot = { nadin: kosongKpi(), nara: kosongKpi() };
  const hari = Array.from({ length: 30 }, (_, i) => ({
    hari_ke: i + 1, tanggal: hariKeTanggal(i + 1), n: 0, nadin: 0, nara: 0,
  }));
  const kategori = new Set();
  let kuotaHariIni = 0, kuotaBesok = 0;
  for (const r of rows) {
    const bucket = perBot[r.bot] || kosongKpi();
    bucket.total += 1;
    kpi.total += 1;
    if (r.kategori) kategori.add(r.kategori);
    if (r.status === 'terjadwal') {
      kpi.terjadwal += 1; bucket.terjadwal += 1;
      if (r.tanggal_jadwal === hariIni) kuotaHariIni += 1;
      if (r.tanggal_jadwal === besok) kuotaBesok += 1;
      const h = Number(r.hari_ke);
      if (h >= 1 && h <= 30) {
        hari[h - 1].n += 1;
        if (r.bot === 'nadin' || r.bot === 'nara') hari[h - 1][r.bot] += 1;
      }
    } else if (STATUS_RIWAYAT.includes(r.status)) {
      kpi.riwayat += 1; bucket.riwayat += 1;
    }
    if (r.status === 'sudah_dihubungi' || r.status === 'terkirim' || r.status === 'dibalas') {
      kpi.sudah_dihubungi += 1; bucket.sudah_dihubungi += 1;
    }
    if (r.status === 'dibalas') { kpi.dibalas += 1; bucket.dibalas += 1; }
    if (r.status === 'terkirim') { kpi.terkirim += 1; bucket.terkirim += 1; }
    if (r.status === 'dilewati') { kpi.dilewati += 1; bucket.dilewati += 1; }
    if (r.status === 'berhenti') { kpi.berhenti += 1; bucket.berhenti += 1; }
    if (perBot[r.bot]) perBot[r.bot] = bucket;
  }
  return {
    kpi: { ...kpi, kuota_hari_ini: kuotaHariIni, kuota_besok: kuotaBesok, hari_ini: hariIni, besok },
    per_bot: perBot,
    hari,
    kategori: [...kategori].sort((a, b) => a.localeCompare(b, 'id')),
  };
}

function jamSah(v) {
  if (v == null || v === '') return null;
  const s = String(v).trim();
  if (!JAM_RE.test(s)) throw err(400, 'Jam rencana harus format JJ:MM, misalnya 09:00');
  return s;
}
function tglSah(v, { wajib = false } = {}) {
  if (v == null || v === '') {
    if (wajib) throw err(400, 'Tanggal jadwal wajib diisi');
    return null;
  }
  const s = String(v).slice(0, 10);
  if (!TGL_RE.test(s)) throw err(400, 'Tanggal jadwal tidak valid');
  return s;
}
function hariSah(v) {
  if (v == null || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 30) throw err(400, 'Hari ke- harus 1 sampai 30');
  return n;
}
function statusSah(v, { wajib = false } = {}) {
  if (v == null || v === '') {
    if (wajib) throw err(400, 'Status wajib diisi');
    return null;
  }
  if (!STATUS.includes(v)) throw err(400, 'Status tidak dikenal');
  return v;
}
function botSah(v) {
  if (!BOTS.includes(v)) throw err(400, 'Bot harus nadin atau nara');
  return v;
}

function sinkronJadwal(row) {
  if (row.hari_ke && !row.tanggal_jadwal) row.tanggal_jadwal = hariKeTanggal(row.hari_ke);
  if (row.tanggal_jadwal && !row.hari_ke) row.hari_ke = tanggalKeHari(row.tanggal_jadwal);
  if (row.hari_ke && row.tanggal_jadwal) {
    const dariHari = hariKeTanggal(row.hari_ke);
    const dariTgl = tanggalKeHari(row.tanggal_jadwal);
    if (dariHari && dariTgl && dariHari !== row.tanggal_jadwal) {
      // Tanggal yang dipilih pemilik menang; hari_ke diselaraskan bila masih di jendela 30 hari.
      row.hari_ke = dariTgl;
    }
  }
  return row;
}

function ambilTeks(b, key, n) {
  if (!(key in b)) return undefined;
  const s = clip(b[key], n).trim();
  return s || null;
}

async function bacaSatu(id) {
  const rows = await sb(`outreach_jadwal?select=${SELECT}&id=eq.${id}`);
  if (!rows || !rows.length) throw err(404, 'Kontak tidak ditemukan');
  return rows[0];
}

async function bacaJadwal(query = {}) {
  const parsed = parseQuery(query);
  if (parsed.id) return { row: await bacaSatu(parsed.id) };

  const hariIni = wibHari();
  const besok = tambahHari(hariIni, 1);
  const ringkasFilter = bangunFilter(parsed, { untukDaftar: false });
  const daftarFilter = bangunFilter(parsed, { untukDaftar: true });
  const [ringkas, rows] = await Promise.all([
    sbSemua('outreach_jadwal?' + ringkasFilter.join('&')),
    sb('outreach_jadwal?' + daftarFilter.join('&')),
  ]);
  const ringkasan = hitungKpi(ringkas, { hariIni, besok });
  return {
    generated_at: new Date().toISOString(),
    jendela: { mulai: MULAI, selesai: SELESAI },
    filter: parsed,
    ...ringkasan,
    rows: rows || [],
    total_tampil: (rows || []).length,
    limit: parsed.limit,
    offset: parsed.offset,
  };
}

function badanUbah(b, lama) {
  const patch = {};
  if ('status' in b) patch.status = statusSah(b.status, { wajib: true });
  if ('tanggal_jadwal' in b) patch.tanggal_jadwal = tglSah(b.tanggal_jadwal);
  if ('hari_ke' in b) patch.hari_ke = hariSah(b.hari_ke);
  if ('jam_rencana' in b) patch.jam_rencana = jamSah(b.jam_rencana);
  if ('pesan_1' in b) patch.pesan_1 = ambilTeks(b, 'pesan_1', 4000);
  if ('pesan_2' in b) patch.pesan_2 = ambilTeks(b, 'pesan_2', 4000);
  if ('pesan_3' in b) patch.pesan_3 = ambilTeks(b, 'pesan_3', 4000);
  if ('catatan' in b) patch.catatan = ambilTeks(b, 'catatan', 2000);
  if ('nama' in b) {
    const nama = clip(b.nama, 200).trim();
    if (!nama) throw err(400, 'Nama tidak boleh kosong');
    patch.nama = nama;
  }
  if ('kota' in b) patch.kota = ambilTeks(b, 'kota', 80);
  if ('kategori' in b) patch.kategori = ambilTeks(b, 'kategori', 80);
  if ('sumber' in b) patch.sumber = ambilTeks(b, 'sumber', 200);
  if ('nomor_wa' in b) {
    const wa = normWa(b.nomor_wa);
    if (!wa) throw err(400, 'Nomor WA tidak valid');
    patch.nomor_wa = wa;
  }
  if (!Object.keys(patch).length) throw err(400, 'Tidak ada perubahan');
  const next = sinkronJadwal({
    tanggal_jadwal: 'tanggal_jadwal' in patch ? patch.tanggal_jadwal : lama.tanggal_jadwal,
    hari_ke: 'hari_ke' in patch ? patch.hari_ke : lama.hari_ke,
  });
  if ('tanggal_jadwal' in patch || 'hari_ke' in patch) {
    patch.tanggal_jadwal = next.tanggal_jadwal;
    patch.hari_ke = next.hari_ke;
  }
  const statusBaru = patch.status || lama.status;
  if (STATUS_KONTAK.includes(statusBaru) && !lama.kontak_terakhir_at) {
    patch.kontak_terakhir_at = new Date().toISOString();
  }
  patch.updated_at = new Date().toISOString();
  return patch;
}

function badanBuat(b) {
  const bot = botSah(b.bot);
  const nama = clip(b.nama, 200).trim();
  if (!nama) throw err(400, 'Nama wajib diisi');
  const nomor_wa = normWa(b.nomor_wa);
  if (!nomor_wa) throw err(400, 'Nomor WA tidak valid');
  const status = statusSah(b.status || 'terjadwal', { wajib: true });
  const row = sinkronJadwal({
    bot, nama, nomor_wa, status,
    kota: ambilTeks(b, 'kota', 80) ?? null,
    kategori: ambilTeks(b, 'kategori', 80) ?? null,
    sumber: ambilTeks(b, 'sumber', 200) ?? 'dashboard',
    tanggal_jadwal: tglSah(b.tanggal_jadwal),
    hari_ke: hariSah(b.hari_ke),
    jam_rencana: jamSah(b.jam_rencana),
    pesan_1: ambilTeks(b, 'pesan_1', 4000) ?? null,
    pesan_2: ambilTeks(b, 'pesan_2', 4000) ?? null,
    pesan_3: ambilTeks(b, 'pesan_3', 4000) ?? null,
    catatan: ambilTeks(b, 'catatan', 2000) ?? null,
  });
  if (status === 'terjadwal' && !row.tanggal_jadwal) throw err(400, 'Kontak terjadwal wajib punya tanggal atau hari ke-');
  if (STATUS_KONTAK.includes(status)) row.kontak_terakhir_at = new Date().toISOString();
  return row;
}

async function simpanJadwal(body = {}) {
  const b = body || {};
  const op = b.op === 'buat' || (!b.id && (b.nama || b.nomor_wa)) ? 'buat' : 'ubah';
  try {
    if (op === 'buat') {
      const row = badanBuat(b);
      const out = await sb('outreach_jadwal', { method: 'POST', prefer: 'return=representation', body: row });
      return { ok: true, row: (out && out[0]) || row };
    }
    const id = parseInt(b.id, 10);
    if (!Number.isInteger(id) || id <= 0) throw err(400, 'id tidak valid');
    const lama = await bacaSatu(id);
    const patch = badanUbah(b, lama);
    const out = await sb(`outreach_jadwal?id=eq.${id}`, { method: 'PATCH', prefer: 'return=representation', body: patch });
    if (!out || !out.length) throw err(404, 'Kontak tidak ditemukan');
    return { ok: true, row: out[0] };
  } catch (e) {
    if (e.status) throw e;
    if (/HTTP 409/.test(e.message)) throw err(409, 'Nomor WA ini sudah ada untuk bot yang sama');
    throw e;
  }
}

module.exports = {
  BOTS, STATUS, STATUS_RIWAYAT, MULAI, SELESAI,
  wibHari, tambahHari, hariKeTanggal, tanggalKeHari, teksCari,
  parseQuery, bangunFilter, hitungKpi, sinkronJadwal, badanUbah, badanBuat,
  bacaJadwal, simpanJadwal,
};
