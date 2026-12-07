# SPI Audit Workspace — Rencana perintah Tahap 2 (BELUM DIJALANKAN)

Status: **rencana untuk konfirmasi. Tidak ada perintah yang sudah dieksekusi.** Spesifikasi rujukan: `out/spi_audit_workspace_spesifikasi_tahap1.md`.

## 0. Pagaran (guardrails)

| Item | Nilai |
|---|---|
| Environment | `dev-spi-asdp` |
| Environment ID | `e7f57502-ae38-e549-8aec-9cf8101fd287` |
| Organization URL | `https://org231ce442.crm5.dynamics.com/` |
| Dilarang | environment lain, produksi, hapus/ubah tabel & data existing berprefix `cr123_`, edit manual `src/generated/` |
| `pac` | `~/.dotnet/tools/pac` |
| `pa` | `./node_modules/.bin/pa` (tidak ada di PATH global) |
| Solution | `SPIAuditWorkspace` (unmanaged), publisher `asdpspi` — **Q1c belum dikonfirmasi** |
| Prefix logical name | `asdp_spi_` |
| Bahasa label | LCID 1057 |

Perubahan lokal yang sudah saya lakukan dan izinkan Q6b: `power.config.json` → `"region": "dev"`. Itu satu-satunya perubahan file di luar `out/`.

## 1. Dokumentasi resmi yang sudah dibaca untuk menyusun perintah ini

- `pac solution`: https://learn.microsoft.com/en-us/power-platform/developer/cli/reference/solution
  - `pac solution init`: `--publisher-prefix` **2–8 karakter, alphanumeric, diawali huruf, tidak `mscrm`** → `asdp_spi_` tidak sah.
  - `pac solution list --json`, `pac solution publish`, `pac solution import --publish-changes` tersedia.
- `pac auth`: https://learn.microsoft.com/en-us/power-platform/developer/cli/reference/auth — `pac auth list`, `pac auth who`, `pac auth create --environment <id>`, `pac auth select --index <n>`.
- `pac env`: https://learn.microsoft.com/en-us/power-platform/developer/cli/reference/env — `pac env who` (`pac org` sudah diganti `pac env`).
- Code Apps CLI: https://learn.microsoft.com/en-us/power-apps/developer/code-apps/reference/cli — `pa app add data-source --connector dataverse --table <logical> --org-url <url>` (native Dataverse: **satu tabel per command**); `pa app refresh data-source [--name <n>]`; tanpa `--name` menyegarkan semua.
- Connect to data: https://learn.microsoft.com/en-us/power-apps/developer/code-apps/how-to/connect-to-data
- Web API metadata: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/use-web-api-metadata
- Sample lengkap publisher → solution → tabel → kolom → relasi: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/web-api-metadata-operations-sample
- Tabel: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/create-update-entity-definitions-using-web-api
- Kolom: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/create-update-column-definitions-using-web-api
- Choice: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/create-update-optionsets
- Relasi: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/create-update-entity-relationships-using-web-api
- Alternate key: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/define-alternate-keys-entity
- Kolom calculated: https://learn.microsoft.com/en-us/power-apps/maker/data-platform/define-calculated-fields
- Baris data: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/create-table-row
- Autentikasi Web API: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/authenticate-web-api dan https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/quick-start-ps

## 2. Daftar perintah ringkas + dampak

| # | Perintah | Dampak | Bisa dibatalkan? |
|---|---|---|---|
| 1 | `pac auth list`, `pac auth who`, `pac env who`, `pac solution list --json` | Baca-saja | Ya |
| 2 | `Connect-AzAccount`; `Get-AzAccessToken -ResourceUrl <url> -AsSecureString` | Login + token di memori | Ya (token kedaluwarsa) |
| 3 | `POST /publishers` | Buat publisher `asdpspi` di env | Hapus publisher (jika tidak ada komponen) |
| 4 | `POST /solutions` | Buat solution `SPIAuditWorkspace` | `pac solution delete` |
| 5 | `POST /GlobalOptionSetDefinitions` ×9 | Buat 9 choice global | Hapus option set |
| 6 | `POST /EntityDefinitions` ×22 | Buat 22 tabel + primary name | Hapus tabel (hati-hati: cascade) |
| 7 | `POST .../Attributes` | Buat seluruh kolom | Hapus kolom |
| 8 | `POST /RelationshipDefinitions` | Buat 1:N + 2 N:N | Hapus relasi |
| 9 | `CreateEntityKey` ×15 | Buat alternate key | `DeleteEntityKey` |
| 10 | Calculated column ×2 | Buat `skor risiko`, `tingkat risiko` | Hapus kolom |
| 11 | PATCH `IsAuditEnabled` | Aktifkan auditing pada tabel konfigurasi | Nonaktifkan lagi |
| 12 | `POST /<entityset>` seed data | Isi master (peran, alur, templat) | Hapus baris seed |
| 13 | Security role + plugin + Power Automate | Enforce aturan bisnis | Nonaktifkan/hapus |
| 14 | `pac solution publish` | Publikasi customizations | Tidak perlu dibatalkan |
| 15 | `pa app add data-source ...` ×22 + `pa app refresh data-source` | Tulis ulang `src/generated/` | `git checkout` (dengan persetujuan) |
| 16 | `npm run build`, `npm run lint` | Verifikasi | Ya |

