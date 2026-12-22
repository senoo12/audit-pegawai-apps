// Membuat tabel asdp_spi_penugasan_alur (salinan alur persetujuan per penugasan) lewat Dataverse Web API.
// Dijalankan SEKALI oleh pemilik proyek terhadap environment dev-spi-asdp. Tidak dijalankan oleh agent.
//
// Pemakaian:
//   DATAVERSE_URL=https://<org>.crm.dynamics.com DATAVERSE_TOKEN=<bearer token> node scripts/buat-tabel-penugasan-alur.mjs
// Opsional:
//   SOLUTION_NAME=<unique name solusi>  -> komponen dimasukkan ke solusi itu (header MSCRM.SolutionUniqueName)
//   DRY_RUN=1                           -> hanya mencetak permintaan, tidak mengirim apa pun
//
// Dokumentasi: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/create-update-entity-definitions-using-web-api
//              https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/create-update-column-definitions-using-web-api
//              https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/create-update-entity-relationships-using-web-api

const BASE = (process.env.DATAVERSE_URL ?? '').replace(/\/+$/, '')
const TOKEN = process.env.DATAVERSE_TOKEN ?? ''
const SOLUTION = process.env.SOLUTION_NAME ?? ''
const DRY = process.env.DRY_RUN === '1'

if (!DRY && (!BASE || !TOKEN)) {
  console.error('Set DATAVERSE_URL dan DATAVERSE_TOKEN (atau DRY_RUN=1).')
  process.exit(1)
}

const API = `${BASE}/api/data/v9.2`
const TABEL = 'asdp_spi_penugasan_alur'

const label = (teks) => ({
  '@odata.type': 'Microsoft.Dynamics.CRM.Label',
  LocalizedLabels: [{ '@odata.type': 'Microsoft.Dynamics.CRM.LocalizedLabel', Label: teks, LanguageCode: 1033 }],
})
const wajib = { Value: 'ApplicationRequired', CanBeChanged: true, ManagedPropertyLogicalName: 'canmodifyrequirementlevelsettings' }

