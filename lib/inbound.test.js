const test = require('node:test');
const assert = require('node:assert');
const { isDecline, STOP_RE } = require('./inbound');

test('penolakan sopan dikenali', () => {
  for (const t of ['maaf ya kami belum perlu', 'Belum perlu kak', 'nanti dulu ya', 'Maaf, saya tidak tertarik', 'gak usah kak, makasih', 'untuk saat ini belum butuh', 'tidak perlu']) {
    assert.ok(isDecline(t), t);
  }
});

test('bukan penolakan: pertanyaan, pesan panjang, minat', () => {
  for (const t of ['belum perlu, tapi berapa harganya?', 'boleh lihat contohnya', 'kami butuh website untuk toko', 'ok nanti saya kabari', '',
    'tidak masalah, silakan kirim contohnya dan penawaran lengkap beserta jadwal pengerjaan untuk dua cabang usaha kami di Bandung dan Cimahi sekarang']) {
    assert.ok(!isDecline(t), t);
  }
});

test('STOP tetap dikenali', () => {
  assert.ok(STOP_RE.test('STOP'));
  assert.ok(STOP_RE.test('jangan hubungi lagi'));
});
