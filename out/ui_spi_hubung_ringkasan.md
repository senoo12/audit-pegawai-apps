# Penyambungan UI ke tabel SPI (Audit Universe → Renstra → Penugasan)

## Yang diubah

### Lapisan aplikasi
- `src/application/spi/spiTypes.ts` — tipe domain SPI, konstanta nama halaman, level akses, alur, dan records.
- `src/application/spi/SpiAccessService.ts` — resolver peran + pembaca level akses dari `asdp_spi_akses_peran`.
- `src/application/spi/SpiApprovalService.ts` — pembaca urutan/penyetuju dari `asdp_spi_alur_tahap`.
- `src/application/spi/SpiDataService.ts` — fasilitas baca/ubah AU, Renstra, Penugasan.

### Adapter Dataverse
- `src/infrastructure/repositories/DataverseSpiAccessRepository.ts` — Peran + Akses Peran.
- `src/infrastructure/repositories/DataverseSpiApprovalRepository.ts` — Alur Tahap + nama Peran penyetuju.
- `src/infrastructure/repositories/DataverseSpiRepository.ts` — AU, versi, Renstra, item Renstra, Penugasan, tim, Persetujuan.
- `src/infrastructure/container.ts` — daftar service baru.

### UI
- `src/presentation/pages/AuditUniversePage.tsx` — daftar/filter/detail AU; edit bila level `Ubah`.
- `src/presentation/pages/RenstraTahunanPage.tsx` — daftar Renstra + item; ubah status bila level `Ubah`.
- `src/presentation/pages/PenugasanPage.tsx` — daftar/detail Penugasan, anggota tim, status persetujuan; ubah status bila level `Ubah`.
- `src/presentation/pages/SpiAlurPage.tsx` — tabel Alur Tahap (hanya bila halaman `Alur Persetujuan` level `Lihat`).
- `src/presentation/components/SpiApprovalTimeline.tsx` — timeline penyetuju dari tabel.
- `src/presentation/pages/SpiPages.css` — gaya bersama + bilah pemilih Peran SPI.
- `src/presentation/pages/EmployeeDashboard.tsx` — rute/menu SPI, pemilih Peran SPI, pengaman halaman.

`src/generated/` tidak diedit. Dokumen/berkas tidak disentuh pada tahap ini.

## Sumber data (bukan konstanta aplikasi)
- Hak akses menu dan tombol ubah: `asdp_spi_akses_perans` (`asdp_spi_level`: 0/1/2).
- Penyetuju dan urutan: `asdp_spi_alur_tahaps` + `asdp_spi_perans`.
- Status Penugasan: `asdp_spi_penugasans.asdp_spi_status_persetujuan` (Draf/Proses/Disetujui/Ditolak).
- Progres/langkah tidak dipakai sebagai status Penugasan.

## Verifikasi data independen
- AU 8, versi 1, Renstra 2, item Renstra 9, Penugasan 2, anggota tim 12, Pegawai 10, peran tim 4, Persetujuan 5, Akses Peran 40, Alur Tahap 6, Peran 5.
- Semua `item_renstra`, `pegawai`, dan `peran_tim` pada tim Penugasan memiliki lookup yang cocok (0 orphan).

## Pemeriksaan kode
- `npx tsc -b --pretty false`: lulus.
- `npm run lint`: 0 error, 2 warning lama di `SuperDocTrialPage.tsx` dan `XlsxTrialPage.tsx`.
- `npm run build`: **gagal OOM/killed (exit 137/134)** pada tahap `vite build` karena memori lingkungan tidak cukup (tersedia ~2,8 GB; Chrome memakai ~2 GB). Percobaan dengan heap 1536–2300 MB, `minify=false`, `maxParallelFileOps=1`, dan `treeshake=false` tetap gagal. Ini juga terjadi sebelum perubahan ini.

## Langkah uji manual (pemilik proyek)
1. Login, buka aplikasi. Bilah atas memuat daftar Peran SPI dari tabel; peran awal: Admin→Superuser, Operator→Auditor Tata Kelola, Viewer→Auditor Pelaksana Audit (jembatan sementara).
2. Ganti Peran SPI ke `Auditor Pelaksana Audit`: menu Renstra Tahunan dan Audit Universe harus hilang; Penugasan tetap ada.
3. Ganti ke `Kepala SPI`: menu Alur Persetujuan muncul; tombol ubah Renstra/AU tetap tidak ada; Penugasan bisa diubah.
4. Buka Audit Universe: 8 objek, filter versi, klik baris, ubah kategori/risiko lalu Simpan. Peran `Auditor Tata Kelola` harus bisa; `Auditor Pelaksana Audit` tidak melihat tombol Simpan.
5. Buka Renstra Tahunan: 2 renstra/9 item. Ubah status pada peran `Auditor Tata Kelola`/`Superuser` lalu muat ulang; nilainya harus menetap.
6. Buka Penugasan: 2 penugasan, status `Disetujui`, anggota tim tampil, timeline menunjukkan `Kepala SPI` (tahap 1) dan `Auditor Pelaksana Audit` (tahap 1 Tindak lanjut temuan) sesuai tabel.
7. Buka Alur Persetujuan (Kepala SPI/Superuser): 6 baris, penyetuju sesuai tabel.

## Hal yang belum pasti
- Belum ada relasi data Pegawai ↔ Peran SPI. Jembatan peran lama di `SpiAccessService` masih dipakai sebagai default; pemilih peran di UI hanya pembatas tampilan. Perlu keputusan/kolom Dataverse bila pemetaan harus otomatis dan berwenang.
- `npm run build` belum lulus karena OOM lingkungan; pemilik perlu menjalankan build di mesin dengan memori lebih besar/publish.
- Update choice ke `null` untuk `asdp_spi_tingkat_risiko` belum diuji runtime (batasan tipe generated); simpan dengan nilai risiko konkret lebih aman.
- Rentang G2 `40 Data Analytics` dan kolom `asdp_spi_langkah_laporan_akhir` masih tidak ada di `src/generated/`; tidak dipakai UI ini.
