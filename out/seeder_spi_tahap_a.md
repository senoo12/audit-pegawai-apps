# Seeder data awal SPI Audit Workspace — Tahap A (tanpa write)

Status: **selesai**. Tidak ada baris Dataverse yang dibuat, diubah, atau dihapus. Yang dijalankan hanya `GET` metadata/count ke `dev-spi-asdp` dan pembacaan lokal `seeds/seed-export.json`.

## Keputusan Tahap A (dari jawaban pengguna)

1. Seeder memakai **Opsi A**: skrip Python + Web API `out/dv_client.py`, upsert PATCH, dry-run dulu.
2. `universe.last`: **tanggal lengkap**, contoh `2026-12-23`; nilai kosong → null. Catatan: sumber hanya memuat tahun, jadi hari/bulan memakai contoh pengguna (`12-23`) sebagai konvensi.
3. `universe.I` = **Dampak**, `universe.L` = **Kemungkinan**.
4. Disetujui menambah kolom teks `asdp_spi_pembuat_asli` dan `asdp_spi_waktu_asli` pada Komentar, Tindak Lanjut, dan Riwayat Persetujuan; `overriddencreatedon` dipakai untuk tanggal bila privilege tersedia.
5. Disetujui menambah option G2 **`40 Data Analytics`**.
6. Pelaksana yang tidak cocok: **dilaporkan saja**, tidak membuat Pegawai baru.
7. Peran/Akses existing: **mapping ulang** (detail pasangan belum diberikan; wajib ditetapkan sebelum write).
8. Sentinel `-` dikonfirmasi.
9. Pegawai dicari **by nama** dengan `systemuser` null; nama default Versi AU `Audit Universe 2026` dan Renstra `Renstra Tahunan <tahun>` disetujui.

Perubahan schema (poin 4 dan 5) serta mode write **belum dieksekusi**; memerlukan izin eksplisit Tahap B dan regenerasi `src/generated/` lewat CLI resmi (bukan edit manual).

## Sumber dokumentasi resmi yang dibaca

- Upsert (PATCH) & update: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/update-delete-table-rows (`Upsert a table row`)
- Create (POST): https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/create-table-row
- Associate/N:N (`$ref`): https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/associate-disassociate-table-rows
- Batch (`$batch`): https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/execute-batch-operations-using-web-api
- Alternate key (termasuk batasan NULL dan karakter terlarang `< > * % & : / \ #`): https://learn.microsoft.com/en-us/power-apps/maker/data-platform/define-alternate-keys-reference-records
- Import Excel/CSV & `overriddencreatedon` (perlu `prvOverrideCreatedOnCreatedBy`; `createdby` tidak bisa diimport): https://learn.microsoft.com/en-us/power-apps/developer/data-platform/run-data-import dan https://learn.microsoft.com/en-us/power-apps/maker/data-platform/data-platform-import-export

## 1. Pilihan cara membuat seeder

| Opsi | Kelebihan | Kekurangan |
|---|---|---|
| **A. Skrip Web API (Python) memakai `out/dv_client.py` + upsert PATCH per alternate key** | Idempotent menurut desain; token dari keyring PAC CLI tetap di memori; bisa dry-run; bisa menangani dua fase (Penugasan ↔ Item Renstra), N:N, dan validasi choice sebelum write; tidak membuat salinan data lain; tidak butuh library baru | Perlu kode mapping ~22 tabel; harus hati-hati pada URL alternate key, `$ref`, dan urutan; `createdby` tetap tidak bisa diatur |
| B. Impor data Excel/CSV bawaan Dataverse | Antarmuka maker, tidak perlu kode HTTP; `overriddencreatedon` didukung bila punya privilege | Perlu mengekspor PII ke berkas antara (dilarang oleh aturan); tidak cocok untuk N:N dan lookup dua fase; dry-run tidak natural; idempotensi bergantung pada import map |
| C. SDK .NET / Power Automate | SDK kuat untuk batch & transaksi; Power Automate mudah untuk alur berulang | Butuh paket/izin baru; lebih berat untuk seed sekali ini; tetap tidak menyelesaikan `createdby`; potensi data keluar ke konektor eksternal |

**Rekomendasi: Opsi A.** `out/dv_client.py` sudah ada, memakai cache MSAL PAC CLI di keyring, dan tidak menulis token. Node/TypeScript memungkinkan, tetapi harus membangun ulang pengambilan token; tidak ada keuntungan untuk seeder sekali ini.

## 2. Rancangan seeder (untuk Tahap B)

