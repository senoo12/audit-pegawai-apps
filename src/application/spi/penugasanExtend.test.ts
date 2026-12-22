import { describe, expect, it, vi } from 'vitest'
import { SpiApprovalService, SPI_JENIS_DOKUMEN, SPI_JENIS_PENUGASAN } from './SpiApprovalService'
import { SpiDataService } from './SpiDataService'
import {
  KUNCI_EXTEND_DEADLINE,
  PREFIKS_EXTEND_LANGKAH,
  PREFIKS_EXTEND_PENUGASAN,
  adalahErrorKunciAlternatifRenstra,
  adalahExtendDeadline,
  adalahExtendLangkah,
  adalahExtendPenugasan,
  bangunPayloadLangkahExtend,
  bangunPayloadPenugasanExtend,
  bersihkanCatatanExtend,
  formatCatatanExtend,
  hitungRencanaSelesaiLangkahExtend,
  namaFileBuktiBiayaDariBytes,
  parseCatatanExtend,
  pengajuanExtendLangkahAktif,
  pengajuanExtendPenugasanAktif,
  penugasanSudahExtendIds,
  statusLangkahUntukSalinan,
  statusTemuanUntukSalinan,
  type SumberLangkahExtend,
  type SumberPenugasanExtend,
} from './penugasanExtend'
import { SPI_KUNCI_UMUM, type ExtendPenugasanResult, type SpiApprovalRepository, type SpiDataRepository } from './spiTypes'

const SUMBER_PENUGASAN: SumberPenugasanExtend = {
  nama: 'Assurance Tata Kelola TI',
  jenis: 10,
  auditee: 'Divisi TI',
  picAuditee: 'Kepala Divisi TI',
  mulai: '2026-04-01',
  statusPersetujuan: 30,
  biaya: 125000000,
  itemRenstraId: 'ri-101',
}

const SUMBER_LANGKAH: SumberLangkahExtend = {
  id: 'l-1',
  kode: '6.1.10',
  rincian: 'Pembuatan KAK & RKA',
  deliverable: 'Dokumen pre-audit',
  fase: 'Perencanaan Penugasan Audit',
  kelompokPersetujuan: 'Kelompok A',
  subKegiatanDari: '6.1',
  urutanFase: 1,
  urutanLangkah: 1,
  perluPersetujuan: true,
  statusPersetujuan: 20,
  rencanaSelesai: '2026-06-30',
  realisasiSelesai: '',
  penandaQa: true,
  tanggalQa: '2026-06-15',
  petugasQaId: 'peg-qa-1',
  ringkasanOutput: 'Ringkasan dokumen pre-audit',
}

describe('bangunPayloadPenugasanExtend', () => {
  it('menyalin seluruh isi penugasan sumber dan hanya mengubah deadline', () => {
    const payload = bangunPayloadPenugasanExtend(SUMBER_PENUGASAN, '2026-08-31')
    expect(payload).toEqual({
      asdp_spi_nama_penugasan: 'Assurance Tata Kelola TI',
      asdp_spi_jenis: 10,
      asdp_spi_auditee: 'Divisi TI',
      asdp_spi_pic_auditee: 'Kepala Divisi TI',
      asdp_spi_mulai: '2026-04-01',
      asdp_spi_rencana_selesai: '2026-08-31',
      asdp_spi_status_persetujuan: 30,
      asdp_spi_realisasi_biaya: 125000000,
      'asdp_spi_item_renstra@odata.bind': '/asdp_spi_renstra_items(ri-101)',
      statecode: 0,
    })
  })

  it('melepas bind item_renstra bila sertakanItemRenstra=false (fallback Alternate Key)', () => {
    const payload = bangunPayloadPenugasanExtend(SUMBER_PENUGASAN, '2026-08-31', {
      sertakanItemRenstra: false,
    })
    expect(payload['asdp_spi_item_renstra@odata.bind']).toBeUndefined()
    expect(payload.asdp_spi_rencana_selesai).toBe('2026-08-31')
    expect(payload.asdp_spi_nama_penugasan).toBe('Assurance Tata Kelola TI')
  })
})