## 3. Tahap A — verifikasi baca-saja

```bash
~/.dotnet/tools/pac auth list
~/.dotnet/tools/pac auth who
~/.dotnet/tools/pac env who
~/.dotnet/tools/pac solution list --json
```

Kriteria lanjut: `pac env who` harus menunjukkan Organization URL `https://org231ce442.crm5.dynamics.com/` / organization id yang sama dengan environment ID di atas. Jika tidak cocok:

```bash
~/.dotnet/tools/pac auth create --environment e7f57502-ae38-e549-8aec-9cf8101fd287
# atau, bila profil sudah ada:
~/.dotnet/tools/pac auth select --index <index-dari-pac-auth-list>
```

Dampak `pac auth create`: hanya membuat/mengubah profil autentikasi **lokal**, bukan environment. Perlu sign-in interaktif.

## 4. Tahap B — token Web API (PowerShell)

Sumber: `quick-start-ps` di atas.

```powershell
$environmentUrl = 'https://org231ce442.crm5.dynamics.com/'
if ($null -eq (Get-AzTenant -ErrorAction SilentlyContinue)) { Connect-AzAccount | Out-Null }
$secureToken = (Get-AzAccessToken -ResourceUrl $environmentUrl -AsSecureString).Token
$token = ConvertFrom-SecureString -SecureString $secureToken -AsPlainText
$baseHeaders = @{
  'Authorization'    = 'Bearer ' + $token
  'Accept'           = 'application/json'
  'OData-MaxVersion' = '4.0'
  'OData-Version'    = '4.0'
  'Content-Type'     = 'application/json; charset=utf-8'
}
Invoke-RestMethod -Uri ($environmentUrl + 'api/data/v9.2/WhoAmI') -Method Get -Headers $baseHeaders
```

Jangan simpan token ke file atau kirim ke layanan luar.

## 5. Tahap C — publisher + solution

Sumber: `web-api-metadata-operations-sample` section 0.

```powershell
$body = @{
  friendlyname = 'ASDP SPI'
  uniquename   = 'asdpspi'
  description  = 'Publisher untuk SPI Audit Workspace'
  customizationprefix        = 'asdpspi'
  customizationoptionvalueprefix = 91000   # usulan, perlu cek bentrok di env
} | ConvertTo-Json
Invoke-RestMethod -Uri ($environmentUrl + 'api/data/v9.2/publishers') -Method Post -Headers $baseHeaders -Body $body
```

Catatan: `customizationprefix = asdpspi` karena aturan `pac solution init`. Logical name tetap `asdp_spi_*` (Q1b). **Q1c**: jika Dataverse menolak logical name yang prefixnya tidak sama persis dengan `customizationprefix`, dua pilihan: (a) terima `asdpspi_*` sebagai logical name, atau (b) buat publisher dengan prefix lain yang sah dan tetap pakai `asdp_spi_*` lewat `SchemaName`/`LogicalName` eksplisit. Tidak saya putuskan sendiri.

```powershell
$body = @{
  friendlyname = 'SPI Audit Workspace'
  uniquename   = 'SPIAuditWorkspace'
  description  = 'Skema audit internal ASDP'
  version      = '1.0.0.0'
  'publisherid@odata.bind' = 'publishers(<guid-dari-langkah-sebelumnya>)'
} | ConvertTo-Json
$h = $baseHeaders + @{ 'MSCRM.SolutionUniqueName' = 'SPIAuditWorkspace' }
Invoke-RestMethod -Uri ($environmentUrl + 'api/data/v9.2/solutions') -Method Post -Headers $h -Body $body
```

