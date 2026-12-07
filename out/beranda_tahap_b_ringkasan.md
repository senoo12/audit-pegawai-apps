# Beranda SPI — Tahap B (ringkasan)

## Yang dikerjakan

Beranda dibangun ulang sebagai halaman default SPI, hanya membaca data. Enam tabel dibaca sekali per tabel lewat `getAll`; semua status/progres/peringkat dihitung di klien. Ada skeleton saat memuat dan pesan galat + tombol coba lagi.

### File kode yang diubah/dibuat
- `src/application/spi/berandaTypes.ts` — tipe domain, kontrak repository, `WARNA_STATUS`.
- `src/application/spi/berandaCalculator.ts` — tanggal, status langkah/penugasan, progres, bobot perhatian, aktivitas.
- `src/application/spi/berandaCalculator.test.ts` — 13 uji unit berbasis `seeds/seed-export.json`.
- `src/application/spi/BerandaService.ts` — fasilitas baca.
- `src/infrastructure/repositories/DataverseBerandaRepository.ts` — 6 `getAll` sekali per tabel.
- `src/infrastructure/repositories/DataverseSpiAccessRepository.ts` — baca email/UPN + lookup Peran dari Pegawai.
- `src/infrastructure/auth/powerAppsUserContext.ts` — simpan email hasil `getContext()` di memori.
- `src/application/spi/spiTypes.ts`, `src/application/spi/SpiAccessService.ts` — `identitasPeran`; urutan resolusi: pemilih UI → email Pegawai → jembatan lama.
- `src/infrastructure/container.ts` — daftar `berandaService`.
- `src/presentation/pages/BerandaPage.tsx`, `BerandaPage.css` — UI Beranda.
- `src/presentation/pages/EmployeeDashboard.tsx` — rute/menu `spi-beranda`, halaman awal, tombol muat ulang akses.

### Skema/data environment (sesuai izin)
- Kolom baru di `asdp_spi_pegawai`: `asdp_spi_email_login` (String 256) dan lookup `asdp_spi_Peran_Aplikasi`; `PublishAllXml` HTTP 204. Skrip: `out/spi_schema_peran_pegawai.py`.
- Satu baris Pegawai akun CLI aktif (`senoaji.pamungkas@mhs.unj.ac.id`) diisi dengan Peran Superuser; diverifikasi 1 baris cocok. Skrip: `out/spi_isi_pegawai_login.py`.
- Model di-regenerate lewat `pa app add data-source --connector dataverse --table ... --org-url ... --json` (bukan edit manual). Cadangan: `out/backup_cli/`.

## Angka kunci — hitung ulang independen

Sumber: `out/verifikasi_beranda_tahap_b.py`, dibaca langsung dari `dev-spi-asdp` (read-only), `2026-11-27`.

| Item | Hasil |
|---|---|
| Baris aktif | Penugasan 2, Langkah 23, Temuan 4, Persetujuan 5, Tahap 6, Log 8, Peran 5, Akses Peran 40 |
| Penugasan berjalan / terlambat | 0 / 1 (`Advisory Ekspansi Ekosistem Digital`, progres 55% = 6 dari 11 langkah) |
| Penugasan selesai | 1 (`Assurance Tata Kelola dan Management TI`, 12 dari 12 = 100%) |
| Temuan lewat target | 1 (TA-01, 31 Oktober 2026) |
| Persetujuan menunggu (Superuser) | 2 (`Permintaan Data` → Kepala SPI; `TA-02 …` → Auditor Pelaksana Audit) |
| Perlu perhatian | 11 butir → tampil 8, "dan 3 butir lainnya" |
| Aktivitas terbaru | 6 entri; teratas 21 November 2026 |
| TA-02 / TA-03 / TA-04 | 15 Des 2026 (≤30 hari, bobot 1) / 31 Jan 2027 (tidak tampil) / Closed (diabaikan) |

Uji unit (`npx vitest run src/application/spi/berandaCalculator.test.ts`): **13/13 lulus**, termasuk 8 butir + sisa 3, kartu menunggu = butir bobot 0 yang sama, penugasan belum disetujui tidak muncul di kartu terlambat/berjalan dan tidak menghasilkan butir langkah.

