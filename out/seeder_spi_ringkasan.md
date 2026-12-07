# Seeder SPI Audit Workspace — dry-run

Mode: **dry-run (baca-saja)**. Tidak ada write ke Dataverse.

| Tabel | Rencana | Expected | Existing di env | Status |
|---|---:|---:|---:|---|
| pegawai | 10 | 10 | 10 | OK |
| peran | 4 | 4 | 5 | OK |
| akses_peran | 30 | 30 | 40 | OK |
| peran_tim | 4 | 4 | 4 | OK |
| templat_fase | 10 | 10 | 10 | OK |
| templat_langkah | 27 | 27 | 27 | OK |
| alur_tahap | 6 | 6 | 6 | OK |
| universe_versi | 1 | 1 | 1 | OK |
| audit_universe | 8 | 8 | 8 | OK |
| renstra | 2 | 2 | 2 | OK |
| renstra_item | 9 | 9 | 9 | OK |
| penugasan | 2 | 2 | 2 | OK |
| tim_penugasan | 12 | 12 | 12 | OK |
| langkah | 23 | 23 | 23 | OK |
| komentar | 7 | 7 | 7 | OK |
| temuan | 4 | 4 | 4 | OK |
| tindak_lanjut | 3 | 3 | 3 | OK |
| persetujuan | 5 | 5 | 5 | OK |
| persetujuan_tahap | 6 | 6 | 6 | OK |
| persetujuan_log | 8 | 8 | 8 | OK |
| berkas | 0 | 0 | 0 | OK |
| log_ai | 0 | 0 | 0 | OK |

- Baris existing yang akan di-upsert: 181
- Baris baru direncanakan: 0
- Asosiasi N:N: existing 69, baru 0
- Token pelaksana/QA tidak cocok: 4 unik (48 kemunculan)

## Isu / pemblokir

- Tidak ada.

## Catatan

- Peran aplikasi dicocokkan/dibuat berdasarkan nama sumber; Peran Tim Penugasan tetap berada di tabel asdp_spi_peran_tims.
- Alur umum: kunci blok='-', jenis penugasan=null (choice G2 tidak bisa berisi teks). Bagian kunci null tidak di-enforcement unik; idempotensi memakai query.
- Satu Item Renstra tidak punya uid; lookup Objek AU dibiarkan null (kunci alternate sebagian null tidak di-enforcement unik).
- Peran di luar sumber (bukan Peran Tim) tetap ada (1): Tim QA.
- Akses Peran di env: 40 baris; 30 aturan sumber untuk 3 peran, ditambah 10 aturan Superuser bawaan yang tetap ada.
