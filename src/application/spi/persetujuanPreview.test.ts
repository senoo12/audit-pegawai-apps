import { describe, expect, it, vi } from 'vitest'
import {
  adalahExtendLangkah,
  adalahExtendPenugasan,
  adalahHapusPenugasan,
  muatDetailPengajuanPreview,
  PREFIKS_EXTEND_LANGKAH,
  PREFIKS_EXTEND_PENUGASAN,
  PREFIKS_HAPUS,
  type PreviewDataSource,
} from './persetujuanPreview'
import { formatCatatanExtend } from './penugasanExtend'
import type { LogPersetujuanBeranda, PersetujuanBeranda } from './berandaTypes'
import type {
  AuditUniverseRecord,
  LangkahDetail,
  PenugasanRecord,
  RenstraItemRecord,
  RenstraRecord,
  TemuanRecord,
  UniverseVersiRecord,
} from './spiTypes'

function makeSource(overrides: Partial<PreviewDataSource> = {}): PreviewDataSource {
  return {
    listAuditUniverse: vi.fn().mockResolvedValue([]),
    listUniverseVersi: vi.fn().mockResolvedValue([]),
    listRenstra: vi.fn().mockResolvedValue([]),
    listRenstraItems: vi.fn().mockResolvedValue([]),
    listPenugasan: vi.fn().mockResolvedValue([]),
    listRiwayatPenugasan: vi.fn().mockResolvedValue([]),
    loadPenugasanDetail: vi.fn().mockResolvedValue({ langkah: [], temuan: [] }),
    downloadBuktiRealisasiBiaya: vi.fn().mockResolvedValue(new Uint8Array()),
    listTemuan: vi.fn().mockResolvedValue([]),
    ...overrides,
  }
}

function basePersetujuan(overrides: Partial<PersetujuanBeranda> = {}): PersetujuanBeranda {
  return {
    id: 'ps-1',
    judul: 'Dokumen Uji',
    jenisDokumen: 10,
    status: 10,
    tanggalDiajukan: '2026-12-01',
    penugasanId: null,
    temuanId: null,
    renstraId: null,
    universeVersiId: null,
    ...overrides,
  }
}