Semua request metadata berikutnya memakai `$h`.

## 6. Tahap D — 9 choice global

Template (sumber: `create-update-optionsets` + sample section "GlobalOptionSetDefinitions"):

```powershell
$body = @{
  '@odata.type' = 'Microsoft.Dynamics.CRM.GlobalOptionSetMetadata'
  Name = 'asdp_spi_status_dokumen'
  DisplayName = @{ LocalizedLabels = @(@{ Label='Status dokumen'; LanguageCode=1057 }); UserLocalizedLabel = @{ Label='Status dokumen'; LanguageCode=1057 } }
  OptionSetType = 'Picklist'
  Options = @(
    @{ Value=10; Label=@{ LocalizedLabels=@(@{Label='Draf';LanguageCode=1057}); UserLocalizedLabel=@{Label='Draf';LanguageCode=1057} } }
    # ... 20 Proses pengajuan, 30 Disetujui, 40 Ditolak
  )
} | ConvertTo-Json -Depth 12
Invoke-RestMethod -Uri ($environmentUrl + 'api/data/v9.2/GlobalOptionSetDefinitions') -Method Post -Headers $h -Body $body
```

Daftar lengkap G1–G9 dan nilai ada di spesifikasi bagian "Daftar Choice". Nilai numerik 10/20/… adalah usulan; bila bentrok dengan `customizationoptionvalueprefix`, nilai akhir dicatat dari response.

## 7. Tahap E — 22 tabel

Template (sumber: sample section 1):

```powershell
$body = @{
  '@odata.type' = 'Microsoft.Dynamics.CRM.EntityMetadata'
  SchemaName = 'asdp_spi_Pegawai'
  LogicalName = 'asdp_spi_pegawai'
  DisplayName = @{ LocalizedLabels=@(@{Label='Pegawai';LanguageCode=1057}); UserLocalizedLabel=@{Label='Pegawai';LanguageCode=1057} }
  DisplayCollectionName = @{ LocalizedLabels=@(@{Label='Pegawai';LanguageCode=1057}); UserLocalizedLabel=@{Label='Pegawai';LanguageCode=1057} }
  OwnershipType = 'UserOwned'   # atau OrganizationOwned sesuai spesifikasi
  HasActivities = $false
  HasNotes = $false
  IsAuditEnabled = $true        # hanya untuk tabel konfigurasi bagian A (Q5)
  PrimaryNameAttribute = 'asdp_spi_nama_pegawai'
  Attributes = @( /* StringAttributeMetadata primary name */ )
} | ConvertTo-Json -Depth 12
Invoke-RestMethod -Uri ($environmentUrl + 'api/data/v9.2/EntityDefinitions') -Method Post -Headers $h -Body $body
```

Urutan pembuatan: konfigurasi (1–7) → perencanaan (8–11) → penugasan (12–17) → temuan (18–19) → persetujuan (20–22). Daftar logical name:

`asdp_spi_pegawai`, `asdp_spi_peran`, `asdp_spi_akses_peran`, `asdp_spi_peran_tim`, `asdp_spi_templat_fase`, `asdp_spi_templat_langkah`, `asdp_spi_alur_tahap`, `asdp_spi_universe_versi`, `asdp_spi_audit_universe`, `asdp_spi_renstra`, `asdp_spi_renstra_item`, `asdp_spi_penugasan`, `asdp_spi_tim_penugasan`, `asdp_spi_langkah`, `asdp_spi_berkas`, `asdp_spi_komentar`, `asdp_spi_log_ai`, `asdp_spi_temuan`, `asdp_spi_tindak_lanjut`, `asdp_spi_persetujuan`, `asdp_spi_persetujuan_tahap`, `asdp_spi_persetujuan_log`.

 primary name wajib teks → `asdp_spi_renstra` memakai `asdp_spi_nama_renstra`; `asdp_spi_tahun` bukan primary name.

## 8. Tahap F — kolom

```powershell
POST api/data/v9.2/EntityDefinitions(LogicalName='asdp_spi_langkah')/Attributes
```

