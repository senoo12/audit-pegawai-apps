"""Hitung ulang angka Beranda langsung dari dev-spi-asdp (read-only).

Tidak menulis ke Dataverse. Tanggal dipotong YYYY-MM-DD apa adanya.
"""
from __future__ import annotations

import json
import subprocess
import urllib.parse

from dv_client import Dataverse

HARI_INI = "2026-11-27"  # sesuai tanggal sesi kerja


def tambah_hari(iso: str, hari: int) -> str:
    import datetime

    return (datetime.date.fromisoformat(iso) + datetime.timedelta(days=hari)).isoformat()


def tanggal(nilai: str | None) -> str:
    return (nilai or "")[:10]


def ambil(dv: Dataverse, entitas: str, select: str) -> list[dict]:
    status, payload = dv.get(f"{entitas}?$select={select}&$top=500")
    if status != 200:
        raise RuntimeError(f"HTTP {status} saat membaca {entitas}: {payload}")
    return payload.get("value", [])


def main() -> None:
    dv = Dataverse(solution=None)
    tabel = {
        "Penugasan": ambil(
            dv, "asdp_spi_penugasans",
            "asdp_spi_penugasanid,asdp_spi_nama_penugasan,asdp_spi_rencana_selesai,"
            "asdp_spi_status_persetujuan,statecode",
        ),
        "Langkah": ambil(
            dv, "asdp_spi_langkahs",
            "asdp_spi_langkahid,_asdp_spi_penugasan_value,asdp_spi_rencana_selesai,"
            "asdp_spi_realisasi_selesai,statecode",
        ),
        "Temuan": ambil(
            dv, "asdp_spi_temuans",
            "asdp_spi_temuanid,asdp_spi_kode,asdp_spi_target_penyelesaian,asdp_spi_status,statecode",
        ),
        "Persetujuan": ambil(
            dv, "asdp_spi_persetujuans",
            "asdp_spi_persetujuanid,asdp_spi_judul,asdp_spi_status,asdp_spi_tahap_saat_ini,statecode",
        ),
        "Tahap": ambil(
            dv, "asdp_spi_persetujuan_tahaps",
            "asdp_spi_persetujuan_tahapid,_asdp_spi_persetujuan_value,"
            "_asdp_spi_peran_penyetuju_value,asdp_spi_urutan,statecode",
        ),
        "Log": ambil(
            dv, "asdp_spi_persetujuan_logs",
            "asdp_spi_persetujuan_logid,_asdp_spi_persetujuan_value,asdp_spi_pembuat_asli,"
            "asdp_spi_keputusan,asdp_spi_tanggal,asdp_spi_waktu_asli,statecode",
        ),
        "Peran": ambil(dv, "asdp_spi_perans", "asdp_spi_peranid,asdp_spi_nama_peran,statecode"),
        "AksesPeran": ambil(dv, "asdp_spi_akses_perans", "asdp_spi_akses_peranid,statecode"),
    }

    print("== jumlah baris aktif ==")
    for nama, baris in tabel.items():
        aktif = [b for b in baris if b.get("statecode") == 0]
        print(f"{nama}: total={len(baris)} aktif={len(aktif)}")

    peran = {b["asdp_spi_peranid"]: b["asdp_spi_nama_peran"] for b in tabel["Peran"]}
    tahap: dict[str, list[dict]] = {}
    for b in tabel["Tahap"]:
        if b.get("statecode") != 0:
            continue
        pid = b.get("_asdp_spi_persetujuan_value") or ""
        tahap.setdefault(pid, []).append(b)
    log: dict[str, list[dict]] = {}
    for b in tabel["Log"]:
        if b.get("statecode") != 0:
            continue
        pid = b.get("_asdp_spi_persetujuan_value") or ""
        log.setdefault(pid, []).append(b)

    print("\n== penugasan ==")
    for b in tabel["Penugasan"]:
        if b.get("statecode") != 0:
            continue
        pid = b["asdp_spi_penugasanid"]
        langkah = [
            x for x in tabel["Langkah"]
            if x.get("statecode") == 0 and (x.get("_asdp_spi_penugasan_value") or "") == pid
        ]
        terlambat = [
            x for x in langkah
            if not tanggal(x.get("asdp_spi_realisasi_selesai"))
            and tanggal(x.get("asdp_spi_rencana_selesai"))
            and tanggal(x["asdp_spi_rencana_selesai"]) < HARI_INI
        ]
        selesai = [x for x in langkah if tanggal(x.get("asdp_spi_realisasi_selesai"))]
        status = (
            "belum disetujui" if b.get("asdp_spi_status_persetujuan") != 30
            else "belum ada langkah" if not langkah
            else "selesai" if len(selesai) == len(langkah)
            else "terlambat" if terlambat
            else "berjalan"
        )
        progres = round(100 * len(selesai) / len(langkah)) if langkah else 0
        print(
            f"{b['asdp_spi_nama_penugasan']}: status={status} langkah={len(langkah)} "
            f"selesai={len(selesai)} progres={progres}% langkah_terlambat={len(terlambat)} "
            f"rencana_selesai={tanggal(b.get('asdp_spi_rencana_selesai'))}"
        )

    print("\n== temuan ==")
    ke14, ke30 = tambah_hari(HARI_INI, 14), tambah_hari(HARI_INI, 30)
    bobot_temuan = []
    for b in tabel["Temuan"]:
        if b.get("statecode") != 0:
            continue
        target = tanggal(b.get("asdp_spi_target_penyelesaian"))
        if b.get("asdp_spi_status") == 40:
            klasifikasi = "closed (diabaikan)"
        elif target and target < HARI_INI:
            klasifikasi = "lewat target (bobot 4)"
            bobot_temuan.append(4)
        elif target and target <= ke14:
            klasifikasi = "≤14 hari (bobot 2)"
            bobot_temuan.append(2)
        elif target and target <= ke30:
            klasifikasi = "≤30 hari (bobot 1)"
            bobot_temuan.append(1)
        else:
            klasifikasi = ">30 hari (tidak tampil)"
        print(f"{b.get('asdp_spi_kode')}: target={target} {klasifikasi}")
    print(f"temuan lewat target: {sum(1 for x in bobot_temuan if x == 4)}")

    print("\n== persetujuan menunggu (Superuser) ==")
    menunggu = []
    for b in tabel["Persetujuan"]:
        if b.get("statecode") != 0 or b.get("asdp_spi_status") != 10:
            continue
        pid = b["asdp_spi_persetujuanid"]
        sudah = sum(1 for x in log.get(pid, []) if x.get("asdp_spi_keputusan") == 20)
        urutan = max(1, sudah + 1)
        tahap_aktif = sorted(tahap.get(pid, []), key=lambda x: x.get("asdp_spi_urutan") or 0)
        aktif = next((x for x in tahap_aktif if x.get("asdp_spi_urutan") == urutan), None)
        nama = peran.get((aktif or {}).get("_asdp_spi_peran_penyetuju_value") or "", "?")
        menunggu.append(b["asdp_spi_judul"])
        print(f"{b['asdp_spi_judul']}: tahap aktif {urutan} = {nama}")
    print(f"total menunggu: {len(menunggu)}")

    print("\n== aktivitas terbaru (6 dari Log) ==")
    urut = sorted(
        tabel["Log"],
        key=lambda x: (tanggal(x.get("asdp_spi_waktu_asli")) or tanggal(x.get("asdp_spi_tanggal"))),
        reverse=True,
    )[:6]
    for b in urut:
        print(
            tanggal(b.get("asdp_spi_waktu_asli")) or tanggal(b.get("asdp_spi_tanggal")),
            b.get("asdp_spi_pembuat_asli"),
            b.get("asdp_spi_keputusan"),
        )

    identitas = ambil(
        dv, "asdp_spi_pegawais",
        "asdp_spi_pegawaiid,asdp_spi_nama_pegawai,asdp_spi_email_login,"
        "_asdp_spi_peran_aplikasi_value,asdp_spi_aktif,statecode",
    )
    email = json.loads(
        subprocess.run(
            ["./node_modules/.bin/pa", "auth", "status", "--json"],
            capture_output=True, text=True, check=True,
        ).stdout
    )["activeAccount"]["username"]
    cocok = [b for b in identitas if (b.get("asdp_spi_email_login") or "").lower() == email.lower()]
    print("\n== identitas login ==")
    print("email CLI aktif:", email, "baris Pegawai cocok:", len(cocok))
    for b in cocok:
        print(
            "peran:",
            peran.get(b.get("_asdp_spi_peran_aplikasi_value") or "", "?"),
            "aktif:", b.get("asdp_spi_aktif"),
        )

    print("\n== filter OData yang dipakai repository ==")
    for entitas, select in [
        ("asdp_spi_akses_perans", "asdp_spi_akses_peranid"),
        ("asdp_spi_perans", "asdp_spi_peranid"),
    ]:
        print(entitas, urllib.parse.quote("statecode eq 0"))


if __name__ == "__main__":
    main()
