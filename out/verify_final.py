"""Verifikasi baca-saja akhir untuk SPI Audit Workspace.

Metadata Web API tidak mendukung $filter/startswith pada EntityDefinitions,
RelationshipDefinitions, dan GlobalOptionSetDefinitions (501/405). Karena itu
semua defendisi diambil lalu dihitung lokal. Token tetap dari keyring.
"""
from __future__ import annotations

from collections import Counter

from dv_client import Dataverse

dv = Dataverse(solution=None)


def fetch_all(path: str) -> list[dict]:
    rows: list[dict] = []
    url = path
    while url:
        status, payload = dv.get(url)
        if status != 200 or not isinstance(payload, dict):
            raise RuntimeError(f"Gagal ambil {url}: HTTP {status} {str(payload)[:300]}")
        rows += payload.get("value", [])
        url = payload.get("@odata.nextLink", "")
    return rows


entities = fetch_all("EntityDefinitions?$select=LogicalName")
spi_entities = [e for e in entities if e["LogicalName"].startswith("asdp_spi_")]
intersect = {"asdp_spi_langkah_pegawai", "asdp_spi_persetujuan_langkah"}
bisnis = [e for e in spi_entities if e["LogicalName"] not in intersect]
print("tabel bisnis asdp_spi_", len(bisnis), "+ tabel persilangan N:N", len(intersect),
      "= total", len(spi_entities), "/ semua tabel", len(entities))

globals_ = fetch_all("GlobalOptionSetDefinitions?$select=Name")
spi_globals = [o for o in globals_ if (o.get("Name") or "").startswith("asdp_spi_")]
print("global option set asdp_spi_", len(spi_globals), "/ total", len(globals_))

rels = fetch_all("RelationshipDefinitions?$select=SchemaName")
spi_rels = [r for r in rels if (r.get("SchemaName") or "").startswith("asdp_spi_")]
bisnis_rels = [r for r in spi_rels if r["SchemaName"].startswith("asdp_spi_rel_") or
               r["SchemaName"] in intersect]
one_to_many = sum(1 for r in bisnis_rels if r["@odata.type"].endswith("OneToManyRelationshipMetadata"))
many_to_many = sum(1 for r in bisnis_rels if r["@odata.type"].endswith("ManyToManyRelationshipMetadata"))
print("relasi bisnis 1:N", one_to_many, "+ N:N", many_to_many,
      "= total", len(bisnis_rels), "/ semua relasi asdp_spi_", len(spi_rels), "/ semua relasi", len(rels))

with_keys = fetch_all(
    "EntityDefinitions?$select=LogicalName&$expand=Keys($select=LogicalName,EntityKeyIndexStatus)"
)
keys = [
    (e["LogicalName"], k)
    for e in with_keys
    if e["LogicalName"].startswith("asdp_spi_")
    for k in (e.get("Keys") or [])
]
print("alternate key", len(keys), "status", dict(Counter(k["EntityKeyIndexStatus"] for _, k in keys)))

roles = fetch_all("roles?$select=name,roleid&$filter=startswith(name,'SPI%20')")
print("security role SPI", len(roles), [r["name"] for r in roles])

status, payload = dv.get("WhoAmI")
print("WhoAmI", status, payload.get("UserId") if isinstance(payload, dict) else payload)
