#!/usr/bin/env python3
"""Perubahan schema yang diizinkan: 2 kolom teks + option G2 40.

Hanya menyentuh metadata di environment yang sudah dikonfigurasi di
out/dv_client.py (dev-spi-asdp). Idempotent: cek dulu sebelum POST.

Sumber dokumentasi resmi:
- https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/create-update-column-definitions-using-web-api
- https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/create-update-optionsets
- https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/reference/insertoptionvalue
- https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/reference/publishallxml
"""
from __future__ import annotations

import sys

from dv_client import Dataverse

dv = Dataverse()

TABLES = (
    "asdp_spi_komentar",
    "asdp_spi_tindak_lanjut",
    "asdp_spi_persetujuan",
    "asdp_spi_persetujuan_log",
)
COLUMNS = (
    ("asdp_spi_pembuat_asli", "asdp_spi_Pembuat_Asli", "Pembuat asli", 200),
    ("asdp_spi_waktu_asli", "asdp_spi_Waktu_Asli", "Waktu asli", 100),
)
G2 = "asdp_spi_jenis_penugasan"
G2_VALUE = 40
G2_LABEL = "Data Analytics"


def label(text: str) -> dict:
    return {
        "@odata.type": "Microsoft.Dynamics.CRM.Label",
        "LocalizedLabels": [
            {
                "@odata.type": "Microsoft.Dynamics.CRM.LocalizedLabel",
                "Label": text,
                "LanguageCode": 1033,
                "IsManaged": False,
            }
        ],
        "UserLocalizedLabel": {
            "@odata.type": "Microsoft.Dynamics.CRM.LocalizedLabel",
            "Label": text,
            "LanguageCode": 1033,
            "IsManaged": False,
        },
    }


def fail(where: str, status: int, payload):
    print(f"GAGAL {where}: HTTP {status} {str(payload)[:500]}", file=sys.stderr)
    raise SystemExit(2)


def existing_attributes(table: str) -> set[str]:
    status, payload = dv.get(
        f"EntityDefinitions(LogicalName='{table}')"
        "?$select=LogicalName&$expand=Attributes($select=LogicalName)"
    )
    if status != 200:
        fail(f"baca metadata {table}", status, payload)
    return {a["LogicalName"] for a in payload.get("Attributes", [])}


def add_column(table: str, logical: str, schema: str, display: str, maxlen: int):
    body = {
        "@odata.type": "Microsoft.Dynamics.CRM.StringAttributeMetadata",
        "AttributeType": "String",
        "AttributeTypeName": {"Value": "StringType"},
        "LogicalName": logical,
        "SchemaName": schema,
        "DisplayName": label(display),
        "Description": label("Nilai asli dari data sumber prototype."),
        "RequiredLevel": {
            "Value": "None",
            "CanBeChanged": True,
            "ManagedPropertyLogicalName": "canmodifyrequirementlevelsettings",
        },
        "FormatName": {"Value": "Text"},
        "MaxLength": maxlen,
    }
    status, payload = dv.post(
        f"EntityDefinitions(LogicalName='{table}')/Attributes", body
    )
    if status not in (200, 201, 204):
        fail(f"tambah {logical} pada {table}", status, payload)
    print(f"DITAMBAH {table}.{logical} (HTTP {status})")


def g2_values() -> set[int]:
    status, payload = dv.get(f"GlobalOptionSetDefinitions(Name='{G2}')")
    if status != 200:
        fail(f"baca {G2}", status, payload)
    return {o.get("Value") for o in payload.get("Options", [])}


def add_g2_option():
    body = {
        "OptionSetName": G2,
        "Value": G2_VALUE,
        "Label": label(G2_LABEL),
        "SolutionUniqueName": dv.solution or "SPIAuditWorkspace",
    }
    status, payload = dv.post("InsertOptionValue", body)
    if status not in (200, 201, 204):
        fail(f"tambah opsi {G2_VALUE} pada {G2}", status, payload)
    print(f"DITAMBAH {G2} option {G2_VALUE} '{G2_LABEL}' (HTTP {status}) {payload or ''}")


def publish():
    status, payload = dv.post("PublishAllXml", {})
    if status not in (200, 201, 204):
        status, payload = dv.post("PublishAllXml", None)
    if status not in (200, 201, 204):
        fail("PublishAllXml", status, payload)
    print(f"PUBLISH PublishAllXml (HTTP {status})")


def verify():
    total = 0
    for table in TABLES:
        names = existing_attributes(table)
        missing = [c[0] for c in COLUMNS if c[0] not in names]
        if missing:
            fail(f"verifikasi {table}", 412, f"kolom kurang: {missing}")
        total += len(COLUMNS)
    values = g2_values()
    if G2_VALUE not in values:
        fail(f"verifikasi {G2}", 412, f"option {G2_VALUE} tidak ada")
    print(
        f"VERIFIKASI OK: {len(TABLES)} tabel x {len(COLUMNS)} kolom = {total} atribut; "
        f"{G2} option {sorted(values)}"
    )


def main():
    for table in TABLES:
        names = existing_attributes(table)
        for logical, schema, display, maxlen in COLUMNS:
            if logical in names:
                print(f"LEWATI {table}.{logical} (sudah ada)")
            else:
                add_column(table, logical, schema, display, maxlen)
    if G2_VALUE in g2_values():
        print(f"LEWATI {G2} option {G2_VALUE} (sudah ada)")
    else:
        add_g2_option()
    publish()
    verify()


if __name__ == "__main__":
    main()
