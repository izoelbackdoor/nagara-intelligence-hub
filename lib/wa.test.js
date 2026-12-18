const test = require('node:test');
const assert = require('node:assert');
const { sendWa, namaEnvToken } = require('./wa');

test('token per unit: NADI default, Umroh terpisah, unit asing ditolak', () => {
  assert.equal(namaEnvToken(), 'FONNTE_TOKEN');
  assert.equal(namaEnvToken('nadi'), 'FONNTE_TOKEN');
  assert.equal(namaEnvToken('umroh'), 'FONNTE_TOKEN_UMROH');
  assert.throws(() => namaEnvToken('lainnya'), /tidak dikenal/);
});

test('unit umroh tanpa token sendiri tidak memakai token NADI', async () => {
  process.env.FONNTE_TOKEN = 'token-nadi';
  delete process.env.FONNTE_TOKEN_UMROH;
  let dipanggil = false;
  const asli = global.fetch;
  global.fetch = async () => { dipanggil = true; return { ok: true, json: async () => ({ status: true }) }; };
  try {
    await assert.rejects(() => sendWa('62812', 'halo', 'umroh'), /FONNTE_TOKEN_UMROH belum di-set/);
    assert.equal(dipanggil, false);
    process.env.FONNTE_TOKEN_UMROH = 'token-umroh';
    let auth = '';
    global.fetch = async (u, o) => { auth = o.headers.Authorization; return { ok: true, json: async () => ({ status: true }) }; };
    await sendWa('62812', 'halo', 'umroh');
    assert.equal(auth, 'token-umroh');
    await sendWa('62812', 'halo');
    assert.equal(auth, 'token-nadi');
  } finally { global.fetch = asli; }
});