`@odata.type` per tipe (dokumen "create-update-column-definitions"): `StringAttributeMetadata`, `MemoAttributeMetadata`, `IntegerAttributeMetadata`, `DecimalAttributeMetadata`, `MoneyAttributeMetadata`, `DateAttributeMetadata` (DateOnly `Format='DateOnly'`), `DateTimeAttributeMetadata`, `BooleanAttributeMetadata`, `PicklistAttributeMetadata`, `LookupAttributeMetadata` (dibuat bersama relasi, lihat Tahap G), `FileAttributeMetadata`.

Kolom `File` (`asdp_spi_berkas.asdp_spi_file`) memakai `Microsoft.Dynamics.CRM.FileAttributeMetadata`; halaman referensi: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/reference/fileattributemetadata?view=dataverse-latest. Perlu uji create satu kolom dulu sebelum dipakai massal.

Semua label `LocalizedLabels` + `UserLocalizedLabel` memakai `LanguageCode = 1057`.

## 9. Tahap G — relasi

Template 1:N (sumber: `create-update-entity-relationships-using-web-api`):

```powershell
$body = @{
  SchemaName = 'asdp_spi_asdp_spi_penugasan_asdp_spi_langkah'
  '@odata.type' = 'Microsoft.Dynamics.CRM.OneToManyRelationshipMetadata'
  ReferencedEntity = 'asdp_spi_penugasan'
  ReferencedAttribute = 'asdp_spi_penugasanid'
  ReferencingEntity = 'asdp_spi_langkah'
  CascadeConfiguration = @{
    Assign='Cascade'; Delete='Cascade'; Merge='NoCascade'; Reparent='Cascade'; Share='Cascade'; Unshare='Cascade'
  }
  Lookup = @{
    '@odata.type' = 'Microsoft.Dynamics.CRM.LookupAttributeMetadata'
    SchemaName = 'asdp_spi_penugasan'
    LogicalName = 'asdp_spi_penugasan'
    DisplayName = @{ LocalizedLabels=@(@{Label='Penugasan';LanguageCode=1057}); UserLocalizedLabel=@{Label='Penugasan';LanguageCode=1057} }
    RequiredLevel = @{ Value='ApplicationRequired'; CanBeChanged=$true }
  }
} | ConvertTo-Json -Depth 12
Invoke-RestMethod -Uri ($environmentUrl + 'api/data/v9.2/RelationshipDefinitions') -Method Post -Headers $h -Body $body
```

Cascade configuration:
- **Parental** → Assign `Cascade`, Delete `Cascade`, Reparent `Cascade`, Share `Cascade`, Unshare `Cascade`, Merge `NoCascade`.
- **Referential / Custom(RemoveLink)** → Assign `NoCascade`, Delete `RemoveLink`, Reparent `NoCascade`, Share `NoCascade`, Unshare `NoCascade`, Merge `NoCascade`.

Daftar lookup (anak → induk : cascade):

| Anak | Lookup | Cascade |
|---|---|---|
| `asdp_spi_pegawai` | `systemuser` | Referential |
| `asdp_spi_akses_peran` | `asdp_spi_peran` | Parental |
| `asdp_spi_templat_langkah` | `asdp_spi_templat_fase` | Parental |
| `asdp_spi_alur_tahap` | `asdp_spi_peran_penyetuju` | Referential |
| `asdp_spi_audit_universe` | `asdp_spi_universe_versi` | Parental |
| `asdp_spi_renstra_item` | `asdp_spi_renstra` | Parental |
| `asdp_spi_renstra_item` | `asdp_spi_audit_universe` | Referential |
| `asdp_spi_penugasan` | `asdp_spi_renstra_item` | Referential |
| `asdp_spi_tim_penugasan` | `asdp_spi_penugasan` | Parental |
| `asdp_spi_tim_penugasan` | `asdp_spi_pegawai` | Referential |
| `asdp_spi_tim_penugasan` | `asdp_spi_peran_tim` | Referential |
| `asdp_spi_langkah` | `asdp_spi_penugasan` | Parental |
| `asdp_spi_langkah` | `asdp_spi_petugas_qa` | Referential |
| `asdp_spi_berkas` | `asdp_spi_langkah` | Custom/RemoveLink |
| `asdp_spi_berkas` | `asdp_spi_tindak_lanjut` | Custom/RemoveLink |
| `asdp_spi_berkas` | `asdp_spi_peninjau` | Referential |
| `asdp_spi_komentar` | `asdp_spi_langkah` | Parental |
| `asdp_spi_log_ai` | `asdp_spi_langkah` | Parental |
| `asdp_spi_log_ai` | `asdp_spi_berkas_hasil` | Referential |
| `asdp_spi_temuan` | `asdp_spi_penugasan` | Parental |
| `asdp_spi_tindak_lanjut` | `asdp_spi_temuan` | Parental |
| `asdp_spi_persetujuan` | `asdp_spi_renstra` | Referential |
| `asdp_spi_persetujuan` | `asdp_spi_penugasan` | Referential |
| `asdp_spi_persetujuan` | `asdp_spi_temuan` | Referential |
| `asdp_spi_persetujuan` | `asdp_spi_universe_versi` | Referential |
| `asdp_spi_persetujuan` | `asdp_spi_langkah_wakil` | Referential |
| `asdp_spi_persetujuan_tahap` | `asdp_spi_persetujuan` | Parental |
| `asdp_spi_persetujuan_tahap` | `asdp_spi_peran_penyetuju` | Referential |
| `asdp_spi_persetujuan_log` | `asdp_spi_persetujuan` | Parental |
| `asdp_spi_persetujuan_log` | `asdp_spi_pemutus` → `systemuser` | Referential |

