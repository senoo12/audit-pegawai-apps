"""Isi email login + Peran aplikasi untuk Pegawai SPI pemilik sesi CLI.

Email/UPN diambil dari akun aktif Power Apps CLI, bukan dari seed, dan tidak
ditulis ke berkas/kode. Peran memakai Superuser sesuai peran Admin di aplikasi.
"""
from __future__ import annotations

import json
import subprocess
import sys
import urllib.parse

from dv_client import Dataverse

status = subprocess.run(
    ["./node_modules/.bin/pa", "auth", "status", "--json"],
    capture_output=True,
    text=True,
    check=True,
)
session = json.loads(status.stdout)
email = session["activeAccount"]["username"]
if not email:
    sys.exit("Akun CLI aktif tidak memiliki UPN")

dv = Dataverse()
escaped = email.replace("'", "''")
quoted = urllib.parse.quote(f"'{escaped}'")

_, peran = dv.get(
    "asdp_spi_perans?$select=asdp_spi_peranid&$filter="
    + urllib.parse.quote("asdp_spi_nama_peran eq 'Superuser'")
)
rows = peran.get("value") or []
if not rows:
    sys.exit("Peran Superuser tidak ditemukan")
peran_id = rows[0]["asdp_spi_peranid"]

_, existing = dv.get(
    "asdp_spi_pegawais?$select=asdp_spi_pegawaiid,asdp_spi_nama_pegawai"
    + f"&$filter=asdp_spi_email_login eq {quoted}"
)
ada = (existing.get("value") or [])

if ada:
    pegawai_id = ada[0]["asdp_spi_pegawaiid"]
    s, p = dv.patch(
        f"asdp_spi_pegawais({pegawai_id})",
        {
            "asdp_spi_aktif": True,
            "asdp_spi_Peran_Aplikasi@odata.bind": f"/asdp_spi_perans({peran_id})",
        },
        headers={"If-Match": "*"},
    )
else:
    s, p = dv.post(
        "asdp_spi_pegawais",
        {
            "asdp_spi_nama_pegawai": "Senoaji Pamungkas",
            "asdp_spi_aktif": True,
            "asdp_spi_email_login": email,
            "asdp_spi_Peran_Aplikasi@odata.bind": f"/asdp_spi_perans({peran_id})",
        },
        headers={"Prefer": "return=representation"},
    )
    pegawai_id = (p or {}).get("asdp_spi_pegawaiid", "") if s in (200, 201, 204) else ""

print(f"status HTTP: {s}; pegawaiId: {pegawai_id or '(dari respons 204)'}; peranId: {peran_id}")
if s not in (200, 201, 204):
    print(json.dumps(p, ensure_ascii=False)[:1000])
    sys.exit(1)
