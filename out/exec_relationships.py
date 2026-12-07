"""Buat 30 relasi 1:N + 2 relasi N:N sesuai spesifikasi Tahap 1.

Sumber template: dokumentasi resmi Web API
https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/create-update-entity-relationships-using-web-api
"""
from __future__ import annotations

from dv_client import Dataverse

dv = Dataverse()

PARENTAL = {
    'Assign': 'Cascade', 'Delete': 'Cascade', 'Merge': 'NoCascade',
    'Reparent': 'Cascade', 'Share': 'Cascade', 'Unshare': 'Cascade',
}
REFERENTIAL = {
    'Assign': 'NoCascade', 'Delete': 'RemoveLink', 'Merge': 'NoCascade',
    'Reparent': 'NoCascade', 'Share': 'NoCascade', 'Unshare': 'NoCascade',
}


def lbl(t: str):
    return {
        '@odata.type': 'Microsoft.Dynamics.CRM.Label',
        'LocalizedLabels': [{'@odata.type': 'Microsoft.Dynamics.CRM.LocalizedLabel', 'Label': t, 'LanguageCode': 1033}],
        'UserLocalizedLabel': {'@odata.type': 'Microsoft.Dynamics.CRM.LocalizedLabel', 'Label': t, 'LanguageCode': 1033},
    }


def menu(t: str):
    return {'Behavior': 'UseCollectionName', 'Group': 'Details', 'Label': lbl(t), 'Order': 10000}


# (anak, lookup, induk, atribut induk, wajib, cascade, label menu)
R1N = [
 ('asdp_spi_pegawai', 'asdp_spi_systemuser', 'systemuser', 'systemuserid', False, REFERENTIAL, 'Pegawai'),
 ('asdp_spi_akses_peran', 'asdp_spi_peran', 'asdp_spi_peran', 'asdp_spi_peranid', True, PARENTAL, 'Akses Peran'),
 ('asdp_spi_templat_langkah', 'asdp_spi_templat_fase', 'asdp_spi_templat_fase', 'asdp_spi_templat_faseid', True, PARENTAL, 'Templat Langkah'),
 ('asdp_spi_alur_tahap', 'asdp_spi_peran_penyetuju', 'asdp_spi_peran', 'asdp_spi_peranid', True, REFERENTIAL, 'Alur Tahap'),
 ('asdp_spi_audit_universe', 'asdp_spi_universe_versi', 'asdp_spi_universe_versi', 'asdp_spi_universe_versiid', True, PARENTAL, 'Objek Audit Universe'),
 ('asdp_spi_renstra_item', 'asdp_spi_renstra', 'asdp_spi_renstra', 'asdp_spi_renstraid', True, PARENTAL, 'Item Renstra'),
 ('asdp_spi_renstra_item', 'asdp_spi_audit_universe', 'asdp_spi_audit_universe', 'asdp_spi_audit_universeid', True, REFERENTIAL, 'Item Renstra'),
 ('asdp_spi_penugasan', 'asdp_spi_item_renstra', 'asdp_spi_renstra_item', 'asdp_spi_renstra_itemid', False, REFERENTIAL, 'Penugasan'),
 ('asdp_spi_tim_penugasan', 'asdp_spi_penugasan', 'asdp_spi_penugasan', 'asdp_spi_penugasanid', True, PARENTAL, 'Anggota Tim Penugasan'),
 ('asdp_spi_tim_penugasan', 'asdp_spi_pegawai', 'asdp_spi_pegawai', 'asdp_spi_pegawaiid', True, REFERENTIAL, 'Anggota Tim Penugasan'),
 ('asdp_spi_tim_penugasan', 'asdp_spi_peran_tim', 'asdp_spi_peran_tim', 'asdp_spi_peran_timid', True, REFERENTIAL, 'Anggota Tim Penugasan'),
 ('asdp_spi_langkah', 'asdp_spi_penugasan', 'asdp_spi_penugasan', 'asdp_spi_penugasanid', True, PARENTAL, 'Langkah Penugasan'),
 ('asdp_spi_langkah', 'asdp_spi_petugas_qa', 'asdp_spi_pegawai', 'asdp_spi_pegawaiid', False, REFERENTIAL, 'Langkah Penugasan'),
 ('asdp_spi_berkas', 'asdp_spi_langkah', 'asdp_spi_langkah', 'asdp_spi_langkahid', False, REFERENTIAL, 'Berkas'),
 ('asdp_spi_berkas', 'asdp_spi_tindak_lanjut', 'asdp_spi_tindak_lanjut', 'asdp_spi_tindak_lanjutid', False, REFERENTIAL, 'Berkas'),
 ('asdp_spi_berkas', 'asdp_spi_peninjau', 'asdp_spi_pegawai', 'asdp_spi_pegawaiid', False, REFERENTIAL, 'Berkas'),
 ('asdp_spi_komentar', 'asdp_spi_langkah', 'asdp_spi_langkah', 'asdp_spi_langkahid', True, PARENTAL, 'Komentar Langkah'),
 ('asdp_spi_log_ai', 'asdp_spi_langkah', 'asdp_spi_langkah', 'asdp_spi_langkahid', True, PARENTAL, 'Log Generate AI'),
 ('asdp_spi_log_ai', 'asdp_spi_berkas_hasil', 'asdp_spi_berkas', 'asdp_spi_berkasid', False, REFERENTIAL, 'Log Generate AI'),
 ('asdp_spi_temuan', 'asdp_spi_penugasan', 'asdp_spi_penugasan', 'asdp_spi_penugasanid', True, PARENTAL, 'Temuan'),
 ('asdp_spi_tindak_lanjut', 'asdp_spi_temuan', 'asdp_spi_temuan', 'asdp_spi_temuanid', True, PARENTAL, 'Tindak Lanjut'),
 ('asdp_spi_persetujuan', 'asdp_spi_renstra', 'asdp_spi_renstra', 'asdp_spi_renstraid', False, REFERENTIAL, 'Persetujuan'),
 ('asdp_spi_persetujuan', 'asdp_spi_penugasan', 'asdp_spi_penugasan', 'asdp_spi_penugasanid', False, REFERENTIAL, 'Persetujuan'),
 ('asdp_spi_persetujuan', 'asdp_spi_temuan', 'asdp_spi_temuan', 'asdp_spi_temuanid', False, REFERENTIAL, 'Persetujuan'),
 ('asdp_spi_persetujuan', 'asdp_spi_universe_versi', 'asdp_spi_universe_versi', 'asdp_spi_universe_versiid', False, REFERENTIAL, 'Persetujuan'),
 ('asdp_spi_persetujuan', 'asdp_spi_langkah_wakil', 'asdp_spi_langkah', 'asdp_spi_langkahid', False, REFERENTIAL, 'Persetujuan'),
 ('asdp_spi_persetujuan_tahap', 'asdp_spi_persetujuan', 'asdp_spi_persetujuan', 'asdp_spi_persetujuanid', True, PARENTAL, 'Tahap Persetujuan'),
 ('asdp_spi_persetujuan_tahap', 'asdp_spi_peran_penyetuju', 'asdp_spi_peran', 'asdp_spi_peranid', True, REFERENTIAL, 'Tahap Persetujuan'),
 ('asdp_spi_persetujuan_log', 'asdp_spi_persetujuan', 'asdp_spi_persetujuan', 'asdp_spi_persetujuanid', True, PARENTAL, 'Riwayat Persetujuan'),
 ('asdp_spi_persetujuan_log', 'asdp_spi_pemutus', 'systemuser', 'systemuserid', True, REFERENTIAL, 'Riwayat Persetujuan'),
]

