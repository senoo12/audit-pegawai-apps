# AGENTS.md

## Proyek
Power Apps Code App (Vite + React + TypeScript), data source Dataverse. Environment dev: dev-spi-asdp.
Struktur berlapis: komponen UI, logika/service, util. Fitur dan komponen yang sudah ada (mis. WordViewer, halaman uji editor) tidak boleh dihapus atau diubah kecuali diminta.

## Pembagian tugas
- Agent: menulis dan mengubah kode. Pemilik proyek: menguji fungsional dan mem-publish.
- Boleh dijalankan: `npm run build`, `npm run lint` (bila script ada), typecheck.
- DILARANG: `pa app run`, `pa app push`, dev server, atau perintah yang membuka browser. `pa app init` hanya dengan izin.
- Setelah build dan lint lulus, berhenti dan tulis: (a) file yang diubah, (b) langkah uji manual beserta hasil yang diharapkan, (c) hal yang belum pasti.

## Aturan wajib
- Jangan menebak perintah CLI. Baca dokumentasi resmi; kalau tidak bisa membuka URL, berhenti dan tanya.
  - Overview: https://learn.microsoft.com/en-us/power-apps/developer/code-apps/overview
  - Quickstart: https://learn.microsoft.com/en-us/power-apps/developer/code-apps/how-to/create-an-app-from-scratch
  - Connect to data: https://learn.microsoft.com/en-us/power-apps/developer/code-apps/how-to/connect-to-data
  - CLI: https://learn.microsoft.com/en-us/power-apps/developer/code-apps/reference/cli
- Jangan edit manual `generated/services/`. Regenerate lewat CLI/SDK saat data source berubah.
- Semua pemanggilan data menunggu `initialize()` SDK resolve.
- Jangan asumsikan tabel atau kolom Dataverse. Pakai hanya yang ada di `generated/`. Kalau butuh yang baru, tulis spesifikasinya dan minta saya membuatnya.
- Jangan install library baru tanpa izin.
- Jangan kirim dokumen atau data ke layanan luar. Jangan taruh API key di frontend. Jangan melonggarkan CSP/sandbox.
- Setelah tiap perubahan, jalankan build dan perbaiki semua error sebelum lanjut.

## Perintah (sumber: quickstart Microsoft Learn)
- Scaffold: `npx degit github:microsoft/PowerAppsCodeApps/templates/vite my-app`
- CLI global: `npm install --global @microsoft/power-apps-cli` dan `npm install --global @microsoft/power-apps`
- Init: `pa app init` (butuh sign-in Power Platform; wajib `--environment-id` atau lewat prompt)
- Dev server (hanya pemilik): `pa app run`
- Build: `npm run build`
- Publish (hanya pemilik): `pa app push`

## Gotcha
- `pa app run`: Chrome/Edge bisa memblokir akses localhost dari origin publik (Local Network Access); perlu izin browser/policy saat Local Play.
- App harus di-push agar bisa dijalankan dari make.powerapps.com.
