# SPI Audit Workspace — Spesifikasi Dataverse Tahap 1

Status: **Tahap 1 saja. Tidak ada perubahan environment.** Halaman dokumentasi yang dibaca tercantum di bagian akhir.

Konvensi:
- **Q1/Q1b selesai:** prefix logical name final = `asdp_spi_` (setiap kata dipisah `_`). Seluruh logical name di dokumen ini sudah memakai prefix tersebut.
- **Benturan aturan publisher prefix:** halaman `pac solution init` (https://learn.microsoft.com/en-us/power-platform/developer/cli/reference/solution) menyatakan `--publisher-prefix` wajib **2–8 karakter, alphanumeric, diawali huruf, tidak boleh diawali `mscrm`**. Jadi `asdp_spi_` (9 karakter + underscore) **dan** `asdp_spi` (ada underscore) tidak bisa dipakai sebagai nilai `--publisher-prefix`. Usulan: publisher prefix = **`asdpspi`** (7 karakter alphanumeric), sedangkan logical name tetap `asdp_spi_*` ditulis eksplisit lewat Web API. **Ini perlu konfirmasi sebelum eksekusi** (lihat Q1c di bawah).
- Logical name: huruf kecil `snake_case`. Schema name turunan: `asdp_spi_Pegawai`, `asdp_spi_NamaPegawai`, dst.
- Semua label memakai LCID **1057** (Bahasa Indonesia).
- `Choice` global diberi kode `G1`–`G9`, `Choice` lokal `L1`–`L6`. Nilai angka adalah nilai option yang diusulkan; sistem yang akan menetapkan saat pembuatan bila memungkinkan.
- Cascade notation: `Parental` = Assign/Share/Delete/Reparent ikut induk; `Referential` = Delete `RemoveLink`, Assign/Share `NoCascade`; `Custom` = dijelaskan per relasi.

## Daftar Choice

### Global
| Kode | Nama | Nilai → label | Dipakai oleh |
|---|---|---|---|
| G1 | `asdp_spi_status_dokumen` | 10 Draf; 20 Proses pengajuan; 30 Disetujui; 40 Ditolak | Universe Versi, Renstra, Penugasan |
| G2 | `asdp_spi_jenis_penugasan` | 10 Assurance; 20 Advisory; 30 Investigatif | Templat Fase, Alur Tahap, Renstra Item, Penugasan |
| G3 | `asdp_spi_halaman_akses` | 10 Beranda; 20 Renstra Tahunan; 30 Audit Universe; 40 Penugasan; 50 Temuan dan Tindak Lanjut; 60 Berkas Audit; 70 Persetujuan; 80 Alur Persetujuan; 90 Pengaturan Prosedur; 100 Generate Draf AI | Akses Peran |
| G4 | `asdp_spi_level_akses` | 0 Tidak ada; 1 Lihat; 2 Ubah | Akses Peran |
| G5 | `asdp_spi_jenis_dokumen` | 10 Audit Universe; 20 Renstra Tahunan; 30 Penugasan; 40 Output langkah; 50 Tindak lanjut temuan | Alur Tahap, Persetujuan |
| G6 | `asdp_spi_status_langkah` | 0 Belum diajukan; 10 Proses pengajuan; 20 Disetujui; 30 Ditolak | Langkah |
| G7 | `asdp_spi_status_persetujuan` | 10 Menunggu; 20 Disetujui; 30 Ditolak | Persetujuan |
| G8 | `asdp_spi_keputusan_persetujuan` | 10 Diajukan; 20 Disetujui; 30 Ditolak | Riwayat Persetujuan |
| G9 | `asdp_spi_tingkat_risiko` | 10 Tinggi; 20 Sedang; 30 Rendah | Temuan; kolom Calculated di Objek Audit Universe |

### Local
| Kode | Tabel kolom | Nilai → label |
|---|---|---|
| L1 | `asdp_spi_renstra_item.asdp_spi_triwulan` | 10 TW I; 20 TW II; 30 TW III; 40 TW IV |
| L2 | `asdp_spi_audit_universe.asdp_spi_kategori` | 10 Operasional; 20 Keuangan; 30 Teknologi; 40 Strategis; 50 Kepatuhan; 60 SDM (dari jawaban Q2/Q9) |
| L4 | `asdp_spi_temuan.asdp_spi_status` | 10 Open; 20 Dalam proses; 30 Menunggu verifikasi; 40 Closed |
| L5 | `asdp_spi_berkas.asdp_spi_jenis` | 10 Lampiran; 20 Output langkah; 30 Bukti tindak lanjut; 40 Draf AI |
| L6 | `asdp_spi_log_ai.asdp_spi_status` | 10 Draf; 20 Dipakai; 30 Dipakai disunting |

---

## A. Konfigurasi prosedur

### 1. Pegawai
- **Display name** Pegawai · **logical name** `asdp_spi_pegawai` · **plural** Pegawai · **User/Team-owned** — perlu `ownerid` agar anggota tim dapat di-*share* bersama Penugasan.
- **Primary name** `asdp_spi_nama_pegawai`.

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Nama | `asdp_spi_nama_pegawai` | Single line of text | Wajib | Primary name |
| Pengguna sistem | `asdp_spi_systemuser` | Lookup → `systemuser` | Opsional | Cermin akun Dataverse; cascade `Referential` |
| Aktif | `asdp_spi_aktif` | Yes/No | Wajib | Default Ya; hanya yang Aktif tampil sebagai pilihan anggota |

- **Choice:** tidak ada.
- **Lookup/relasi:** `asdp_spi_pegawai` N:1 `systemuser` → `Referential`, Delete `RemoveLink`; alasan: penghapusan akun tidak boleh menghapus riwayat kepegawaian. 1:N ke `asdp_spi_tim_penugasan`, `asdp_spi_komentar`, `asdp_spi_berkas` (peninjau), `asdp_spi_log_ai` (petugas QA) → `Referential`. N:N ke `asdp_spi_langkah` via tabel intersect `asdp_spi_langkah_pegawai`.
- **Alternate key:** `asdp_spi_systemuser` (usulan) — mencegah duplikat cermin akun; nilai null tidak ikut dijadikan kunci.
- **Validasi server:** plugin menolak baris Aktif dengan `systemuser` kosong bila akun tersedia; plugin menolak pemilihan Pegawai nonaktif pada Tim Penugasan.

### 2. Peran
- **Display name** Peran · **logical name** `asdp_spi_peran` · **plural** Peran · **Organization-owned** — konfigurasi global, tidak perlu owner per baris.
- **Primary name** `asdp_spi_nama_peran`.

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Nama | `asdp_spi_nama_peran` | Single line of text | Wajib | Primary name |
| Keterangan | `asdp_spi_keterangan` | Multiple lines of text | Opsional | |
| Bawaan sistem | `asdp_spi_bawaan_sistem` | Yes/No | Wajib | Default Tidak; `Superuser` = Ya |

- **Choice:** tidak ada. Nilai awal: `Superuser` (bawaan sistem = Ya) + peran penyetuju dari `asdp_spi_peran_tim`/alur.
- **Lookup/relasi:** 1:N ke `asdp_spi_akses_peran` → `Parental`; alasan: akses adalah bagian dari peran dan ikut terhapus. 1:N ke `asdp_spi_alur_tahap`, `asdp_spi_persetujuan_tahap` → `Referential`, Delete `RemoveLink`; alasan: riwayat persetujuan tetap ada walaupun peran dihapus.
- **Alternate key:** `asdp_spi_nama_peran` (usulan).
- **Validasi server:** plugin menolak hapus/update nama pada `bawaan_sistem = Ya`; security role membatasi tulis hanya Administrator.

### 3. Akses Peran
- **Display name** Akses Peran · **logical name** `asdp_spi_akses_peran` · **plural** Akses Peran · **Organization-owned**.
- **Primary name** `asdp_spi_nama_aturan` (teks hasil generate `⟨Peran⟩ | ⟨Halaman⟩`, karena tidak ada nama alami).

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Nama aturan | `asdp_spi_nama_aturan` | Single line of text | Wajib | Diisi plugin |
| Peran | `asdp_spi_peran` | Lookup → `asdp_spi_peran` | Wajib | Parental |
| Halaman | `asdp_spi_halaman` | Choice **G3** | Wajib | |
| Level | `asdp_spi_level` | Choice **G4** | Wajib | Default `Tidak ada` (= deny eksplisit) |

- **Choice:** G3, G4 global.
- **Lookup/relasi:** N:1 `asdp_spi_peran` → `Parental`.
- **Alternate key:** `asdp_spi_peran + asdp_spi_halaman` (sesuai permintaan).
- **Validasi server:** plugin mengisi `asdp_spi_nama_aturan` sebelum create; plugin menolak perubahan baris Peran `Superuser`; web app hanya memakai tabel ini untuk visibilitas menu (enforcement tetap security role, lihat Q3).

### 4. Peran Tim
- **Display name** Peran Tim · **logical name** `asdp_spi_peran_tim` · **plural** Peran Tim · **Organization-owned**.
- **Primary name** `asdp_spi_nama_peran_tim`.

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Nama | `asdp_spi_nama_peran_tim` | Single line of text | Wajib | Primary name |
| Penanda QA | `asdp_spi_penanda_qa` | Yes/No | Wajib | Default Tidak |

- **Choice:** tidak ada. Nilai awal: Ketua Tim Audit; Tim Audit; Inspektur Operasional Audit; Tim QA (`penanda_qa = Ya`).
- **Lookup/relasi:** 1:N ke `asdp_spi_tim_penugasan` → `Referential`, Delete `RemoveLink`.
- **Alternate key:** `asdp_spi_nama_peran_tim` (usulan).
- **Validasi server:** plugin memastikan **maksimal satu** Peran Tim dengan `penanda_qa = Ya`; hapus ditolak bila masih dipakai Tim Penugasan.

### 5. Templat Fase
- **Display name** Templat Fase · **logical name** `asdp_spi_templat_fase` · **plural** Templat Fase · **Organization-owned**.
- **Primary name** `asdp_spi_nama_fase`.

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Nama fase | `asdp_spi_nama_fase` | Single line of text | Wajib | |
| Jenis penugasan | `asdp_spi_jenis_penugasan` | Choice **G2** | Wajib | |
| Urutan | `asdp_spi_urutan_fase` | Whole number | Wajib | Min 1 |
| Aktif | `asdp_spi_aktif` | Yes/No | Wajib | Default Ya |

- **Choice:** G2 global.
- **Lookup/relasi:** 1:N ke `asdp_spi_templat_langkah` → `Parental`; alasan: langkah adalah bagian templat fase.
- **Alternate key:** `asdp_spi_jenis_penugasan + asdp_spi_urutan_fase` (usulan) — mencegah urutan ganda.
- **Validasi server:** business rule min `1`; plugin menolak urutan duplikat lintas baris; fase nonaktif tidak dipakai saat generate Penugasan.

### 6. Templat Langkah
- **Display name** Templat Langkah · **logical name** `asdp_spi_templat_langkah` · **plural** Templat Langkah · **Organization-owned**.
- **Primary name** `asdp_spi_rincian_prosedur`.

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Templat fase | `asdp_spi_templat_fase` | Lookup → `asdp_spi_templat_fase` | Wajib | Parental |
| Kode | `asdp_spi_kode` | Single line of text | Opsional | Dipakai `sub-kegiatan dari` |
| Rincian prosedur | `asdp_spi_rincian_prosedur` | Single line of text | Wajib | Primary name |
| Deliverable | `asdp_spi_deliverable` | Single line of text | Opsional | |
| Sub-kegiatan dari | `asdp_spi_sub_kegiatan_dari` | Single line of text | Opsional | Merujuk `asdp_spi_kode` |
| Kelompok persetujuan | `asdp_spi_kelompok_persetujuan` | Single line of text | Opsional | Kosong dinormalisasi `-` |
| Perlu persetujuan | `asdp_spi_perlu_persetujuan` | Yes/No | Wajib | Default Ya |
| Langkah laporan akhir | `asdp_spi_langkah_laporan_akhir` | Yes/No | Wajib | Default Tidak |
| Urutan | `asdp_spi_urutan_langkah` | Whole number | Wajib | Min 1 |

- **Choice:** tidak ada.
- **Lookup/relasi:** N:1 `asdp_spi_templat_fase` → `Parental`. Tidak ada relasi ke `asdp_spi_langkah`; nilai **disalin**, bukan ditautkan (snapshot).
- **Alternate key:** `asdp_spi_templat_fase + asdp_spi_urutan_langkah` (usulan).
- **Validasi server:** plugin: tepat satu `asdp_spi_langkah_laporan_akhir = Ya` per jenis penugasan (lintas fase); `asdp_spi_sub_kegiatan_dari` harus cocok dengan `asdp_spi_kode` dalam fase yang sama; normalisasi kelompok kosong → `-`.

### 7. Alur Tahap
- **Display name** Alur Tahap · **logical name** `asdp_spi_alur_tahap` · **plural** Alur Tahap · **Organization-owned**.
- **Primary name** `asdp_spi_nama_aturan` (generate `⟨Jenis dokumen⟩|⟨Jenis penugasan⟩|⟨Kunci blok⟩|⟨Urutan⟩`).

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Nama aturan | `asdp_spi_nama_aturan` | Single line of text | Wajib | Diisi plugin |
| Jenis dokumen | `asdp_spi_jenis_dokumen` | Choice **G5** | Wajib | |
| Jenis penugasan | `asdp_spi_jenis_penugasan` | Choice **G2** | Opsional | Kosong = alur untuk semua jenis |
| Kunci blok | `asdp_spi_kunci_blok` | Single line of text | Wajib* | Default `-`; `-` = alur umum untuk jenis dokumen itu |
| Urutan tahap | `asdp_spi_urutan_tahap` | Whole number | Wajib | Mulai 1 |
| Peran penyetuju | `asdp_spi_peran_penyetuju` | Lookup → `asdp_spi_peran` | Wajib | Referential |

- **Choice:** G5, G2 global.
- **Lookup/relasi:** N:1 `asdp_spi_peran` → `Referential`, Delete `RemoveLink`. Salinan alur ke `asdp_spi_persetujuan_tahap` dibuat saat pengajuan.
- **Alternate key:** `asdp_spi_jenis_dokumen + asdp_spi_jenis_penugasan + asdp_spi_kunci_blok + asdp_spi_urutan_tahap` (sesuai permintaan).
- **Validasi server:** plugin normalisasi kunci blok kosong → `-` (**asumsi**, karena komponen kunci null tidak bisa diandalkan untuk uniqueness); plugin memastikan urutan 1..N tanpa celah; peran penyetuju wajib memiliki akses halaman Persetujuan minimal `Lihat`.

---

## B. Perencanaan

### 8. Versi Audit Universe
- **Display name** Versi Audit Universe · **logical name** `asdp_spi_universe_versi` · **plural** Versi Audit Universe · **User/Team-owned** — status diajukan perlu `ownerid` sebagai pembuat/pengaju.
- **Primary name** `asdp_spi_nama_versi`.

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Nama versi | `asdp_spi_nama_versi` | Single line of text | Wajib | |
| Status | `asdp_spi_status` | Choice **G1** | Wajib | Default Draf |

- **Choice:** G1 global.
- **Lookup/relasi:** 1:N ke `asdp_spi_audit_universe` → `Parental`; alasan: objek adalah bagian versi dan ikut dihapus bersama versi.
- **Alternate key:** tidak ada; GUID cukup, status bukan identitas.
- **Validasi server:** plugin memastikan maksimal satu versi berstatus `Proses pengajuan`; plugin mengunci objek selama status itu; plugin mengembalikan status ke Draf jika objek diubah setelah `Disetujui`/`Ditolak`.

### 9. Objek Audit Universe
- **Display name** Objek Audit Universe · **logical name** `asdp_spi_audit_universe` · **plural** Objek Audit Universe · **User/Team-owned**.
- **Primary name** `asdp_spi_nama_objek`.

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Nama objek | `asdp_spi_nama_objek` | Single line of text | Wajib | |
| Unit atau fungsi | `asdp_spi_unit_fungsi` | Single line of text | Wajib | |
| Kategori | `asdp_spi_kategori` | Choice **L2** | Wajib | Operasional, Keuangan, Teknologi, Strategis, Kepatuhan, SDM |
| Kemungkinan | `asdp_spi_kemungkinan` | Whole number | Wajib | 1–5 |
| Dampak | `asdp_spi_dampak` | Whole number | Wajib | 1–5 |
| Skor risiko | `asdp_spi_skor_risiko` | **Calculated** (Whole number) | — | `asdp_spi_kemungkinan × asdp_spi_dampak` |
| Tingkat risiko | `asdp_spi_tingkat_risiko` | **Calculated** (Choice G9) | — | ≥15 Tinggi; 8–14 Sedang; <8 Rendah |
| Audit terakhir | `asdp_spi_audit_terakhir` | Date only | Opsional | |
| Versi | `asdp_spi_universe_versi` | Lookup → `asdp_spi_universe_versi` | Wajib | Parental |

- **Choice:** L2 lokal (values kosong/ragu); G9 global untuk hasil Calculated.
- **Lookup/relasi:** N:1 `asdp_spi_universe_versi` → `Parental`. 1:N ke `asdp_spi_renstra_item` → `Referential`, Delete `RemoveLink`; alasan: item renstra historis tidak ikut terhapus.
- **Alternate key:** `asdp_spi_universe_versi + asdp_spi_nama_objek` (usulan).
- **Validasi server:** business rule min/max 1–5; plugin menolak create/update saat versi `Proses pengajuan`; plugin mengubah status versi menjadi Draf bila ada perubahan setelah keputusan.

### 10. Renstra
- **Display name** Renstra · **logical name** `asdp_spi_renstra` · **plural** Renstra · **User/Team-owned**.
- **Primary name** `asdp_spi_nama_renstra` (teks `Renstra ⟨tahun⟩`). **Catatan:** `tahun` bertipe Whole number sehingga tidak memenuhi syarat primary name (harus teks); tahun dijadikan alternate key unik.

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Nama renstra | `asdp_spi_nama_renstra` | Single line of text | Wajib | Primary name, diisi plugin |
| Tahun | `asdp_spi_tahun` | Whole number | Wajib | Unik; 1900–2100 |
| Status | `asdp_spi_status` | Choice **G1** | Wajib | Default Draf |

- **Choice:** G1 global.
- **Lookup/relasi:** 1:N ke `asdp_spi_renstra_item` → `Parental`; 1:N ke `asdp_spi_persetujuan` → `Referential`, Delete `RemoveLink`.
- **Alternate key:** `asdp_spi_tahun` (sesuai permintaan: unik).
- **Validasi server:** plugin mengisi nama dari tahun; plugin menolak penggunaan Renstra oleh Penugasan kecuali status `Disetujui`.

### 11. Item Renstra
- **Display name** Item Renstra · **logical name** `asdp_spi_renstra_item` · **plural** Item Renstra · **User/Team-owned**.
- **Primary name** `asdp_spi_judul`.

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Renstra | `asdp_spi_renstra` | Lookup → `asdp_spi_renstra` | Wajib | Parental |
| Objek Audit Universe | `asdp_spi_audit_universe` | Lookup → `asdp_spi_audit_universe` | Wajib | Referential |
| Judul | `asdp_spi_judul` | Single line of text | Wajib | Primary name |
| Jenis penugasan | `asdp_spi_jenis_penugasan` | Choice **G2** | Wajib | |
| Triwulan | `asdp_spi_triwulan` | Choice **L1** | Wajib | |
| Perkiraan hari kerja | `asdp_spi_perkiraan_hari_kerja` | Whole number | Wajib | Min 1 |

- **Choice:** G2 global; L1 lokal.
- **Lookup/relasi:** N:1 `asdp_spi_renstra` → `Parental`; N:1 `asdp_spi_audit_universe` → `Referential`, Delete `RemoveLink`; 1:N ke `asdp_spi_penugasan` → `Referential` + **custom**: plugin menolak hapus bila sudah dipakai.
- **Alternate key:** `asdp_spi_renstra + asdp_spi_audit_universe` (usulan) — satu objek hanya satu item per Renstra.
- **Validasi server:** plugin menolak item jika versi AU induk tidak `Disetujui`; plugin menolak hapus item yang sudah dipakai Penugasan.

---

## C. Penugasan

### 12. Penugasan
- **Display name** Penugasan · **logical name** `asdp_spi_penugasan` · **plural** Penugasan · **User/Team-owned** — `ownerid` = pengaju, dipakai untuk pengembalian dokumen saat Ditolak.
- **Primary name** `asdp_spi_nama_penugasan`.

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Nama | `asdp_spi_nama_penugasan` | Single line of text | Wajib | |
| Jenis | `asdp_spi_jenis` | Choice **G2** | Wajib | |
| Auditee | `asdp_spi_auditee` | Single line of text | Wajib | |
| PIC auditee | `asdp_spi_pic_auditee` | Single line of text | Opsional | |
| Mulai | `asdp_spi_mulai` | Date only | Wajib | Tanggal penerbitan SPRINT |
| Rencana selesai | `asdp_spi_rencana_selesai` | Date only | Wajib | Target laporan akhir |
| Status persetujuan | `asdp_spi_status_persetujuan` | Choice **G1** | Wajib | Default Draf |
| Realisasi biaya | `asdp_spi_realisasi_biaya` | Currency | Opsional | Diisi setelah selesai |
| Item Renstra | `asdp_spi_item_renstra` | Lookup → `asdp_spi_renstra_item` | Opsional | Relasi ke Renstra bersifat opsional |
| Pemilik | `ownerid` | Sistem | Wajib | Pengaju |

- **Choice:** G1, G2 global. **Status pelaksanaan tidak disimpan** — dihitung di UI/plugin dari `asdp_spi_langkah_laporan_akhir`, `asdp_spi_realisasi_selesai`, dan `asdp_spi_rencana_selesai`; alasan: nilai turunan mudah kedaluwarsa jika disimpan (lihat asumsi A7).
- **Lookup/relasi:** N:1 `asdp_spi_item_renstra` → `Referential`, Delete `RemoveLink` + **custom**: plugin membatasi satu Penugasan per Item Renstra; 1:N ke `asdp_spi_tim_penugasan`, `asdp_spi_langkah`, `asdp_spi_temuan`, `asdp_spi_berkas`, `asdp_spi_persetujuan` → `Parental`/`Referential` sesuai anaknya.
- **Alternate key:** `asdp_spi_item_renstra` — **kolom kunci ini sekaligus menjamin "satu item hanya dipakai satu penugasan"**; baris dengan lookup kosong tidak dibatasi kunci, sehingga aturan "kosong boleh" tetap berlaku.
- **Validasi server:** plugin: `asdp_spi_rencana_selesai > asdp_spi_mulai`; `asdp_spi_realisasi_biaya` hanya boleh diisi bila status `Disetujui` dan langkah laporan akhir selesai; create selalu memaksa `Draf`; generate langkah hanya dari templataktif.

### 13. Anggota Tim Penugasan
- **Display name** Anggota Tim Penugasan · **logical name** `asdp_spi_tim_penugasan` · **plural** Anggota Tim Penugasan · **User/Team-owned**.
- **Primary name** `asdp_spi_nama_anggota` (generate `⟨Penugasan⟩ – ⟨Pegawai⟩ – ⟨Peran Tim⟩`).

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Nama anggota | `asdp_spi_nama_anggota` | Single line of text | Wajib | Diisi plugin |
| Penugasan | `asdp_spi_penugasan` | Lookup → `asdp_spi_penugasan` | Wajib | Parental |
| Pegawai | `asdp_spi_pegawai` | Lookup → `asdp_spi_pegawai` | Wajib | Referential |
| Peran tim | `asdp_spi_peran_tim` | Lookup → `asdp_spi_peran_tim` | Wajib | Referential |

- **Choice:** tidak ada.
- **Lookup/relasi:** seperti pada kolom; `Parental` ke Penugasan agar assign/share mengikuti induk.
- **Alternate key:** `asdp_spi_penugasan + asdp_spi_pegawai + asdp_spi_peran_tim` (usulan).
- **Validasi server:** plugin: satu Pegawai hanya satu Peran Tim per Penugasan; maksimal satu anggota dengan `penanda_qa = Ya` per Penugasan; Pegawai harus `Aktif`.

### 14. Langkah Penugasan
- **Display name** Langkah Penugasan · **logical name** `asdp_spi_langkah` · **plural** Langkah Penugasan · **User/Team-owned**.
- **Primary name** `asdp_spi_rincian_prosedur`.

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Penugasan | `asdp_spi_penugasan` | Lookup → `asdp_spi_penugasan` | Wajib | Parental |
| Fase | `asdp_spi_fase` | Single line of text | Wajib | Salinan templat |
| Urutan fase | `asdp_spi_urutan_fase` | Whole number | Wajib | Salinan |
| Urutan langkah | `asdp_spi_urutan_langkah` | Whole number | Wajib | |
| Kode | `asdp_spi_kode` | Single line of text | Opsional | Salinan |
| Rincian prosedur | `asdp_spi_rincian_prosedur` | Single line of text | Wajib | Primary name |
| Deliverable | `asdp_spi_deliverable` | Single line of text | Opsional | |
| Sub-kegiatan dari | `asdp_spi_sub_kegiatan_dari` | Single line of text | Opsional | |
| Kelompok persetujuan | `asdp_spi_kelompok_persetujuan` | Single line of text | Opsional | Default `-`; sama dalam satu penugasan → diajukan bersama |
| Perlu persetujuan | `asdp_spi_perlu_persetujuan` | Yes/No | Wajib | Default Ya, disalin dari templat |
| Pelaksana | `asdp_spi_pelaksana` | **N:N** → `asdp_spi_pegawai` | — | via intersect `asdp_spi_langkah_pegawai` (usulan, lihat A8) |
| Rencana selesai | `asdp_spi_rencana_selesai` | Date only | Wajib | |
| Realisasi selesai | `asdp_spi_realisasi_selesai` | Date only | Opsional | |
| Penanda QA | `asdp_spi_penanda_qa` | Yes/No | Opsional | Default Tidak |
| Tanggal QA | `asdp_spi_tanggal_qa` | Date only | Opsional | |
| Petugas QA | `asdp_spi_petugas_qa` | Lookup → `asdp_spi_pegawai` | Opsional | Referential |
| Ringkasan output | `asdp_spi_ringkasan_output` | Multiple lines of text | Opsional | Bukti pelaksanaan |
| Status persetujuan | `asdp_spi_status_persetujuan` | Choice **G6** | Wajib | Default Belum diajukan |

- **Choice:** G6 global.
- **Lookup/relasi:** N:1 `asdp_spi_penugasan` → `Parental`; N:1 `asdp_spi_petugas_qa` → `Referential`; **N:N** ke `asdp_spi_pegawai` via `asdp_spi_langkah_pegawai` (Delete `RemoveLink`); 1:N ke `asdp_spi_berkas`, `asdp_spi_komentar`, `asdp_spi_log_ai` → `Parental`/`Referential`; N:N ke `asdp_spi_persetujuan` via `asdp_spi_persetujuan_langkah`.
- **Alternate key:** `asdp_spi_penugasan + asdp_spi_urutan_langkah` (usulan).
- **Validasi server:** plugin menyalin `perlu persetujuan` + `kelompok persetujuan` dari templat saat create; plugin menolak pengajuan bila Induk Penugasan belum `Disetujui` atau output kosong; QA hanya boleh diisi oleh anggota ber-peran QA; plugin menolak pengajuan langkah dengan `perlu persetujuan = Tidak`.

### 15. Berkas
- **Display name** Berkas · **logical name** `asdp_spi_berkas` · **plural** Berkas · **User/Team-owned**.
- **Primary name** `asdp_spi_nama_berkas`.

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Nama berkas | `asdp_spi_nama_berkas` | Single line of text | Wajib | |
| Jenis | `asdp_spi_jenis` | Choice **L5** | Wajib | |
| File | `asdp_spi_file` | File | Wajib | **Perlu verifikasi `FileAttributeMetadata` saat eksekusi** |
| Langkah | `asdp_spi_langkah` | Lookup → `asdp_spi_langkah` | Opsional | Tepat satu induk |
| Tindak lanjut | `asdp_spi_tindak_lanjut` | Lookup → `asdp_spi_tindak_lanjut` | Opsional | Tepat satu induk |
| Nama dokumen | `asdp_spi_nama_dokumen` | Single line of text | Opsional | Wajib bila jenis Draf AI |
| Peninjau | `asdp_spi_peninjau` | Lookup → `asdp_spi_pegawai` | Opsional | Wajib bila jenis Draf AI |
| Versi prompt | `asdp_spi_versi_prompt` | Single line of text | Opsional | Wajib bila jenis Draf AI |
| Sudah disunting manual | `asdp_spi_sudah_disunting_manual` | Yes/No | Opsional | Default Tidak |

- **Choice:** L5 lokal.
- **Lookup/relasi:** dua lookup opsional ke `asdp_spi_langkah` dan `asdp_spi_tindak_lanjut`, keduanya **`Custom`**: Delete `RemoveLink`, plugin yang menghapus berkas yatim; alasan: berkas hanya boleh memiliki satu induk sehingga tidak boleh ada dua relasi parental sekaligus. Lookup `asdp_spi_peninjau` → `Referential`.
- **Alternate key:** tidak ada (nama berkas boleh duplikat antar induk).
- **Validasi server:** plugin XOR: `asdp_spi_langkah` xor `asdp_spi_tindak_lanjut` harus terisi; untuk jenis `Draf AI`, tiga kolom AI wajib; plugin menolak perubahan `asdp_spi_file` setelah persetujuan langkah ditutup.

### 16. Komentar Langkah
- **Display name** Komentar Langkah · **logical name** `asdp_spi_komentar` · **plural** Komentar Langkah · **User/Team-owned**.
- **Primary name** `asdp_spi_judul_komentar` (generate `Komentar ⟨createdon⟩`).

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Judul | `asdp_spi_judul_komentar` | Single line of text | Wajib | Diisi plugin |
| Langkah | `asdp_spi_langkah` | Lookup → `asdp_spi_langkah` | Wajib | Parental |
| Isi komentar | `asdp_spi_isi` | Multiple lines of text | Wajib | |
| Penulis | `createdby` | Sistem | — | Sesuai permintaan |
| Waktu | `createdon` | Sistem | — | Sesuai permintaan |

- **Choice:** tidak ada.
- **Lookup/relasi:** N:1 `asdp_spi_langkah` → `Parental`.
- **Alternate key:** tidak ada.
- **Validasi server:** business rule `asdp_spi_isi` tidak kosong; plugin mengisi judul; `createdby`/`createdon` bersifat read-only.

### 17. Log Generate AI
- **Display name** Log Generate AI · **logical name** `asdp_spi_log_ai` · **plural** Log Generate AI · **User/Team-owned**.
- **Primary name** `asdp_spi_nama_generate` (generate `⟨Nama dokumen⟩ v⟨Versi prompt⟩`).

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Langkah | `asdp_spi_langkah` | Lookup → `asdp_spi_langkah` | Wajib | Parental |
| Nama dokumen | `asdp_spi_nama_dokumen` | Single line of text | Wajib | |
| Status | `asdp_spi_status` | Choice **L6** | Wajib | Default Draf |
| Versi prompt | `asdp_spi_versi_prompt` | Single line of text | Wajib | |
| Jumlah regenerate | `asdp_spi_jumlah_regenerate` | Whole number | Wajib | Default 0, min 0 |
| Berkas hasil | `asdp_spi_berkas_hasil` | Lookup → `asdp_spi_berkas` | Opsional | Referential |

- **Choice:** L6 lokal.
- **Lookup/relasi:** N:1 `asdp_spi_langkah` → `Parental`; N:1 `asdp_spi_berkas_hasil` → `Referential`, Delete `RemoveLink`.
- **Alternate key:** tidak ada.
- **Validasi server:** business rule min 0; plugin mewajibkan `asdp_spi_berkas_hasil` bila status `Dipakai`/`Dipakai disunting`; plugin menaikkan `jumlah_regenerate` saat regenerate.

---

## D. Temuan

### 18. Temuan
- **Display name** Temuan · **logical name** `asdp_spi_temuan` · **plural** Temuan · **User/Team-owned**.
- **Primary name** `asdp_spi_judul`.

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Penugasan | `asdp_spi_penugasan` | Lookup → `asdp_spi_penugasan` | Wajib | Parental |
| Kode | `asdp_spi_kode` | Single line of text | Wajib | Mis. `TA-01` |
| Judul | `asdp_spi_judul` | Single line of text | Wajib | Primary name |
| Kondisi | `asdp_spi_kondisi` | Multiple lines of text | Wajib | |
| Kriteria | `asdp_spi_kriteria` | Multiple lines of text | Wajib | |
| Rekomendasi | `asdp_spi_rekomendasi` | Multiple lines of text | Wajib | |
| Tingkat risiko | `asdp_spi_tingkat_risiko` | Choice **G9** | Wajib | |
| PIC auditee | `asdp_spi_pic_auditee` | Single line of text | Wajib | |
| Target penyelesaian | `asdp_spi_target_penyelesaian` | Date only | Wajib | |
| Status | `asdp_spi_status` | Choice **L4** | Wajib | Default Open |
| Tanggal closed | `asdp_spi_tanggal_closed` | Date only | Opsional | |

- **Choice:** G9 global; L4 lokal.
- **Lookup/relasi:** N:1 `asdp_spi_penugasan` → `Parental`; 1:N ke `asdp_spi_tindak_lanjut` → `Parental`; 1:N ke `asdp_spi_persetujuan` → `Referential`, Delete `RemoveLink`.
- **Alternate key:** `asdp_spi_penugasan + asdp_spi_kode` (sesuai permintaan).
- **Validasi server:** plugin mewajibkan `tanggal closed` bila status `Closed` dan mengosongkannya bila status kembali; plugin mengubah status menjadi `Menunggu verifikasi` saat tindak lanjut diajukan.

### 19. Tindak Lanjut
- **Display name** Tindak Lanjut · **logical name** `asdp_spi_tindak_lanjut` · **plural** Tindak Lanjut · **User/Team-owned**.
- **Primary name** `asdp_spi_judul_tindak_lanjut` (generate `Tindak lanjut ⟨tanggal⟩`).

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Temuan | `asdp_spi_temuan` | Lookup → `asdp_spi_temuan` | Wajib | Parental |
| Tanggal | `asdp_spi_tanggal` | Date only | Wajib | |
| Catatan | `asdp_spi_catatan` | Multiple lines of text | Wajib | |
| Pelaku | `createdby` | Sistem | — | Sesuai permintaan |

- **Choice:** tidak ada.
- **Lookup/relasi:** N:1 `asdp_spi_temuan` → `Parental`; 1:N ke `asdp_spi_berkas` → `Custom` (lihat Berkas).
- **Alternate key:** tidak ada.
- **Validasi server:** business rule `asdp_spi_catatan` tidak kosong; plugin mengisi judul; `createdby` read-only.

---

## E. Persetujuan

### 20. Persetujuan
- **Display name** Persetujuan · **logical name** `asdp_spi_persetujuan` · **plural** Persetujuan · **User/Team-owned** — `ownerid` = pengaju, dipakai saat dokumen Ditolak dikembalikan.
- **Primary name** `asdp_spi_judul`.

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Judul | `asdp_spi_judul` | Single line of text | Wajib | |
| Jenis dokumen | `asdp_spi_jenis_dokumen` | Choice **G5** | Wajib | |
| Tanggal diajukan | `asdp_spi_tanggal_diajukan` | Date and time | Wajib | |
| Tahap saat ini | `asdp_spi_tahap_saat_ini` | Whole number | Wajib | Default 1 |
| Jumlah tahap | `asdp_spi_jumlah_tahap` | Whole number | Wajib | Salinan alur |
| Status | `asdp_spi_status` | Choice **G7** | Wajib | Default Menunggu |
| Renstra | `asdp_spi_renstra` | Lookup → `asdp_spi_renstra` | Opsional | Referential |
| Penugasan | `asdp_spi_penugasan` | Lookup → `asdp_spi_penugasan` | Opsional | Referential |
| Temuan | `asdp_spi_temuan` | Lookup → `asdp_spi_temuan` | Opsional | Referential |
| Versi Audit Universe | `asdp_spi_universe_versi` | Lookup → `asdp_spi_universe_versi` | Opsional | Referential |
| Langkah wakil | `asdp_spi_langkah_wakil` | Lookup → `asdp_spi_langkah` | Opsional | Referential |
| Pemilik/pengaju | `ownerid` | Sistem | Wajib | |

- **Choice:** G5, G7 global.
- **Lookup/relasi:** kelima lookup dokumen → `Referential`, Delete `RemoveLink`; alasan: pengajuan adalah arsip, tetap ada setelah dokumen sumber dihapus. **N:N** ke `asdp_spi_langkah` via `asdp_spi_persetujuan_langkah` (Delete `RemoveLink`) untuk Output langkah satu kelompok. 1:N ke `asdp_spi_persetujuan_tahap`, `asdp_spi_persetujuan_log` → `Parental`.
- **Alternate key:** tidak ada; `ownerid` + tanggal sudah cukup untuk pelacakan.
- **Validasi server:** plugin: tepat satu dokumen induk terisi (khusus `Output langkah` boleh memakai N:N + `langkah wakil`); `1 ≤ tahap saat ini ≤ jumlah tahap`; saat Ditolak, `tahap saat ini = 1` dan `ownerid` tetap pengaju; plugin membuat salinan tahap dari `asdp_spi_alur_tahap` saat create.

### 21. Tahap Persetujuan
- **Display name** Tahap Persetujuan · **logical name** `asdp_spi_persetujuan_tahap` · **plural** Tahap Persetujuan · **Organization-owned** — salinan alur, append-only, bukan dokumen milik user.
- **Primary name** `asdp_spi_nama_tahap` (generate `Tahap ⟨urutan⟩ – ⟨Peran⟩`).

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Persetujuan | `asdp_spi_persetujuan` | Lookup → `asdp_spi_persetujuan` | Wajib | Parental |
| Urutan | `asdp_spi_urutan` | Whole number | Wajib | |
| Peran penyetuju | `asdp_spi_peran_penyetuju` | Lookup → `asdp_spi_peran` | Wajib | Referential, salinan |

- **Choice:** tidak ada.
- **Lookup/relasi:** N:1 `asdp_spi_persetujuan` → `Parental`; N:1 `asdp_spi_peran` → `Referential`, Delete `RemoveLink` — perubahan `asdp_spi_alur_tahap` tidak menyentuh salinan ini.
- **Alternate key:** `asdp_spi_persetujuan + asdp_spi_urutan` (usulan).
- **Validasi server:** plugin menolak update salinan oleh pengguna biasa; plugin memastikan urutan 1..`jumlah_tahap`.

### 22. Riwayat Persetujuan
- **Display name** Riwayat Persetujuan · **logical name** `asdp_spi_persetujuan_log` · **plural** Riwayat Persetujuan · **Organization-owned** — catatan audit append-only.
- **Primary name** `asdp_spi_nama_log` (generate `⟨Keputusan⟩ ⟨tahap⟩ ⟨tanggal⟩`).

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Persetujuan | `asdp_spi_persetujuan` | Lookup → `asdp_spi_persetujuan` | Wajib | Parental |
| Tahap | `asdp_spi_tahap` | Whole number | Wajib | |
| Pemutus | `asdp_spi_pemutus` | Lookup → `systemuser` | Wajib | Referential |
| Tanggal | `asdp_spi_tanggal` | Date and time | Wajib | |
| Keputusan | `asdp_spi_keputusan` | Choice **G8** | Wajib | |
| Catatan | `asdp_spi_catatan` | Multiple lines of text | Opsional | |

- **Choice:** G8 global.
- **Lookup/relasi:** N:1 `asdp_spi_persetujuan` → `Parental`; N:1 `systemuser` → `Referential`, Delete `RemoveLink`.
- **Alternate key:** tidak ada.
- **Validasi server:** plugin menolak update/delete (append-only); plugin memaksa `asdp_spi_pemutus = createdby`; `Diajukan` hanya untuk tahap 1.

### Tabel intersect (dibuat otomatis oleh Dataverse)
- `asdp_spi_persetujuan_langkah`: N:N Persetujuan ↔ Langkah. Cascade `RemoveLink`; alasan: menghapus pengajuan tidak menghapus langkah.
- `asdp_spi_langkah_pegawai`: N:N Langkah ↔ Pegawai (usulan pelaksana). Cascade `RemoveLink`.

---

## Diagram relasi (Mermaid)

```mermaid
erDiagram
    systemuser ||--o{ asdp_spi_pegawai : "dicerminkan"
    asdp_spi_peran ||--o{ asdp_spi_akses_peran : "memiliki"
    asdp_spi_peran ||--o{ asdp_spi_alur_tahap : "menyetujui"
    asdp_spi_peran ||--o{ asdp_spi_persetujuan_tahap : "menyetujui"
    asdp_spi_templat_fase ||--o{ asdp_spi_templat_langkah : "memuat"
    asdp_spi_universe_versi ||--o{ asdp_spi_audit_universe : "memuat"
    asdp_spi_renstra ||--o{ asdp_spi_renstra_item : "memuat"
    asdp_spi_audit_universe ||--o{ asdp_spi_renstra_item : "direncanakan"
    asdp_spi_renstra_item ||--o| asdp_spi_penugasan : "dipakai maks satu"
    asdp_spi_penugasan ||--o{ asdp_spi_tim_penugasan : "memiliki anggota"
    asdp_spi_pegawai ||--o{ asdp_spi_tim_penugasan : "menjadi anggota"
    asdp_spi_peran_tim ||--o{ asdp_spi_tim_penugasan : "menentukan peran"
    asdp_spi_penugasan ||--o{ asdp_spi_langkah : "memiliki langkah"
    asdp_spi_langkah ||--o{ asdp_spi_langkah_pegawai : "dilaksanakan"
    asdp_spi_pegawai ||--o{ asdp_spi_langkah_pegawai : "melaksanakan"
    asdp_spi_langkah ||--o{ asdp_spi_komentar : "menerima komentar"
    asdp_spi_langkah ||--o{ asdp_spi_log_ai : "mencatat generate"
    asdp_spi_log_ai ||--o| asdp_spi_berkas : "menghasilkan"
    asdp_spi_langkah ||--o| asdp_spi_berkas : "induk opsional"
    asdp_spi_tindak_lanjut ||--o| asdp_spi_berkas : "induk opsional"
    asdp_spi_penugasan ||--o{ asdp_spi_temuan : "menghasilkan"
    asdp_spi_temuan ||--o{ asdp_spi_tindak_lanjut : "ditindaklanjuti"
    asdp_spi_persetujuan ||--o{ asdp_spi_persetujuan_langkah : "mengumpulkan"
    asdp_spi_langkah ||--o{ asdp_spi_persetujuan_langkah : "diajukan bersama"
    asdp_spi_persetujuan ||--o{ asdp_spi_persetujuan_tahap : "memiliki salinan tahap"
    asdp_spi_persetujuan ||--o{ asdp_spi_persetujuan_log : "mencatat keputusan"
    asdp_spi_persetujuan }o--o| asdp_spi_renstra : "dokumen opsional"
    asdp_spi_persetujuan }o--o| asdp_spi_penugasan : "dokumen opsional"
    asdp_spi_persetujuan }o--o| asdp_spi_temuan : "dokumen opsional"
    asdp_spi_persetujuan }o--o| asdp_spi_universe_versi : "dokumen opsional"
    asdp_spi_persetujuan }o--o| asdp_spi_langkah : "langkah wakil"

    asdp_spi_penugasan {
        string asdp_spi_nama_penugasan PK
        int asdp_spi_jenis
        date asdp_spi_mulai
        date asdp_spi_rencana_selesai
        int asdp_spi_status_persetujuan
    }
    asdp_spi_langkah {
        string asdp_spi_rincian_prosedur PK
        int asdp_spi_urutan_langkah
        string asdp_spi_kelompok_persetujuan
        bool asdp_spi_perlu_persetujuan
        int asdp_spi_status_persetujuan
    }
    asdp_spi_audit_universe {
        string asdp_spi_nama_objek PK
        int asdp_spi_kemungkinan
        int asdp_spi_dampak
        int asdp_spi_skor_risiko
    }
    asdp_spi_renstra {
        string asdp_spi_nama_renstra PK
        int asdp_spi_tahun UK
        int asdp_spi_status
    }
    asdp_spi_temuan {
        string asdp_spi_judul PK
        string asdp_spi_kode
        int asdp_spi_status
    }
    asdp_spi_persetujuan {
        string asdp_spi_judul PK
        int asdp_spi_jenis_dokumen
        int asdp_spi_tahap_saat_ini
        int asdp_spi_jumlah_tahap
        int asdp_spi_status
    }
```

---

## Aturan bisnis → mekanisme eksekusi

| No | Aturan | Mekanisme | Alasan |
|---|---|---|---|
| 1 | Penugasan baru Draf; output langkah baru boleh diajukan setelah Penugasan Disetujui | **Plugin** (pre-create/pre-update) + default value G1 = Draf | Pemeriksaan lintas tabel harus atomik; business rule hanya bekerja pada baris yang sama |
| 2 | `perlu persetujuan = Tidak` → tanpa pengajuan, cukup output | **Plugin** pada update `asdp_spi_langkah` + custom action pengajuan | Menolak pembuatan `asdp_spi_persetujuan`/N:N secara server-side; UI hanya pelengkap |
| 3 | Satu kelompok diajukan bersama; semua output wajib ada; keputusan berlaku untuk semua. **Langkah dengan `perlu persetujuan = Tidak` dikeluarkan dari kelompok (Q11)** | **Plugin** via custom action `asdp_spi_AjukanOutputLangkah`; **Power Automate** hanya notifikasi | Menyangkut banyak baris + N:N + update status; harus satu transaksi. Plugin memfilter anggota kelompok sebelum mengecek output |
| 4 | Hanya peran penyetuju tahap saat ini yang boleh memutus; Ditolak → kembali ke pembuat, mulai tahap 1 | **Security role** + **plugin** | Role membatasi privileges; plugin memvalidasi peran terhadap `asdp_spi_persetujuan_tahap` dan me-reset status |
| 5 | AU terkunci saat Proses pengajuan; ubah setelah keputusan → status Draf | **Plugin** pada `asdp_spi_audit_universe` + `asdp_spi_universe_versi` | State dua tabel harus konsisten dan tidak bisa ditiadakan oleh UI |
| 6 | Satu Item Renstra hanya satu Penugasan; hanya Renstra Disetujui yang dipakai | **Alternate key** `asdp_spi_penugasan.asdp_spi_item_renstra` + **plugin** | Uniqueness dijamin database; status Renstra perlu logika lintas tabel |
| 7 | Berkas terhubung tepat satu induk | **Plugin** (XOR create/update) | Dataverse tidak punya constraint XOR antar dua lookup |
| 8 | Salinan `perlu persetujuan` & `kelompok persetujuan` dari templat; perubahan templat tidak mengubah penugasan berjalan | **Plugin** saat create + custom action `asdp_spi_TerapkanTemplatKePenugasan` | Semantics snapshot; aksi eksplisit harus tercatat |
| 9 | Salinan alur saat pengajuan (`asdp_spi_persetujuan_tahap`) | **Plugin** saat create `asdp_spi_persetujuan` | Melindungi pengajuan berjalan dari perubahan konfigurasi |
| 10 | Audit perubahan konfigurasi | **Dataverse auditing** pada tabel A + kolom status — **Q5 = Ya, diaktifkan** | Auditing bawaan lebih murah daripada plugin logging kustom |
| 11 | Kolom sistem `createdby`/`createdon` sebagai penulis/waktu | **Sistem Dataverse**, bukan aturan kustom | Sudah otomatis dan tidak bisa ditimpa |
| 12 | Status pelaksanaan Penugasan | **Tidak disimpan**; dihitung di UI dari langkah laporan akhir | Nilai turunan; menghindari data kedaluwarsa (asumsi A7) |

---

## Asumsi

1. **A1** Q1/Q1b: prefix logical name final = `asdp_spi_`. Nilai `--publisher-prefix` tidak boleh mengandung underscore dan maksimal 8 karakter, sehingga diusulkan `asdpspi`; logical name tetap ditulis eksplisit `asdp_spi_*`. Perlu konfirmasi (Q1c). `power.config.json` memakai `cr123_` untuk data source lama; tidak diubah.
2. **A2** Label memakai LCID 1057 (Bahasa Indonesia).
3. **A3** Primary name column Dataverse wajib bertipe teks. Karena itu `asdp_spi_renstra` memakai `asdp_spi_nama_renstra` sebagai primary name dan `asdp_spi_tahun` sebagai alternate key unik; tabel tanpa nama alami memakai `asdp_spi_nama_*` hasil generate plugin.
4. **A4** Nilai `kunci blok` kosong dinormalisasi menjadi `-` agar komponen alternate key tidak null — **Q7 disetujui**. Perlakuan sama untuk `kelompok persetujuan` kosong.
5. **A5** Kategori Audit Universe = Operasional, Keuangan, Teknologi, Strategis, Kepatuhan, SDM (Q2/Q9 sudah dijawab; tidak lagi ragu).
6. **A6** Cascade: `Parental` untuk anak yang hidupnya mengikuti induk; `Referential`/`RemoveLink` untuk lookup ke master agar riwayat tidak ikut terhapus.
7. **A7** Status pelaksanaan Penugasan tidak disimpan, sesuai instruksi; dihitung dari langkah laporan akhir dan tanggal.
8. **A8** Pelaksana langkah memakai **N:N ke `asdp_spi_pegawai`** — Q8 disetujui. Nama di luar master harus didaftarkan lebih dulu sebagai Pegawai.
9. **A9** Tepat satu Peran Tim boleh ber-`penanda_qa = Ya`; nilai awal empat peran seperti disebut.
10. **A10** Enforcement utama = **security role Dataverse**; `asdp_spi_akses_peran` hanya untuk menu/tombol UI — Q3 disetujui.
11. **A11** Kolom `File` Dataverse dipakai untuk berkas termasuk Draf AI — Q4 disetujui. Tipe metadata `FileAttributeMetadata` tetap perlu diverifikasi saat eksekusi.
12. **A12** Auditing Dataverse diaktifkan pada tabel konfigurasi (A) dan kolom status — Q5 = Ya.
13. **A13** `alternate key` pada lookup hanya berlaku untuk nilai non-null; aturan "wajib/tepat satu" tetap ditegakkan plugin.
14. **A14** Environment target: ID `e7f57502-ae38-e549-8aec-9cf8101fd287`, URL `https://org231ce442.crm5.dynamics.com/` (Q6). Q6b mengonfirmasi ini memang `dev-spi-asdp` dan mengizinkan `region` diubah ke `dev`; `power.config.json` sudah saya ubah dari `"prod"` menjadi `"dev"`.
15. **A15** Mata uang `asdp_spi_realisasi_biaya` = **IDR** (Q10).
16. **A16** Langkah dengan `perlu persetujuan = Tidak` **dikeluarkan dari kelompok** dan tidak menghitung syarat output — Q11 disetujui.

## Status pertanyaan

| Kode | Status | Keputusan |
|---|---|---|
| Q1 | Selesai | Konvensi `_` antar kata |
| Q1b | Selesai | Prefix logical name `asdp_spi_` |
| Q1c | **Menunggu** | `pac solution init --publisher-prefix` tidak menerima `asdp_spi_`; usulan `asdpspi` + logical name eksplisit `asdp_spi_*` |
| Q2 | Selesai | Operasional, Keuangan, Teknologi, Strategis, Kepatuhan, SDM |
| Q3 | Selesai | Security role Dataverse sebagai penegak; `asdp_spi_akses_peran` untuk UI |
| Q4 | Selesai | Kolom File Dataverse |
| Q5 | Selesai | Auditing aktif pada tabel konfigurasi |
| Q6 | Selesai | ID `e7f57502-...`, URL `https://org231ce442.crm5.dynamics.com/` |
| Q6b | Selesai | Memang `dev-spi-asdp`; `region` diubah ke `dev` |
| Q7 | Selesai | Setuju sentinel `-` untuk alur umum / kelompok kosong |
| Q8 | Selesai | N:N ke `asdp_spi_pegawai` |
| Q9 | Selesai | Kategori AU diisi sekarang dengan nilai Q2 |
| Q10 | Selesai | IDR |
| Q11 | Selesai | Langkah tanpa persetujuan dikeluarkan dari kelompok |

Semua pertanyaan tertutup **kecuali Q1c**. Tahap 2 juga masih memerlukan izin eksplisit.

### Penjelasan Q7 (mengapa sentinel `-`)

Alternate key `asdp_spi_alur_tahap` = `jenis dokumen + jenis penugasan + kunci blok + urutan`. Jika `kunci blok` dibiarkan kosong/null, Dataverse tidak menjamin keunikan untuk kombinasi tersebut: beberapa baris "alur umum" dengan urutan sama bisa lolos, dan alternate key juga tidak bisa dipakai untuk referensi. Padahal "kosong" di sini punya arti bisnis: **alur umum untuk jenis dokumen itu**.

Karena itu saya usulkan `-` sebagai nilai konkret pengganti kosong:
- UI menampilkan `-` sebagai "Umum";
- plugin mengubah input kosong menjadi `-` sebelum simpan;
- query/filter memakai `-`;
- plugin menolak `-` bila diketik sebagai nama blok nyata, supaya tidak bentrok.

Tanpa sentinel, aturan "satu alur umum per jenis dokumen + jenis penugasan + urutan" tidak bisa dijamin database. Alternatifnya: memisahkan tabel Alur Umum vs Alur Khusus, atau menambah kolom Yes/No `asdp_spi_alur_umum`, tetapi keduanya menambah kompleksitas. Hal yang sama saya terapkan pada `asdp_spi_kelompok_persetujuan` agar kelompok kosong tidak bercampur dengan nilai teks. **Q7 sudah disetujui.**

## Rencana eksekusi Tahap 2 (belum dijalankan)

1. **Verifikasi baca-saja:** `pac auth list`, `pac auth who`, `pac env who`, `pac solution list --json` — halaman `pac auth` dan `pac env` sudah dibaca; sintaks pastinya ada di `out/spi_audit_workspace_rencana_eksekusi_tahap2.md`.
2. **Tampilkan daftar perintah lengkap + dampak** (file rencana di atas), lalu **minta izin eksplisit** sebelum eksekusi. Q1b, Q6b, Q7 sudah tertutup; tersisa Q1c.
3. **Publisher/solution:** buat solution unmanaged dengan `--publisher-prefix asdpspi` (**Q1c**), lalu set logical name eksplisit `asdp_spi_*` lewat Web API. Semua metadata request memakai header `MSCRM.SolutionUniqueName` dan LCID 1057.
4. **Choice global:** buat G1–G9 lewat `POST /GlobalOptionSetDefinitions`.
5. **Tabel:** buat 22 tabel lewat `POST /EntityDefinitions`, masing-masing menyertakan primary name column; kolom sederhana menyusul lewat `POST /EntityDefinitions(LogicalName='…')/Attributes`.
6. **Relasi:** buat 1:N dan N:N lewat `POST /RelationshipDefinitions`, termasuk dua tabel intersect.
7. **Kolom Calculated:** tambahkan `asdp_spi_skor_risiko` dan `asdp_spi_tingkat_risiko` setelah kolom dasar ada (calculated tidak bisa mengubah kolom simple yang sudah dipakai).
8. **Alternate key:** buat lewat `CreateEntityKey` setelah semua kolom penyusun tersedia; pantau status indeks (`Pending`/`In Progress`/`Active`/`Failed`).
9. **Data awal:** seed `asdp_spi_peran`, `asdp_spi_peran_tim`, `asdp_spi_akses_peran`, `asdp_spi_templat_fase`, `asdp_spi_templat_langkah`, `asdp_spi_alur_tahap` lewat Web API `POST` baris data.
10. **Security & logika:** buat security role, custom action/plugin, dan alur Power Automate sesuai tabel mekanisme di atas; aktifkan auditing pada tabel konfigurasi (Q5 = Ya).
11. **Publish:** `pac solution publish` (dokumentasi sudah dibaca) atau `PublishXml`, lalu verifikasi metadata baca-saja.
12. **Regenerate `src/generated/`:** **tanpa edit manual**. Untuk tiap tabel baru: `pa app add data-source --connector dataverse --table <logical-name> --org-url <organization-url>` (native Dataverse: satu tabel per command), lalu `pa app refresh data-source` untuk menyegarkan model/service. Verifikasi dengan `npm run build` + `npm run lint`.
13. **Laporan:** hasil per langkah, daftar tabel/kolom/relasi yang benar-benar dibuat, dan diff `src/generated/`.

## Halaman dokumentasi resmi yang dibaca

1. https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/create-update-entity-definitions-using-web-api
2. https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/create-update-column-definitions-using-web-api
3. https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/create-update-optionsets
4. https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/create-update-entity-relationships-using-web-api
5. https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/use-web-api-metadata
6. https://learn.microsoft.com/en-us/power-apps/developer/data-platform/define-alternate-keys-entity
7. https://learn.microsoft.com/en-us/power-apps/maker/data-platform/define-calculated-fields
8. https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/create-table-row
9. https://learn.microsoft.com/en-us/power-platform/developer/cli/reference/solution
10. https://learn.microsoft.com/en-us/power-apps/developer/code-apps/reference/cli
11. https://learn.microsoft.com/en-us/power-apps/developer/code-apps/how-to/connect-to-data
12. https://learn.microsoft.com/en-us/power-platform/developer/cli/reference/auth
13. https://learn.microsoft.com/en-us/power-platform/developer/cli/reference/env

Catatan: empat URL awal (`create-update-delete-attribute`, `create-update-relationships`, `create-alternate-keys`, `calculated-rollup-attributes`) mengembalikan 404 dan saya ganti dengan halaman kanonik di atas. Halaman `pac org` dialihkan ke `pac env` (https://learn.microsoft.com/en-us/power-platform/developer/cli/reference/env). Tidak ada perintah `pac` yang dijalankan pada Tahap 1.
