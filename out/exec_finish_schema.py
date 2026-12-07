"""Selesaikan skema: kolom turunan, default, auditing, 15 alternate key.

Catatan penting: dokumentasi resmi Microsoft menyatakan FormulaDefinition untuk
kolom calculated/formula hanya didukung di editor Power Apps, bukan lewat Web API.
Karena itu dua kolom risiko dibuat sebagai kolom biasa; rumus harus diisi di UI
atau oleh plugin. Tidak ada XAML/FormulaDefinition yang saya tebak.
"""
from __future__ import annotations

from dv_client import Dataverse

dv = Dataverse()


def lbl(t):
    return {
        '@odata.type': 'Microsoft.Dynamics.CRM.Label',
        'LocalizedLabels': [{'@odata.type': 'Microsoft.Dynamics.CRM.LocalizedLabel', 'Label': t, 'LanguageCode': 1033}],
        'UserLocalizedLabel': {'@odata.type': 'Microsoft.Dynamics.CRM.LocalizedLabel', 'Label': t, 'LanguageCode': 1033},
    }


def sn(ln):
    return 'asdp_spi_' + '_'.join(x.capitalize() for x in ln[9:].split('_'))


def req(v):
    return {'Value': v, 'CanBeChanged': True, 'ManagedPropertyLogicalName': 'canmodifyrequirementlevelsettings'}


def get_attrs(entity):
    s, p = dv.get(f"EntityDefinitions(LogicalName='{entity}')/Attributes?$select=LogicalName")
    if s != 200:
        raise RuntimeError(f'Gagal baca atribut {entity}: {s} {p}')
    return {a['LogicalName'] for a in p['value']}


def put_full(path, mutate):
    s, p = dv.get(path)
    if s != 200:
        return s, p
    body = {k: v for k, v in p.items() if not k.startswith('@odata.')}
    mutate(body)
    return dv.request('PUT', path, body)


# 1. Kolom turunan (bukan calculated — lihat catatan modul).
target = 'asdp_spi_audit_universe'
attrs = get_attrs(target)
derived = [
    {
        '@odata.type': 'Microsoft.Dynamics.CRM.IntegerAttributeMetadata',
        'SchemaName': sn('asdp_spi_skor_risiko'), 'LogicalName': 'asdp_spi_skor_risiko',
        'DisplayName': lbl('Skor risiko'), 'RequiredLevel': req('None'),
        'Format': 'None', 'MinValue': 1, 'MaxValue': 25,
        'Description': lbl('Dihitung: kemungkinan x dampak. Isi oleh plugin/editor Power Apps.'),
    },
    {
        '@odata.type': 'Microsoft.Dynamics.CRM.PicklistAttributeMetadata',
        'SchemaName': sn('asdp_spi_tingkat_risiko'), 'LogicalName': 'asdp_spi_tingkat_risiko',
        'DisplayName': lbl('Tingkat risiko'), 'RequiredLevel': req('None'),
        'OptionSet': {
            '@odata.type': 'Microsoft.Dynamics.CRM.OptionSetMetadata',
            'IsGlobal': True, 'Name': 'asdp_spi_tingkat_risiko', 'OptionSetType': 'Picklist',
        },
        'Description': lbl('Dihitung: >=15 Tinggi, 8-14 Sedang, <8 Rendah. Isi oleh plugin/editor Power Apps.'),
    },
]
for item in derived:
    ln = item['LogicalName']
    if ln in attrs:
        print('SKIP kolom', ln)
        continue
    s, p = dv.post(f"EntityDefinitions(LogicalName='{target}')/Attributes", item)
    print('KOLOM', ln, s, '' if s in (200, 201, 204) else str(p)[:300])

# 2. Default choice (DefaultFormValue) dan auditing pada kolom status.
#    (entitas, atribut, default atau None, audit)
STATUS = [
 ('asdp_spi_universe_versi', 'asdp_spi_status', 10, True),
 ('asdp_spi_renstra', 'asdp_spi_status', 10, True),
 ('asdp_spi_penugasan', 'asdp_spi_status_persetujuan', 10, True),
 ('asdp_spi_langkah', 'asdp_spi_status_persetujuan', 0, True),
 ('asdp_spi_temuan', 'asdp_spi_status', 10, True),
 ('asdp_spi_persetujuan', 'asdp_spi_status', 10, True),
 ('asdp_spi_log_ai', 'asdp_spi_status', 10, True),
 ('asdp_spi_persetujuan_log', 'asdp_spi_keputusan', None, True),
 ('asdp_spi_akses_peran', 'asdp_spi_level', 0, False),
]
for entity, attribute, default, audit in STATUS:
    path = (f"EntityDefinitions(LogicalName='{entity}')/Attributes(LogicalName='{attribute}')"
            f"/Microsoft.Dynamics.CRM.PicklistAttributeMetadata")
    s, p = dv.get(path)
    if s != 200:
        print('ERR baca atribut', entity, attribute, s, str(p)[:200])
        continue
    body = {k: v for k, v in p.items() if not k.startswith('@odata.')}
    changed = False
    if default is not None and body.get('DefaultFormValue') != default:
        body['DefaultFormValue'] = default
        changed = True
    if audit and not body.get('IsAuditEnabled', {}).get('Value'):
        body['IsAuditEnabled'] = {'Value': True, 'CanBeChanged': True, 'ManagedPropertyLogicalName': 'canmodifyauditsettings'}
        changed = True
    if not changed:
        print('SKIP atribut', entity, attribute)
        continue
    s, p = dv.request('PUT', path, body)
    print('ATRIBUT', entity, attribute, s, '' if s in (200, 201, 204) else str(p)[:300])