async function kirim(metode, path, body) {
  console.log(`${metode} ${path}`)
  if (DRY) {
    if (body) console.log(JSON.stringify(body, null, 2))
    return { status: 204, headers: new Headers(), text: async () => '' }
  }
  const res = await fetch(`${API}${path}`, {
    method: metode,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json; charset=utf-8',
      'OData-MaxVersion': '4.0',
      'OData-Version': '4.0',
      Authorization: `Bearer ${TOKEN}`,
      ...(SOLUTION ? { 'MSCRM.SolutionUniqueName': SOLUTION } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok && res.status !== 404) {
    throw new Error(`${metode} ${path} gagal (${res.status}): ${await res.text()}`)
  }
  return res
}

// 1. Tabel + kolom nama utama. OrganizationOwned seperti asdp_spi_alur_tahaps (modelnya tanpa ownerid).
const cek = await kirim('GET', `/EntityDefinitions(LogicalName='${TABEL}')?$select=LogicalName`)
if (!DRY && cek.status === 200) {
  console.log(`Tabel ${TABEL} sudah ada; lewati pembuatan tabel dan kolom.`)
} else {
  await kirim('POST', '/EntityDefinitions', {
    '@odata.type': 'Microsoft.Dynamics.CRM.EntityMetadata',
    SchemaName: TABEL,
    DisplayName: label('Alur Penugasan'),
    DisplayCollectionName: label('Alur Penugasan'),
    Description: label('Salinan alur persetujuan yang berlaku saat penugasan disetujui.'),
    HasActivities: false,
    HasNotes: false,
    IsActivity: false,
    OwnershipType: 'OrganizationOwned',
    Attributes: [
      {
        '@odata.type': 'Microsoft.Dynamics.CRM.StringAttributeMetadata',
        AttributeType: 'String',
        AttributeTypeName: { Value: 'StringType' },
        SchemaName: 'asdp_spi_nama_aturan',
        DisplayName: label('Nama aturan'),
        Description: label('Label bebas, mis. Output langkah - A-01 - tahap 1'),
        IsPrimaryName: true,
        RequiredLevel: { Value: 'None', CanBeChanged: true, ManagedPropertyLogicalName: 'canmodifyrequirementlevelsettings' },
        FormatName: { Value: 'Text' },
        MaxLength: 200,
      },
    ],
  })

  const atribut = `/EntityDefinitions(LogicalName='${TABEL}')/Attributes`

  // 2. Choice jenis dokumen (nilai sama dengan asdp_spi_alur_tahaps).
  const opsi = [
    [10, 'Audit Universe'],
    [20, 'Renstra Tahunan'],
    [30, 'Penugasan'],
    [40, 'Output langkah'],
    [50, 'Tindak lanjut temuan'],
  ]
  await kirim('POST', atribut, {
    '@odata.type': 'Microsoft.Dynamics.CRM.PicklistAttributeMetadata',
    AttributeType: 'Picklist',
    AttributeTypeName: { Value: 'PicklistType' },
    SourceTypeMask: 0,
    SchemaName: 'asdp_spi_jenis_dokumen',
    DisplayName: label('Jenis dokumen'),
    Description: label('Jenis dokumen yang alurnya disalin.'),
    RequiredLevel: wajib,
    OptionSet: {
      '@odata.type': 'Microsoft.Dynamics.CRM.OptionSetMetadata',
      IsGlobal: false,
      OptionSetType: 'Picklist',
      Options: opsi.map(([Value, teks]) => ({ Value, Label: label(teks) })),
    },
  })

  // 3. Kunci blok (kelompok langkah, atau "-" untuk umum).
  await kirim('POST', atribut, {
    '@odata.type': 'Microsoft.Dynamics.CRM.StringAttributeMetadata',
    AttributeType: 'String',
    AttributeTypeName: { Value: 'StringType' },
    SchemaName: 'asdp_spi_kunci_blok',
    DisplayName: label('Kunci blok'),
    Description: label('Kelompok langkah, atau "-" untuk alur umum.'),
    RequiredLevel: wajib,
    FormatName: { Value: 'Text' },
    MaxLength: 100,
  })

  // 4. Urutan tahap.
  await kirim('POST', atribut, {
    '@odata.type': 'Microsoft.Dynamics.CRM.IntegerAttributeMetadata',
    AttributeType: 'Integer',
    AttributeTypeName: { Value: 'IntegerType' },
    SchemaName: 'asdp_spi_urutan_tahap',
    DisplayName: label('Urutan tahap'),
    Description: label('Urutan tahap persetujuan, mulai dari 1.'),
    RequiredLevel: wajib,
    Format: 'None',
    MinValue: 1,
    MaxValue: 100,
    SourceTypeMask: 0,
  })
}

// 5. Lookup ke Penugasan dan Peran (relasi 1:N; tabel baru memegang lookup).
async function lookup({ relasi, referenced, referencedAttr, schemaKolom, nama }) {
  const cekKolom = await kirim('GET', `/EntityDefinitions(LogicalName='${TABEL}')/Attributes(LogicalName='${schemaKolom}')?$select=LogicalName`)
  if (!DRY && cekKolom.status === 200) {
    console.log(`Kolom ${schemaKolom} sudah ada; lewati.`)
    return
  }
  await kirim('POST', '/RelationshipDefinitions', {
    '@odata.type': 'Microsoft.Dynamics.CRM.OneToManyRelationshipMetadata',
    SchemaName: relasi,
    ReferencedEntity: referenced,
    ReferencedAttribute: referencedAttr,
    ReferencingEntity: TABEL,
    AssociatedMenuConfiguration: { Behavior: 'UseCollectionName', Group: 'Details', Label: label('Alur Penugasan'), Order: 10000 },
    CascadeConfiguration: {
      Assign: 'NoCascade',
      Delete: 'Cascade', // salinan ikut terhapus bila penugasan dihapus permanen
      Merge: 'NoCascade',
      Reparent: 'NoCascade',
      Share: 'NoCascade',
      Unshare: 'NoCascade',
    },
    Lookup: {
      '@odata.type': 'Microsoft.Dynamics.CRM.LookupAttributeMetadata',
      AttributeType: 'Lookup',
      AttributeTypeName: { Value: 'LookupType' },
      SchemaName: schemaKolom,
      DisplayName: label(nama),
      RequiredLevel: wajib,
    },
  })
}

await lookup({
  relasi: 'asdp_spi_penugasan_asdp_spi_penugasan_alur',
  referenced: 'asdp_spi_penugasan',
  referencedAttr: 'asdp_spi_penugasanid',
  schemaKolom: 'asdp_spi_penugasan',
  nama: 'Penugasan',
})
await lookup({
  relasi: 'asdp_spi_peran_asdp_spi_penugasan_alur',
  referenced: 'asdp_spi_peran',
  referencedAttr: 'asdp_spi_peranid',
  schemaKolom: 'asdp_spi_peran_penyetuju',
  nama: 'Peran penyetuju',
})

// 6. Publikasikan agar tabel terlihat di make.powerapps.com.
await kirim('POST', '/PublishXml', {
  ParameterXml: `<importexportxml><entities><entity>${TABEL}</entity></entities></importexportxml>`,
})
console.log('Selesai.')
