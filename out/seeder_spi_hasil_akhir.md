# Seeder SPI Audit Workspace — hasil akhir

- Environment: `dev-spi-asdp` (`e7f57502-ae38-e549-8aec-9cf8101fd287`), org `org231ce442.crm5.dynamics.com`.
- Sumber: `seeds/seed-export.json` (22 tabel bisnis, tidak di-commit).
- Token MSAL dibaca dari keyring PAC CLI, dipakai di memori, tidak ditulis ke berkas.

## Idempotensi

| Tahap | Hasil |
|---|---|
| Dry-run final | `existing=181`, `baru=0`, `asosiasi_existing=69`, `asosiasi_baru=0` |
| Write kedua (`--confirm WRITE-DEV-SPI-ASDP`) | `created=0`, `updated=181`, `assoc_created=0`, `assoc_existing=69` |

Artinya write diulang tanpa create dan tanpa asosiasi baru.

## Hitung ulang independen

- Total dari sumber: **181** baris (22 tabel; Berkas 0, Log AI 0).
- Total di environment: **192** baris = 181 hasil seed + 11 baris bawaan yang sengaja dipertahankan (1 Peran `Tim QA`, 10 aturan akses `Superuser`).
- Asosiasi aktual: 66 `Langkah ↔ Pegawai` + 3 `Persetujuan ↔ Langkah` = **69**.
- Dua Penugasan hasil seed memiliki `asdp_spi_item_renstra` terisi; tidak ada Penugasan bogus.

## Peran aplikasi vs Peran Tim

Mapping lama (source → baris existing bernama peran tim) **sudah dihapus** dari seeder. Peran aplikasi sekarang dicocokkan/dibuat langsung berdasarkan `cfg.roles` (nama sumber), tanpa memakai nama Peran Tim. Tabel `asdp_spi_peran` berisi 4 peran aplikasi sumber + 1 baris `Tim QA` bawaan; tabel `asdp_spi_peran_tims` berisi 4 peran tim (`Ketua Tim Audit`, `Tim Audit`, `Inspektur Operasional Audit`, `Tim QA`) dan tidak tersentuh. GUID Peran tidak berubah, sehingga Akses Peran, Alur Tahap, dan Tahap Persetujuan tetap menunjuk ke peran aplikasi yang benar.

Akses Peran akhir 40 = 30 aturan sumber + 10 bawaan Superuser.

## Perbaikan selama eksekusi

1. Kolom teks yang sempat terpotong sudah dilebarkan menjadi `TextArea` (multiline), `MaxLength = 800`, lalu publish (`out/exec_teks_panjang.py`). Enam kolom: `templat_langkah.{sub_kegiatan_dari, rincian_prosedur, deliverable}` dan `langkah.{kelompok_persetujuan, rincian_prosedur, deliverable}`. Batas 800 dipilih karena kolom terindeks Dataverse hanya boleh `<= 1700` byte. Verifikasi ulang: panjang maksimal tersimpan sama dengan sumber (123/117/122 char); tidak ada pemotongan lagi.
2. Bug `execute()`: baris link `item_renstra` awalnya dibuat sebagai Penugasan baru karena `operation=update` dengan ref placeholder. Link kini masuk ke upsert Penugasan utama. Dampak lama diperbaiki: 42 baris anak dipindah ke Penugasan asli, 2 Penugasan bogus dihapus (`out/repair_penugasan_spi.py`).
3. `asdp_spi_catatan` kosong disimpan `null` dan difilter dengan `eq null`.
4. Status persetujuan Penugasan memakai kolom existing `asdp_spi_status_persetujuan` (Picklist G1); kedua Penugasan bernilai `30 = Disetujui`. Progres pengerjaan tidak disimpan sebagai status Penugasan; penanda langkah laporan akhir ada di `asdp_spi_langkah_laporan_akhir` (boolean) dan tidak dipakai sebagai status persetujuan.

## Asumsi / keraguan

- 4 token unik pelaksana/QA tidak cocok dengan Pegawai (48 kemunculan): `arief.rahardjo@peris.ai`, `cahyo.amali@peris.ai`, `didit.prasetyo@peris.ai`, `k-dimas.prameshwara@asdp.id`. Hanya dilaporkan di stdout; tidak dibuat Pegawai baru, tidak ditulis ke berkas laporan.
- Satu Item Renstra punya `uid` kosong; relasi ke Objek AU dibiarkan null.
- Alur umum memakai `asdp_spi_kunci_blok = "-"`, `asdp_spi_jenis_penugasan = null`; idempotensi memakai query karena bagian kunci null tidak di-enforcement unik.
- Status persetujuan (`asdp_spi_status_persetujuan`) dan penanda progres (`asdp_spi_langkah_laporan_akhir`) adalah dua hal berbeda; tidak ada kode seeder yang menghitung status persetujuan dari progres.
- Belum diterapkan: `FormulaDefinition` rumus risiko, plugin/custom action, Power Automate.
- `src/generated/` belum diregenerasi setelah perubahan skema (8 kolom teks, opsi G2 `40`, dan 6 kolom TextArea); perlu regenerate sebelum UI memakai kolom/opsi tersebut.

## Berkas terkait

- `out/seeder_spi.py` — seeder dry-run/write.
- `out/repair_penugasan_spi.py` — skrip perbaikan sekali pakai (sudah dijalankan).
- `out/exec_teks_panjang.py` — perlebaran 6 kolom jadi multiline (sudah dijalankan).
- `out/seeder_spi_ringkasan.md` — ringkasan agregat dry-run tanpa PII.
- `out/seeder_spi_tahap_a.md`, `out/spi_audit_workspace_laporan_final.md` — keputusan dan laporan skema.