# 3. Auditing pada tabel konfigurasi bagian A.
CONFIG = [
 'asdp_spi_pegawai', 'asdp_spi_peran', 'asdp_spi_akses_peran', 'asdp_spi_peran_tim',
 'asdp_spi_templat_fase', 'asdp_spi_templat_langkah', 'asdp_spi_alur_tahap',
]
for entity in CONFIG:
    path = f"EntityDefinitions(LogicalName='{entity}')"
    s, p = dv.get(path + '?$select=LogicalName,IsAuditEnabled')
    if s != 200:
        print('ERR baca tabel', entity, s, str(p)[:200])
        continue
    if p.get('IsAuditEnabled', {}).get('Value'):
        print('SKIP audit tabel', entity)
        continue
    s, p = put_full(path, lambda b: b.update({'IsAuditEnabled': {
        'Value': True, 'CanBeChanged': True, 'ManagedPropertyLogicalName': 'canmodifyauditsettings'}}))
    print('AUDIT', entity, s, '' if s in (200, 201, 204) else str(p)[:300])

# 4. Alternate key (15).
KEYS = [
 ('asdp_spi_pegawai', 'systemuser', ['asdp_spi_systemuser']),
 ('asdp_spi_peran', 'nama', ['asdp_spi_nama_peran']),
 ('asdp_spi_akses_peran', 'peran_halaman', ['asdp_spi_peran', 'asdp_spi_halaman']),
 ('asdp_spi_peran_tim', 'nama', ['asdp_spi_nama_peran_tim']),
 ('asdp_spi_templat_fase', 'jenis_urutan', ['asdp_spi_jenis_penugasan', 'asdp_spi_urutan_fase']),
 ('asdp_spi_templat_langkah', 'fase_urutan', ['asdp_spi_templat_fase', 'asdp_spi_urutan_langkah']),
 ('asdp_spi_alur_tahap', 'atur', ['asdp_spi_jenis_dokumen', 'asdp_spi_jenis_penugasan', 'asdp_spi_kunci_blok', 'asdp_spi_urutan_tahap']),
 ('asdp_spi_audit_universe', 'versi_nama', ['asdp_spi_universe_versi', 'asdp_spi_nama_objek']),
 ('asdp_spi_renstra', 'tahun', ['asdp_spi_tahun']),
 ('asdp_spi_renstra_item', 'renstra_objek', ['asdp_spi_renstra', 'asdp_spi_audit_universe']),
 ('asdp_spi_penugasan', 'item_renstra', ['asdp_spi_item_renstra']),
 ('asdp_spi_tim_penugasan', 'penugasan_pegawai_peran', ['asdp_spi_penugasan', 'asdp_spi_pegawai', 'asdp_spi_peran_tim']),
 ('asdp_spi_langkah', 'penugasan_urutan', ['asdp_spi_penugasan', 'asdp_spi_urutan_langkah']),
 ('asdp_spi_temuan', 'penugasan_kode', ['asdp_spi_penugasan', 'asdp_spi_kode']),
 ('asdp_spi_persetujuan_tahap', 'persetujuan_urutan', ['asdp_spi_persetujuan', 'asdp_spi_urutan']),
]
for entity, suffix, cols in KEYS:
    path = f"EntityDefinitions(LogicalName='{entity}')/Keys"
    s, p = dv.get(path + '?$select=LogicalName,KeyAttributes,EntityKeyIndexStatus')
    if s != 200:
        print('ERR baca keys', entity, s, str(p)[:200])
        continue
    existing = {k['LogicalName']: k for k in p['value']}
    logical = f'asdp_spi_{entity[9:]}_{suffix}_key'.replace('__', '_')
    duplicate = next((k for k in p['value'] if set(k.get('KeyAttributes') or []) == set(cols)), None)
    if logical in existing or duplicate:
        found = existing.get(logical) or duplicate
        print('SKIP key', logical or found.get('LogicalName'), found.get('EntityKeyIndexStatus'))
        continue
    body = {
        '@odata.type': 'Microsoft.Dynamics.CRM.EntityKeyMetadata',
        'SchemaName': sn(logical),
        'LogicalName': logical,
        'DisplayName': lbl('Kunci alternatif ' + suffix),
        'KeyAttributes': cols,
    }
    s, p = dv.post(path, body)
    print('KEY', logical, s, '' if s in (200, 201, 204) else str(p)[:300])

print('SELESAI')
