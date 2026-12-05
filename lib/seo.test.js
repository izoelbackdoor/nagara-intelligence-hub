const test = require('node:test');
const assert = require('node:assert');
const { _uji } = require('./seo');
const { rentang, daftarBulan, gabungBulanan, regexKataKunci, waDariGa4 } = _uji;

test('rentang sinkron: pertama dari baseline, berikutnya dari awal bulan lalu, maks 16 bulan', () => {
  const hari = new Date('2026-12-05T03:00:00Z');
  assert.deepStrictEqual(rentang({ baseline_bulan: '2026-08-01' }, hari), { mulai: '2026-08-01', akhir: '2026-12-03' });
  assert.deepStrictEqual(rentang({ baseline_bulan: '2026-08-01', sinkron_at: '2026-12-04' }, hari), { mulai: '2026-11-01', akhir: '2026-12-03' });
  assert.strictEqual(rentang({ baseline_bulan: '2023-01-01' }, hari).mulai, '2025-09-01');
  assert.strictEqual(rentang({}, hari).mulai, '2026-11-01');
});

test('daftar bulan melewati pergantian tahun', () => {
  assert.deepStrictEqual(daftarBulan('2026-11-15', '2027-01-03'), ['2026-11-01', '2026-12-01', '2027-01-01']);
});

test('baris harian GSC digabung per bulan, posisi tertimbang tayangan', () => {
  const r = gabungBulanan([
    { keys: ['2026-11-01'], clicks: 10, impressions: 100, position: 10 },
    { keys: ['2026-11-02'], clicks: 30, impressions: 300, position: 20 },
    { keys: ['2026-12-01'], clicks: 5, impressions: 0, position: 0 },
  ]);
  assert.deepStrictEqual(r[0], { bulan: '2026-11-01', klik: 40, tayangan: 400, ctr: 0.1, posisi: 17.5 });
  assert.strictEqual(r[1].posisi, null);
});

test('regex kata kunci aman untuk karakter khusus', () => {
  assert.strictEqual(regexKataKunci(['Paket Umroh', 'umroh+turki (2027)']), '^(paket umroh|umroh\\+turki \\(2027\\))$');
});

test('klik WA GA4 hanya dari domain WhatsApp', () => {
  const rows = [
    { dimensionValues: [{ value: '202611' }, { value: 'wa.me' }], metricValues: [{ value: '50' }] },
    { dimensionValues: [{ value: '202611' }, { value: 'api.whatsapp.com' }], metricValues: [{ value: '24' }] },
    { dimensionValues: [{ value: '202611' }, { value: 'instagram.com' }], metricValues: [{ value: '9' }] },
  ];
  assert.deepStrictEqual(waDariGa4(rows, 'wa.me|api.whatsapp.com'), { '2026-11-01': 74 });
});