describe('muatDetailPengajuanPreview', () => {
  it('memuat detail Audit Universe sesuai versi dan menghitung ringkasan risiko', async () => {
    const versi: UniverseVersiRecord[] = [
      { id: 'v-1', nama: 'Versi 2025', status: 30 },
      { id: 'v-2', nama: 'Versi 2026', status: 20 },
    ]
    const au: AuditUniverseRecord[] = [
      {
        id: 'au-1',
        namaObjek: 'Operasional Pelabuhan',
        unitFungsi: 'Divisi Operasi',
        kategori: 10,
        tingkatRisiko: 10,
        dampak: 5,
        kemungkinan: 4,
        skorRisiko: 20,
        versiId: 'v-2',
        versiNama: 'Versi 2026',
        ditambahkanOleh: 'Budi',
        jabatanPembuat: 'Auditor',
      },
      {
        id: 'au-2',
        namaObjek: 'Administrasi Umum',
        unitFungsi: 'Divisi SDM',
        kategori: 20,
        tingkatRisiko: 30,
        dampak: 2,
        kemungkinan: 2,
        skorRisiko: 4,
        versiId: 'v-2',
        versiNama: 'Versi 2026',
        ditambahkanOleh: 'Siti',
        jabatanPembuat: 'Auditor',
      },
      {
        id: 'au-lama',
        namaObjek: 'Objek Versi Lama',
        unitFungsi: 'Divisi TI',
        kategori: 10,
        tingkatRisiko: 20,
        dampak: 3,
        kemungkinan: 3,
        skorRisiko: 9,
        versiId: 'v-1',
        versiNama: 'Versi 2025',
        ditambahkanOleh: '',
        jabatanPembuat: '',
      },
    ]

    const hasil = await muatDetailPengajuanPreview(
      basePersetujuan({ jenisDokumen: 10, universeVersiId: 'v-2', judul: 'Audit Universe 2026' }),
      [],
      makeSource({
        listAuditUniverse: vi.fn().mockResolvedValue(au),
        listUniverseVersi: vi.fn().mockResolvedValue(versi),
      }),
    )

    expect(hasil.kind).toBe('universe')
    if (hasil.kind !== 'universe') return
    expect(hasil.versi?.id).toBe('v-2')
    expect(hasil.items.map((x) => x.id)).toEqual(['au-1', 'au-2'])
    expect(hasil.ringkasan).toEqual({ total: 2, tinggi: 1, sedang: 0, rendah: 1 })
  })

  it('memuat detail Renstra Tahunan termasuk total alokasi hari', async () => {
    const renstra: RenstraRecord[] = [{ id: 'r-2026', nama: 'Renstra 2026', tahun: 2026, status: 20 }]
    const items: RenstraItemRecord[] = [
      { id: 'ri-1', renstraId: 'r-2026', judul: 'Audit A', jenisPenugasan: 10, triwulan: 10, hariKerja: 20, auditUniverseId: '', namaObjek: '' },
      { id: 'ri-2', renstraId: 'r-2026', judul: 'Advisori B', jenisPenugasan: 20, triwulan: 20, hariKerja: 15, auditUniverseId: '', namaObjek: '' },
      { id: 'ri-other', renstraId: 'r-2025', judul: 'Audit Lama', jenisPenugasan: 10, triwulan: 10, hariKerja: 10, auditUniverseId: '', namaObjek: '' },
    ]

    const hasil = await muatDetailPengajuanPreview(
      basePersetujuan({ jenisDokumen: 20, renstraId: 'r-2026', judul: 'Renstra Tahunan 2026' }),
      [],
      makeSource({
        listRenstra: vi.fn().mockResolvedValue(renstra),
        listRenstraItems: vi.fn().mockResolvedValue(items),
      }),
    )

    expect(hasil.kind).toBe('renstra')
    if (hasil.kind !== 'renstra') return
    expect(hasil.renstra?.tahun).toBe(2026)
    expect(hasil.items).toHaveLength(2)
    expect(hasil.totalHari).toBe(35)
  })

  it('memuat detail Penugasan beserta langkah dan catatan pengajuan perubahan', async () => {
    const penugasan: PenugasanRecord = {
      id: 'p-1',
      nama: 'Audit Cabang Merak',
      jenis: 10,
      auditee: 'Cabang Merak',
      mulai: '2026-01-05',
      rencanaSelesai: '2026-02-20',
      statusPersetujuan: 20,
      picAuditee: 'GM Merak',
      biaya: null,
      itemRenstraId: 'ri-1',
      itemRenstraJudul: 'Audit A',
      anggota: [{ id: 'a-1', nama: 'Ani', peranTim: 'Ketua Tim', pegawaiId: 'pg-1', peranTimId: 'pt-1' }],
    }
    const log: LogPersetujuanBeranda[] = [
      {
        id: 'lg-1',
        persetujuanId: 'ps-1',
        pembuat: 'Pengendali Teknis',
        keputusan: 10,
        keputusanLabel: 'Diajukan',
        tanggal: '2026-12-01',
        waktuAsli: '2026-12-01',
        catatan: 'Perubahan penugasan: Tanggal selesai diubah',
      },
    ]

    const hasil = await muatDetailPengajuanPreview(
      basePersetujuan({ jenisDokumen: 30, penugasanId: 'p-1', judul: '[Perubahan] Audit Cabang Merak' }),
      log,
      makeSource({
        listPenugasan: vi.fn().mockResolvedValue([penugasan]),
      }),
    )

    expect(hasil.kind).toBe('penugasan')
    if (hasil.kind !== 'penugasan') return
    expect(hasil.penugasan.nama).toBe('Audit Cabang Merak')
    expect(hasil.catatanPengajuan).toBe('Perubahan penugasan: Tanggal selesai diubah')
  })

  it('memuat detail Realisasi Biaya sebelum branch Penugasan biasa', async () => {
    const penugasan: PenugasanRecord = {
      id: 'p-1',
      nama: 'Audit Cabang Bakauheni',
      jenis: 10,
      auditee: 'Cabang Bakauheni',
      mulai: '2026-01-05',
      rencanaSelesai: '2026-02-20',
      statusPersetujuan: 30,
      picAuditee: 'GM',
      biaya: 12500000,
      itemRenstraId: null,
      itemRenstraJudul: '—',
      anggota: [],
    }
    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]) // %PDF-

    const hasil = await muatDetailPengajuanPreview(
      basePersetujuan({ jenisDokumen: 30, penugasanId: 'p-1', judul: '[Realisasi biaya] Audit Cabang Bakauheni' }),
      [],
      makeSource({
        listPenugasan: vi.fn().mockResolvedValue([penugasan]),
        downloadBuktiRealisasiBiaya: vi.fn().mockResolvedValue(pdfBytes),
      }),
    )

    expect(hasil.kind).toBe('realisasiBiaya')
    if (hasil.kind !== 'realisasiBiaya') return
    expect(hasil.biaya).toBe(12500000)
    expect(hasil.namaBukti).toMatch(/\.pdf$/i)
  })

  it('memuat seluruh langkah dalam kelompok persetujuan yang sama untuk Output langkah', async () => {
    const buatLangkah = (id: string, urutan: number, kelompok: string): LangkahDetail => ({
      id,
      kode: `1.${urutan}`,
      rincian: `Langkah ${urutan}`,
      deliverable: 'Kertas kerja',
      fase: 'Perencanaan',
      kelompokPersetujuan: kelompok,
      urutanFase: 1,
      urutanLangkah: urutan,
      perluPersetujuan: true,
      statusPersetujuan: 10,
      rencanaSelesai: '2026-02-10',
      realisasiSelesai: null,
      realisasiSelesaiUpload: null,
      penandaQa: false,
      tanggalQa: null,
      petugasQaId: '',
      ringkasanOutput: 'Ringkasan',
      lampiran: [],
      output: [{ id: `b-${id}`, nama: `output-${id}.pdf`, jenis: 20 }],
      komentar: [],
    })

    const hasil = await muatDetailPengajuanPreview(
      basePersetujuan({
        jenisDokumen: 40,
        penugasanId: 'p-1',
        judul: '[Langkah:l-1] 1.1 Langkah 1; 1.2 Langkah 2',
      }),
      [],
      makeSource({
        loadPenugasanDetail: vi.fn().mockResolvedValue({
          langkah: [
            buatLangkah('l-2', 2, 'Paket SPRINT'),
            buatLangkah('l-1', 1, 'Paket SPRINT'),
            buatLangkah('l-3', 3, '-'),
          ],
          temuan: [],
        }),
      }),
    )

    expect(hasil.kind).toBe('outputLangkah')
    if (hasil.kind !== 'outputLangkah') return
    expect(hasil.kelompok).toBe('Paket SPRINT')
    expect(hasil.langkah.map((l) => l.id)).toEqual(['l-1', 'l-2'])
  })

  it('memuat detail Temuan untuk jenis Tindak lanjut temuan', async () => {
    const temuan: TemuanRecord = {
      id: 't-1',
      penugasanId: 'p-1',
      penugasanNama: 'Audit A',
      kode: 'TM-01',
      judul: 'Temuan Kepatuhan',
      kondisi: 'Kondisi A',
      kriteria: 'Kriteria B',
      rekomendasi: 'Rekomendasi C',
      picAuditee: 'Kepala Unit',
      target: '2026-06-30',
      status: 30,
      tingkatRisiko: 10,
      tanggalClosed: null,
      tindakLanjut: [],
    }

    const hasil = await muatDetailPengajuanPreview(
      basePersetujuan({ jenisDokumen: 50, temuanId: 't-1', judul: 'TM-01 Temuan Kepatuhan' }),
      [],
      makeSource({ listTemuan: vi.fn().mockResolvedValue([temuan]) }),
    )

    expect(hasil.kind).toBe('temuan')
    if (hasil.kind !== 'temuan') return
    expect(hasil.temuan.kode).toBe('TM-01')
  })

  it('mengenali pengajuan hapus penugasan dan memuat alasan penghapusannya dari riwayat', async () => {
    const arsip: PenugasanRecord = {
      id: 'p-del',
      nama: 'Audit Cabang Bakauheni',
      jenis: 10,
      auditee: 'Cabang Bakauheni',
      mulai: '2026-04-01',
      rencanaSelesai: '2026-04-30',
      statusPersetujuan: 30,
      picAuditee: 'Rina',
      biaya: null,
      itemRenstraId: null,
      itemRenstraJudul: '—',
      anggota: [],
      dihapus: true,
    }
    const persetujuan = basePersetujuan({
      jenisDokumen: 30,
      penugasanId: 'p-del',
      judul: `${PREFIKS_HAPUS} Audit Cabang Bakauheni`,
    })
    const log: LogPersetujuanBeranda[] = [
      {
        id: 'log-1',
        persetujuanId: 'ps-1',
        pembuat: 'Auditor',
        keputusan: 10,
        keputusanLabel: 'Diajukan',
        tanggal: '2026-04-05',
        waktuAsli: '2026-04-05',
        catatan: 'Alasan penghapusan: Duplikat penugasan',
      },
    ]

    expect(adalahHapusPenugasan(persetujuan)).toBe(true)
    const hasil = await muatDetailPengajuanPreview(
      persetujuan,
      log,
      makeSource({ listRiwayatPenugasan: vi.fn().mockResolvedValue([arsip]) }),
    )
    expect(hasil.kind).toBe('penugasan')
    if (hasil.kind !== 'penugasan') return
    expect(hasil.penugasan.id).toBe('p-del')
    expect(hasil.catatanPengajuan).toBe('Alasan penghapusan: Duplikat penugasan')
  })

  it('memuat detail preview Extend Deadline penugasan dan langkah beserta metadatanya', async () => {
    const penugasan: PenugasanRecord = {
      id: 'p-ext',
      nama: 'Audit Cabang Ketapang',
      jenis: 10,
      auditee: 'Cabang Ketapang',
      mulai: '2026-04-01',
      rencanaSelesai: '2026-06-30',
      statusPersetujuan: 30,
      picAuditee: 'GM Ketapang',
      biaya: null,
      itemRenstraId: null,
      itemRenstraJudul: '—',
      anggota: [],
    }
    const langkah: LangkahDetail = {
      id: 'l-ext',
      kode: '6.2.1',
      rincian: 'Pengujian lapangan',
      deliverable: 'KKA',
      fase: 'Pelaksanaan',
      kelompokPersetujuan: '-',
      urutanFase: 2,
      urutanLangkah: 1,
      perluPersetujuan: true,
      statusPersetujuan: 0,
      rencanaSelesai: '2026-06-15',
      realisasiSelesai: null,
      realisasiSelesaiUpload: null,
      penandaQa: false,
      tanggalQa: null,
      petugasQaId: '',
      ringkasanOutput: '',
      lampiran: [],
      output: [],
      komentar: [],
    }

    const psPenugasan = basePersetujuan({
      jenisDokumen: 30,
      penugasanId: 'p-ext',
      judul: `${PREFIKS_EXTEND_PENUGASAN} Audit Cabang Ketapang`,
    })
    expect(adalahExtendPenugasan(psPenugasan)).toBe(true)
    const hasilPenugasan = await muatDetailPengajuanPreview(
      psPenugasan,
      [
        {
          id: 'lg-ext-1',
          persetujuanId: 'ps-1',
          pembuat: 'Auditor',
          keputusan: 10,
          keputusanLabel: 'Diajukan',
          tanggal: '2026-07-02',
          waktuAsli: '2026-07-02',
          catatan: formatCatatanExtend({
            mode: 'penugasan',
            tanggalBaru: '2026-08-31',
            ikutLangkah: true,
            deadlineLama: '2026-06-30',
            alasan: 'Tambahan sampel transaksi',
          }),
        },
      ],
      makeSource({ listPenugasan: vi.fn().mockResolvedValue([penugasan]) }),
    )
    expect(hasilPenugasan.kind).toBe('extendDeadline')
    if (hasilPenugasan.kind === 'extendDeadline') {
      expect(hasilPenugasan.meta?.mode).toBe('penugasan')
      expect(hasilPenugasan.meta?.tanggalBaru).toBe('2026-08-31')
      expect(hasilPenugasan.meta?.alasan).toBe('Tambahan sampel transaksi')
    }

    const psLangkah = basePersetujuan({
      jenisDokumen: 30,
      penugasanId: 'p-ext',
      langkahId: 'l-ext',
      judul: `${PREFIKS_EXTEND_LANGKAH} 6.2.1 · Audit Cabang Ketapang`,
    })
    expect(adalahExtendLangkah(psLangkah)).toBe(true)
    const hasilLangkah = await muatDetailPengajuanPreview(
      psLangkah,
      [
        {
          id: 'lg-ext-2',
          persetujuanId: 'ps-1',
          pembuat: 'Auditor',
          keputusan: 10,
          keputusanLabel: 'Diajukan',
          tanggal: '2026-07-02',
          waktuAsli: '2026-07-02',
          catatan: formatCatatanExtend({
            mode: 'langkah',
            langkahId: 'l-ext',
            langkahKode: '6.2.1',
            tanggalBaru: '2026-07-25',
            deadlineLama: '2026-06-15',
            alasan: 'Jadwal wawancara auditee bergeser',
          }),
        },
      ],
      makeSource({
        listPenugasan: vi.fn().mockResolvedValue([penugasan]),
        loadPenugasanDetail: vi.fn().mockResolvedValue({ langkah: [langkah], temuan: [] }),
      }),
    )
    expect(hasilLangkah.kind).toBe('extendDeadline')
    if (hasilLangkah.kind === 'extendDeadline') {
      expect(hasilLangkah.langkah?.id).toBe('l-ext')
      expect(hasilLangkah.meta?.mode).toBe('langkah')
      expect(hasilLangkah.meta?.tanggalBaru).toBe('2026-07-25')
    }
  })
})
