const test = require('node:test');
const assert = require('node:assert');
const { _uji } = require('./seo');
const { rentang, daftarBulan, gabungBulanan, regexKataKunci, waDariGa4, perangkatBulanan, jenisEvent, hitungEvent, bacaPsi } = _uji;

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

test('klik HP vs desktop per bulan (tablet dihitung desktop); baris [date, device] tetap bisa digabung per bulan', () => {
  const rows = [
    { keys: ['2026-11-01', 'MOBILE'], clicks: 30, impressions: 300, position: 10 },
    { keys: ['2026-11-01', 'DESKTOP'], clicks: 8, impressions: 100, position: 20 },
    { keys: ['2026-11-02', 'TABLET'], clicks: 2, impressions: 0, position: 0 },
  ];
  assert.deepStrictEqual(perangkatBulanan(rows), { '2026-11-01': { klik_hp: 30, klik_desktop: 10 } });
  assert.deepStrictEqual(gabungBulanan(rows)[0], { bulan: '2026-11-01', klik: 40, tayangan: 400, ctr: 0.1, posisi: 12.5 });
});

test('event GA4 dikelompokkan: WA, telepon, formulir; event lain diabaikan', () => {
  assert.strictEqual(jenisEvent('klik_whatsapp'), 'wa');
  assert.strictEqual(jenisEvent('klik_telepon'), 'telp');
  assert.strictEqual(jenisEvent('phone_click'), 'telp');
  assert.strictEqual(jenisEvent('generate_lead'), 'form');
  assert.strictEqual(jenisEvent('form_submit'), 'form');
  assert.strictEqual(jenisEvent('page_view'), null);
  const ev = (ym, n, v) => ({ dimensionValues: [{ value: ym }, { value: n }], metricValues: [{ value: String(v) }] });
  const h = hitungEvent([ev('202611', 'klik_wa', 12), ev('202611', 'klik_telepon', 3), ev('202612', 'klik_wa', 5), ev('202611', 'scroll', 99)]);
  assert.deepStrictEqual(h.per, { '2026-11-01': { wa: 12, telp: 3, form: 0 }, '2026-12-01': { wa: 5, telp: 0, form: 0 } });
  assert.deepStrictEqual(h.ada, { wa: true, telp: true, form: false });
});

test('PageSpeed: pakai data lapangan bila ada, selain itu lab', () => {
  const lab = bacaPsi({ lighthouseResult: { categories: { performance: { score: 0.42 } }, audits: {
    'largest-contentful-paint': { numericValue: 4123.6 }, 'cumulative-layout-shift': { numericValue: 0.1234 } } } });
  assert.deepStrictEqual(lab, { skor: 42, sumber: 'lab', lcp_ms: 4124, inp_ms: null, cls: 0.123 });
  const lap = bacaPsi({ lighthouseResult: { categories: { performance: { score: 0.9 } } }, loadingExperience: { metrics: {
    LARGEST_CONTENTFUL_PAINT_MS: { percentile: 2100 }, INTERACTION_TO_NEXT_PAINT: { percentile: 180 }, CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 5 } } } });
  assert.deepStrictEqual(lap, { skor: 90, sumber: 'lapangan', lcp_ms: 2100, inp_ms: 180, cls: 0.05 });
  assert.strictEqual(bacaPsi({}).skor, null);
});