## Pemeriksaan otomatis
- `npx tsc -b --pretty false`: **lulus**.
- `npm run lint`: **0 error**, 2 warning lama (`SuperDocTrialPage.tsx:123`, `XlsxTrialPage.tsx:89`), tidak disentuh.
- `npm run build`: **gagal di lingkungan ini**, bukan error kode. Vite `transforming...` kehabisan memori: `Killed` dengan heap 4–6 GB, dan `FATAL ERROR: Reached heap limit` (exit 134) dengan heap 1536 MB / RSS 2,3 GB. Perlu build ulang pada mesin dengan memori lebih besar.
- `npx vitest run` (semua): 5 tes lama `AuthService.test.ts` gagal karena email `example.com` tidak lagi diizinkan `authConfig`; sudah demikian sebelum perubahan ini, sengaja tidak diubah.

## Langkah uji manual (oleh pemilik, setelah app di-push)
1. Login sebagai `senoaji.pamungkas@mhs.unj.ac.id`, buka app dari make.powerapps.com. Beranda harus jadi halaman awal.
2. Saat data dimuat: hanya skeleton + "Memuat data Beranda…"; **jangan** menampilkan angka 0.
3. Metrik: Penugasan berjalan **0**, terlambat **1**, Temuan lewat target **1**, Persetujuan menunggu **2**.
4. "Perlu perhatian": 8 butir + "dan 3 butir lainnya"; lima butir langkah terlambat berasal dari penugasan Advisory. "Menunggu keputusan Anda": 2 butir, keterangan tahap aktif memakai nama peran pengguna (bukan nama tahap dari tabel, yang null di seed).
5. "Progres penugasan": 2 baris — 100% (Disetujui) dan 55% (Disetujui). "Aktivitas terbaru": 6 entri, urutan teratas 21 November 2026.
6. Ganti pemilih peran di bilah SPI menjadi Kepala SPI: "Menunggu keputusan Anda" harus tinggal 1 (`Permintaan Data`). Kembali ke Superuser → 2 lagi.
7. Periksa lencana: Berjalan `#E1ECFF`/`#1A4FB0`; Terlambat `#FDE2E2`/`#9B1C1C`; Selesai tepat waktu dan Selesai terlambat sama-sama `#DDF3E6`/`#14633A` dengan teks berbeda; Belum ada langkah `#E9EDF3`/`#3A4660`. Tidak ada kuning di Beranda.
8. Putuskan koneksi/simulasikan galat: muncul pesan galat + "Coba Lagi", dan "Muat Ulang Akses" bila aturan SPI gagal dimuat.

## Asumsi dan keraguan
- Gambar prototipe (`image tidak bisa akses dashboard aplikasi.png.png`) tidak bisa dibaca oleh model ini. Layout, urutan kartu, dan warna hanya mengikuti instruksi tertulis; perlu konfirmasi visual oleh pemilik.
- SDK yang terpasang tidak mengekspor `initialize()` publik; hanya `getContext()`. `AuthService` memanggil `getContext()` sebelum dashboard dirender dan service generated memakai `getClient()` internal. Perlu dipastikan di Local Play bahwa runtime data sudah siap sebelum `getAll` pertama.
- Status penugasan tetap dihitung dari langkah. Penugasan yang semua langkahnya selesai tidak masuk "perlu perhatian" walaupun tanggal rencananya lewat; ini diselaraskan dengan warna hijau pada kartu.
- Tahap aktif persetujuan diturunkan dari jumlah log `Disetujui` + 1 karena `asdp_spi_tahap_saat_ini` bernilai 0 pada seed.
- Superuser dianggap berwenang di semua tahap karena `bawaanSistem` dan 10 aturan bawaan di `asdp_spi_akses_peran`.
- 9 Pegawai hasil seed belum memiliki email/UPN. Tidak ditebak; mereka masih bergantung pada pemilih peran UI atau jembatan Admin/Operator/Viewer.
- Variasi Web API baru: binding lookup yang benar adalah `"asdp_spi_Peran_Aplikasi@odata.bind": "/asdp_spi_perans(<id>)"`; bentuk huruf kecil `asdp_spi_peran_aplikasi` ditolak HTTP 400. Tidak ada `SKILL.md` terkait Dataverse di proyek atau konfigurasi (yang ada hanya `spj-builder`, tidak relevan), jadi variasi ini dicatat di laporan ini dan di skrip `out/spi_isi_pegawai_login.py`.
- Belum ada `pa app push`/publish; sesuai aturan, itu menjadi tanggung jawab pemilik.
