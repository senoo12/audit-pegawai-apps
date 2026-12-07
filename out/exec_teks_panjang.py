#!/usr/bin/env python3
"""Perlebar 6 kolom teks yang terpotong menjadi multiline (TextArea, 2000 char).

Sumber: dokumentasi resmi Microsoft
- create-update-column-definitions-using-web-api (PUT definisi lengkap atribut)
- data-type-format-conversions (FormatName TextArea untuk Text)
Idempotent: kolom yang sudah TextArea/2000 tidak diubah.
"""

from __future__ import annotations

from dv_client import Dataverse

# Kolom terindeks di Dataverse hanya boleh <= 1700 byte; MaxLength 800 aman.
TARGET_MAX = 800
COLUMNS = [
    ("asdp_spi_templat_langkah", "asdp_spi_sub_kegiatan_dari"),
    ("asdp_spi_templat_langkah", "asdp_spi_rincian_prosedur"),
    ("asdp_spi_templat_langkah", "asdp_spi_deliverable"),
    ("asdp_spi_langkah", "asdp_spi_kelompok_persetujuan"),
    ("asdp_spi_langkah", "asdp_spi_rincian_prosedur"),
    ("asdp_spi_langkah", "asdp_spi_deliverable"),
]


def attr_path(entity: str, column: str) -> str:
    return (
        f"EntityDefinitions(LogicalName='{entity}')/"
        f"Attributes(LogicalName='{column}')/"
        "Microsoft.Dynamics.CRM.StringAttributeMetadata"
    )


def main() -> int:
    dv = Dataverse(solution=None)
    changed = 0
    for entity, column in COLUMNS:
        path = attr_path(entity, column)
        status, body = dv.get(path)
        if status != 200:
            raise SystemExit(f"GET gagal {entity}.{column}: {body}")
        fmt = (body.get("FormatName") or {}).get("Value")
        if body.get("MaxLength") == TARGET_MAX and fmt == "TextArea":
            print(f"LEWATI {entity}.{column} (sudah TextArea/{TARGET_MAX})")
            continue
        clean = {
            k: v for k, v in body.items() if not k.startswith("@odata.")
        }
        clean["@odata.type"] = "Microsoft.Dynamics.CRM.StringAttributeMetadata"
        clean["Format"] = "TextArea"
        clean["FormatName"] = {"Value": "TextArea"}
        clean["MaxLength"] = TARGET_MAX
        status, resp = dv.request(
            "PUT",
            f"EntityDefinitions(LogicalName='{entity}')/"
            f"Attributes(LogicalName='{column}')",
            clean,
            headers={"MSCRM.MergeLabels": "true"},
        )
        if status not in (200, 204):
            raise SystemExit(f"PUT gagal {entity}.{column} ({status}): {resp}")
        changed += 1
        print(f"DIUBAH {entity}.{column} -> TextArea/{TARGET_MAX}")

    status, resp = dv.post("PublishAllXml", {})
    if status not in (200, 204):
        raise SystemExit(f"PublishAllXml gagal ({status}): {resp}")
    print(f"PublishAllXml HTTP {status}")

    for entity, column in COLUMNS:
        status, body = dv.get(attr_path(entity, column) + "?$select=MaxLength,FormatName")
        print(
            f"VERIFIKASI {entity}.{column}: "
            f"MaxLength={body.get('MaxLength')}, FormatName={body.get('FormatName')}"
        )
    print(f"TOTAL diubah={changed}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
