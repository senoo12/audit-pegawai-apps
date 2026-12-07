"""Seed data awal yang benar-benar ditentukan spesifikasi.

Tidak mengarang nama fase/langkah/alur: isi tersebut perlu disediakan pemilik.
"""
from __future__ import annotations

from dv_client import Dataverse

dv = Dataverse()

PERAN = [
 ('Superuser', True),
 ('Ketua Tim Audit', False),
 ('Tim Audit', False),
 ('Inspektur Operasional Audit', False),
 ('Tim QA', False),
]
_PERAN_TIM = [
 ('Ketua Tim Audit', False),
 ('Tim Audit', False),
 ('Inspektur Operasional Audit', False),
 ('Tim QA', True),
]
HALAMAN = [
 (10, 'Beranda'), (20, 'Renstra Tahunan'), (30, 'Audit Universe'), (40, 'Penugasan'),
 (50, 'Temuan dan Tindak Lanjut'), (60, 'Berkas Audit'), (70, 'Persetujuan'),
 (80, 'Alur Persetujuan'), (90, 'Pengaturan Prosedur'), (100, 'Generate Draf AI'),
]


def find(set_name, field, value):
    s, p = dv.get(f"{set_name}?$select={field}&$filter={field} eq '{value}'")
    if s != 200:
        raise RuntimeError(f'Gagal cari {set_name}: {s} {p}')
    return p['value'][0] if p['value'] else None


def create(set_name, body, key_field, key_value):
    if find(set_name, key_field, key_value):
        print('SKIP', set_name, key_value)
        return None
    s, p = dv.post(set_name, body)
    print('POST', set_name, key_value, s, '' if s in (200, 201, 204) else str(p)[:300])
    return p if s in (200, 201, 204) else None


peran_ids = {}
for name, builtin in PERAN:
    create('asdp_spi_perans', {
        'asdp_spi_nama_peran': name,
        'asdp_spi_bawaan_sistem': builtin,
        'asdp_spi_keterangan': 'Bawaan sistem SPI Audit Workspace',
    }, 'asdp_spi_nama_peran', name)
    row = find('asdp_spi_perans', 'asdp_spi_nama_peran', name)
    if row:
        peran_ids[name] = next(v for k, v in row.items() if k.endswith('peranid') and k.startswith('asdp_spi_'))

for name, qa in _PERAN_TIM:
    create('asdp_spi_peran_tims', {
        'asdp_spi_nama_peran_tim': name,
        'asdp_spi_penanda_qa': qa,
    }, 'asdp_spi_nama_peran_tim', name)

superid = peran_ids.get('Superuser')
if superid:
    for value, label in HALAMAN:
        rule = f'Superuser | {label}'
        create('asdp_spi_akses_perans', {
            'asdp_spi_nama_aturan': rule,
            'asdp_spi_peran@odata.bind': f'/asdp_spi_perans({superid})',
            'asdp_spi_halaman': value,
            'asdp_spi_level': 2,
        }, 'asdp_spi_nama_aturan', rule)
else:
    print('LEWATI akses peran: Superuser tidak ditemukan')

print('SELESAI')
