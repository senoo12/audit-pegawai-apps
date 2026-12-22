import { describe, expect, it } from 'vitest'
import seedRaw from '../../../seeds/seed-export.json?raw'
import {
  adalahKetuaTimPenugasan,
  adalahPeranKetuaTim,
  adalahTahapKetuaTim,
  formatTanggalIndonesia,
  hariIniJakarta,
  potongTanggal,
  statusLangkah,
  susunBeranda,
  susunMenungguKeputusan,
  susunPerluPerhatian,
  wewenangTahapPersetujuan,
} from './berandaCalculator'
import type { BerandaData, BerandaOpsi, LangkahBeranda } from './berandaTypes'
import { SPI_NAMA_TAHAP_KETUA_TIM, SPI_PERAN_KETUA_TIM_ID, type SpiRole } from './spiTypes'

interface SeedStep {
  id: string
  kode?: string
  nama?: string
  phase: string
  isPhase?: boolean
  rencana?: string
  selesai?: string
  urutan?: number
}

interface SeedPenugasan {
  id: string
  nama: string
  mulai: string
  selesai: string
  steps: SeedStep[]
}

interface SeedLog {
  tgl: string
  oleh: string
  aksi: string
}

interface SeedApproval {
  id: string
  kind: string
  judul: string
  diajukan: string
  status: string
  steps: string[]
  log: SeedLog[]
}

interface SeedTemuan {
  id: string
  kode: string
  judul: string
  target: string
  status: string
  risiko: string
}

interface Seed {
  penugasan: SeedPenugasan[]
  temuan: SeedTemuan[]
  approvals: SeedApproval[]
  cfg: { roles: string[] }
}

const seed = JSON.parse(seedRaw) as Seed
const HARI_INI = '2026-11-27'

const PERAN_ID: Record<string, string> = {
  'Auditor Tata Kelola': '4cd6ec23-58e9-f111-84ec-6045bd558969',
  'Auditor Pelaksana Audit': '4dd6ec23-58e9-f111-84ec-6045bd558969',
  'Kepala SPI': '4ed6ec23-58e9-f111-84ec-6045bd558969',
  Superuser: '4bd6ec23-58e9-f111-84ec-6045bd558969',
}

const roles: SpiRole[] = seed.cfg.roles.map((nama) => ({
  id: PERAN_ID[nama] ?? nama,
  nama,
  bawaanSistem: nama === 'Superuser',
}))

const statusTemuan: Record<string, number> = {
  Open: 10,
  'Dalam proses': 20,
  'Menunggu verifikasi': 30,
  Closed: 40,
}
const risiko: Record<string, number> = { Tinggi: 10, Sedang: 20, Rendah: 30 }
const statusPersetujuan: Record<string, number> = { Menunggu: 10, Disetujui: 20 }
const keputusan: Record<string, number> = { Diajukan: 10, Disetujui: 20, Ditolak: 30 }
const jenisDokumen: Record<string, number> = {
  'Audit Universe': 10,
  'Renstra Tahunan': 20,
  Penugasan: 30,
  'Output langkah': 40,
  'Tindak lanjut temuan': 50,
}