Dua relasi N:N (template `ManyToManyRelationshipMetadata`, `IntersectEntityName`):

| Relasi | Intersect |
|---|---|
| `asdp_spi_langkah` ↔ `asdp_spi_pegawai` | `asdp_spi_langkah_pegawai` |
| `asdp_spi_persetujuan` ↔ `asdp_spi_langkah` | `asdp_spi_persetujuan_langkah` |

## 10. Tahap H — alternate key

Daftar (15 kunci):

| Tabel | Kolom kunci |
|---|---|
| `asdp_spi_pegawai` | `asdp_spi_systemuser` (usulan) |
| `asdp_spi_peran` | `asdp_spi_nama_peran` |
| `asdp_spi_akses_peran` | `asdp_spi_peran` + `asdp_spi_halaman` |
| `asdp_spi_peran_tim` | `asdp_spi_nama_peran_tim` |
| `asdp_spi_templat_fase` | `asdp_spi_jenis_penugasan` + `asdp_spi_urutan_fase` |
| `asdp_spi_templat_langkah` | `asdp_spi_templat_fase` + `asdp_spi_urutan_langkah` |
| `asdp_spi_alur_tahap` | `asdp_spi_jenis_dokumen` + `asdp_spi_jenis_penugasan` + `asdp_spi_kunci_blok` + `asdp_spi_urutan_tahap` |
| `asdp_spi_audit_universe` | `asdp_spi_universe_versi` + `asdp_spi_nama_objek` |
| `asdp_spi_renstra` | `asdp_spi_tahun` |
| `asdp_spi_renstra_item` | `asdp_spi_renstra` + `asdp_spi_audit_universe` |
| `asdp_spi_penugasan` | `asdp_spi_item_renstra` |
| `asdp_spi_tim_penugasan` | `asdp_spi_penugasan` + `asdp_spi_pegawai` + `asdp_spi_peran_tim` |
| `asdp_spi_langkah` | `asdp_spi_penugasan` + `asdp_spi_urutan_langkah` |
| `asdp_spi_temuan` | `asdp_spi_penugasan` + `asdp_spi_kode` |
| `asdp_spi_persetujuan_tahap` | `asdp_spi_persetujuan` + `asdp_spi_urutan` |

`CreateEntityKey` adalah message SDK; halaman `define-alternate-keys-entity` tidak memuat contoh payload Web API untuk action ini. **Sintaks final akan saya verifikasi dari referensi action sebelum mengeksekusi tahap ini** — tidak saya karang. Status indeks dipantau lewat:

```powershell
GET api/data/v9.2/EntityDefinitions?$select=SchemaName&$expand=Keys($select=KeyAttributes,EntityKeyIndexStatus)
```

Kunci kosong: `asdp_spi_kunci_blok` dan `asdp_spi_kelompok_persetujuan` memakai sentinel `-` (Q7).

## 11. Tahap I — kolom calculated, auditing, data awal