### Struktur berkas (akan dibuat setelah persetujuan)
- `out/seeder_spi.py` — entrypoint: `--mode dry-run|write`, `--source seeds/seed-export.json`, `--confirm <token>` untuk write.
- `out/spi_seed_map.py` — peta choice, peta field, validasi, dan peta `id`/`pid`/`sid`/`uid`/`tid` → GUID **di memori saja**. Kunci sumber tidak pernah ditulis sebagai data.
- `out/dv_client.py` — dipakai apa adanya; token tidak dicetak/disimpan.
- `out/seeder_spi_ringkasan.md` — **agregat saja** (jumlah per tabel, jumlah relasi, jumlah token tidak cocok). Daftar nilai tidak cocok dicetak ke stdout saat dry-run, tidak disalin ke berkas.
- Tidak menyentuh `src/generated/`, tidak `pa app run`/`push`, tidak install library.

### Tahap eksekusi
1. **Validasi lokal**: struktur JSON, jumlah baris per tabel vs daftar expected, tanggal `YYYY-MM-DD`, label choice dikenal, ref tidak orphan, kunci duplikat. Label choice tidak dikenal → `raise` dengan nama tabel/kolom/nilai; seeder berhenti.
2. **Dry-run**: susun rencana operasi (create/upsert/update/associate) tanpa HTTP write. Untuk baris existing, lakukan `GET` baca-saja untuk resolusi GUID. Cetak ringkasan jumlah per tabel + perbandingan expected + daftar tidak cocok (konsol saja). Exit code != 0 bila ada mismatch.
3. **Write** (hanya setelah konfirmasi): upsert `PATCH` memakai alternate key; `Prefer: return=representation` untuk menangkap GUID. POST hanya bila tidak ada kunci/stable lookup. N:N memakai `POST .../collection/$ref` dengan `@odata.id`, preceded by `GET` agar idempotent. `$batch` opsional untuk mengurangi request, bukan untuk mengubah urutan dependensi.
4. **Verifikasi**: hitung ulang jumlah baris dari sumber dan dari Dataverse, cek relate: Item Renstra → tepat satu Penugasan, semua Langkah punya Penugasan, tiap Persetujuan punya tepat satu induk atau relasi N:N, tidak ada baris Berkas/Log AI.
5. **Uji idempotent**: jalankan ulang `--mode write` sekali; jumlah baris dan asosiasi harus sama.

### Kunci idempotensi per tabel
- **Memakai alternate key Active yang sudah ada**: Peran (`nama_peran`), Akses Peran (`peran+halaman`), Peran Tim (`nama_peran_tim`), Templat Fase (`jenis+urutan_fase`), Templat Langkah (`templat_fase+urutan_langkah`), Alur Tahap (`jenis dokumen+jenis penugasan+kunci blok+urutan`), Objek AU (`versi+nama objek`), Renstra (`tahun`), Item Renstra (`renstra+objek AU`), Penugasan (`item_renstra`), Anggota Tim (`penugasan+pegawai+peran tim`), Langkah (`penugasan+urutan langkah`), Temuan (`penugasan+kode`), Tahap Persetujuan (`persetujuan+urutan`).
- **Tanpa alternate key / kunci tidak bisa dipakai**: Pegawai (AK = `systemuser`, sumber hanya nama) → cari berdasarkan `asdp_spi_nama_pegawai`, `systemuser` dibiarkan null; Versi AU → cari berdasarkan `asdp_spi_nama_versi`; Komentar → `(langkah, urutan, isi)`; Tindak Lanjut → `(temuan, tanggal, catatan)`; Persetujuan → `(judul, jenis dokumen, induk, tanggal diajukan)`; Riwayat Persetujuan → `(persetujuan, tahap, urutan log, keputusan, tanggal, catatan)`. Bila ada >1 baris yang cocok, seeder berhenti, tidak memilih sembarangan.
- **Dua fase Penugasan ↔ Item Renstra**: Penugasan dibuat tanpa `item_renstra` (AK masih null), Item Renstra diisi lookup Penugasan dari `pid`, lalu Penugasan di-`PATCH` dengan `item_renstra` supaya AK terisi. Ini juga menjamin "satu item hanya satu penugasan".

