/**
 * Kirim WhatsApp lewat Fonnte. Satu token per perangkat/nomor:
 *   unit tidak diisi (NADI) → FONNTE_TOKEN
 *   unit 'umroh' (Nagara Umroh, 0858-1711-1320) → FONNTE_TOKEN_UMROH
 * Unit tanpa token sendiri TIDAK jatuh ke token NADI, supaya pesan Umroh tidak pernah keluar dari nomor NADI.
 */
const TOKEN_ENV = { umroh: 'FONNTE_TOKEN_UMROH' };

function namaEnvToken(unit) {
  if (!unit || unit === 'nadi') return 'FONNTE_TOKEN';
  const n = TOKEN_ENV[unit];
  if (!n) throw new Error('Unit WhatsApp tidak dikenal: ' + String(unit).slice(0, 30));
  return n;
}

async function sendWa(target, message, unit) {
  const nama = namaEnvToken(unit);
  const token = process.env[nama];
  if (!token) throw new Error(nama + ' belum di-set');
  const r = await fetch('https://api.fonnte.com/send', {
    method: 'POST',
    headers: { Authorization: token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ target, message, countryCode: '62' }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.status) throw new Error(j.reason || j.message || `Fonnte HTTP ${r.status}`);
  return j;
}
module.exports = { sendWa, namaEnvToken };
