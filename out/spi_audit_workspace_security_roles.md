# SPI Audit Workspace — security role Dataverse

Environment: `dev-spi-asdp` (`e7f57502-ae38-e549-8aec-9cf8101fd287`).
Dibuat lewat Web API sesuai sampel resmi Microsoft:
- `POST /roles` dengan `businessunitid@odata.bind`
- `POST /roles(<id>)/Microsoft.Dynamics.CRM.AddPrivilegesRole`
- verifikasi `RetrieveRolePrivilegesRole(RoleId=<id>)`

Business unit: `0686e569-5cd5-f111-84e8-002248178907`.

## Role yang dibuat

| Nama security role | roleid | Privilege `asdp_spi_*` | Depth |
|---|---|---:|---|
| SPI Superuser | `34a6eb64-58e9-f111-84ec-6045bd558969` | 160 | Global 160 |
| SPI Ketua Tim Audit | `40a6eb64-58e9-f111-84ec-6045bd558969` | 102 | Basic 80, Global 22 |
| SPI Tim Audit | `4ca6eb64-58e9-f111-84ec-6045bd558969` | 43 | Basic 24, Global 19 |
| SPI Inspektur Operasional Audit | `58a6eb64-58e9-f111-84ec-6045bd558969` | 43 | Basic 14, Global 29 |
| SPI Tim QA | `64a6eb64-58e9-f111-84ec-6045bd558969` | 35 | Basic 17, Global 18 |

Setiap role juga membawa 9 privilege bawaan yang diberikan Dataverse saat role dibuat.

## Matriks (asumsi turunan dari spesifikasi, perlu review pemilik)

Singkatan: F = Create/Read/Write/Delete/Append/AppendTo/(Assign/Share untuk tabel user-owned); W = Read/Write/(Share); R = Read.
Depth Basic untuk tabel user-owned, Global untuk tabel organization-owned dan untuk akses baca konfigurasi.
Tabel organization-owned menolak depth Basic (validasi server `0x8004140b`), sehingga semua privilege-nya memakai Global.

| Tabel | Superuser | Ketua Tim Audit | Tim Audit | Inspektur Operasional | Tim QA |
|---|---|---|---|---|---|
| 14 tabel user-owned (`Audit_Universe`, `Berkas`, `Komentar`, `Langkah`, `Log_Ai`, `Pegawai`, `Penugasan`, `Persetujuan`, `Renstra`, `Renstra_Item`, `Temuan`, `Tim_Penugasan`, `Tindak_Lanjut`, `Universe_Versi`) | F Global | F pada 10 tabel operasional; R sisanya | F pada Langkah/Berkas/Komentar; R sisanya | F pada Persetujuan; W pada Temuan/Tindak_Lanjut; R sisanya | F pada Log_Ai; W pada Berkas/Komentar/Langkah; R sisanya |
| 8 tabel organization-owned (`Akses_Peran`, `Alur_Tahap`, `Peran`, `Peran_Tim`, `Persetujuan_Log`, `Persetujuan_Tahap`, `Templat_Fase`, `Templat_Langkah`) | F Global | F pada Persetujuan Log/Tahap; R sisanya | R | F pada Persetujuan Log/Tahap; R sisanya | R |

Catatan:
- Role **belum ditetapkan ke user/team mana pun** — spesifikasi tidak menyebut penerima, jadi tidak saya tebak.
- `asdp_spi_akses_peran` tetap hanya dipakai UI ( menu/tombol ), sesuai A10/Q3. Penegakan akses data ada pada role ini.
- Aturan "hanya peran penyetuju tahap saat ini yang boleh memutus" tidak bisa dinyatakan hanya dengan security role statis; tetap memerlukan plugin validasi (`asdp_spi_persetujuan_tahap`).
