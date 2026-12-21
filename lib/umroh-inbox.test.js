const test = require('node:test');
const assert = require('node:assert');
const { bersihkanProfil, bacaWebhook, alasanDiam, prosesUmroh, terimaWebhook, TOPIK_RE, lolosTopik, bagiPesan } = require('./umroh-inbox');

function jsonRes(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (h) => (String(h).toLowerCase() === 'content-length' && data == null ? '0' : null) },
    json: async () => data,
  };
}

/** Mock Supabase REST: GET kosong, POST dicatat. Fetch ke Fonnte dianggap gagal tes. */
function pasangSupabasePalsu() {
  const writes = [];
  process.env.SUPABASE_URL = 'https://contoh.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'kunci-uji';
  delete process.env.NARA_UMROH_AKTIF;
  const asli = global.fetch;
  global.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (/fonnte\.com/i.test(u)) throw new Error('tes tidak boleh mengirim WA');
    const method = opts.method || 'GET';
    if (method === 'GET') return jsonRes([]);
    writes.push({ url: u, method, body: opts.body ? JSON.parse(opts.body) : null });
    return jsonRes(null, 201);
  };
  return {
    writes,
    tercatat() {
      return {
        pesan: writes.filter(w => w.url.includes('/umroh_pesan')).map(w => w.body),
        kontak: writes.filter(w => w.url.includes('/umroh_kontak')).map(w => w.body),
      };
    },
    restore() { global.fetch = asli; },
  };
}

test('profil: hanya kunci dikenal, nilai dipendekkan, enum divalidasi', () => {
  const p = bersihkanProfil({ peran: 'travel', segmen: 'ekonomis', nama_travel: 'Al-Hidayah\nTour', kota: 'Bandung', komisi_ditawarkan: '1500000',
    rahasia: 'x', catatan: 'a'.repeat(500) });
  assert.equal(p.peran, 'travel'); assert.equal(p.segmen, 'ekonomis'); assert.equal(p.nama_travel, 'Al-Hidayah Tour');
  assert.equal(p.komisi_ditawarkan, 1500000); assert.equal(p.catatan.length, 300); assert.equal(p.rahasia, undefined);
  assert.deepEqual(bersihkanProfil({ peran: 'admin', segmen: 'mewah', komisi_ditawarkan: -5 }), {});
  assert.deepEqual(bersihkanProfil(null), {});
});

test('webhook: grup, status, kosong diabaikan; nomor dinormalkan; lampiran tanpa teks tercatat', () => {
  assert.ok(bacaWebhook({ sender: '123@g.us', message: 'hi' }).abaikan);
  assert.ok(bacaWebhook({ sender: 'status@broadcast', message: 'pengumuman' }).abaikan);
  assert.ok(bacaWebhook({ sender: '0812', isgroup: true, message: 'hi' }).abaikan);
  assert.ok(bacaWebhook({ sender: '0812', message: '' }).abaikan);
  assert.ok(bacaWebhook({}).abaikan);
  const p = bacaWebhook({ sender: '0858-1234-5678', name: 'Budi', message: ' halo ' });
  assert.equal(p.wa, '6285812345678'); assert.equal(p.text, 'halo');
  assert.match(bacaWebhook({ sender: '0812', filename: 'brosur.pdf', url: 'https://x/y' }).text, /brosur\.pdf/);
  assert.equal(bacaWebhook({ sender: '081298765432', message: 'Photo', url: 'https://cdn/foto.jpg' }).text, 'Photo');
});

test('Nara Umroh diam bila belum diaktifkan, STOP, dimatikan, atau dijeda', () => {
  process.env.NARA_WA_SECRET = 'rahasia-rahasia-rahasia'; delete process.env.NARA_UMROH_AKTIF; process.env.NARA_ADMIN_WA_UMROH = '6282126827100';
  assert.match(alasanDiam({ wa: '62812', text: 'halo', c: null }), /belum diaktifkan/);
  process.env.NARA_UMROH_AKTIF = '1';
  assert.equal(alasanDiam({ wa: '62812', text: 'halo', c: null }), null);
  assert.equal(alasanDiam({ wa: '62812', text: 'STOP', c: null }), 'STOP');
  assert.equal(alasanDiam({ wa: '6282126827100', text: 'halo', c: null }), 'nomor pemilik');
  assert.match(alasanDiam({ wa: '62812', text: 'halo', c: { nara_aktif: false } }), /dimatikan/);
  assert.match(alasanDiam({ wa: '62812', text: 'halo', c: { jeda_sampai: new Date(Date.now() + 3600e3).toISOString() } }), /dijeda/);
  delete process.env.NARA_UMROH_AKTIF;
});

test('nomor di NARA_UMROH_ABAIKAN tidak dicatat dan tidak dibalas', async () => {
  const db = pasangSupabasePalsu();
  process.env.NARA_UMROH_ABAIKAN = '082119494896, 0812999';
  try {
    const r = await prosesUmroh({ wa: '6282119494896', nama: 'Pribadi', text: 'halo' });
    assert.equal(r.dibalas, false);
    assert.match(r.alasan, /diabaikan/);
    assert.equal(db.writes.length, 0);
  } finally {
    delete process.env.NARA_UMROH_ABAIKAN;
    db.restore();
  }
});

