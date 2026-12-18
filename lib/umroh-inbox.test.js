const test = require('node:test');
const assert = require('node:assert');
const { bersihkanProfil, bacaWebhook, alasanDiam, prosesUmroh, TOPIK_RE, bagiPesan } = require('./umroh-inbox');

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
  assert.ok(bacaWebhook({ sender: '0812', message: '' }).abaikan);
  assert.ok(bacaWebhook({}).abaikan);
  const p = bacaWebhook({ sender: '0858-1234-5678', name: 'Budi', message: ' halo ' });
  assert.equal(p.wa, '6285812345678'); assert.equal(p.text, 'halo');
  assert.match(bacaWebhook({ sender: '0812', filename: 'brosur.pdf', url: 'https://x/y' }).text, /brosur\.pdf/);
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
});

test('nomor di NARA_UMROH_ABAIKAN tidak dicatat dan tidak dibalas', async () => {
  process.env.NARA_UMROH_ABAIKAN = '082119494896, 0812999';
  const r = await prosesUmroh({ wa: '6282119494896', nama: 'Pribadi', text: 'halo' });
  assert.equal(r.dibalas, false);
  assert.match(r.alasan, /diabaikan/);
  delete process.env.NARA_UMROH_ABAIKAN;
});

test('filter topik: chat pribadi tidak lolos, topik umroh/travel lolos', () => {
  for (const x of ['10k kak', 'Gesek aj dl', 'Silahkan di input kak', 'oke nanti ya', 'p']) assert.equal(TOPIK_RE.test(x), false, x);
  for (const x of ['Saya dari travel Barokah', 'mau daftar umroh', 'Info umrah Mei', 'PPIU kami baru', 'kerjasama iklan', 'ada jemaah dari Bandung', 'halo', 'Assalamualaikum', 'Selamat pagi', 'info dong', 'saya tertarik']) assert.equal(TOPIK_RE.test(x), true, x);
});

test('bagiPesan memecah balasan di baris --- (maks 4 pesan)', () => {
  assert.deepEqual(bagiPesan('Halo Kak 😊\n---\nBoleh tahu kotanya?'), ['Halo Kak 😊', 'Boleh tahu kotanya?']);
  assert.deepEqual(bagiPesan('Satu pesan saja'), ['Satu pesan saja']);
  assert.deepEqual(bagiPesan(''), []);
  const lima = bagiPesan('a\n---\nb\n---\nc\n---\nd\n---\ne');
  assert.equal(lima.length, 4); assert.match(lima[3], /d\n\ne/);
});
