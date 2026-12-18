const test = require('node:test');
const assert = require('node:assert');
const { bentukKonteks } = require('./nara-inbox');

test('konteks: lead lama yang sudah menerima penawaran', () => {
  const k = bentukKonteks({ lead: { status: 'tertarik', product: 'nadi', city: 'Bandung / Jabar', segment: 'Klinik' }, pesanPertama: 'out',
    penawaran: { number: 'Q-2612-001', status: 'terkirim', project_title: 'Website klinik', offer_price: 3500000, valid_until: '2026-12-31' } });
  assert.equal(k.kota, 'Bandung');
  assert.equal(k.asal, 'dihubungi duluan lewat outreach NADI');
  assert.equal(k.penawaran_terakhir.status, 'terkirim');
  assert.equal(k.penawaran_terakhir.harga, 3500000);
});

test('konteks: kontak baru tanpa lead, masuk sendiri', () => {
  const k = bentukKonteks({ lead: null, pesanPertama: 'in', penawaran: null });
  assert.deepEqual(k, { asal: 'menghubungi nomor NADI lebih dulu' });
});

test('konteks: tidak membocorkan data internal', () => {
  const k = bentukKonteks({ lead: { status: 'baru', product: 'nadi', score: 90, score_reason: 'x' }, pesanPertama: 'out',
    penawaran: { status: 'terkirim', offer_price: 0, cost_base: 1, price_final: 2 } });
  const json = JSON.stringify(k);
  assert.ok(!/score|cost_base|price_final|margin|tarif/i.test(json));
  assert.equal(k.penawaran_terakhir.harga, undefined);
});

test('konteks: kosong → null', () => {
  assert.equal(bentukKonteks({ lead: null, pesanPertama: null, penawaran: null }), null);
});
