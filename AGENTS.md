# AGENTS.md

Untuk agen AI mana pun (Claude, Manus, Grok, dll.) yang bekerja di repo ini:

1. Baca `CLAUDE.md` (aturan dan arsitektur), lalu `TASKS.md`, lalu `docs/runbook-wa.md`.
2. Satu agen satu branch. Jangan push langsung ke branch default: push = rilis ke production.
3. Jalankan `npm test` sebelum merge.
4. Sebelum berhenti, tulis status di `TASKS.md` bagian "Status agen" agar agen berikutnya bisa lanjut tanpa mengulang.
5. Jangan menulis secret di kode. Jangan mengirim pesan ke klien tanpa persetujuan pemilik (kecuali balasan Nara sesuai aturan di `CLAUDE.md`).