test('filter topik: chat pribadi tidak lolos auto-reply, balasan travel lolos', () => {
  for (const x of ['10k kak', 'Gesek aj dl', 'Silahkan di input kak', 'oke nanti ya', 'p']) {
    assert.equal(TOPIK_RE.test(x), false, x);
    assert.equal(lolosTopik(x), false, x);
  }
  for (const x of [
    'Saya dari travel Barokah', 'mau daftar umroh', 'Info umrah Mei', 'PPIU kami baru', 'kerjasama iklan',
    'ada jemaah dari Bandung', 'halo', 'Assalamualaikum', 'Selamat pagi', 'info dong', 'saya tertarik',
    'Waalaikumsalam Imam Zul! Ini Dewangga Travindo', "Wa'alaikumussalam", 'Bisa kami bantu',
    'Ad yang bisa di bantu ?', 'ada yg bisa kami bantu?', 'betul', 'iya betul', 'izin perkenalkan...',
    'Photo', '[lampiran]',
  ]) assert.equal(lolosTopik(x), true, x);
  assert.equal(lolosTopik('', 'https://cdn/foto.jpg'), true);
});

test('balasan travel outreach tercatat di umroh_pesan dan umroh_kontak tanpa auto-reply', async () => {
  const db = pasangSupabasePalsu();
  const kasus = [
    { wa: '628111000001', nama: 'Paotere Tour', text: 'Bisa kami bantu' },
    { wa: '628111000002', nama: 'An Namiroh', text: 'Ad yang bisa di bantu ?' },
    { wa: '628111000003', nama: 'Dewangga Travindo', text: 'Waalaikumsalam Imam Zul! Ini Dewangga Travindo' },
    { wa: '628111000004', nama: 'Rima Tour', text: 'Photo', fileUrl: 'https://cdn/foto.jpg' },
    { wa: '628111000005', nama: 'Mitra', text: 'betul' },
    { wa: '628111000006', nama: 'Mitra', text: 'iya betul' },
    { wa: '628111000007', nama: 'Mitra', text: '[lampiran]', fileUrl: 'https://cdn/foto.jpg' },
  ];
  try {
    for (const k of kasus) {
      db.writes.length = 0;
      const r = await prosesUmroh(k);
      assert.equal(r.dibalas, false, k.text);
      assert.match(r.alasan, /belum diaktifkan/, k.text);
      const { pesan, kontak } = db.tercatat();
      assert.equal(pesan.length, 1, k.text);
      assert.equal(pesan[0].arah, 'in');
      assert.equal(pesan[0].isi, k.text);
      assert.equal(pesan[0].wa, k.wa);
      if (k.fileUrl) assert.equal(pesan[0].meta.url, k.fileUrl);
      assert.equal(kontak.length, 1, k.text);
      assert.equal(kontak[0].wa, k.wa);
    }
  } finally { db.restore(); }
});

test('pesan di luar topik tetap tercatat, Nara tidak membalas', async () => {
  const db = pasangSupabasePalsu();
  try {
    const r = await prosesUmroh({ wa: '628111000099', nama: 'Pribadi', text: '10k kak' });
    assert.equal(r.dibalas, false);
    assert.match(r.alasan, /tercatat/);
    const { pesan, kontak } = db.tercatat();
    assert.equal(pesan.length, 1);
    assert.equal(pesan[0].isi, '10k kak');
    assert.equal(kontak.length, 1);
  } finally { db.restore(); }
});

test('terimaWebhook: grup, status, kosong, dan ABAIKAN diabaikan; balasan travel diproses', async () => {
  const db = pasangSupabasePalsu();
  process.env.NARA_UMROH_ABAIKAN = '08129990000';
  try {
    assert.equal((await terimaWebhook({ sender: '123@g.us', message: 'Bisa kami bantu' })).status, 'ignored');
    assert.equal((await terimaWebhook({ sender: 'status@broadcast', message: 'Bisa kami bantu' })).status, 'ignored');
    assert.equal((await terimaWebhook({ sender: '0812', message: '' })).status, 'ignored');
    assert.equal((await terimaWebhook({ sender: '08129990000', name: 'Pribadi', message: 'Waalaikumsalam' })).nara.alasan.includes('diabaikan'), true);
    assert.equal(db.writes.length, 0);

    const r = await terimaWebhook({ sender: '08111000003', name: 'Dewangga Travindo', message: 'Waalaikumsalam Imam Zul! Ini...' });
    assert.equal(r.status, 'ok');
    assert.equal(r.nara.dibalas, false);
    assert.match(r.nara.alasan, /belum diaktifkan/);
    const { pesan, kontak } = db.tercatat();
    assert.equal(pesan.length, 1);
    assert.equal(pesan[0].isi, 'Waalaikumsalam Imam Zul! Ini...');
    assert.equal(kontak[0].wa, '628111000003');
  } finally {
    delete process.env.NARA_UMROH_ABAIKAN;
    db.restore();
  }
});

test('bagiPesan memecah balasan di baris --- (maks 4 pesan)', () => {
  assert.deepEqual(bagiPesan('Halo Kak 😊\n---\nBoleh tahu kotanya?'), ['Halo Kak 😊', 'Boleh tahu kotanya?']);
  assert.deepEqual(bagiPesan('Satu pesan saja'), ['Satu pesan saja']);
  assert.deepEqual(bagiPesan(''), []);
  const lima = bagiPesan('a\n---\nb\n---\nc\n---\nd\n---\ne');
  assert.equal(lima.length, 4); assert.match(lima[3], /d\n\ne/);
});
