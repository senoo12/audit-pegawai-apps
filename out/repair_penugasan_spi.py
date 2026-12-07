#!/usr/bin/env python3
"""Perbaikan data seeder: pindahkan anak dari 2 Penugasan bogus ke Penugasan asli.

Baris bogus dibuat oleh bug execute() lama (update dengan ref placeholder dibuat
lewat POST). Skrip ini hanya menyentuh baris yang dibuat seeder pada giliran ini.
"""

from __future__ import annotations

from dv_client import Dataverse

BOGUS_TO_REAL = {
    "f4755be7-08ea-f111-84ec-6045bd558969": "f2755be7-08ea-f111-84ec-6045bd558969",
    "f5755be7-08ea-f111-84ec-6045bd558969": "f3755be7-08ea-f111-84ec-6045bd558969",
}
CHILDREN = [
    ("asdp_spi_tim_penugasans", "asdp_spi_tim_penugasanid"),
    ("asdp_spi_langkahs", "asdp_spi_langkahid"),
    ("asdp_spi_temuans", "asdp_spi_temuanid"),
    ("asdp_spi_persetujuans", "asdp_spi_persetujuanid"),
]


def main() -> int:
    dv = Dataverse(solution=None)
    moved = 0
    for table, idcol in CHILDREN:
        filt = " or ".join(
            f"_asdp_spi_penugasan_value eq {b}" for b in BOGUS_TO_REAL
        )
        status, payload = dv.get(
            f"{table}?$select={idcol},_asdp_spi_penugasan_value&$filter={filt}&$top=500"
        )
        if status != 200:
            raise SystemExit(f"GET gagal pada {table}: {payload}")
        for row in payload.get("value", []):
            bogus = row["_asdp_spi_penugasan_value"]
            real = BOGUS_TO_REAL[bogus]
            body = {
                "asdp_spi_penugasan@odata.bind": f"/asdp_spi_penugasans({real})"
            }
            status, resp = dv.patch(f"{table}({row[idcol]})", body)
            if status not in (200, 204):
                raise SystemExit(f"PATCH gagal pada {table}: {resp}")
            moved += 1
        print(f"{table}: dipindah {len(payload.get('value', []))} baris")

    for bogus in BOGUS_TO_REAL:
        status, payload = dv.delete(f"asdp_spi_penugasans({bogus})")
        if status not in (200, 204):
            raise SystemExit(f"DELETE gagal pada {bogus}: {payload}")
        print(f"Penugasan bogus dihapus: {bogus}")

    print(f"TOTAL dipindah={moved}, dihapus={len(BOGUS_TO_REAL)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