function dataDariSeed(): BerandaData {
  return {
    penugasan: seed.penugasan.map((item, index) => {
      let urutan = 0
      const langkah: LangkahBeranda[] = item.steps
        .filter((step) => !step.isPhase)
        .map((step) => {
          urutan += 1
          return {
            id: `${item.id}-${step.id}`,
            penugasanId: item.id,
            kode: step.kode ?? '',
            nama: step.nama ?? '',
            fase: step.phase,
            rencanaSelesai: step.rencana ?? '',
            realisasiSelesai: step.selesai ?? null,
            statusPersetujuan: 0,
            urutanFase: index + 1,
            urutanLangkah: urutan,
          }
        })
      return {
        id: item.id,
        nama: item.nama,
        mulai: item.mulai,
        rencanaSelesai: item.selesai,
        statusPersetujuan: 30,
        statusPersetujuanLabel: 'Disetujui',
        langkah,
      }
    }),
    temuan: seed.temuan.map((item) => ({
      id: item.id,
      kode: item.kode,
      judul: item.judul,
      target: item.target,
      status: statusTemuan[item.status] ?? 0,
      statusLabel: item.status,
      tingkatRisiko: risiko[item.risiko] ?? 0,
      risikoLabel: item.risiko,
    })),
    persetujuan: seed.approvals.map((item) => ({
      id: item.id,
      judul: item.judul,
      jenisDokumen: jenisDokumen[item.kind] ?? 0,
      status: statusPersetujuan[item.status] ?? 0,
      tanggalDiajukan: item.diajukan,
      penugasanId: null,
      temuanId: null,
    })),
    tahap: seed.approvals.flatMap((item) =>
      item.steps.map((nama, index) => ({
        id: `${item.id}-tahap-${index + 1}`,
        persetujuanId: item.id,
        peranId: PERAN_ID[nama] ?? nama,
        urutan: index + 1,
        namaTahap: nama,
      })),
    ),
    log: seed.approvals.flatMap((item) =>
      item.log.map((entri, index) => ({
        id: `${item.id}-log-${index}`,
        persetujuanId: item.id,
        pembuat: entri.oleh,
        keputusan: keputusan[entri.aksi] ?? 0,
        keputusanLabel: entri.aksi,
        tanggal: entri.tgl,
        waktuAsli: entri.tgl,
      })),
    ),
    roles,
  }
}

function opsi(peran: SpiRole | null = roles.find((item) => item.nama === 'Superuser') ?? null): BerandaOpsi {
  return { hariIni: HARI_INI, peran, bisaUbahPersetujuan: true }
}

describe('tanggal', () => {
  it('memotong tanggal apa adanya tanpa konversi zona', () => {
    expect(potongTanggal('2026-04-09T00:00:00Z')).toBe('2026-04-09')
    expect(formatTanggalIndonesia('2026-04-09T00:00:00Z')).toBe('9 April 2026')
  })

  it('menghitung hari ini memakai Asia/Jakarta', () => {
    expect(hariIniJakarta(new Date('2026-11-27T16:30:00Z'))).toBe('2026-11-27')
  })
})

describe('status langkah', () => {
  const dasar: LangkahBeranda = {
    id: 'l1',
    penugasanId: 'p1',
    kode: '6.1',
    nama: 'Contoh',
    fase: 'Fase',
    rencanaSelesai: '2026-11-20',
    realisasiSelesai: null,
    statusPersetujuan: 0,
    urutanFase: 1,
    urutanLangkah: 1,
  }

  it('membedakan selesai tepat waktu dan selesai terlambat', () => {
    expect(statusLangkah({ ...dasar, realisasiSelesai: '2026-11-19' }, HARI_INI)).toMatchObject({
      label: 'Selesai tepat waktu',
      tone: 'hijau',
    })
    expect(statusLangkah({ ...dasar, realisasiSelesai: '2026-11-25' }, HARI_INI)).toMatchObject({
      label: 'Selesai terlambat',
      tone: 'hijau',
    })
  })

  it('memakai Berjalan untuk yang belum selesai dan belum lewat rencana', () => {
    expect(statusLangkah({ ...dasar, rencanaSelesai: '2026-11-27' }, HARI_INI)).toMatchObject({
      label: 'Berjalan',
      tone: 'biru',
    })
    expect(statusLangkah(dasar, HARI_INI)).toMatchObject({ label: 'Terlambat', tone: 'merah' })
  })
})