describe('hitungRencanaSelesaiLangkahExtend & bangunPayloadLangkahExtend', () => {
  it('memperpanjang langkah terlambat yang belum selesai bila opsi aktif', () => {
    const hasil = hitungRencanaSelesaiLangkahExtend({
      rencanaSelesai: '2026-06-30',
      realisasiSelesai: '',
      rencanaSelesaiBaru: '2026-08-31',
      perpanjangLangkahTerlambat: true,
      hariIni: '2026-07-05',
    })
    expect(hasil).toEqual({ rencanaSelesai: '2026-08-31', diperpanjang: true })
  })

  it('tidak mengubah rencana selesai langkah yang sudah selesai (punya realisasiSelesai)', () => {
    const hasil = hitungRencanaSelesaiLangkahExtend({
      rencanaSelesai: '2026-05-15',
      realisasiSelesai: '2026-05-10',
      rencanaSelesaiBaru: '2026-08-31',
      perpanjangLangkahTerlambat: true,
      hariIni: '2026-07-05',
    })
    expect(hasil).toEqual({ rencanaSelesai: '2026-05-15', diperpanjang: false })
  })

  it('tidak mengubah rencana selesai langkah yang belum terlambat atau saat opsi nonaktif', () => {
    expect(
      hitungRencanaSelesaiLangkahExtend({
        rencanaSelesai: '2026-07-20',
        realisasiSelesai: '',
        rencanaSelesaiBaru: '2026-08-31',
        perpanjangLangkahTerlambat: true,
        hariIni: '2026-07-05',
      }),
    ).toEqual({ rencanaSelesai: '2026-07-20', diperpanjang: false })

    expect(
      hitungRencanaSelesaiLangkahExtend({
        rencanaSelesai: '2026-06-30',
        realisasiSelesai: '',
        rencanaSelesaiBaru: '2026-08-31',
        perpanjangLangkahTerlambat: false,
        hariIni: '2026-07-05',
      }),
    ).toEqual({ rencanaSelesai: '2026-06-30', diperpanjang: false })
  })

  it('menyalin seluruh atribut langkah (termasuk QA & ringkasan output) ke penugasan baru', () => {
    const { record, diperpanjang } = bangunPayloadLangkahExtend({
      sumber: SUMBER_LANGKAH,
      newPenugasanId: 'pen-baru',
      urutanLangkah: 1,
      rencanaSelesaiBaru: '2026-08-31',
      perpanjangLangkahTerlambat: true,
      hariIni: '2026-07-05',
    })
    expect(diperpanjang).toBe(true)
    expect(record).toMatchObject({
      asdp_spi_kode: '6.1.10',
      asdp_spi_rincian_prosedur: 'Pembuatan KAK & RKA',
      asdp_spi_deliverable: 'Dokumen pre-audit',
      asdp_spi_fase: 'Perencanaan Penugasan Audit',
      asdp_spi_kelompok_persetujuan: 'Kelompok A',
      asdp_spi_sub_kegiatan_dari: '6.1',
      asdp_spi_urutan_fase: 1,
      asdp_spi_urutan_langkah: 1,
      asdp_spi_perlu_persetujuan: true,
      asdp_spi_status_persetujuan: 20,
      asdp_spi_rencana_selesai: '2026-08-31',
      asdp_spi_penanda_qa: true,
      asdp_spi_tanggal_qa: '2026-06-15',
      'asdp_spi_petugas_qa@odata.bind': '/asdp_spi_pegawais(peg-qa-1)',
      asdp_spi_ringkasan_output: 'Ringkasan dokumen pre-audit',
      'asdp_spi_penugasan@odata.bind': '/asdp_spi_penugasans(pen-baru)',
      statecode: 0,
    })
  })
})

