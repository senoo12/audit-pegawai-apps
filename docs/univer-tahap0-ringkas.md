# Ringkasan Tahap 0 (untuk dibaca sebelum instalasi)

- Semua paket OSS Univer 1.4.0 yang akan dipasang: **Apache-2.0** (presets, preset-sheets-core, core, sheets, sheets-ui, ui, engine-formula, engine-render, dll). Ikon: MIT.
- Paket `@univerjs-pro/*` (exchange-client, sheets-exchange-client, license, chart, print, pivot, collaboration, slicer, sparkline, shape, outline): **proprietary, tanpa field license/LISENSE**, butuh kunci lisensi.
- Fitur Pro: import/export XLSX/CSV/PDF, chart, print, pivot, slicer, sparkline, shape, outline, kolaborasi.
- **XLSX import/export TIDAK tersedia di OSS.** Hanya via Pro exchange-client yang mengunggah file ke server exchange (`/universer-api/exchange/...`) + license key. Tidak cocok dengan syarat lokal/Power Apps.
- Ukuran: 101 paket, ±136 MB unpacked (didominasi source map/UMD/types); estimasi bundle 3–6 MB minified. Harus lazy-load.
- Tanpa font eksternal (stack sistem), tanpa telemetri aktif, tanpa worker default, tanpa panggilan jaringan saat idle.
- Opsi XLSX: (A) Pro server (berbayar, dokumen keluar), (B) bridge ExcelJS yang sudah terpasang (MIT, offline, fidelity terbatas), (C) SheetJS CE (dep baru, tanpa style), (D) Luckyexcel (dep baru, format lain), (E) batalkan.

Keputusan yang diminta di akhir: setujui/tolak pemakaian ExcelJS sebagai bridge. Tidak ada dependensi baru yang dipasang untuk bridge.