NNS = [
 ('asdp_spi_langkah', 'Langkah Penugasan', 'asdp_spi_pegawai', 'Pegawai', 'asdp_spi_langkah_pegawai'),
 ('asdp_spi_persetujuan', 'Persetujuan', 'asdp_spi_langkah', 'Langkah Penugasan', 'asdp_spi_persetujuan_langkah'),
]

status, payload = dv.get('RelationshipDefinitions?$select=SchemaName')
if status != 200:
    raise SystemExit(f'Gagal membaca relasi existing: {status} {payload}')
existing = {x['SchemaName'] for x in payload['value']}

created = 0
failed = []
for child, lookup, parent, referenced_attr, required, cascade, display in R1N:
    sname = f'asdp_spi_rel_{child[9:]}_{lookup[9:]}'
    if sname in existing:
        print('SKIP', sname)
        continue
    body = {
        '@odata.type': 'Microsoft.Dynamics.CRM.OneToManyRelationshipMetadata',
        'SchemaName': sname,
        'ReferencedEntity': parent,
        'ReferencedAttribute': referenced_attr,
        'ReferencingEntity': child,
        'AssociatedMenuConfiguration': menu(display),
        'CascadeConfiguration': cascade,
        'ReferencingEntityNavigationPropertyName': lookup,
        'ReferencedEntityNavigationPropertyName': f'{sname}_ref',
        'Lookup': {
            '@odata.type': 'Microsoft.Dynamics.CRM.LookupAttributeMetadata',
            'AttributeType': 'Lookup',
            'AttributeTypeName': {'Value': 'LookupType'},
            'SchemaName': lookup,
            'LogicalName': lookup,
            'DisplayName': lbl(display),
            'RequiredLevel': {
                'Value': 'ApplicationRequired' if required else 'None',
                'CanBeChanged': True,
                'ManagedPropertyLogicalName': 'canmodifyrequirementlevelsettings',
            },
        },
    }
    s, p = dv.post('RelationshipDefinitions', body)
    if s in (200, 201, 204):
        print('OK  ', sname, '<-', lookup, '->', parent)
        created += 1
        existing.add(sname)
    else:
        print('FAIL', sname, s, str(p)[:700])
        failed.append(sname)

for e1, l1, e2, l2, intersect in NNS:
    sname = intersect
    if sname in existing:
        print('SKIP', sname)
        continue
    body = {
        '@odata.type': 'Microsoft.Dynamics.CRM.ManyToManyRelationshipMetadata',
        'SchemaName': sname,
        'Entity1LogicalName': e1,
        'Entity1AssociatedMenuConfiguration': menu(l1),
        'Entity1NavigationPropertyName': f'{sname}_e1',
        'Entity2LogicalName': e2,
        'Entity2AssociatedMenuConfiguration': menu(l2),
        'Entity2NavigationPropertyName': f'{sname}_e2',
        'IntersectEntityName': intersect,
    }
    s, p = dv.post('RelationshipDefinitions', body)
    if s in (200, 201, 204):
        print('OK  ', sname, e1, '<->', e2)
        created += 1
    else:
        print('FAIL', sname, s, str(p)[:700])
        failed.append(sname)

print('DIBUAT=', created, 'GAGAL=', failed)