describe('helper status, deteksi alternate key, dan nama file bukti biaya', () => {
  it('mereset status persetujuan yang sedang berjalan pada salinan agar tidak terkunci', () => {
    expect(statusLangkahUntukSalinan(10)).toBe(0)
    expect(statusLangkahUntukSalinan(20)).toBe(20)
    expect(statusLangkahUntukSalinan(30)).toBe(30)
    expect(statusTemuanUntukSalinan(30)).toBe(20)
    expect(statusTemuanUntukSalinan(10)).toBe(10)
    expect(statusTemuanUntukSalinan(40)).toBe(40)
  })

  it('mendeteksi galat kunci alternatif item_renstra', () => {
    expect(adalahErrorKunciAlternatifRenstra(new Error('0x80060892 DuplicateRecordEntityKey'))).toBe(true)
    expect(adalahErrorKunciAlternatifRenstra(new Error('Kunci alternatif item_renstra gagal'))).toBe(true)
    expect(adalahErrorKunciAlternatifRenstra(new Error('Network timeout'))).toBe(false)
  })

  it('mengenali ekstensi berkas bukti biaya dari magic bytes', () => {
    expect(namaFileBuktiBiayaDariBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBe('bukti-realisasi-biaya.pdf')
    expect(namaFileBuktiBiayaDariBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe('bukti-realisasi-biaya.png')
    expect(namaFileBuktiBiayaDariBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('bukti-realisasi-biaya.jpg')
    expect(namaFileBuktiBiayaDariBytes(new Uint8Array([0x00, 0x01]))).toBe('bukti-realisasi-biaya.pdf')
  })
})

describe('SpiDataService.extendPenugasanDeadline', () => {
  it('meneruskan hasil extend (ID penugasan baru & ringkasan salinan)', async () => {
    const hasilMock: ExtendPenugasanResult = {
      newPenugasanId: 'pen-extend-1',
      langkahDiperpanjang: 4,
      relasiRenstraDilepas: true,
    }
    const extendPenugasanDeadline = vi.fn().mockResolvedValue(hasilMock)
    const repo = { extendPenugasanDeadline } as unknown as SpiDataRepository
    const service = new SpiDataService(repo)

    const hasil = await service.extendPenugasanDeadline('pen-lama-1', '2026-08-31', true, '2026-07-05')
    expect(hasil).toEqual(hasilMock)
    expect(extendPenugasanDeadline).toHaveBeenCalledWith('pen-lama-1', '2026-08-31', true, '2026-07-05')
  })

  it('menolak ajukanExtendDeadline bila tahap persetujuan kosong dan meneruskan ke repo bila terisi', async () => {
    const ajukanExtendDeadline = vi.fn().mockResolvedValue(undefined)
    const repo = { ajukanExtendDeadline } as unknown as SpiDataRepository
    const service = new SpiDataService(repo)

    await expect(
      service.ajukanExtendDeadline({
        penugasanId: 'pen-1',
        judul: `${PREFIKS_EXTEND_PENUGASAN} Audit TI`,
        tanggal: '2026-07-05',
        pembuat: 'Auditor',
        catatan: 'alasan',
        tahap: [],
      }),
    ).rejects.toThrow(/Alur Persetujuan/i)

    await service.ajukanExtendDeadline({
      penugasanId: 'pen-1',
      judul: `${PREFIKS_EXTEND_PENUGASAN} Audit TI`,
      tanggal: '2026-07-05',
      pembuat: 'Auditor',
      catatan: 'alasan',
      tahap: [{ urutan: 1, peranId: 'role-kspi', nama: 'Kepala SPI' }],
    })
    expect(ajukanExtendDeadline).toHaveBeenCalledTimes(1)
  })
})

describe('prosedur persetujuan Extend Deadline (catatan, status mati/aktif, alur & larangan)', () => {
  it('round-trip formatCatatanExtend & parseCatatanExtend untuk penugasan dan langkah', () => {
    const catatanPenugasan = formatCatatanExtend(
      {
        mode: 'penugasan',
        tanggalBaru: '2026-09-15',
        ikutLangkah: true,
        deadlineLama: '2026-07-31',
        alasan: 'Menunggu data pendukung dari cabang',
      },
      'Budi',
    )
    expect(parseCatatanExtend(catatanPenugasan)).toEqual({
      mode: 'penugasan',
      tanggalBaru: '2026-09-15',
      ikutLangkah: true,
      deadlineLama: '2026-07-31',
      alasan: 'Menunggu data pendukung dari cabang',
    })
    expect(bersihkanCatatanExtend(catatanPenugasan)).not.toContain('[EXTEND_META]')
    expect(bersihkanCatatanExtend(catatanPenugasan)).toContain('Alasan extend (diajukan oleh Budi)')

    const catatanLangkah = formatCatatanExtend({
      mode: 'langkah',
      langkahId: 'l-99',
      langkahKode: '6.2.1',
      tanggalBaru: '2026-08-20',
      deadlineLama: '2026-07-10',
      rencanaPenugasanSaatIni: '2026-08-10',
      alasan: 'Klarifikasi auditee mundur',
    })
    expect(parseCatatanExtend(catatanLangkah)).toEqual({
      mode: 'langkah',
      langkahId: 'l-99',
      langkahKode: '6.2.1',
      tanggalBaru: '2026-08-20',
      deadlineLama: '2026-07-10',
      rencanaPenugasanSaatIni: '2026-08-10',
      alasan: 'Klarifikasi auditee mundur',
    })
  })

  it('menandai penugasan lama yang sudah disetujui extend-nya (deadline mati) dan mendeteksi pengajuan aktif', () => {
    const daftar = [
      { id: 'ps-1', penugasanId: 'p-lama', langkahId: null, judul: `${PREFIKS_EXTEND_PENUGASAN} Audit A`, status: 20, tanggalDiajukan: '2026-07-01' },
      { id: 'ps-2', penugasanId: 'p-proses', langkahId: null, judul: `${PREFIKS_EXTEND_PENUGASAN} Audit B`, status: 10, tanggalDiajukan: '2026-07-02' },
      { id: 'ps-3', penugasanId: 'p-ditolak', langkahId: null, judul: `${PREFIKS_EXTEND_PENUGASAN} Audit C`, status: 30, tanggalDiajukan: '2026-07-03' },
      { id: 'ps-4', penugasanId: 'p-langkah', langkahId: 'l-1', judul: `${PREFIKS_EXTEND_LANGKAH} 6.1 · Audit D`, status: 10, tanggalDiajukan: '2026-07-04' },
    ]
    expect(adalahExtendPenugasan(daftar[0])).toBe(true)
    expect(adalahExtendLangkah(daftar[3])).toBe(true)
    expect(adalahExtendDeadline(daftar[3])).toBe(true)

    const sudahExtend = penugasanSudahExtendIds(daftar)
    expect(sudahExtend.has('p-lama')).toBe(true)
    expect(sudahExtend.has('p-proses')).toBe(false)
    expect(sudahExtend.has('p-ditolak')).toBe(false)
    expect(sudahExtend.has('p-langkah')).toBe(false)

    expect(pengajuanExtendPenugasanAktif(daftar, 'p-proses')?.id).toBe('ps-2')
    expect(pengajuanExtendPenugasanAktif(daftar, 'p-lama')).toBeNull()
    expect(pengajuanExtendLangkahAktif(daftar, 'p-langkah', 'l-1')?.id).toBe('ps-4')
    expect(pengajuanExtendLangkahAktif(daftar, 'p-langkah', 'l-2')).toBeNull()
  })

  it('memilih alur khusus jenis penugasan atau fallback ke alur umum, serta memisahkan larangan pengaju Extend Deadline', async () => {
    const repo = {
      load: vi.fn().mockResolvedValue([
        {
          id: 's-umum',
          namaAturan: 'Penugasan||EXTEND_DEADLINE|1',
          urutan: 1,
          jenisDokumen: SPI_JENIS_DOKUMEN.penugasan,
          jenisPenugasan: null,
          peranPenyetuju: 'Kepala SPI',
          peranId: 'r-kspi',
          kunciBlok: KUNCI_EXTEND_DEADLINE,
        },
        {
          id: 's-inv',
          namaAturan: 'Penugasan|Investigatif|EXTEND_DEADLINE|1',
          urutan: 1,
          jenisDokumen: SPI_JENIS_DOKUMEN.penugasan,
          jenisPenugasan: SPI_JENIS_PENUGASAN.investigatif,
          peranPenyetuju: 'Pengendali Mutu',
          peranId: 'r-pm',
          kunciBlok: KUNCI_EXTEND_DEADLINE,
        },
      ]),
      loadLarangan: vi.fn().mockResolvedValue([
        { id: 'lar-1', jenisDokumen: SPI_JENIS_DOKUMEN.penugasan, peranId: 'r-auditor', kunciBlok: KUNCI_EXTEND_DEADLINE },
        { id: 'lar-2', jenisDokumen: SPI_JENIS_DOKUMEN.penugasan, peranId: 'r-lain', kunciBlok: SPI_KUNCI_UMUM },
      ]),
    } as unknown as SpiApprovalRepository

    const service = new SpiApprovalService(repo)
    await service.load()

    expect(service.flowExtendDeadline(SPI_JENIS_PENUGASAN.assurance).map((s) => s.peranId)).toEqual(['r-kspi'])
    expect(service.flowExtendDeadline(SPI_JENIS_PENUGASAN.investigatif).map((s) => s.peranId)).toEqual(['r-pm'])

    service.setPeranSaatIni({ id: 'r-auditor' })
    expect(service.bolehMengajukanExtendDeadline()).toBe(false)
    // Larangan Extend Deadline tidak melarang pengajuan Penugasan biasa.
    expect(service.bolehMengajukan(SPI_JENIS_DOKUMEN.penugasan)).toBe(true)

    service.setPeranSaatIni({ id: 'r-lain' })
    expect(service.bolehMengajukanExtendDeadline()).toBe(true)
    expect(service.bolehMengajukan(SPI_JENIS_DOKUMEN.penugasan)).toBe(false)
  })
})
