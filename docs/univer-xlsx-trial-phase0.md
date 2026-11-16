# Uji Kelayakan Univer sebagai Editor XLSX — Laporan Tahap 0 (Riset)

Tanggal: 10 November 2026
Kandidat: `@univerjs/presets` + preset Sheets (Univer 1.4.0)
Status: riset selesai, **belum ada paket yang dipasang di proyek**.

## 1. Lisensi per paket

| Paket | Versi | Lisensi | Catatan |
|---|---|---|---|
| `@univerjs/presets` | 1.4.0 | Apache-2.0 | Pembungkus `createUniver` + re-export core |
| `@univerjs/preset-sheets-core` | 1.4.0 | Apache-2.0 | Preset spreadsheet gratis (sheet, formula, numfmt, toolbar, formula bar) |
| `@univerjs/core` | 1.4.0 | Apache-2.0 | Runtime, command, DI, Facade |
| `@univerjs/sheets`, `sheets-ui` | 1.4.0 | Apache-2.0 | Model + UI sheet |
| `@univerjs/engine-formula` | 1.4.0 | Apache-2.0 | Formula engine (SUM, IF, VLOOKUP, XLOOKUP, referensi sheet) |
| `@univerjs/engine-render` | 1.4.0 | Apache-2.0 | Canvas renderer |
| `@univerjs/ui`, `design`, `themes`, `docs*`, `network`, `rpc`, `protocol`, `telemetry`, `drawing`, `sheets-numfmt*`, `sheets-formula*` | 1.4.0 | Apache-2.0 | Semua dependensi preset core |
| `@univerjs/icons` | 1.47.0 | MIT | Ikon |
| `@univerjs/preset-sheets-advanced` | 1.4.0 | Apache-2.0 (wrapper) **tetapi** menarik paket Pro | **Bukan edisi gratis efektif** |
| `@univerjs-pro/exchange-client` | 1.4.0 | **Tanpa field lisensi / tanpa file LICENSE** (proprietary Univer Pro) | Import/export XLSX/CSV/PDF lewat server exchange |
| `@univerjs-pro/sheets-exchange-client` | 1.4.0 | Proprietary (Univer Pro) | Endpoint exchange untuk Sheets |
| `@univerjs-pro/license` | 1.4.0 | Proprietary (Univer Pro) | Plugin kunci lisensi, watermark, feature gating |
| `@univerjs-pro/sheets-chart-ui`, `sheets-print`, `sheets-pivot*`, `collaboration*`, `sheets-slicer*`, `sheets-sparkline*`, `sheets-shape*`, `sheets-outline*` | 1.4.0 | Proprietary (Univer Pro) | Chart, print, pivot, kolaborasi, slicer, sparkline, shape, outline |

Fitur yang **hanya di Pro/berbayar** (terverifikasi dari dependency `preset-sheets-advanced` dan dokumentasi import/export):

- **Import/export XLSX/CSV/PDF** (lihat bagian 3 — temuan kritis).
- Chart, print/PDF, pivot table, slicer, sparkline, shape, outline, kolaborasi real-time, komentar thread lanjutan.
- `@univerjs-pro/license` melakukan verifikasi tanda tangan lisensi offline, menampilkan watermark "License Required"/kontak untuk lisensi tidak valid, serta `getSheetFeatureLimit()` / `isFeatureAuthorized()` untuk membatasi fitur.

Yang **gratis (Apache-2.0)** dan relevan: editing sel, formula engine, formula bar, toolbar, merge cell, freeze, number format, font/warna/border/alignment/wrap, multi-sheet, undo/redo, copy-paste, find/replace, filter/sort, conditional formatting, data validation, hyperlink, komentar, gambar/drawing (UI), import/export **snapshot JSON** internal Univer.

## 2. Ukuran paket

Diukur dari metadata npm (`dist.unpackedSize`) dan resolusi dependensi transitif (101 paket untuk preset core).

| Pos | Ukuran unpacked |
|---|---|
| `@univerjs/presets` | 20,6 KB |
| `@univerjs/preset-sheets-core` | 323,7 KB |
| `@univerjs/engine-formula` | **40,8 MB** |
| `@univerjs/engine-render` | **28,5 MB** |
| `@univerjs/ui` | **25,3 MB** |
| `@univerjs/sheets-ui` | 8,9 MB |
| `@univerjs/docs-ui` | 6,4 MB |
| `@univerjs/sheets` | 4,9 MB |
| `@univerjs/core` | 4,4 MB |
| `@univerjs/icons` | 2,5 MB |
| Total 101 paket (unpacked, termasuk source map/UMD/types) | **±136 MB** |

Angka 136 MB bukan ukuran bundle; sebagian besar adalah `.map`, UMD, CJS, dan type definitions. Estimasi bundle produksi setelah tree-shaking: **±3–6 MB minified** (±1–2 MB gzip) untuk preset core, dan **±4–8 MB** bila plugin CF/DV/filter ditambahkan. Angka final diukur dari `dist/assets` setelah build (lihat laporan akhir).

Dependensi transitif besar: formula engine, render engine, UI/design system, `protobufjs` + `@grpc/grpc-js` (dibawa jaringan/RPC walau tidak dipakai untuk mode lokal), `lodash-es`, `rxjs`, `decimal.js`.

