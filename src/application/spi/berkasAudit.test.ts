import { describe, expect, it } from 'vitest'
import {
  bangunBerkasAudit,
  bisaLihatBerkas,
  labelStatusHapusBerkas,
  pisahkanBerkasAudit,
  statusHapusBerkas,
} from './berkasAudit'

describe('berkasAudit', () => {
  it('memisahkan berkas aktif, berkas soft-deleted, dan berkas dari penugasan yang dihapus beserta nama penugasannya', () => {
    const hasil = bangunBerkasAudit({
      berkas: [
        {
          id: 'b-aktif',
          nama: 'nota-dinas.pdf',
          jenis: 10,
          langkahId: 'l-1',
          tindakLanjutId: null,
          statecode: 0,
          createdOn: '2026-04-01T08:00:00Z',
        },
        {
          id: 'b-soft-del',
          nama: 'draf-lama.docx',
          jenis: 20,
          langkahId: 'l-1',
          tindakLanjutId: null,
          statecode: 1,
          createdOn: '2026-04-02T08:00:00Z',
          modifiedOn: '2026-04-05T10:00:00Z',
        },
        {
          id: 'b-penugasan-del',
          nama: 'laporan-audit.xlsx',
          jenis: 20,
          langkahId: 'l-2',
          tindakLanjutId: null,
          statecode: 0,
          createdOn: '2026-03-10T08:00:00Z',
        },
        {
          id: 'b-keduanya-del',
          nama: 'lampiran-lama.pdf',
          jenis: 10,
          langkahId: 'l-2',
          tindakLanjutId: null,
          statecode: 1,
          createdOn: '2026-03-09T08:00:00Z',
          modifiedOn: '2026-04-06T09:00:00Z',
        },
      ],
      langkah: [
        { id: 'l-1', kode: 'A1', rincian: 'Persiapan audit', penugasanId: 'p-aktif' },
        { id: 'l-2', kode: 'B2', rincian: 'Pelaporan akhir', penugasanId: 'p-hapus' },
      ],
      tindakLanjut: [],
      temuan: [],
      penugasan: [
        { id: 'p-aktif', nama: 'Audit Operasional Cabang Merak', statecode: 0 },
        {
          id: 'p-hapus',
          nama: 'Audit Pengadaan 2025',
          statecode: 1,
          modifiedOn: '2026-04-04T12:00:00Z',
        },
      ],
      riwayatHapusBerkas: (id) =>
        id === 'b-soft-del' ? { tanggal: '2026-04-05T10:05:00Z', nama: 'Andi Auditor' } : null,
      riwayatHapusPenugasan: (id) =>
        id === 'p-hapus' ? { tanggal: '2026-04-04T12:05:00Z', nama: 'Budi (disetujui Kadiv)' } : null,
    })

    const { aktif, riwayat } = pisahkanBerkasAudit(hasil)

    expect(aktif).toHaveLength(1)
    expect(aktif[0]).toMatchObject({
      id: 'b-aktif',
      penugasanId: 'p-aktif',
      penugasanNama: 'Audit Operasional Cabang Merak',
      berkasDihapus: false,
      penugasanDihapus: false,
    })
    expect(bisaLihatBerkas(aktif[0])).toBe(true)

    // Riwayat diurutkan terbaru lebih dulu.
    expect(riwayat.map((item) => item.id)).toEqual(['b-keduanya-del', 'b-soft-del', 'b-penugasan-del'])

    const softDel = riwayat.find((item) => item.id === 'b-soft-del')!
    expect(softDel).toMatchObject({
      penugasanNama: 'Audit Operasional Cabang Merak',
      berkasDihapus: true,
      penugasanDihapus: false,
      tanggalDihapus: '2026-04-05T10:05:00Z',
      namaPenghapus: 'Andi Auditor',
    })
    expect(statusHapusBerkas(softDel)).toBe('berkas')
    expect(labelStatusHapusBerkas(statusHapusBerkas(softDel))).toBe('Berkas dihapus')
    expect(bisaLihatBerkas(softDel)).toBe(true)

    const penugasanDel = riwayat.find((item) => item.id === 'b-penugasan-del')!
    expect(penugasanDel).toMatchObject({
      penugasanId: 'p-hapus',
      penugasanNama: 'Audit Pengadaan 2025',
      berkasDihapus: false,
      penugasanDihapus: true,
      tanggalDihapus: '2026-04-04T12:05:00Z',
      namaPenghapus: 'Budi (disetujui Kadiv)',
    })
    expect(statusHapusBerkas(penugasanDel)).toBe('penugasan')
    expect(labelStatusHapusBerkas(statusHapusBerkas(penugasanDel))).toBe('Penugasan dihapus')
    expect(bisaLihatBerkas(penugasanDel)).toBe(true)

    const keduanyaDel = riwayat.find((item) => item.id === 'b-keduanya-del')!
    expect(statusHapusBerkas(keduanyaDel)).toBe('berkas_dan_penugasan')
    expect(labelStatusHapusBerkas(statusHapusBerkas(keduanyaDel))).toBe('Berkas & penugasan dihapus')
    expect(keduanyaDel.penugasanNama).toBe('Audit Pengadaan 2025')
    expect(keduanyaDel.namaPenghapus).toBe('Budi (disetujui Kadiv)')
  })

  it('menghubungkan bukti tindak lanjut ke nama penugasan yang dihapus dan menonaktifkan Lihat bila tanpa penugasan', () => {
    const hasil = bangunBerkasAudit({
      berkas: [
        {
          id: 'b-bukti',
          nama: 'bukti-tl.pdf',
          jenis: 30,
          langkahId: null,
          tindakLanjutId: 'tl-1',
          statecode: 0,
        },
        {
          id: 'b-yatim',
          nama: 'tanpa-penugasan.pdf',
          jenis: 10,
          langkahId: null,
          tindakLanjutId: null,
          statecode: 0,
        },
      ],
      langkah: [],
      tindakLanjut: [{ id: 'tl-1', temuanId: 'tm-1' }],
      temuan: [{ id: 'tm-1', kode: 'T-01', judul: 'Pengendalian akses', penugasanId: 'p-del' }],
      penugasan: [
        { id: 'p-del', nama: 'Audit TI Pelabuhan', statecode: 1, modifiedOn: '2026-04-07T07:00:00Z' },
      ],
    })

    const bukti = hasil.find((item) => item.id === 'b-bukti')!
    expect(bukti.penugasanNama).toBe('Audit TI Pelabuhan')
    expect(bukti.penugasanDihapus).toBe(true)
    expect(bukti.temuanLabel).toBe('Temuan T-01 Pengendalian akses')
    expect(bukti.tanggalDihapus).toBe('2026-04-07T07:00:00Z')
    expect(bukti.namaPenghapus).toBe('Tidak tercatat')
    expect(bisaLihatBerkas(bukti)).toBe(true)

    const yatim = hasil.find((item) => item.id === 'b-yatim')!
    expect(yatim.penugasanId).toBe('')
    expect(yatim.penugasanNama).toBe('—')
    expect(bisaLihatBerkas(yatim)).toBe(false)
  })
})
