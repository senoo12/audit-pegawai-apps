#!/usr/bin/env python3
"""Seeder SPI Audit Workspace — dry-run (baca-saja) dan write dengan izin eksplisit.

Token dibaca dari keyring oleh out/dv_client.py dan dipakai di memori saja.
Mode write hanya jalan dengan --confirm WRITE-DEV-SPI-ASDP.

Dokumentasi resmi yang dipakai:
- Upsert PATCH: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/update-delete-table-rows
- Create + return=representation: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/create-table-row
- Associate N:N lewat $ref: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/associate-disassociate-table-rows
- Filter OData: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/query/filter-rows
- Alternate key: https://learn.microsoft.com/en-us/power-apps/maker/data-platform/define-alternate-keys-reference-records
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.parse
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

from dv_client import Dataverse

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "seeds" / "seed-export.json"
REPORT = Path(__file__).resolve().parent / "seeder_spi_ringkasan.md"

# table_key -> (entity set, primary id column)
TABLES = {
    "pegawai": ("asdp_spi_pegawais", "asdp_spi_pegawaiid"),
    "peran": ("asdp_spi_perans", "asdp_spi_peranid"),
    "akses_peran": ("asdp_spi_akses_perans", "asdp_spi_akses_peranid"),
    "peran_tim": ("asdp_spi_peran_tims", "asdp_spi_peran_timid"),
    "templat_fase": ("asdp_spi_templat_fases", "asdp_spi_templat_faseid"),
    "templat_langkah": ("asdp_spi_templat_langkahs", "asdp_spi_templat_langkahid"),
    "alur_tahap": ("asdp_spi_alur_tahaps", "asdp_spi_alur_tahapid"),
    "universe_versi": ("asdp_spi_universe_versis", "asdp_spi_universe_versiid"),
    "audit_universe": ("asdp_spi_audit_universes", "asdp_spi_audit_universeid"),
    "renstra": ("asdp_spi_renstras", "asdp_spi_renstraid"),
    "renstra_item": ("asdp_spi_renstra_items", "asdp_spi_renstra_itemid"),
    "penugasan": ("asdp_spi_penugasans", "asdp_spi_penugasanid"),
    "tim_penugasan": ("asdp_spi_tim_penugasans", "asdp_spi_tim_penugasanid"),
    "langkah": ("asdp_spi_langkahs", "asdp_spi_langkahid"),
    "komentar": ("asdp_spi_komentars", "asdp_spi_komentarid"),
    "temuan": ("asdp_spi_temuans", "asdp_spi_temuanid"),
    "tindak_lanjut": ("asdp_spi_tindak_lanjuts", "asdp_spi_tindak_lanjutid"),
    "persetujuan": ("asdp_spi_persetujuans", "asdp_spi_persetujuanid"),
    "persetujuan_tahap": ("asdp_spi_persetujuan_tahaps", "asdp_spi_persetujuan_tahapid"),
    "persetujuan_log": ("asdp_spi_persetujuan_logs", "asdp_spi_persetujuan_logid"),
    "berkas": ("asdp_spi_berkases", "asdp_spi_berkasid"),
    "log_ai": ("asdp_spi_log_ais", "asdp_spi_log_aiid"),
}

EXPECTED = {
    "pegawai": 10,
    "peran": 4,
    "akses_peran": 30,
    "peran_tim": 4,
    "templat_fase": 10,
    "templat_langkah": 27,
    "alur_tahap": 6,
    "universe_versi": 1,
    "audit_universe": 8,
    "renstra": 2,
    "renstra_item": 9,
    "penugasan": 2,
    "tim_penugasan": 12,
    "langkah": 23,
    "komentar": 7,
    "temuan": 4,
    "tindak_lanjut": 3,
    "persetujuan": 5,
    "persetujuan_tahap": 6,
    "persetujuan_log": 8,
    "berkas": 0,
    "log_ai": 0,
}

G1 = {"Draf": 10, "Proses pengajuan": 20, "Disetujui": 30, "Ditolak": 40}
G2 = {"Assurance": 10, "Advisory": 20, "Investigatif": 30, "Data Analytics": 40}
G3 = {
    "beranda": 10,
    "renstra": 20,
    "universe": 30,
    "penugasan": 40,
    "temuan": 50,
    "berkas": 60,
    "persetujuan": 70,
    "alur": 80,
    "prosedur": 90,
    "ai": 100,
}
G3_LABEL = {
    10: "Beranda",
    20: "Renstra Tahunan",
    30: "Audit Universe",
    40: "Penugasan",
    50: "Temuan dan Tindak Lanjut",
    60: "Berkas Audit",
    70: "Persetujuan",
    80: "Alur Persetujuan",
    90: "Pengaturan Prosedur",
    100: "Generate Draf AI",
}
G4 = {"": 0, "lihat": 1, "edit": 2}
G5 = {
    "Audit Universe": 10,
    "Renstra Tahunan": 20,
    "Penugasan": 30,
    "Output langkah": 40,
    "Tindak lanjut temuan": 50,
}
G6 = {"": 0, "Menunggu": 10, "Disetujui": 20, "Ditolak": 30}
G7 = {"Menunggu": 10, "Disetujui": 20, "Ditolak": 30}
G8 = {"Diajukan": 10, "Disetujui": 20, "Ditolak": 30}
G9 = {"Tinggi": 10, "Sedang": 20, "Rendah": 30}
L1 = {"TW I": 10, "TW II": 20, "TW III": 30, "TW IV": 40}
L2 = {
    "Operasional": 10,
    "Keuangan": 20,
    "Teknologi": 30,
    "Strategis": 40,
    "Kepatuhan": 50,
    "SDM": 60,
}
L4 = {
    "Open": 10,
    "Dalam proses": 20,
    "Menunggu verifikasi": 30,
    "Closed": 40,
}
SENTINEL = "-"
UNIVERSE_NAME = "Audit Universe 2026"

# Peran aplikasi (hak akses + penyetuju) dicocokkan/dibuat berdasarkan nama sumber.
# Peran tim penugasan adalah konsep terpisah, disimpan di asdp_spi_peran_tims.
WRITE_CONFIRM = "WRITE-DEV-SPI-ASDP"

GUID_RE = re.compile(
    r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"
)


class SeederError(RuntimeError):
    pass


def lit(value) -> str:
    """OData literal, sudah di-URL-encode untuk nilai string."""
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, int):
        return str(value)
    text = str(value).replace("'", "''")
    return urllib.parse.quote("'" + text + "'", safe="'")


def eq(field: str, value) -> str:
    return f"{field} eq {lit(value)}"


def ref_eq(field: str, ref: str) -> str:
    """Filter lookup; placeholder ditandai dengan awalan NEW: supaya lookup() skip GET."""
    if placeholder(ref):
        return f"NEW:{field}"
    return f"{field} eq {ref}"


def placeholder(ref: str) -> bool:
    return isinstance(ref, str) and ref.startswith("NEW:")


def date_only(value) -> str | None:
    if not value:
        return None
    datetime.strptime(value, "%Y-%m-%d")
    return value


def date_time(value) -> str | None:
    day = date_only(value)
    return day + "T00:00:00Z" if day else None


def year_date(value) -> str | None:
    if value in (None, ""):
        return None
    text = str(value).strip()
    if not re.fullmatch(r"\d{4}", text):
        raise SeederError(f"Nilai last bukan tahun 4 digit: {text!r}")
    # Konvensi yang disetujui: contoh 2026 -> 2026-12-23.
    return f"{text}-12-23"


def normalize_person(value: str) -> str | None:
    if not value:
        return None
    text = value.strip()
    if text.endswith(" SPI"):
        text = text[:-4]
    if "@" in text:
        text = text.split("@", 1)[0]
        if text.startswith("k-"):
            text = text[2:]
    return text


@dataclass
class Row:
    table: str
    key: str
    ref: str
    operation: str  # create | upsert | update | associate
    fields: dict = field(default_factory=dict)
    associations: list[tuple[str, str, str]] = field(default_factory=list)
    counts_as_record: bool = True


class Planner:
    def __init__(self, dv: Dataverse, src: dict):
        self.dv = dv
        self.src = src
        self.rows: list[Row] = []
        self.maps: dict[tuple, str] = {}
        self.issues: list[str] = []
        self.notes: list[str] = []
        self.unmatched_people: list[str] = []
        self.existing_counts: dict[str, int] = {}
        self.existing_assoc = 0
        self.new_assoc = 0
        self.resolved: dict[str, str] = {}
        self._lookups: dict[tuple, str | None] = {}

    # ---------- helpers ----------

    def _plural(self, table: str) -> str:
        return TABLES[table][0]

    def _idcol(self, table: str) -> str:
        return TABLES[table][1]

    def _new_ref(self, table: str, key: str) -> str:
        return f"NEW:{table}:{key}"

    def lookup(self, key: tuple, *, table: str, filters: list[str], new_key: str):
        """Cari baris existing memakai GET; kembalikan GUID atau placeholder."""
        if key in self._lookups:
            return self._lookups[key]
        if any(placeholder(f) for f in filters):
            ref = self._new_ref(table, new_key)
        else:
            select = self._idcol(table)
            path = (
                f"{self._plural(table)}?$select={select}"
                f"&$filter={' and '.join(filters)}&$top=2"
            )
            status, payload = self.dv.get(path)
            if status != 200:
                raise SeederError(f"GET gagal ({status}) pada {table}: {payload}")
            found = payload.get("value", []) if isinstance(payload, dict) else []
            if len(found) > 1:
                raise SeederError(
                    f"Ambigu: {len(found)} baris {table} cocok dengan {filters}"
                )
            ref = found[0][select] if found else self._new_ref(table, new_key)
        self._lookups[key] = ref
        return ref

    def add(
        self,
        table: str,
        key: str,
        ref: str,
        fields: dict,
        *,
        operation="upsert",
        counts_as_record=True,
    ):
        self.rows.append(Row(table, key, ref, operation, dict(fields), [], counts_as_record))

    def assoc(self, table: str, key: str, ref: str, nav: str, target_table: str, target_ref: str):
        row = Row(table, key, ref, "associate", [], [], False)
        row.associations.append((nav, target_table, target_ref))
        self.rows.append(row)

    def choice(self, mapping: dict, value, where: str, *, pending_ok=False) -> int:
        if value in mapping:
            return mapping[value]
        if pending_ok and value == "Data Analytics" and mapping is G2:
            return 40
        raise SeederError(f"Choice tidak dikenal di {where}: {value!r}")

    # ---------- validasi awal ----------

    def validate_counts(self):
        src = self.src
        actual = {
            "pegawai": len(src["cfg"]["pegawai"]),
            "peran": len(src["cfg"]["roles"]),
            "akses_peran": sum(len(v) for v in src["cfg"]["akses"].values()),
            "peran_tim": len(src["cfg"]["peranTim"]),
            "templat_fase": sum(len(v) for v in src["cfg"]["tpl"].values()),
            "templat_langkah": sum(
                len(phase[1]) for v in src["cfg"]["tpl"].values() for phase in v
            ),
            "alur_tahap": sum(len(v) for v in src["flows"].values()),
            "universe_versi": 1,
            "audit_universe": len(src["universe"]),
            "renstra": len(src["renstra"]),
            "renstra_item": sum(len(r["items"]) for r in src["renstra"]),
            "penugasan": len(src["penugasan"]),
            "tim_penugasan": sum(len(p["tim"]) for p in src["penugasan"]),
            "langkah": sum(
                1
                for p in src["penugasan"]
                for s in p["steps"]
                if not s.get("isPhase")
            ),
            "komentar": sum(
                len(s.get("kom", []))
                for p in src["penugasan"]
                for s in p["steps"]
            ),
            "temuan": len(src["temuan"]),
            "tindak_lanjut": sum(len(t["tl"]) for t in src["temuan"]),
            "persetujuan": len(src["approvals"]),
            "persetujuan_tahap": sum(len(a["steps"]) for a in src["approvals"]),
            "persetujuan_log": sum(len(a["log"]) for a in src["approvals"]),
            "berkas": 0,
            "log_ai": len(src["genlog"]),
        }
        for table, expected in EXPECTED.items():
            if actual[table] != expected:
                raise SeederError(
                    f"Jumlah {table} = {actual[table]}, diharapkan {expected}; seeder dihentikan"
                )
        self.source_counts = actual

    def read_existing_counts(self):
        for table in EXPECTED:
            status, payload = self.dv.get(
                f"{self._plural(table)}?$count=true&$top=1&$select={self._idcol(table)}"
            )
            if status != 200:
                raise SeederError(f"Gagal menghitung {table}: {payload}")
            self.existing_counts[table] = (
                payload.get("@odata.count") if isinstance(payload, dict) else None
            )

    def check_pending_schema(self):
        for table in ("komentar", "tindak_lanjut", "persetujuan", "persetujuan_log"):
            status, payload = self.dv.get(
                f"EntityDefinitions(LogicalName='{self._logical(table)}')"
                f"?$select=LogicalName&$expand=Attributes($select=LogicalName)"
            )
            if status != 200:
                raise SeederError(f"Gagal membaca metadata {table}: {payload}")
            names = {a["LogicalName"] for a in payload.get("Attributes", [])}
            missing = [
                c for c in ("asdp_spi_pembuat_asli", "asdp_spi_waktu_asli") if c not in names
            ]
            if missing:
                self.issues.append(
                    f"Schema tertunda: {table} belum punya {', '.join(missing)}"
                )
        status, payload = self.dv.get(
            "GlobalOptionSetDefinitions(Name='asdp_spi_jenis_penugasan')"
        )
        if status != 200:
            raise SeederError(f"Gagal membaca G2: {payload}")
        values = {o.get("Value") for o in payload.get("Options", [])}
        if 40 not in values:
            self.issues.append("Schema tertunda: G2 belum punya option 40 Data Analytics")

    def _logical(self, table: str) -> str:
        # Entity set always ends with 's' in this project's logical names.
        plural = self._plural(table)
        return plural[:-1] if plural.endswith("s") else plural

    def currency_id(self) -> str:
        key = ("currency", "IDR")
        if key in self.maps:
            return self.maps[key]
        status, payload = self.dv.get(
            "transactioncurrencies?$select=transactioncurrencyid,isocurrencycode"
            "&$filter=isocurrencycode eq 'IDR'&$top=2"
        )
        if status != 200 or not payload.get("value"):
            raise SeederError("Mata uang IDR tidak ditemukan")
        self.maps[key] = payload["value"][0]["transactioncurrencyid"]
        return self.maps[key]

    def _all_names(self, table: str, column: str) -> list[str]:
        status, payload = self.dv.get(
            f"{self._plural(table)}?$select={column}&$top=100"
        )
        if status != 200:
            raise SeederError(f"Gagal membaca nama {table}: {payload}")
        return [r[column] for r in payload.get("value", [])]

    # ---------- builder ----------

    def build(self):
        self.validate_counts()
        self.read_existing_counts()
        self.check_pending_schema()
        self.currency = self.currency_id()
        self._build_pegawai()
        self._build_peran()
        self._build_peran_tim()
        self._build_akses()
        self._build_templat()
        self._build_alur()
        self._build_universe()
        self._build_renstra()
        self._build_penugasan()
        self._build_tim()
        self._build_langkah()
        self._build_komentar()
        self._build_temuan()
        self._build_persetujuan()
        self._check_associations()
        self._check_existing_peran()
        self._check_counts()

    def _build_pegawai(self):
        for name in self.src["cfg"]["pegawai"]:
            ref = self.lookup(
                ("pegawai", name),
                table="pegawai",
                filters=[eq("asdp_spi_nama_pegawai", name)],
                new_key=name,
            )
            self.add(
                "pegawai",
                name,
                ref,
                {"asdp_spi_nama_pegawai": name, "asdp_spi_aktif": True},
            )
            self.maps[("pegawai", name)] = ref

    def _build_peran(self):
        # Peran aplikasi = cfg.roles. Tidak dipetakan ke Peran Tim Penugasan.
        self.notes.append(
            "Peran aplikasi dicocokkan/dibuat berdasarkan nama sumber; "
            "Peran Tim Penugasan tetap berada di tabel asdp_spi_peran_tims."
        )
        for name in self.src["cfg"]["roles"]:
            ref = self.lookup(
                ("peran", name),
                table="peran",
                filters=[eq("asdp_spi_nama_peran", name)],
                new_key=name,
            )
            self.add(
                "peran",
                name,
                ref,
                {
                    "asdp_spi_nama_peran": name,
                    "asdp_spi_bawaan_sistem": name == "Superuser",
                },
            )
            self.maps[("peran", name)] = ref

    def _build_peran_tim(self):
        for name in self.src["cfg"]["peranTim"]:
            ref = self.lookup(
                ("peran_tim", name),
                table="peran_tim",
                filters=[eq("asdp_spi_nama_peran_tim", name)],
                new_key=name,
            )
            self.add(
                "peran_tim",
                name,
                ref,
                {
                    "asdp_spi_nama_peran_tim": name,
                    "asdp_spi_penanda_qa": "qa" in name.lower(),
                },
            )
            self.maps[("peran_tim", name)] = ref

    def _build_akses(self):
        for role, pages in self.src["cfg"]["akses"].items():
            role_ref = self.maps.get(("peran", role))
            if role_ref is None:
                raise SeederError(f"Peran akses tidak ada di cfg.roles: {role!r}")
            for page, level in pages.items():
                if page not in G3:
                    raise SeederError(f"Halaman akses tidak dikenal: {page!r}")
                number = self.choice(G4, level, f"akses.{role}.{page}")
                key = f"{role}|{page}"
                ref = self.lookup(
                    ("akses", key),
                    table="akses_peran",
                    filters=[
                        ref_eq("_asdp_spi_peran_value", role_ref),
                        eq("asdp_spi_halaman", G3[page]),
                    ],
                    new_key=key,
                )
                self.add(
                    "akses_peran",
                    key,
                    ref,
                    {
                        "asdp_spi_nama_aturan": f"{role} | {G3_LABEL[G3[page]]}",
                        "asdp_spi_peran@odata.bind": binding("peran", role_ref),
                        "asdp_spi_halaman": G3[page],
                        "asdp_spi_level": number,
                    },
                )

    def _build_templat(self):
        for jenis, phases in self.src["cfg"]["tpl"].items():
            jenis_value = self.choice(G2, jenis, "cfg.tpl.jenis")
            final_code = self.src["cfg"]["final"].get(jenis)
            for idx, (phase_name, rows) in enumerate(phases, start=1):
                fkey = f"{jenis}|{idx}"
                fref = self.lookup(
                    ("tpl_fase", jenis, idx),
                    table="templat_fase",
                    filters=[
                        eq("asdp_spi_jenis_penugasan", jenis_value),
                        eq("asdp_spi_urutan_fase", idx),
                    ],
                    new_key=fkey,
                )
                self.add(
                    "templat_fase",
                    fkey,
                    fref,
                    {
                        "asdp_spi_nama_fase": phase_name,
                        "asdp_spi_jenis_penugasan": jenis_value,
                        "asdp_spi_urutan_fase": idx,
                        "asdp_spi_aktif": True,
                    },
                )
                self.maps[("tpl_fase", jenis, idx)] = fref
                for lidx, row in enumerate(rows, start=1):
                    if len(row) not in (3, 4, 5, 6):
                        raise SeederError(f"Baris templat tidak dikenal: {row!r}")
                    code, detail, deliverable = row[:3]
                    sub = row[3] if len(row) >= 4 else ""
                    group = row[4] if len(row) >= 5 else ""
                    no_ap = row[5] if len(row) == 6 else 0
                    if no_ap not in (0, 1, ""):
                        raise SeederError(f"Nilai tanpa-persetujuan tidak dikenal: {no_ap!r}")
                    lkey = f"{fkey}|{lidx}"
                    lref = self.lookup(
                        ("tpl_langkah", jenis, idx, lidx),
                        table="templat_langkah",
                        filters=[
                            ref_eq("_asdp_spi_templat_fase_value", fref),
                            eq("asdp_spi_urutan_langkah", lidx),
                        ],
                        new_key=lkey,
                    )
                    self.add(
                        "templat_langkah",
                        lkey,
                        lref,
                        {
                            "asdp_spi_templat_fase@odata.bind": binding("templat_fase", fref),
                            "asdp_spi_kode": code,
                            "asdp_spi_rincian_prosedur": detail,
                            "asdp_spi_deliverable": deliverable,
                            "asdp_spi_sub_kegiatan_dari": sub,
                            "asdp_spi_kelompok_persetujuan": group or SENTINEL,
                            "asdp_spi_perlu_persetujuan": not bool(no_ap),
                            "asdp_spi_langkah_laporan_akhir": code == final_code,
                            "asdp_spi_urutan_langkah": lidx,
                        },
                    )

    def _build_alur(self):
        self.notes.append(
            "Alur umum: kunci blok='-', jenis penugasan=null (choice G2 tidak bisa berisi teks). "
            "Bagian kunci null tidak di-enforcement unik; idempotensi memakai query."
        )
        for kind, roles in self.src["flows"].items():
            doc_value = self.choice(G5, kind, f"flows.{kind}")
            for idx, role in enumerate(roles, start=1):
                role_ref = self.maps.get(("peran", role))
                if role_ref is None:
                    raise SeederError(f"Peran alur tidak ada di cfg.roles: {role!r}")
                key = f"{kind}|{SENTINEL}|{idx}"
                aturan = f"{kind} | semua jenis | {SENTINEL} | {idx}"
                ref = self.lookup(
                    ("alur", kind, idx),
                    table="alur_tahap",
                    filters=[eq("asdp_spi_nama_aturan", aturan)],
                    new_key=key,
                )
                self.add(
                    "alur_tahap",
                    key,
                    ref,
                    {
                        "asdp_spi_nama_aturan": aturan,
                        "asdp_spi_jenis_dokumen": doc_value,
                        "asdp_spi_jenis_penugasan": None,
                        "asdp_spi_kunci_blok": SENTINEL,
                        "asdp_spi_urutan_tahap": idx,
                        "asdp_spi_peran_penyetuju@odata.bind": binding("peran", role_ref),
                    },
                )

    def _build_universe(self):
        status = self.choice(G1, self.src["univ"]["status"], "univ.status")
        ref = self.lookup(
            ("universe_versi",),
            table="universe_versi",
            filters=[eq("asdp_spi_nama_versi", UNIVERSE_NAME)],
            new_key=UNIVERSE_NAME,
        )
        self.add(
            "universe_versi",
            UNIVERSE_NAME,
            ref,
            {"asdp_spi_nama_versi": UNIVERSE_NAME, "asdp_spi_status": status},
        )
        self.maps[("universe_versi",)] = ref
        for obj in self.src["universe"]:
            if obj["I"] < 1 or obj["I"] > 5 or obj["L"] < 1 or obj["L"] > 5:
                raise SeederError(f"Skor I/L di luar 1..5: {obj['id']!r}")
            key = obj["id"]
            oref = self.lookup(
                ("universe", key),
                table="audit_universe",
                filters=[
                    ref_eq("_asdp_spi_universe_versi_value", ref),
                    eq("asdp_spi_nama_objek", obj["nama"]),
                ],
                new_key=key,
            )
            self.add(
                "audit_universe",
                key,
                oref,
                {
                    "asdp_spi_nama_objek": obj["nama"],
                    "asdp_spi_unit_fungsi": obj["unit"],
                    "asdp_spi_kategori": self.choice(L2, obj["kat"], f"universe.{key}.kat"),
                    "asdp_spi_kemungkinan": int(obj["L"]),
                    "asdp_spi_dampak": int(obj["I"]),
                    "asdp_spi_audit_terakhir": year_date(obj["last"]),
                    "asdp_spi_universe_versi@odata.bind": binding("universe_versi", ref),
                },
            )
            self.maps[("universe", key)] = oref

    def _build_renstra(self):
        for ren in self.src["renstra"]:
            year = int(ren["tahun"])
            name = f"Renstra Tahunan {year}"
            ref = self.lookup(
                ("renstra", year),
                table="renstra",
                filters=[eq("asdp_spi_tahun", year)],
                new_key=str(year),
            )
            self.add(
                "renstra",
                str(year),
                ref,
                {
                    "asdp_spi_nama_renstra": name,
                    "asdp_spi_tahun": year,
                    "asdp_spi_status": self.choice(G1, ren["status"], f"renstra.{year}.status"),
                },
            )
            self.maps[("renstra", year)] = ref
            for item in ren["items"]:
                ikey = item["id"]
                raw_uid = item.get("uid")
                uref = self.maps.get(("universe", raw_uid)) if raw_uid else None
                if raw_uid and uref is None:
                    raise SeederError(f"Item Renstra {ikey} punya uid tanpa objek AU")
                filters = [
                    ref_eq("_asdp_spi_renstra_value", ref),
                    eq("asdp_spi_judul", item["judul"]),
                ]
                if uref:
                    filters.append(ref_eq("_asdp_spi_audit_universe_value", uref))
                else:
                    self.notes.append(
                        "Satu Item Renstra tidak punya uid; lookup Objek AU dibiarkan null "
                        "(kunci alternate sebagian null tidak di-enforcement unik)."
                    )
                iref = self.lookup(
                    ("renstra_item", ikey),
                    table="renstra_item",
                    filters=filters,
                    new_key=ikey,
                )
                item_fields = {
                    "asdp_spi_renstra@odata.bind": binding("renstra", ref),
                    "asdp_spi_judul": item["judul"],
                    "asdp_spi_jenis_penugasan": self.choice(
                        G2, item["jenis"], f"renstra_item.{ikey}.jenis", pending_ok=True
                    ),
                    "asdp_spi_triwulan": self.choice(L1, item["tw"], f"renstra_item.{ikey}.tw"),
                    "asdp_spi_perkiraan_hari_kerja": int(item["hari"]),
                }
                if uref:
                    item_fields["asdp_spi_audit_universe@odata.bind"] = binding(
                        "audit_universe", uref
                    )
                self.add("renstra_item", ikey, iref, item_fields)
                self.maps[("renstra_item", ikey)] = (iref, item.get("pid"))

    def _build_penugasan(self):
        for p in self.src["penugasan"]:
            key = p["id"]
            ref = self.lookup(
                ("penugasan", key),
                table="penugasan",
                filters=[eq("asdp_spi_nama_penugasan", p["nama"])],
                new_key=key,
            )
            biaya = p.get("biaya")
            fields = {
                "asdp_spi_nama_penugasan": p["nama"],
                "asdp_spi_jenis": self.choice(G2, p["jenis"], f"penugasan.{key}.jenis"),
                "asdp_spi_auditee": p["auditee"],
                "asdp_spi_pic_auditee": p["pic"],
                "asdp_spi_mulai": date_only(p["mulai"]),
                "asdp_spi_rencana_selesai": date_only(p["selesai"]),
                "asdp_spi_status_persetujuan": self.choice(
                    G1, p["pst"], f"penugasan.{key}.pst"
                ),
                "transactioncurrencyid@odata.bind": f"/transactioncurrencies({self.currency})",
            }
            if biaya is not None:
                fields["asdp_spi_realisasi_biaya"] = float(biaya)
            # Item Renstra sudah dibangun lebih awal; ikut di upsert Penugasan
            # agar tidak ada baris Penugasan tambahan (bug placeholder update).
            item_ref = next(
                (
                    value[0]
                    for item_key, value in self.maps.items()
                    if isinstance(item_key, tuple)
                    and item_key
                    and item_key[0] == "renstra_item"
                    and value[1] == key
                ),
                None,
            )
            if item_ref:
                fields["asdp_spi_item_renstra@odata.bind"] = binding(
                    "renstra_item", item_ref
                )
            self.add("penugasan", key, ref, fields, operation="upsert")
            self.maps[("penugasan", key)] = ref

    def _build_tim(self):
        for p in self.src["penugasan"]:
            pref = self.maps[("penugasan", p["id"])]
            for member in p["tim"]:
                name = normalize_person(member["person"])
                eref = self.maps.get(("pegawai", name))
                if eref is None:
                    self.unmatched_people.append(f"tim.person: {member['person']}")
                    continue
                role_ref = self.maps.get(("peran_tim", member["role"]))
                if role_ref is None:
                    raise SeederError(f"Peran tim tidak dikenal: {member['role']!r}")
                key = f"{p['id']}|{name}|{member['role']}"
                ref = self.lookup(
                    ("tim", key),
                    table="tim_penugasan",
                    filters=[
                        ref_eq("_asdp_spi_penugasan_value", pref),
                        ref_eq("_asdp_spi_pegawai_value", eref),
                        ref_eq("_asdp_spi_peran_tim_value", role_ref),
                    ],
                    new_key=key,
                )
                self.add(
                    "tim_penugasan",
                    key,
                    ref,
                    {
                        "asdp_spi_nama_anggota": name,
                        "asdp_spi_penugasan@odata.bind": binding("penugasan", pref),
                        "asdp_spi_pegawai@odata.bind": binding("pegawai", eref),
                        "asdp_spi_peran_tim@odata.bind": binding("peran_tim", role_ref),
                    },
                )

    def _build_langkah(self):
        for p in self.src["penugasan"]:
            pref = self.maps[("penugasan", p["id"])]
            phase_name, phase_order = "", 0
            step_order = 0
            for step in p["steps"]:
                if step.get("isPhase"):
                    phase_name = step["phase"]
                    phase_order += 1
                    continue
                step_order += 1
                key = step["id"]
                group = step.get("grp") or step.get("apGrp") or SENTINEL
                fields = {
                    "asdp_spi_penugasan@odata.bind": binding("penugasan", pref),
                    "asdp_spi_fase": phase_name,
                    "asdp_spi_urutan_fase": phase_order,
                    "asdp_spi_urutan_langkah": step_order,
                    "asdp_spi_kode": step["kode"],
                    "asdp_spi_rincian_prosedur": step["nama"],
                    "asdp_spi_deliverable": step["deliv"],
                    "asdp_spi_sub_kegiatan_dari": "",
                    "asdp_spi_kelompok_persetujuan": group,
                    "asdp_spi_perlu_persetujuan": not bool(step.get("noAp")),
                    "asdp_spi_rencana_selesai": date_only(step.get("rencana")),
                    "asdp_spi_realisasi_selesai": date_only(step.get("selesai")),
                    "asdp_spi_penanda_qa": bool(step.get("qaOk")),
                    "asdp_spi_tanggal_qa": date_only(step.get("qaTgl")),
                    "asdp_spi_ringkasan_output": step.get("output", {}).get("ringkasan", ""),
                    "asdp_spi_status_persetujuan": self.choice(
                        G6, step.get("apprSt", ""), f"langkah.{key}.apprSt"
                    ),
                }
                qa_name = normalize_person(step.get("qa"))
                qa_ref = self.maps.get(("pegawai", qa_name))
                if qa_ref:
                    fields["asdp_spi_petugas_qa@odata.bind"] = binding("pegawai", qa_ref)
                elif step.get("qa"):
                    self.unmatched_people.append(f"step.qa: {step['qa']}")
                ref = self.lookup(
                    ("langkah", key),
                    table="langkah",
                    filters=[
                        ref_eq("_asdp_spi_penugasan_value", pref),
                        eq("asdp_spi_urutan_langkah", step_order),
                    ],
                    new_key=key,
                )
                self.add("langkah", key, ref, fields, operation="upsert")
                self.maps[("langkah", key)] = ref
                for token in str(step.get("pel", "")).split(","):
                    raw = token.strip()
                    if not raw:
                        continue
                    name = normalize_person(raw)
                    eref = self.maps.get(("pegawai", name))
                    if eref:
                        self.assoc(
                            "langkah", key, ref, "asdp_spi_langkah_pegawai_e1", "pegawai", eref
                        )
                    else:
                        self.unmatched_people.append(f"step.pel: {raw}")

    def _build_komentar(self):
        for p in self.src["penugasan"]:
            for step in p["steps"]:
                if step.get("isPhase"):
                    continue
                lref = self.maps.get(("langkah", step["id"]))
                if lref is None:
                    raise SeederError(f"Komentar merujuk langkah tanpa peta: {step['id']!r}")
                for idx, kom in enumerate(step.get("kom", []), start=1):
                    text = kom["teks"]
                    key = f"{step['id']}|{idx}"
                    filters = [
                        ref_eq("_asdp_spi_langkah_value", lref),
                        eq("asdp_spi_isi", text),
                    ]
                    ref = self.lookup(
                        ("komentar", key), table="komentar", filters=filters, new_key=key
                    )
                    self.add(
                        "komentar",
                        key,
                        ref,
                        {
                            "asdp_spi_judul_komentar": f"Komentar {idx}",
                            "asdp_spi_langkah@odata.bind": binding("langkah", lref),
                            "asdp_spi_isi": text,
                            "asdp_spi_pembuat_asli": kom.get("oleh", ""),
                            "asdp_spi_waktu_asli": date_only(kom.get("tgl")),
                        },
                    )

    def _build_temuan(self):
        for tem in self.src["temuan"]:
            pref = self.maps.get(("penugasan", tem["pid"]))
            if pref is None:
                raise SeederError(f"Temuan {tem['id']} punya pid tanpa penugasan")
            key = tem["id"]
            ref = self.lookup(
                ("temuan", key),
                table="temuan",
                filters=[
                    ref_eq("_asdp_spi_penugasan_value", pref),
                    eq("asdp_spi_kode", tem["kode"]),
                ],
                new_key=key,
            )
            self.add(
                "temuan",
                key,
                ref,
                {
                    "asdp_spi_penugasan@odata.bind": binding("penugasan", pref),
                    "asdp_spi_kode": tem["kode"],
                    "asdp_spi_judul": tem["judul"],
                    "asdp_spi_kondisi": tem["kondisi"],
                    "asdp_spi_kriteria": tem["kriteria"],
                    "asdp_spi_rekomendasi": tem["rekom"],
                    "asdp_spi_tingkat_risiko": self.choice(G9, tem["risiko"], f"temuan.{key}.risiko"),
                    "asdp_spi_pic_auditee": tem["pic"],
                    "asdp_spi_target_penyelesaian": date_only(tem["target"]),
                    "asdp_spi_status": self.choice(L4, tem["status"], f"temuan.{key}.status"),
                    "asdp_spi_tanggal_closed": date_only(tem["closed"]),
                },
            )
            self.maps[("temuan", key)] = ref
            for tl in tem["tl"]:
                tkey = f"{key}|{tl['tgl']}|{tl['catatan'][:20]}"
                tref = self.lookup(
                    ("tindak_lanjut", tkey),
                    table="tindak_lanjut",
                    filters=[
                        ref_eq("_asdp_spi_temuan_value", ref),
                        eq("asdp_spi_tanggal", date_only(tl["tgl"])),
                        eq("asdp_spi_catatan", tl["catatan"]),
                    ],
                    new_key=tkey,
                )
                self.add(
                    "tindak_lanjut",
                    tkey,
                    tref,
                    {
                        "asdp_spi_temuan@odata.bind": binding("temuan", ref),
                        "asdp_spi_tanggal": date_only(tl["tgl"]),
                        "asdp_spi_catatan": tl["catatan"],
                        "asdp_spi_pembuat_asli": tl.get("oleh", ""),
                        "asdp_spi_waktu_asli": date_only(tl.get("tgl")),
                    },
                )

    def _build_persetujuan(self):
        for ap in self.src["approvals"]:
            key = ap["id"]
            r = ap["ref"]
            doc_value = self.choice(G5, ap["kind"], f"approvals.{key}.kind")
            fields = {
                "asdp_spi_judul": ap["judul"],
                "asdp_spi_jenis_dokumen": doc_value,
                "asdp_spi_tanggal_diajukan": date_time(ap["diajukan"]),
                "asdp_spi_tahap_saat_ini": int(ap["level"]),
                "asdp_spi_jumlah_tahap": len(ap["steps"]),
                "asdp_spi_status": self.choice(G7, ap["status"], f"approvals.{key}.status"),
                "asdp_spi_pembuat_asli": ap.get("oleh", ""),
            }
            for source_key, table, column in (
                ("tahun", "renstra", "renstra"),
                ("pid", "penugasan", "penugasan"),
                ("tid", "temuan", "temuan"),
            ):
                value = r.get(source_key)
                if value in (None, ""):
                    continue
                if source_key == "tahun":
                    target = self.maps.get(("renstra", int(value)))
                else:
                    target = self.maps.get((table, value))
                if target is None:
                    raise SeederError(f"ref.{source_key} tanpa peta pada approval {key}")
                fields[f"asdp_spi_{column}@odata.bind"] = binding(table, target)
            sid = r.get("sid")
            if sid:
                lref = self.maps.get(("langkah", sid))
                if lref is None:
                    raise SeederError(f"ref.sid tanpa peta pada approval {key}")
                fields["asdp_spi_langkah_wakil@odata.bind"] = binding("langkah", lref)
            ref = self.lookup(
                ("approval", key),
                table="persetujuan",
                filters=[
                    eq("asdp_spi_judul", ap["judul"]),
                    eq("asdp_spi_tanggal_diajukan", date_time(ap["diajukan"])),
                ],
                new_key=key,
            )
            self.add("persetujuan", key, ref, fields, operation="upsert")
            self.maps[("approval", key)] = ref
            for idx, role in enumerate(ap["steps"], start=1):
                role_ref = self.maps.get(("peran", role))
                if role_ref is None:
                    raise SeederError(f"Peran tahap tidak dikenal: {role!r}")
                tkey = f"{key}|{idx}"
                tref = self.lookup(
                    ("approval_tahap", tkey),
                    table="persetujuan_tahap",
                    filters=[
                        ref_eq("_asdp_spi_persetujuan_value", ref),
                        eq("asdp_spi_urutan", idx),
                    ],
                    new_key=tkey,
                )
                self.add(
                    "persetujuan_tahap",
                    tkey,
                    tref,
                    {
                        "asdp_spi_persetujuan@odata.bind": binding("persetujuan", ref),
                        "asdp_spi_urutan": idx,
                        "asdp_spi_peran_penyetuju@odata.bind": binding("peran", role_ref),
                    },
                )
            for idx, log in enumerate(ap["log"], start=1):
                lkey = f"{key}|{idx}"
                lref = self.lookup(
                    ("approval_log", lkey),
                    table="persetujuan_log",
                    filters=[
                        ref_eq("_asdp_spi_persetujuan_value", ref),
                        eq("asdp_spi_tahap", idx),
                        eq("asdp_spi_keputusan", self.choice(G8, log["aksi"], f"log.{key}.aksi")),
                        eq("asdp_spi_tanggal", date_time(log["tgl"])),
                        eq("asdp_spi_catatan", log.get("catatan") or None),
                    ],
                    new_key=lkey,
                )
                self.add(
                    "persetujuan_log",
                    lkey,
                    lref,
                    {
                        "asdp_spi_persetujuan@odata.bind": binding("persetujuan", ref),
                        "asdp_spi_tahap": idx,
                        "asdp_spi_tanggal": date_time(log["tgl"]),
                        "asdp_spi_keputusan": self.choice(G8, log["aksi"], f"log.{key}.aksi"),
                        "asdp_spi_catatan": log.get("catatan") or None,
                        "asdp_spi_pembuat_asli": log.get("oleh", ""),
                        "asdp_spi_waktu_asli": date_only(log.get("tgl")),
                    },
                )
            for sid in [sid] + list(r.get("sids") or []):
                if not sid:
                    continue
                lref = self.maps.get(("langkah", sid))
                if lref is None:
                    raise SeederError(f"ref.sid/sids tanpa peta pada approval {key}")
                self.assoc(
                    "persetujuan", key, ref, "asdp_spi_persetujuan_langkah_e1", "langkah", lref
                )

    def _check_associations(self):
        for row in self.rows:
            if row.operation != "associate":
                continue
            for nav, target_table, target_ref in row.associations:
                if placeholder(row.ref) or placeholder(target_ref):
                    self.new_assoc += 1
                    continue
                target_id = TABLES[target_table][1]
                path = (
                    f"{self._plural(row.table)}({row.ref})/{nav}"
                    f"?$select={target_id}&$top=500"
                )
                status, payload = self.dv.get(path)
                if status != 200:
                    raise SeederError(f"Gagal membaca asosiasi {path}: {payload}")
                ids = {r[target_id] for r in payload.get("value", [])}
                if target_ref in ids:
                    self.existing_assoc += 1
                else:
                    self.new_assoc += 1

    def _check_existing_peran(self):
        names = self._all_names("peran", "asdp_spi_nama_peran")
        extra = [n for n in names if n not in set(self.src["cfg"]["roles"])]
        if extra:
            self.notes.append(
                f"Peran di luar sumber (bukan Peran Tim) tetap ada ({len(extra)}): "
                f"{', '.join(extra)}."
            )
        akses = self.existing_counts.get("akses_peran") or 0
        if akses:
            self.notes.append(
                f"Akses Peran di env: {akses} baris; {EXPECTED['akses_peran']} aturan sumber "
                "untuk 3 peran, ditambah 10 aturan Superuser bawaan yang tetap ada."
            )

    def _check_counts(self):
        counts = self.counts()
        for table, expected in EXPECTED.items():
            got = counts[table]
            if got != expected:
                self.issues.append(
                    f"Jumlah rencana {table} = {got}, expected {expected}"
                )

    def counts(self) -> dict[str, int]:
        counts = defaultdict(int)
        for row in self.rows:
            if row.counts_as_record and row.operation in ("create", "upsert", "update"):
                counts[row.table] += 1
        return {k: counts[k] for k in EXPECTED}

    def existing_refs(self) -> int:
        return sum(
            1
            for row in self.rows
            if row.counts_as_record and not placeholder(row.ref)
        )

    def new_refs(self) -> int:
        return sum(
            1
            for row in self.rows
            if row.counts_as_record and placeholder(row.ref)
        )

    def assoc_count(self) -> int:
        return self.existing_assoc + self.new_assoc

    def resolve_ref(self, ref: str) -> str:
        if placeholder(ref):
            found = self.resolved.get(ref)
            if found is None:
                raise SeederError(f"Placeholder belum ter-resolve: {ref}")
            return found
        return ref

    def resolve_fields(self, fields: dict) -> dict:
        out = {}
        for name, value in fields.items():
            if isinstance(value, str) and value.startswith("__PLACEHOLDER__"):
                ref = value[len("__PLACEHOLDER__"):]
                table = ref.split(":", 2)[1]
                out[name] = binding(table, self.resolve_ref(ref))
            else:
                out[name] = value
        return out

    def execute(self) -> Counter:
        """Tulis ke Dataverse. Urutan baris sudah mengikuti dependensi."""
        stats: Counter = Counter()
        for row in self.rows:
            if row.operation == "associate":
                continue
            plural = self._plural(row.table)
            idcol = self._idcol(row.table)
            fields = self.resolve_fields(row.fields)
            if row.operation == "update":
                # Link lanjutan harus PATCH ke baris induk, bukan POST baris baru.
                ref = self.resolve_ref(row.ref) if placeholder(row.ref) else row.ref
                status, payload = self.dv.patch(f"{plural}({ref})", fields)
                if status not in (200, 204):
                    raise SeederError(
                        f"Update link {row.table} gagal ({status}): {str(payload)[:300]}"
                    )
                stats["updated"] += 1
                continue
            if placeholder(row.ref):
                status, payload = self.dv.post(
                    f"{plural}?$select={idcol}",
                    fields,
                    headers={"Prefer": "return=representation"},
                )
                if status != 201 or not isinstance(payload, dict) or idcol not in payload:
                    raise SeederError(
                        f"Create {row.table} gagal ({status}): {str(payload)[:300]}"
                    )
                self.resolved[row.ref] = payload[idcol]
                stats["created"] += 1
            else:
                status, payload = self.dv.patch(f"{plural}({row.ref})", fields)
                if status not in (200, 204):
                    raise SeederError(
                        f"Update {row.table} gagal ({status}): {str(payload)[:300]}"
                    )
                stats["updated"] += 1

        for row in self.rows:
            if row.operation != "associate":
                continue
            for nav, target_table, target_ref in row.associations:
                src = self.resolve_ref(row.ref)
                tgt = self.resolve_ref(target_ref)
                target_plural = self._plural(target_table)
                target_id = self._idcol(target_table)
                path = f"{self._plural(row.table)}({src})/{nav}"
                status, payload = self.dv.get(f"{path}?$select={target_id}&$top=500")
                if status != 200:
                    raise SeederError(f"GET asosiasi gagal ({status}): {path}")
                ids = {r[target_id] for r in payload.get("value", [])}
                if tgt in ids:
                    stats["assoc_existing"] += 1
                    continue
                body = {"@odata.id": f"{self.dv.org}/api/data/v9.2/{target_plural}({tgt})"}
                status, payload = self.dv.post(path + "/$ref", body)
                if status not in (200, 201, 204):
                    raise SeederError(
                        f"Associate gagal ({status}): {path} -> {str(payload)[:300]}"
                    )
                stats["assoc_created"] += 1
        return stats

    def report(self):
        counts = self.counts()
        lines = [
            "# Seeder SPI Audit Workspace — dry-run",
            "",
            "Mode: **dry-run (baca-saja)**. Tidak ada write ke Dataverse.",
            "",
            "| Tabel | Rencana | Expected | Existing di env | Status |",
            "|---|---:|---:|---:|---|",
        ]
        for table, expected in EXPECTED.items():
            got = counts[table]
            status = "OK" if got == expected else "BEDA"
            lines.append(
                f"| {table} | {got} | {expected} | {self.existing_counts.get(table)} | {status} |"
            )
        lines += [
            "",
            f"- Baris existing yang akan di-upsert: {self.existing_refs()}",
            f"- Baris baru direncanakan: {self.new_refs()}",
            f"- Asosiasi N:N: existing {self.existing_assoc}, baru {self.new_assoc}",
            f"- Token pelaksana/QA tidak cocok: {len(set(self.unmatched_people))} unik "
            f"({len(self.unmatched_people)} kemunculan)",
            "",
            "## Isu / pemblokir",
            "",
        ]
        if self.issues:
            lines += [f"- {x}" for x in self.issues]
        else:
            lines.append("- Tidak ada.")
        lines += ["", "## Catatan", ""]
        if self.notes:
            lines += [f"- {x}" for x in self.notes]
        else:
            lines.append("- Tidak ada.")
        REPORT.write_text("\n".join(lines) + "\n", encoding="utf-8")

        print("=== DRY-RUN SEEDER SPI (baca-saja) ===")
        for table, expected in EXPECTED.items():
            got = counts[table]
            flag = "" if got == expected else "  <-- BEDA"
            print(f"{table:20} rencana={got:3} expected={expected:3}{flag}")
        print(
            f"existing={self.existing_refs()} baru={self.new_refs()} "
            f"asosiasi_existing={self.existing_assoc} asosiasi_baru={self.new_assoc} "
            f"tidak_cocok={len(set(self.unmatched_people))} unik/{len(self.unmatched_people)} kemunculan"
        )
        if self.unmatched_people:
            print("Daftar tidak cocok (stdout saja, tidak ditulis ke berkas):")
            for item in sorted(set(self.unmatched_people)):
                print(f"  - {item}")
        if self.issues:
            print("ISU:")
            for issue in self.issues:
                print(f"  - {issue}")
        print(f"Ringkasan agregat: {REPORT}")


def binding(table: str, ref: str) -> str:
    plural = TABLES[table][0]
    if placeholder(ref):
        # Simpan ref lengkap agar resolve_fields bisa menemukan GUID hasil create.
        return f"__PLACEHOLDER__{ref}"
    return f"/{plural}({ref})"


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=["dry-run", "write"], default="dry-run")
    parser.add_argument("--source", default=str(SOURCE))
    parser.add_argument("--confirm", default=None)
    return parser.parse_args()


def main():
    args = parse_args()
    if args.mode == "write" and args.confirm != WRITE_CONFIRM:
        raise SystemExit(
            f"Mode write memerlukan izin eksplisit: --confirm {WRITE_CONFIRM}"
        )
    source = Path(args.source)
    src = json.loads(source.read_text(encoding="utf-8"))
    dv = Dataverse(solution=None)
    planner = Planner(dv, src)
    try:
        planner.build()
    except SeederError as exc:
        print(f"SEEDER DIHENTIKAN: {exc}", file=sys.stderr)
        return 2
    if args.mode == "dry-run":
        planner.report()
        return 0 if not any("Jumlah rencana" in x for x in planner.issues) else 2
    try:
        stats = planner.execute()
    except SeederError as exc:
        print(f"WRITE DIHENTIKAN: {exc}", file=sys.stderr)
        return 2
    print("=== WRITE SEEDER SPI ===")
    for key in ("created", "updated", "assoc_created", "assoc_existing"):
        print(f"{key}={stats.get(key, 0)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