describe('Beranda dari seed', () => {
  it('menghasilkan angka sesuai isi seed', () => {
    const model = susunBeranda(dataDariSeed(), opsi())
    expect(model.berjalan).toHaveLength(0)
    expect(model.terlambat.map((item) => item.id)).toEqual(['p2'])
    expect(model.progres).toHaveLength(2)
    expect(model.aktivitas).toHaveLength(6)
    expect(model.aktivitas[0].tanggal).toBe('2026-11-21')
    expect(model.ringkasan.temuanLeWatTarget).toBe(1)
  })

  it('memasukkan temuan lewat target dan target 30 hari, bukan yang closed', () => {
    const butir = susunPerluPerhatian(dataDariSeed(), opsi())
    const temuan = butir.filter((item) => item.temuanId)
    expect(temuan.some((item) => item.judul.startsWith('TA-01'))).toBe(true)
    expect(temuan.find((item) => item.judul.startsWith('TA-02'))?.bobot).toBe(1)
    expect(temuan.some((item) => item.judul.startsWith('TA-03'))).toBe(false)
    expect(temuan.some((item) => item.judul.startsWith('TA-04'))).toBe(false)
  })

  it('kartu menunggu memakai butir bobot 0 yang sama', () => {
    const data = dataDariSeed()
    const kepala = roles.find((item) => item.nama === 'Kepala SPI') ?? null
    const butir = susunPerluPerhatian(data, opsi(kepala))
    const model = susunBeranda(data, opsi(kepala))
    const nol = butir.filter((item) => item.bobot === 0)
    expect(nol).toHaveLength(1)
    expect(nol[0].judul).toBe('Permintaan Data')
    expect(model.menungguKeputusan).toHaveLength(nol.length)
    expect(model.menungguKeputusan[0].tahapAktif).toBe('Kepala SPI')
    expect(model.ringkasan.persetujuanMenunggu).toBe(model.menungguKeputusan.length)
  })

  it('Superuser melihat kedua persetujuan menunggu', () => {
    const model = susunBeranda(dataDariSeed(), opsi())
    expect(model.menungguKeputusan.map((item) => item.judul)).toEqual([
      'Permintaan Data',
      'TA-02 Perubahan sistem tanpa persetujuan CAB terdokumentasi',
    ])
  })

  it('tanpa peran tidak ada butir menunggu', () => {
    expect(susunMenungguKeputusan(dataDariSeed(), opsi(null))).toHaveLength(0)
  })

  it('membatasi delapan butir dan menyembunyikan dua butir persetujuan', () => {
    const model = susunBeranda(dataDariSeed(), opsi())
    expect(model.perluPerhatian).toHaveLength(8)
    expect(model.perluPerhatianSembunyi).toBe(2)
    expect(model.menungguKeputusan).toHaveLength(2)
  })

  it('penugasan belum disetujui tidak menghasilkan butir langkah', () => {
    const data = dataDariSeed()
    data.penugasan[1].statusPersetujuan = 10
    data.penugasan[1].statusPersetujuanLabel = 'Proses pengajuan'
    const butir = susunPerluPerhatian(data, opsi())
    expect(butir.some((item) => item.id.startsWith('langkah-') && item.penugasanId === 'p2')).toBe(false)
    expect(butir.some((item) => item.id === 'penugasan-p2')).toBe(false)
    const model = susunBeranda(data, opsi())
    expect(model.terlambat).toHaveLength(0)
    expect(model.progres.find((item) => item.id === 'p2')?.status.label).toBe('Proses pengajuan')
  })
})

describe('batas butir perlu perhatian', () => {
  it('membatasi delapan butir dan menghitung sisa butir', () => {
    const data = dataDariSeed()
    for (let index = 0; index < 8; index += 1) {
      data.temuan.push({
        ...data.temuan[0],
        id: `tambahan-${index}`,
        kode: `TA-${index + 10}`,
        target: '2026-10-30',
      })
    }
    const model = susunBeranda(data, opsi())
    expect(model.perluPerhatian).toHaveLength(8)
    expect(model.perluPerhatianSembunyi).toBeGreaterThan(0)
  })

  it('data kosong tidak menghasilkan butir atau angka', () => {
    const kosong: BerandaData = {
      penugasan: [], temuan: [], persetujuan: [], tahap: [], log: [], roles,
    }
    const model = susunBeranda(kosong, opsi())
    expect(model.perluPerhatian).toHaveLength(0)
    expect(model.ringkasan.penugasanBerjalan).toBe(0)
    expect(model.aktivitas).toHaveLength(0)
  })
})

