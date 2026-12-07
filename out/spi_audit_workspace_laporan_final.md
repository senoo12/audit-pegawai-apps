# SPI Audit Workspace — laporan eksekusi tahap 1–2

Environment: `dev-spi-asdp` · `e7f57502-ae38-e549-8aec-9cf8101fd287` · org `https://org231ce442.crm5.dynamics.com/`.
Hanya environment ini yang diubah. Produksi/environment lain tidak disentuh. Tidak ada `pa app run`, `pa app push`, commit, atau push.

## Angka kunci (diverifikasi ulang baca-saja)

| Item | Hasil |
|---|---:|
| Tabel bisnis `asdp_spi_*` | 22 |
| Tabel persilangan N:N (dibuat Dataverse) | 2 |
| Global option set `asdp_spi_*` | 9 |
| Relasi bisnis | 30 (1:N) + 2 (N:N) = 32 |
| Alternate key | 15, semuanya `Active` |
| Security role `SPI *` | 5 |
| Seed Peran / Peran Tim / Akses Peran | 5 / 4 / 10 |
| Data source di `power.config.json` | 29 (7 lama + 22 baru) |
| File generated baru | 22 model + 22 service + 21 schema JSON |
| Publish customizations | `Published All Customizations.` |

Verifikasi metadata tidak memakai `$filter=startswith(...)` karena Web API menolaknya pada `EntityDefinitions`/`RelationshipDefinitions` (HTTP 501) dan `GlobalOptionSetDefinitions` (HTTP 405). Script `out/verify_final.py` mengambil seluruh definisi lalu menghitung lokal; 187 relasi `asdp_spi_*` total terdiri dari 32 relasi bisnis + 155 relasi sistem bawaan (`AsyncOperations`, `SyncErrors`, dll.), dan 24 tabel `asdp_spi_*` terdiri dari 22 tabel bisnis + 2 tabel persilangan N:N.

## Path output

- `out/spi_audit_workspace_spesifikasi_tahap1.md` — spesifikasi tabel, kolom, relasi, aturan bisnis.
- `out/spi_audit_workspace_rencana_eksekusi_tahap2.md` — rencana eksekusi.
- `out/spi_audit_workspace_security_roles.md` — matriks privilege 5 role + ID + asumsi.
- `out/dv_client.py` — pembantu Web API; token dari keyring MSAL PAC CLI, tidak ditulis ke file.
- `out/exec_entities.py`, `out/exec_relationships.py`, `out/exec_finish_schema.py`, `out/exec_seed.py`, `out/exec_security_roles.py` — skrip eksekusi idempoten.
- `out/verify_final.py` — verifikasi count metadata baca-saja.
- `power.config.json`, `src/generated/`, `.power/schemas/` — hasil regenerate data source oleh CLI.
- `dist/` — hasil build.

## Status build / lint

- `npm run lint`: lolos, 0 error, 2 warning yang sudah ada di `src/presentation/pages/SuperDocTrialPage.tsx:123` dan `src/presentation/pages/XlsxTrialPage.tsx:89` (tidak diubah).
- `NODE_OPTIONS=--max-old-space-size=3072 npm run build`: lolos (`✓ built in 3m 4s`), hanya warning ukuran chunk.
- Build tanpa `NODE_OPTIONS` gagal OOM (exit 134/137) pada lingkungan ini; bukan error TypeScript.

## Asumsi, deviasi, keraguan

1. Publisher prefix `asdpspi` dipakai karena aturan CLI hanya menerima 2–8 karakter alfanumerik; logical name tetap `asdp_spi_*`.
2. LCID 1057 ditolak organisasi; label memakai `LanguageCode: 1033` dengan teks Bahasa Indonesia.
3. Matriks privilege security role adalah turunan dari 5 peran + aturan A10/Q3, bukan daftar eksplisit di spesifikasi — perlu review pemilik. Role **belum ditetapkan** ke user/team karena penerimanya tidak disebut.
4. Tabel organization-owned menolak depth `Basic` (`0x8004140b`); semua privilege-nya memakai `Global`.
5. `asdp_spi_skor_risiko` dan `asdp_spi_tingkat_risiko` sudah ada sebagai kolom biasa (`SourceType 0`), tetapi rumusnya belum diisi. Dokumentasi resmi menyatakan `FormulaDefinition` hanya bisa diubah lewat editor Power Apps; saya tidak menebak YAML/XAML.
6. Plugin/custom action dan Power Automate belum dibuat; butuh verifikasi dokumentasi/izin lanjutan dan kompilasi, tidak dieksekusi tanpa izin.
7. Nama fase/langkah/alur tidak dikarang — seed hanya nilai yang memang ada di spesifikasi.
8. `pa app refresh data-source --json` gagal `fetch failed` untuk 29 data source, tetapi `pa app add data-source ...` berhasil untuk ke-22 tabel dan menghasilkan model/service/schema. Generated files tidak diubah manual.
9. Status pelaksanaan Penugasan tidak disimpan; dihitung dari langkah laporan akhir sesuai spesifikasi.
10. Auditing aktif pada tabel konfigurasi A dan kolom status; File disimpan di `asdp_spi_berkas.asdp_spi_file`; sentinel `-` dipakai untuk kunci blok/kelompok persetujuan kosong.
11. **Belum ada menu/tombol yang memakai `asdp_spi_akses_peran`.** Yang ada baru tabel + 10 baris seed, data source di `power.config.json`, dan `src/generated/models|services/Asdp_spi_akses_perans*`. Menu saat ini berada di `src/presentation/pages/EmployeeDashboard.tsx` (`sidebarSections`, baris ~288–323) dan masih difilter dari `user.role` (Admin/Operator) hasil `authService`, bukan dari tabel tersebut. Menghubungkannya ke UI belum dikerjakan dan tidak mengubah fitur existing tanpa permintaan.

## Langkah uji manual (untuk pemilik; belum dijalankan agent)

1. Buka make.powerapps.com → `dev-spi-asdp` → solution `SPIAuditWorkspace`; pastikan 22 tabel, 9 option set, dan publisher `asdpspi` tampil. **Diharapkan:** versi `1.0.0.0`, tidak ada komponen error.
2. Buka tabel `asdp_spi_peran`, `asdp_spi_peran_tim`, `asdp_spi_akses_peran`. **Diharapkan:** 5 / 4 / 10 baris; `Superuser` ber-`bawaan_sistem = Ya`.
3. Buka `asdp_spi_berkas` → buat baris → unggah File. **Diharapkan:** nilai tersimpan di kolom File, bukan hanya lampiran catatan.
4. Buka `asdp_spi_audit_universe` → periksa kolom risiko. **Diharapkan:** kolom ada tetapi belum ber rumus (sesuai keraguan no. 5).
5. Buka Security → lihat 5 role `SPI *`. **Diharapkan:** privilege `asdp_spi_*` sesuai `out/spi_audit_workspace_security_roles.md`; belum ada user/team yang ditetapkan.
6. Jalankan app dari Code App (pemilik, via `pa app run`). **Diharapkan:** 22 data source baru bisa dipanggil; halaman existing masih berfungsi. Agent tidak menjalankan perintah ini.
7. Setelah publish oleh pemilik, uji akses per role dengan user uji. **Diharapkan (setelah UI dihubungkan):** penegakan data oleh security role, menu/tombol oleh `asdp_spi_akses_peran`. Saat ini UI belum memakai tabel ini — lihat keraguan no. 11.
