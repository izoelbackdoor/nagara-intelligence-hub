const { test } = require('node:test');
const assert = require('node:assert/strict');
const o = require('./outreach-jadwal.js');

test('hari 1 = 22 Des 2026, hari 30 = 20 Jan 2027', () => {
  assert.equal(o.hariKeTanggal(1), '2026-12-22');
  assert.equal(o.hariKeTanggal(11), '2027-01-01');
  assert.equal(o.hariKeTanggal(30), '2027-01-20');
  assert.equal(o.hariKeTanggal(0), null);
  assert.equal(o.hariKeTanggal(31), null);
  assert.equal(o.tanggalKeHari('2026-12-22'), 1);
  assert.equal(o.tanggalKeHari('2027-01-20'), 30);
  assert.equal(o.tanggalKeHari('2026-12-21'), null);
});

test('parseQuery menolak nilai di luar enum dan membersihkan pencarian', () => {
  const p = o.parseQuery({ bot: 'lain', status: 'xyz', hari_ke: '99', tanggal: 'besok', q: 'Klinik*(Bandung)', limit: '999', offset: '-3', tampilan: 'riwayat' });
  assert.equal(p.bot, null);
  assert.equal(p.status, null);
  assert.equal(p.hari_ke, null);
  assert.equal(p.tanggal, null);
  assert.equal(p.q, 'Klinik Bandung');
  assert.equal(p.limit, 200);
  assert.equal(p.offset, 0);
  assert.equal(p.tampilan, 'riwayat');
});

test('filter daftar terjadwal mengunci status dan mengurutkan jam', () => {
  const f = o.bangunFilter(o.parseQuery({ bot: 'nadin', hari_ke: '1', kategori: 'Klinik & Kesehatan', q: 'Bandung' }));
  const s = f.join('&');
  assert.match(s, /bot=eq\.nadin/);
  assert.match(s, /status=eq\.terjadwal/);
  assert.match(s, /hari_ke=eq\.1/);
  assert.match(s, /kategori=eq\.Klinik%20%26%20Kesehatan/);
  assert.match(s, /order=tanggal_jadwal\.asc/);
  assert.doesNotMatch(s, /kirim|fonnte/i);
});

test('filter riwayat memakai status yang sudah dihubungi', () => {
  const s = o.bangunFilter(o.parseQuery({ tampilan: 'riwayat', bot: 'nara' })).join('&');
  assert.match(s, /status=in\.\(sudah_dihubungi,terkirim,dibalas,dilewati,berhenti\)/);
  assert.match(s, /order=kontak_terakhir_at\.desc/);
  const riwayatHari = o.bangunFilter(o.parseQuery({ tampilan: 'riwayat', hari_ke: '1', tanggal: '2026-12-22' })).join('&');
  assert.doesNotMatch(riwayatHari, /hari_ke=eq/);
  assert.doesNotMatch(riwayatHari, /tanggal_jadwal=eq/);
});

test('KPI menghitung kuota hari ini/besok dan strip 30 hari', () => {
  const rows = [
    { bot: 'nadin', status: 'terjadwal', tanggal_jadwal: '2026-12-22', hari_ke: 1, kategori: 'Klinik' },
    { bot: 'nadin', status: 'terjadwal', tanggal_jadwal: '2026-12-23', hari_ke: 2, kategori: 'Klinik' },
    { bot: 'nara', status: 'terjadwal', tanggal_jadwal: '2026-12-22', hari_ke: 1, kategori: 'Travel Umroh & Haji' },
    { bot: 'nadin', status: 'sudah_dihubungi', tanggal_jadwal: null, hari_ke: null, kategori: 'CRM' },
    { bot: 'nadin', status: 'dibalas', tanggal_jadwal: null, hari_ke: null, kategori: 'CRM' },
    { bot: 'nara', status: 'dilewati', tanggal_jadwal: null, hari_ke: null, kategori: 'Travel Umroh & Haji' },
  ];
  const r = o.hitungKpi(rows, { hariIni: '2026-12-22', besok: '2026-12-23' });
  assert.equal(r.kpi.terjadwal, 3);
  assert.equal(r.kpi.sudah_dihubungi, 2);
  assert.equal(r.kpi.dibalas, 1);
  assert.equal(r.kpi.kuota_hari_ini, 2);
  assert.equal(r.kpi.kuota_besok, 1);
  assert.equal(r.hari[0].n, 2);
  assert.equal(r.hari[0].nadin, 1);
  assert.equal(r.hari[0].nara, 1);
  assert.equal(r.hari[1].n, 1);
  assert.equal(r.per_bot.nara.terjadwal, 1);
});

test('buat kontak menolak nomor tidak valid dan menyelaraskan hari ke tanggal', () => {
  assert.throws(() => o.badanBuat({ bot: 'nadin', nama: 'Tes', nomor_wa: '123' }), /Nomor WA/);
  const row = o.badanBuat({ bot: 'nara', nama: 'Mitra Tes', nomor_wa: '085817111320', hari_ke: 1, jam_rencana: '09:00' });
  assert.equal(row.nomor_wa, '6285817111320');
  assert.equal(row.tanggal_jadwal, '2026-12-22');
  assert.equal(row.status, 'terjadwal');
});

test('ubah jadwal menolak jam salah dan mengisi kontak_terakhir_at saat ditandai dihubungi', () => {
  const lama = { status: 'terjadwal', tanggal_jadwal: '2026-12-22', hari_ke: 1, kontak_terakhir_at: null };
  assert.throws(() => o.badanUbah({ jam_rencana: '9 pagi' }, lama), /Jam rencana/);
  const patch = o.badanUbah({ status: 'sudah_dihubungi', catatan: 'Sudah disapa' }, lama);
  assert.equal(patch.status, 'sudah_dihubungi');
  assert.equal(patch.catatan, 'Sudah disapa');
  assert.ok(patch.kontak_terakhir_at);
});