- Calculated: `asdp_spi_skor_risiko` = `kemungkinan × dampak`; `asdp_spi_tingkat_risiko` = 15+ Tinggi, 8–14 Sedang, <8 Rendah. Formula Web API (`FormulaDefinition`) belum saya verifikasi dari halaman referensi; akan ditampilkan sebelum eksekusi.
- Auditing (Q5): aktifkan pada tabel konfigurasi A + kolom status via `IsAuditEnabled` / `IsAuditEnabled` pada atribut. Verifikasi properti metadata saat eksekusi.
- Seed data (Q2/Q9, Q6, Q11): `asdp_spi_peran` (Superuser + peran penyetuju), `asdp_spi_peran_tim` (4 nilai, Tim QA = Ya), `asdp_spi_akses_peran` (10 halaman × level), `asdp_spi_templat_fase`, `asdp_spi_templat_langkah`, `asdp_spi_alur_tahap`; kategori AU = Operasional, Keuangan, Teknologi, Strategis, Kepatuhan, SDM.

```powershell
POST api/data/v9.2/asdp_spi_perans
{ "asdp_spi_nama_peran": "Superuser", "asdp_spi_bawaan_sistem": $true }
```

Nama entity set akan diverifikasi dengan `GET /api/data/v9.2/$metadata` setelah tabel dibuat (bukan ditebak).

## 12. Tahap J — security role, plugin, Power Automate

Belum ada sintaks pasti yang saya tulis karena halaman dokumentasi pembuatan security role/plugin/flow belum saya baca dalam sesi ini. Sesuai aturan "jangan menebak sintaks CLI", saya akan:
1. baca halaman resmi pembuatan security role & custom action/plugin;
2. tampilkan perintah/payloadnya untuk konfirmasi;
3. baru menjalankan setelah izin.

Enforcement sesuai Q3: security role Dataverse = penegak utama; `asdp_spi_akses_peran` hanya untuk menu/tombol UI.

## 13. Tahap K — publish & regenerate (tanpa edit manual)

```bash
~/.dotnet/tools/pac solution publish --environment e7f57502-ae38-e549-8aec-9cf8101fd287
```

Lalu, dari root proyek, untuk **setiap** tabel baru:

```bash
./node_modules/.bin/pa app add data-source \
  --connector dataverse \
  --table asdp_spi_pegawai \
  --org-url https://org231ce442.crm5.dynamics.com/
```

Satu tabel per command (native Dataverse). Ulangi untuk ke-22 tabel. Lalu:

```bash
./node_modules/.bin/pa app refresh data-source
npm run build
npm run lint
```

Dilarang: `pa app run`, `pa app push`, dev server. `pa app init` tidak diperlukan karena `power.config.json` sudah ada.

## 14. Risiko / hal yang belum pasti

1. **Q1c** — publisher prefix `asdpspi` vs logical prefix `asdp_spi_`; perlu keputusan sebelum Tahap C.
2. `customizationoptionvalueprefix` 91000 perlu dicek bentrok; nilai option akhir bisa berubah dari usulan 10/20/… .
3. `FileAttributeMetadata` perlu ujimetadata satu kolom dulu.
4. Payload `CreateEntityKey`, formula calculated, dan pembuatan security role/plugin belum/diverifikasi saat eksekusi.
5. Alternat key pada lookup hanya berlaku untuk nilai non-null; aturan "tepat satu" tetap butuh plugin.
6. `pac auth create` butuh sign-in interaktif; bila tidak tersedia, pakai `Get-AzAccessToken` untuk Web API dan `pac auth list/who` tetap baca-saja.
7. Regenerate akan mengubah file di `src/generated/`; sesuai perintah Anda, tidak diedit manual — hanya lewat CLI.
8. Verifikasi lokal sebelum eksekusi: `npm run lint` lolos dengan 2 warning yang sudah ada (`SuperDocTrialPage.tsx:123`, `XlsxTrialPage.tsx:89`); `npm run build` saat ini **gagal dengan exit 137 (OOM)** pada tahap `vite build`/`transforming`, sebelum ada perubahan kode dari tugas ini. Perlu memberi lebih banyak memori atau menjalankan build di mesin lain.

## 15. Permintaan konfirmasi

Sebelum saya menjalankan **apa pun** yang mengubah environment, saya butuh:

1. Jawaban **Q1c**: setuju publisher prefix `asdpspi` dengan logical name `asdp_spi_*`? Atau pilih alternatif lain.
2. **Izin eksplisit Tahap 2** (mis. "izinkan eksekusi Tahap 2 di dev-spi-asdp").

Setelah itu saya jalankan berurutan, laporkan hasil tiap langkah, dan berhenti bila ada langkah yang gagal.
