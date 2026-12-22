// api/inbox/webhook-wa.js — terima pesan masuk dari Fonnte → Inbox WA (Supabase) + Nara; salinan opsional ke Airtable
const https = require('https')

function httpsPost(hostname, path, headers, body) {
  return new Promise((resolve, reject) => {
    const bodyStr = JSON.stringify(body)
    const req = https.request({
      hostname, path, method: 'POST',
      headers: { ...headers, 'Content-Length': Buffer.byteLength(bodyStr) }
    }, (res) => {
      let data = ''
      res.on('data', d => data += d)
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }) }
        catch { resolve({ status: res.statusCode, body: { raw: data } }) }
      })
    })
    req.on('error', reject)
    req.write(bodyStr)
    req.end()
  })
}

// Webhook Fonnte nomor NADI → Inbox WA Command Center (+ Nara). Opsional:
//   WA_WEBHOOK_SECRET : jika di-set, URL webhook di Fonnte wajib ?k=<secret>
//   WA_FORWARD_URL    : salinan payload mentah diteruskan ke URL ini (mis. webhook n8n lama)
module.exports = async (req, res) => {
  if (req.method === 'GET') {
    // Health check / Fonnte verification
    return res.status(200).json({ status: 'ok', service: 'nagara-wa-webhook' })
  }
  if (req.method !== 'POST') return res.status(405).end()
  const rahasia = process.env.WA_WEBHOOK_SECRET || ''
  if (rahasia && !require('../../lib/session').safeEqual(String(req.query?.k || ''), rahasia)) return res.status(401).json({ status: 'unauthorized' })

  try {
    let body = req.body || {}
    if (typeof body === 'string') { try { body = JSON.parse(body) } catch { body = Object.fromEntries(new URLSearchParams(body)) } }

    // Nomor Nagara Umroh (perangkat Fonnte terpisah): ?unit=umroh → inbox Umroh sendiri, tanpa Airtable/n8n/CRM NADI.
    if (String(req.query?.unit || '') === 'umroh') {
      // Simpan & proses dulu di inbox Umroh (umroh_pesan / umroh_kontak), baru kirim salinan.
      let hasil
      try { hasil = await require('../../lib/umroh-inbox').terimaWebhook(body) }
      catch (e) { console.error('[webhook-wa] umroh error:', e.message); hasil = { status: 'error', message: 'gagal proses' } }
      // Salinan payload mentah ke n8n (mis. Fonnte Inbound -> GrokBot). Timeout pendek + try/catch:
      // kegagalan/lambatnya penerus tidak boleh mengubah hasil penyimpanan inbox Umroh.
      if (process.env.WA_FORWARD_URL) {
        try { await fetch(process.env.WA_FORWARD_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(3000) }) }
        catch (e) { console.error('[webhook-wa] forward umroh gagal:', e.message) }
      }
      return res.status(200).json(hasil)
    }

    // Salinan ke sistem lama (n8n) — tidak boleh menahan/menggagalkan webhook ini.
    if (process.env.WA_FORWARD_URL) {
      try { await fetch(process.env.WA_FORWARD_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(4000) }) }
      catch (e) { console.error('[webhook-wa] forward gagal:', e.message) }
    }

    // Fonnte webhook payload fields
    const sender  = String(body.sender || body.from || '')
    const name    = String(body.name || body.pushname || '').slice(0, 80)
    const device  = String(body.device || '')
    const fileUrl = String(body.url || '')
    const fileName = String(body.filename || '')
    let message   = String(body.message || body.text || body.pesan || '').trim()

    if (!sender || /@g\.us|status@broadcast/.test(sender) || body.isgroup === true || body.member) {
      return res.status(200).json({ status: 'ignored', reason: 'grup/status/tanpa pengirim' })
    }
    if (!message && (fileUrl || fileName)) message = `[lampiran${fileName ? ': ' + fileName : ''}]`
    if (!message) return res.status(200).json({ status: 'ignored', reason: 'pesan kosong' })

    // Normalize nomor: pastikan format 628x
    const noWA = sender.replace(/[^0-9]/g, '').replace(/^0/, '62')

    const AIRTABLE_TOKEN = process.env.AIRTABLE_API_KEY || ''
    const BASE_ID        = process.env.AIRTABLE_BASE_ID || ''
    const CONVOS         = process.env.AIRTABLE_CONVERSATIONS_TABLE || ''

    if (BASE_ID && CONVOS && AIRTABLE_TOKEN) {
      try {
        const atRes = await httpsPost(
          'api.airtable.com',
          `/v0/${BASE_ID}/${CONVOS}`,
          { 'Authorization': `Bearer ${AIRTABLE_TOKEN}`, 'Content-Type': 'application/json' },
          { records: [{ fields: {
            'ID Percakapan': `${noWA}-${Date.now()}`, 'Nama Kontak': name || noWA, 'No WA': noWA,
            'Tanggal': new Date().toISOString(), 'Channel': 'WA', 'Arah': 'Masuk', 'Isi Pesan': message, 'Status Kirim': 'Diterima',
          } }], typecast: true }
        )
        if (atRes.status !== 200) console.error('[webhook-wa] airtable error:', atRes.status)
      } catch (e) { console.error('[webhook-wa] airtable error:', e.message) }
    }

    // Inbox WA Command Center: simpan semua pesan (crm_messages), CRM/helpdesk, lalu Nara.
    if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const { sb } = require('../../lib/supabase')
      const inboxid = String(body.inboxid || body.id || '').slice(0, 80)
      if (inboxid) {
        const dup = await sb(`crm_messages?select=id&meta->>inboxid=eq.${encodeURIComponent(inboxid)}&limit=1`).catch(() => [])
        if (dup && dup.length) return res.status(200).json({ status: 'duplikat' })
      }
      const meta = { source: 'fonnte', device, nama: name || undefined, inboxid: inboxid || undefined, url: fileUrl || undefined }
      let r = null
      try { r = await require('../../lib/inbound').handleInbound({ wa: noWA, text: message, channel: 'fonnte', meta }) }
      catch (e) { console.error('[webhook-wa] crm error:', e.message); return res.status(200).json({ status: 'error', message: 'gagal simpan' }) }
      if (r && r.ok) {
        try {
          const n = await require('../../lib/nara-inbox').prosesNara({ wa: noWA, nama: name, text: message, lead_id: r.lead_id, ticket: r.ticket, declined: !!r.declined })
          return res.status(200).json({ status: 'ok', nara: n })
        } catch (e) { console.error('[webhook-wa] nara error:', e.message) }
      }
    }

    return res.status(200).json({ status: 'ok' })
  } catch (err) {
    console.error('[webhook-wa] error:', err.message)
    return res.status(200).json({ status: 'error', message: err.message })
  }
}