CSS: preset menyediakan satu file CSS (`@univerjs/preset-sheets-core/lib/index.css`). **Tidak ada `@font-face` dan tidak ada URL font eksternal**; font memakai stack sistem (`ui-sans-serif, system-ui, Segoe UI, Roboto, …`).

## 3. Import/export XLSX — TEMUAN KRITIS

**Tidak tersedia di paket open-source.** Konversi XLSX hanya ada di Univer Pro:

- `univerAPI.importSheetToUnitIdAsync(file)`
- `univerAPI.importSheetToSnapshotAsync(file)`
- `univerAPI.exportSheetByUnitIdAsync(unitId)`
- `univerAPI.exportSheetBySnapshotAsync(snapshot)`

Semua method di atas berasal dari `@univerjs-pro/collaboration-client` + `@univerjs-pro/exchange-client` + `@univerjs-pro/license`. Dari inspeksi bundle `exchange-client`, alurnya adalah:

1. Upload file ke `uploadFileServerUrl` (`/universer-api/stream/file/upload`).
2. Minta task import/export ke `importServerUrl` / `exportServerUrl` (`/universer-api/exchange/{type}/import|export`).
3. Polling `getTaskServerUrl` (`/universer-api/exchange/task/{taskID}`).
4. Ambil hasil lewat `signUrlServerUrl` + download endpoint.

Artinya: **dokumen dikirim ke server exchange** (default relatif ke origin aplikasi, tetapi tetap memerlukan server exchange Univer Pro yang berlisensi). Ini bertentangan dengan syarat "tanpa mengirim dokumen ke layanan luar" dan dengan host Power Apps yang tidak menyediakan server tersebut.

Opsi yang tersedia (belum ada yang dipasang):

| Opsi | Lisensi | Kelebihan | Kekurangan |
|---|---|---|---|
| A. Univer Pro exchange (client + server) | Komersial Univer Pro + kunci lisensi | Fidelity tertinggi, resmi | Berbayar, butuh server exchange, dokumen keluar dari browser, tidak cocok Local Play |
| B. Bridge memakai **ExcelJS yang sudah terpasang** (MIT) | MIT (sudah ada di proyek) | Tanpa dependensi baru, jalan offline | Bukan konversi Univer; fidelity terbatas (chart hilang, sebagian style/theme), harus memetakan snapshot Univer ⇄ XLSX sendiri |
| C. SheetJS Community Edition | Apache-2.0 (versi npm 0.18.5 sudah usang; build resmi di CDN) | Populer | CE tidak mendukung style; versi npm punya CVE; menambah dependensi baru |
| D. Luckyexcel (MIT) | MIT | Konversi XLSX→Luckysheet | Format tujuan Luckysheet, bukan Univer; perlu mapping tambahan; proyek kurang aktif |
| E. Tidak pakai Univer untuk XLSX | — | Tidak ada risiko | Tidak memenuhi tujuan uji editor XLSX |

**Keputusan yang diminta:** Apakah diperbolehkan memakai **ExcelJS (sudah ada, MIT)** sebagai bridge sementara untuk uji ini? Sesuai instruksi, tidak ada dependensi baru di luar Univer yang dipasang tanpa persetujuan. Halaman uji akan menandai bridge ini secara eksplisit di UI dan laporan.

## 4. Kunci lisensi, API eksternal, telemetri

- **Paket OSS (core preset): tidak butuh kunci lisensi.** Tidak ada panggilan lisensi, tidak ada watermark.
- **Paket Pro: butuh kunci lisensi** (`UniverLicensePlugin`). Verifikasi lisensi dilakukan lokal (tanda tangan ed25519), bukan panggilan jaringan; namun fitur exchange tetap butuh server.
- **Telemetri:** paket `@univerjs/telemetry` hanya menyediakan interface `ITelemetryService`; preset core **tidak mendaftarkan plugin telemetri** dan tidak mengirim data. Tidak ada endpoint telemetri default di preset core.
- **Jaringan:** `UniverNetworkPlugin` terdaftar oleh preset, tetapi tidak melakukan request saat idle. Request hanya terjadi bila aplikasi memakai fitur yang membutuhkannya (exchange, gambar dari URL, kolaborasi). Untuk uji ini tidak ada URL eksternal yang dipanggil.
- **Font:** tidak ada Google Fonts/CDN; aman untuk CSP ketat.
- **Worker:** preset core berjalan **tanpa web worker** (formula dieksekusi di main thread). Worker hanya aktif bila `workerURL` diberikan; jika dibutuhkan, worker bisa di-bundle lokal.

## 5. Ringkasan risiko awal

1. XLSX I/O bukan fitur OSS — ini risiko terbesar.
2. Bundle besar; wajib lazy-load halaman (pola yang sudah dipakai proyek).
3. Fidelity export lewat bridge ExcelJS tidak akan menyamai Excel/Univer Pro (chart, theme color, sebagian conditional formatting).
4. Canvas rendering + clipboard + download perlu diuji di host Power Apps; belum bisa diuji tanpa sesi Local Play tenant.
5. Versi harus seragam (`@univerjs/*` 1.4.0); jangan campur versi.