describe('wewenang tahap Ketua Tim Penugasan dari Alur Persetujuan', () => {
  const auditorPelaksana = roles.find((item) => item.nama === 'Auditor Pelaksana Audit')!
  const kepalaSpi = roles.find((item) => item.nama === 'Kepala SPI')!
  const superuser = roles.find((item) => item.nama === 'Superuser')!

  const buatDataAlur = (): BerandaData => ({
    penugasan: [
      {
        id: 'pen-a',
        nama: 'Audit Cabang A',
        mulai: '2026-10-01',
        rencanaSelesai: '2026-12-30',
        statusPersetujuan: 30,
        statusPersetujuanLabel: 'Disetujui',
        langkah: [],
        ketuaTimIds: ['PEG-KETUA-A'],
        ketuaTimNama: ['Budi Santoso'],
      },
      {
        id: 'pen-b',
        nama: 'Audit Cabang B',
        mulai: '2026-10-01',
        rencanaSelesai: '2026-12-30',
        statusPersetujuan: 30,
        statusPersetujuanLabel: 'Disetujui',
        langkah: [],
        ketuaTimIds: ['PEG-KETUA-B'],
        ketuaTimNama: ['Siti Rahma'],
      },
    ],
    temuan: [],
    persetujuan: [
      {
        id: 'ps-berjenjang-a',
        judul: '[Langkah:l-1] 6.1.10 Kertas Kerja A',
        jenisDokumen: 40,
        status: 10,
        tanggalDiajukan: '2026-11-20',
        penugasanId: 'pen-a',
        temuanId: null,
        langkahId: 'l-1',
      },
      {
        id: 'ps-ketua-b',
        judul: '[Langkah:l-2] 6.1.10 Kertas Kerja B',
        jenisDokumen: 40,
        status: 10,
        tanggalDiajukan: '2026-11-21',
        penugasanId: 'pen-b',
        temuanId: null,
        langkahId: 'l-2',
      },
      {
        id: 'ps-role-saja-a',
        judul: '[Langkah:l-3] 6.1.11 Laporan Khusus A',
        jenisDokumen: 40,
        status: 10,
        tanggalDiajukan: '2026-11-22',
        penugasanId: 'pen-a',
        temuanId: null,
        langkahId: 'l-3',
      },
    ],
    tahap: [
      // Alur berjenjang: Tahap 1 Ketua Tim Penugasan (lookup fallback Superuser) -> Tahap 2 Kepala SPI
      { id: 't-1', persetujuanId: 'ps-berjenjang-a', peranId: superuser.id, urutan: 1, namaTahap: SPI_NAMA_TAHAP_KETUA_TIM },
      { id: 't-2', persetujuanId: 'ps-berjenjang-a', peranId: kepalaSpi.id, urutan: 2, namaTahap: 'Kepala SPI' },
      // Penugasan B: Tahap 1 Ketua Tim Penugasan
      { id: 't-3', persetujuanId: 'ps-ketua-b', peranId: superuser.id, urutan: 1, namaTahap: SPI_NAMA_TAHAP_KETUA_TIM },
      // Penugasan A tanpa tahap Ketua Tim: langsung Kepala SPI
      { id: 't-4', persetujuanId: 'ps-role-saja-a', peranId: kepalaSpi.id, urutan: 1, namaTahap: 'Kepala SPI' },
    ],
    log: [],
    roles,
  })

  it('mengenali peran tim dan tahap Ketua Tim dengan tepat', () => {
    expect(adalahPeranKetuaTim('Ketua Tim Audit')).toBe(true)
    expect(adalahPeranKetuaTim('Ketua Tim')).toBe(true)
    expect(adalahPeranKetuaTim('ketua  tim investigasi')).toBe(true)
    expect(adalahPeranKetuaTim('Tim Audit')).toBe(false)
    expect(adalahPeranKetuaTim('Tim QA')).toBe(false)
    expect(adalahPeranKetuaTim('Inspektur Operasional Audit')).toBe(false)
    expect(adalahTahapKetuaTim({ peranId: SPI_PERAN_KETUA_TIM_ID, namaTahap: '' })).toBe(true)
    expect(adalahTahapKetuaTim({ peranId: superuser.id, namaTahap: SPI_NAMA_TAHAP_KETUA_TIM })).toBe(true)
    expect(adalahTahapKetuaTim({ peranId: kepalaSpi.id, namaTahap: 'Kepala SPI' })).toBe(false)
  })

  it('Ketua Tim aktif penugasan A hanya melihat tahap Ketua Tim pada penugasan A, bukan penugasan B atau tahap role lain', () => {
    const data = buatDataAlur()
    const menunggu = susunMenungguKeputusan(data, {
      hariIni: HARI_INI,
      peran: auditorPelaksana,
      bisaUbahPersetujuan: true,
      pegawaiId: 'peg-ketua-a',
      employeeName: 'Budi Santoso',
    })
    expect(menunggu.map((item) => item.persetujuanId)).toEqual(['ps-berjenjang-a'])
    expect(menunggu[0].keterangan).toBe(`Tahap aktif: ${SPI_NAMA_TAHAP_KETUA_TIM}`)
  })

  it('pada alur berjenjang Ketua Tim -> Kepala SPI, Kepala SPI baru mendapat giliran setelah Ketua Tim menyetujui', () => {
    const data = buatDataAlur()
    const sebelumAccKetua = susunMenungguKeputusan(data, {
      hariIni: HARI_INI,
      peran: kepalaSpi,
      bisaUbahPersetujuan: true,
      pegawaiId: 'PEG-KEPALA',
    })
    // Sebelum tahap 1 (Ketua Tim) disetujui, Kepala SPI hanya melihat ps-role-saja-a
    expect(sebelumAccKetua.map((item) => item.persetujuanId)).toEqual(['ps-role-saja-a'])

    // Setelah Ketua Tim menyetujui tahap 1
    data.log.push({
      id: 'log-1',
      persetujuanId: 'ps-berjenjang-a',
      pembuat: 'Budi Santoso (Ketua Tim)',
      keputusan: 20,
      keputusanLabel: 'Disetujui',
      tanggal: '2026-11-23',
      waktuAsli: '2026-11-23',
      tahap: 1,
    })

    const sesudahAccKetua = susunMenungguKeputusan(data, {
      hariIni: HARI_INI,
      peran: kepalaSpi,
      bisaUbahPersetujuan: true,
      pegawaiId: 'PEG-KEPALA',
    })
    expect(sesudahAccKetua.map((item) => item.persetujuanId)).toEqual(['ps-berjenjang-a', 'ps-role-saja-a'])

    // Dan Ketua Tim tidak lagi melihat ps-berjenjang-a karena tahap aktif sudah di Kepala SPI
    const ketuaSesudah = susunMenungguKeputusan(data, {
      hariIni: HARI_INI,
      peran: auditorPelaksana,
      bisaUbahPersetujuan: true,
      pegawaiId: 'PEG-KETUA-A',
    })
    expect(ketuaSesudah).toHaveLength(0)
  })

  it('anggota biasa (bukan Ketua Tim) tidak berwenang pada tahap Ketua Tim Penugasan', () => {
    const data = buatDataAlur()
    const res = wewenangTahapPersetujuan({
      tahap: data.tahap[0],
      peran: auditorPelaksana,
      penugasan: data.penugasan[0],
      pegawaiId: 'PEG-ANGGOTA-BIASA',
      employeeName: 'Andi',
    })
    expect(res).toEqual({ boleh: false, lewatPeran: false, lewatKetuaTim: false, adalahTahapKetuaTim: true })
  })

  it('Superuser tetap berwenang pada tahap Ketua Tim Penugasan', () => {
    const data = buatDataAlur()
    const res = wewenangTahapPersetujuan({
      tahap: data.tahap[0],
      peran: superuser,
      penugasan: data.penugasan[0],
      pegawaiId: 'PEG-ADMIN',
    })
    expect(res).toEqual({ boleh: true, lewatPeran: true, lewatKetuaTim: false, adalahTahapKetuaTim: true })
  })

  it('cadangan pencocokan nama hanya aktif bila ketuaTimIds kosong', () => {
    expect(adalahKetuaTimPenugasan({ ketuaTimNama: ['Budi Santoso'] }, null, 'budi   santoso')).toBe(true)
    expect(adalahKetuaTimPenugasan({ ketuaTimIds: ['PEG-LAIN'], ketuaTimNama: ['Budi Santoso'] }, 'PEG-BUKAN', 'Budi Santoso')).toBe(false)
  })
})
