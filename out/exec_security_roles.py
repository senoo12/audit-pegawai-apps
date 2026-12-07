"""Buat 5 security role Dataverse untuk SPI Audit Workspace (idempoten).

Sumber sintaks (dibaca, bukan ditebak):
- https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/web-api-functions-actions-sample
  (Section 8: POST /roles; POST roles(id)/Microsoft.Dynamics.CRM.AddPrivilegesRole)
- https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/reference/roleprivilege
- https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/reference/privilegedepth

Matriks privilege adalah turunan dari 5 peran di spesifikasi + aturan A10
(security role = penegak utama). Matriks ini tercatat sebagai asumsi pada laporan.
"""
from __future__ import annotations

from dv_client import Dataverse

dv = Dataverse()

OWNED = [
 'Audit_Universe', 'Berkas', 'Komentar', 'Langkah', 'Log_Ai', 'Pegawai', 'Penugasan',
 'Persetujuan', 'Renstra', 'Renstra_Item', 'Temuan', 'Tim_Penugasan', 'Tindak_Lanjut', 'Universe_Versi',
]
ORG = [
 'Akses_Peran', 'Alur_Tahap', 'Peran', 'Peran_Tim', 'Persetujuan_Log',
 'Persetujuan_Tahap', 'Templat_Fase', 'Templat_Langkah',
]
ALL = OWNED + ORG

FULL_OWNED = ['Berkas', 'Komentar', 'Langkah', 'Log_Ai', 'Pegawai', 'Penugasan',
              'Persetujuan', 'Temuan', 'Tim_Penugasan', 'Tindak_Lanjut']
FULL_ORG = ['Persetujuan_Tahap', 'Persetujuan_Log']

# peran -> (tabel full, tabel read+write, tabel read-only)
MATRIX = {
 'SPI Superuser': (ALL, [], []),
 'SPI Ketua Tim Audit': (FULL_OWNED + FULL_ORG, [], [t for t in ALL if t not in FULL_OWNED + FULL_ORG]),
 'SPI Tim Audit': (['Langkah', 'Berkas', 'Komentar'], [], [t for t in ALL if t not in ('Langkah', 'Berkas', 'Komentar')]),
 'SPI Inspektur Operasional Audit': (['Persetujuan'] + FULL_ORG, ['Temuan', 'Tindak_Lanjut'], []),
 'SPI Tim QA': (['Log_Ai'], ['Berkas', 'Komentar', 'Langkah'], []),
}


def priv_name(op, table):
    return f'prv{op}asdp_spi_{table}'


status, payload = dv.get('WhoAmI')
if status != 200:
    raise SystemExit(f'WhoAmI gagal: {status} {payload}')
BU = payload['BusinessUnitId']
print('BusinessUnitId', BU)

status, payload = dv.get("privileges?$select=name,privilegeid&$filter=contains(name,'asdp_spi')&$top=500")
if status != 200:
    raise SystemExit(f'Gagal baca privileges: {status} {payload}')
priv = {r['name']: r['privilegeid'] for r in payload['value']}
print('privileges asdp_spi', len(priv))

for role_name, (full, write, readonly) in MATRIX.items():
    s, p = dv.get(f"roles?$select=roleid,name&$filter=name eq '{role_name}'")
    if s != 200:
        print('ERR cari role', role_name, s, str(p)[:200])
        continue
    role_id = None
    if p['value']:
        role_id = p['value'][0]['roleid']
        print('SKIP buat role (sudah ada)', role_name, role_id)
    else:
        s, p = dv.post('roles', {
            'name': role_name,
            'description': 'SPI Audit Workspace — enforcement utama (Q3/A10)',
            'businessunitid@odata.bind': f'businessunits({BU})',
        })
        if s not in (200, 201, 204):
            print('ERR buat role', role_name, s, str(p)[:400])
            continue
        s, p = dv.get(f"roles?$select=roleid,name&$filter=name eq '{role_name}'")
        role_id = p['value'][0]['roleid']
        print('BUAT role', role_name, role_id)

    # Tabel organization-owned hanya menerima depth Global (divalidasi server).
    def depth_for(table, role):
        if table in ORG or role == 'SPI Superuser':
            return 'Global'
        return 'Basic'

    depths = {}
    for t in full:
        ops = ['Create', 'Read', 'Write', 'Delete', 'Append', 'AppendTo']
        if t in OWNED:
            ops += ['Assign', 'Share']
        for op in ops:
            depths[priv_name(op, t)] = depth_for(t, role_name)
    for t in write:
        ops = ['Read', 'Write'] + (['Share'] if t in OWNED else [])
        for op in ops:
            depths[priv_name(op, t)] = depth_for(t, role_name)
    for t in ALL:
        depths.setdefault(priv_name('Read', t), 'Global')
    for t in readonly:
        depths.setdefault(priv_name('Read', t), 'Global')

    s, p = dv.get(
        f'roles({role_id})?$select=roleid&$expand=roleprivileges_association($select=name)'
    )
    have = {x['name'] for x in (p.get('roleprivileges_association') or [])} if s == 200 else set()
    wanted = sorted(set(depths) - have)
    missing = [n for n in wanted if n not in priv]
    if missing:
        print('ERR privilege tidak ditemukan', role_name, missing[:10])
        continue
    if not wanted:
        print('SKIP privileges sudah lengkap', role_name)
        continue

    privileges = [{
        'PrivilegeId': priv[name],
        'PrivilegeName': name,
        'BusinessUnitId': BU,
        'Depth': depths[name],
    } for name in wanted]
    s, p = dv.post(
        f'roles({role_id})/Microsoft.Dynamics.CRM.AddPrivilegesRole',
        {'Privileges': privileges},
    )
    print('ADD privileges', role_name, len(privileges), s, '' if s in (200, 201, 204) else str(p)[:400])

print('SELESAI')
