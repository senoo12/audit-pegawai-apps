# Spesifikasi tabel: Riwayat Konfigurasi

Dipakai tab **Riwayat perubahan** di halaman Pengaturan Prosedur
(mockup `mockup/page pengaturan riwayat.png`) dan teks "Konfigurasi versi N".
Tabel ini belum ada di `src/generated/`, jadi belum ada kode aplikasi yang memakainya.

## Tabel

- **Display name:** Riwayat Konfigurasi
- **Logical name:** `asdp_spi_riwayat_konfigurasi`
- **Plural / entity set:** `asdp_spi_riwayat_konfigurasis`
- **Ownership:** Organization-owned (sama seperti tabel konfigurasi lain: Peran, Alur Tahap, Templat Fase)
- **Primary name:** `asdp_spi_ringkasan`
- **Alternate key:** tidak ada

## Kolom

| Display name | Logical name | Tipe | Wajib | Catatan |
|---|---|---|---|---|
| Ringkasan | `asdp_spi_ringkasan` | Single line of text (maks 300) | Wajib | Primary name. Kalimat perubahan, mis. "Templat Assurance: langkah laporan akhir menjadi langkah 6.1.10". |
| Oleh | `asdp_spi_oleh` | Single line of text (maks 100) | Wajib | Nama peran aplikasi pelaku (mis. "Superuser") atau "Sistem". Mockup menampilkan peran, bukan nama akun. |
| Area | `asdp_spi_area` | Choice (lihat di bawah) | Wajib | Tab asal perubahan. |

Tanggal memakai kolom sistem `createdon` (tidak perlu kolom tanggal sendiri).
Tidak ada kolom nomor versi: nomor "Konfigurasi versi N" = jumlah baris aktif
tabel ini (mockup: 2 baris -> "versi 2"). Konfigurasi awal dicatat sebagai baris
pertama (versi 1).

### Choice `asdp_spi_area`

| Nilai | Label |
|---|---|
| 10 | Templat langkah |
| 20 | Peran & akses |
| 30 | Pegawai & peran tim |
| 40 | Ekspor & impor |
| 90 | Sistem |

## Hak akses (security role)

- Peran yang membuka Pengaturan Prosedur (Superuser): Create dan Read.
- Update dan Delete tidak diberikan ke peran aplikasi mana pun (riwayat tidak boleh diubah).

## Data awal (opsional)

Satu baris dari konfigurasi awal di `seeds/seed-export.json` (`cfg.log`):

- Ringkasan: `Konfigurasi awal: Prosedur Audit Asurans A.GRC.3.2.03-ZA rev. 06 dan templat Advisory/Investigatif.`
- Oleh: `Sistem`
- Area: `Sistem` (90)

## Yang akan saya kerjakan setelah tabel ada

1. Tab **Riwayat perubahan**: tabel Tanggal / Oleh / Perubahan, urut terbaru di atas.
2. Teks "Konfigurasi versi N" di bawah subjudul halaman.
3. Setiap perubahan di tab Templat langkah, Peran & akses, Pegawai & peran tim, dan
   Ekspor & impor mencatat satu baris setelah penulisan ke Dataverse berhasil.
   Kegagalan mencatat tidak membatalkan perubahan, hanya menampilkan peringatan.

## Langkah dari Anda

1. Buat tabel dan kolom di atas di environment dev-spi-asdp, lalu tambahkan hak akses.
2. Tambahkan tabel sebagai data source aplikasi dan regenerate `src/generated/`
   (lewat CLI/SDK sesuai dokumentasi resmi Code Apps; saya tidak menjalankannya).
3. Beri tahu saya, lalu saya sambungkan.