### Pemetaan penting
- Choice: G1 `Disetujui`=30, `Draf`=10, `Menunggu`=10; G2 `Assurance`=10/`Advisory`=20/`Investigatif`=30; G3 halaman (`beranda`=10, `renstra`=20, `universe`=30, `penugasan`=40, `temuan`=50, `berkas`=60, `persetujuan`=70, `alur`=80, `prosedur`=90, `ai`=100); G4 `edit`=2, `lihat`=1, `''`=0; G5 berikut nama kunci `flows`; G6 `''`=0, `Menunggu`=10, `Disetujui`=20, `Ditolak`=30; G7 `Menunggu`=10/`Disetujui`=20; G8 `Diajukan`=10/`Disetujui`=20/`Ditolak`=30; G9 `Tinggi`=10/`Sedang`=20/`Rendah`=30; L1 `TW I`=10…`TW IV`=40; L2 sesuai label; L4 `Open`=10/`Dalam proses`=20/`Menunggu verifikasi`=30/`Closed`=40.
- `tpl` baris: panjang 3/4/5/6 → `[kode, rincian, deliverable, sub-kegiatan, kelompok, tanpa-persetujuan]`; elemen ke-6 = 1 berarti `perlu persetujuan = Tidak`. `cfg.final` menandai `langkah laporan akhir`.
- `steps`: `nama`→`rincian_prosedur`; `grp or apGrp or '-'`→`kelompok_persetujuan`; `noAp`→kebalikan `perlu_persetujuan`; `rencana`→`rencana_selesai`; `selesai`→`realisasi_selesai`; `mulai` tidak punya kolom tujuan; `output.ringkasan`→`ringkasan_output`; `output.files`, `lampiran` dilewati.
- `pel`: dipisah koma, trim, hapus akhiran ` SPI`, email→local-part dan buang prefiks `k-`, lalu cocokkan ke Pegawai; yang cocok masuk N:N, yang tidak cocok dilaporkan. `qa` "Bayu Susilo SPI" dinormalisasi menjadi nama Pegawai.
- `universe.I`/`L` → `dampak`/`kemungkinan` (lihat keraguan); `Skor risiko` dan `Tingkat risiko` adalah kolom Calculated, tidak ditulis seeder.
- `biaya` memakai mata uang dasar IDR (`transactioncurrencyid` GUID lingkungan); null dibiarkan null.
- Semua tanggal `YYYY-MM-DD` → Date only; `diajukan`/`log.tgl` → `YYYY-MM-DDT00:00:00Z` untuk Date and time; string kosong → null.
- Tidak ada baris Berkas; `files`, `lampiran`, `genlog`, `cfg.log`/`versi`/`rev` dilewati. Auditing Dataverse mengurus jejak perubahan.

## 3. Angka kunci (verifikasi sumber vs kondisi Dataverse saat ini)

| Tabel | Sumber / expected | Dataverse sekarang (read-only) |
|---|---:|---:|
| Pegawai | 10 | 0 |
| Peran | 4 | 5 |
| Akses Peran | 30 | 10 |
| Peran Tim | 4 | 4 |
| Templat Fase | 10 (3/4/3) | 0 |
| Templat Langkah | 27 (12/11/4) | 0 |
| Alur Tahap | 6 | 0 |
| Versi AU | 1 | 0 |
| Objek AU | 8 | 0 |
| Renstra | 2 | 0 |
| Item Renstra | 9 (4/5) | 0 |
| Penugasan | 2 | 0 |
| Anggota Tim | 12 | 0 |
| Langkah | 23 (12/11) | 0 |
| Komentar | 7 | 0 |
| Temuan | 4 | 0 |
| Tindak Lanjut | 3 | 0 |
| Persetujuan | 5 | 0 |
| Tahap Persetujuan | 6 | 0 |
| Riwayat Persetujuan | 8 | 0 |
| Berkas | 0 | 0 |
| Log AI | 0 | 0 |

Jumlah sumber sudah cocok dengan seluruh daftar expected. **Perbedaan total**: 4 peran lama dan 10 akses Superuser sudah ada; bila dipertahankan, total akhir Peran = 8 dan Akses Peran = 40, bukan 4/30. Ini perlu keputusan before write.

## 4. Asumsi & keraguan tersisa

1. **Tanggal `last`**: konvensi `YYYY-12-23` berasal dari contoh pengguna, bukan aturan eksplisit. Bila hari/bulan berbeda, beri tahu sebelum write.
2. **Mapping ulang Peran/Akses existing**: pengguna memilih opsi ini, tetapi pasangan peran lama → peran sumber belum diberikan. Tanpa itu seeder tidak bisa menentukan apakah 4 peran lama di-*update* namanya, disimpan sebagai baris tambahan, atau dihapus. Ini wajib diputuskan sebelum mode write.
3. **Kolom teks baru**: nama/logical name final `asdp_spi_pembuat_asli` dan `asdp_spi_waktu_asli` (text) pada 3 tabel; tipe Date and time tidak dipakai karena pengguna meminta kolom teks. Perlu eksekusi schema + regenerasi `src/generated/` lewat CLI resmi.
4. **Option G2 `40 Data Analytics`**: perlu dibuat sebelum seeder memilih label tersebut; kalau tidak, seeder akan berhenti sesuai aturan choice tidak dikenal.
5. **Izin Tahap B**: belum ada perintah eksplisit untuk menjalankan dry-run/schema change/mode write. Tidak ada write yang dilakukan sejauh ini.
6. **`steps.mulai`** tidak punya kolom tujuan, jadi tidak disimpan; `apGrp` dipakai sebagai fallback `kelompok persetujuan` bila `grp` kosong.
7. **Laporan tidak cocok**: 4 token email dari 1 langkah tidak cocok setelah normalisasi; akan dicetak di konsol dry-run, tidak disalin ke berkas laporan (untuk menjaga PII tetap di `seeds/seed-export.json`).
