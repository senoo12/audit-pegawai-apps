import { useCallback, useEffect, useState } from 'react'
import type { PegawaiOption, PenugasanRecord, PeranTimOption } from '../../application/spi/spiTypes'
import { riwayatKonfigurasiService } from '../../application/spi/RiwayatKonfigurasiService'
import { spiDataService } from '../../infrastructure/container'
import { paginateItems } from '../components/pagination'
import { TablePagination } from '../components/TablePagination'

interface PegawaiPeranTimPanelProps {
  canEdit: boolean
}

type Jenis = 'pegawai' | 'peranTim'

function messageOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : String(error)
}

export default function PegawaiPeranTimPanel({ canEdit }: PegawaiPeranTimPanelProps) {
  const [pegawai, setPegawai] = useState<PegawaiOption[]>([])
  const [peranTim, setPeranTim] = useState<PeranTimOption[]>([])
  const [penugasan, setPenugasan] = useState<PenugasanRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<{ jenis: Jenis; nama: string } | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [pagePegawai, setPagePegawai] = useState(1)
  const [pageSizePegawai, setPageSizePegawai] = useState(8)
  const [pagePeran, setPagePeran] = useState(1)
  const [pageSizePeran, setPageSizePeran] = useState(8)

  const muat = useCallback(async () => {
    const [listPegawai, listPeran, listPenugasan] = await Promise.all([
      spiDataService.listPegawaiOptions(),
      spiDataService.listPeranTimOptions(),
      spiDataService.listPenugasan(),
    ])
    setPegawai(listPegawai)
    setPeranTim(listPeran)
    setPenugasan(listPenugasan)
  }, [])

  useEffect(() => {
    let active = true
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void muat()
      .catch((err: unknown) => {
        if (active) setError(`Gagal memuat data: ${messageOf(err)}`)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [muat])

  const run = async (action: () => Promise<void>): Promise<boolean> => {
    setBusy(true)
    setError(null)
    try {
      await action()
      await muat()
      return true
    } catch (err) {
      setError(messageOf(err))
      return false
    } finally {
      setBusy(false)
    }
  }

  const bukaForm = (jenis: Jenis) => {
    setFormError(null)
    setForm({ jenis, nama: '' })
  }

  const simpan = async () => {
    if (!form) return
    const nama = form.nama.trim()
    if (!nama) return setFormError('Nama wajib diisi.')
    if (nama.length > 100) return setFormError('Nama maksimal 100 karakter.')
    const daftar = form.jenis === 'pegawai' ? pegawai : peranTim
    if (daftar.some((item) => item.nama.trim().toLowerCase() === nama.toLowerCase())) {
      return setFormError(form.jenis === 'pegawai' ? 'Sudah ada pegawai dengan nama ini.' : 'Sudah ada peran tim dengan nama ini.')
    }
    const ok = await run(() =>
      form.jenis === 'pegawai' ? spiDataService.createPegawai(nama) : spiDataService.createPeranTim(nama),
    )
    if (ok) {
      riwayatKonfigurasiService.catat({
        area: 'Pegawai & Peran Tim',
        aksi: form.jenis === 'pegawai' ? 'Tambah pegawai' : 'Tambah peran tim',
        ringkasan: form.jenis === 'pegawai'
          ? `Pegawai baru ditambahkan: ${nama}`
          : `Peran tim baru ditambahkan: ${nama}`,
        detail: [
          {
            label: form.jenis === 'pegawai' ? 'Pegawai baru' : 'Peran tim baru',
            sesudah: nama,
          },
        ],
      })
      setForm(null)
    }
  }

  const hapusPegawai = (item: PegawaiOption) => {
    const dipakai = penugasan.filter((p) => p.anggota.some((a) => a.pegawaiId === item.id))
    if (dipakai.length > 0) {
      setError(`${item.nama} masih menjadi anggota tim di ${dipakai.length} penugasan. Keluarkan dari tim dulu.`)
      return
    }
    const peringatan = item.emailLogin ? ` Pegawai ini terhubung ke akun login (${item.emailLogin}); akun itu akan kehilangan peran dari tabel Pegawai.` : ''
    if (!window.confirm(`Hapus pegawai "${item.nama}"?${peringatan}`)) return
    void run(() => spiDataService.deletePegawai(item.id)).then((ok) => {
      if (ok) {
        riwayatKonfigurasiService.catat({
          area: 'Pegawai & Peran Tim',
          aksi: 'Hapus pegawai',
          ringkasan: `Pegawai "${item.nama}" dihapus`,
          detail: [
            { label: 'Pegawai dihapus', sebelum: item.nama },
            ...(item.emailLogin ? [{ label: 'Email login terkait', keterangan: item.emailLogin }] : []),
          ],
        })
      }
    })
  }

  const hapusPeranTim = (item: PeranTimOption) => {
    const dipakai = penugasan.filter((p) => p.anggota.some((a) => a.peranTimId === item.id)).length
    if (dipakai > 0) {
      setError(`Peran "${item.nama}" masih dipakai di ${dipakai} penugasan. Ganti perannya dulu.`)
      return
    }
    if (!window.confirm(`Hapus peran tim "${item.nama}"?`)) return
    void run(() => spiDataService.deletePeranTim(item.id)).then((ok) => {
      if (ok) {
        riwayatKonfigurasiService.catat({
          area: 'Pegawai & Peran Tim',
          aksi: 'Hapus peran tim',
          ringkasan: `Peran tim "${item.nama}" dihapus`,
          detail: [{ label: 'Peran tim dihapus', sebelum: item.nama }],
        })
      }
    })
  }

  const pagedPegawai = paginateItems(pegawai, pagePegawai, pageSizePegawai)
  const pagedPeran = paginateItems(peranTim, pagePeran, pageSizePeran)

  return (
    <>
      {error && <div className="renstra-alert" role="alert">{error}</div>}
      {loading && <p className="renstra-muted">Memuat…</p>}

      <div className="pt-grid">
        <section className="pp-card pt-card">
          <div className="pt-head">
            <div>
              <h2>Pegawai</h2>
              <p className="renstra-muted">Muncul sebagai pilihan anggota tim penugasan.</p>
            </div>
            {canEdit && <button type="button" className="renstra-new pt-tambah" disabled={busy} onClick={() => bukaForm('pegawai')}>Tambah</button>}
          </div>
          <ul className="pt-list">
            {pagedPegawai.items.map((item) => (
              <li key={item.id}>
                <span>{item.nama}</span>
                {canEdit && <button type="button" className="renstra-btn renstra-btn--danger" disabled={busy} onClick={() => hapusPegawai(item)}>Hapus</button>}
              </li>
            ))}
            {pegawai.length === 0 && !loading && <li className="renstra-muted">Belum ada pegawai.</li>}
          </ul>
          <TablePagination
            totalItems={pegawai.length}
            page={pagedPegawai.safePage}
            pageSize={pageSizePegawai}
            onPageChange={setPagePegawai}
            onPageSizeChange={setPageSizePegawai}
            itemLabel="pegawai"
          />
        </section>

        <section className="pp-card pt-card pt-card--peran">
          <div className="pt-head">
            <div>
              <h2>Peran dalam tim penugasan</h2>
              <p className="renstra-muted">Muncul di form tim penugasan.</p>
            </div>
            {canEdit && <button type="button" className="renstra-new pt-tambah" disabled={busy} onClick={() => bukaForm('peranTim')}>Tambah</button>}
          </div>
          <ul className="pt-list">
            {pagedPeran.items.map((item) => (
              <li key={item.id} className={item.penandaQa ? 'pt-sistem' : ''}>
                {item.penandaQa ? (
                  <div>
                    <div>{item.nama}</div>
                    <small className="renstra-muted">Dipakai untuk penanda QA, tidak dapat dihapus.</small>
                  </div>
                ) : (
                  <>
                    <span>{item.nama}</span>
                    {canEdit && <button type="button" className="renstra-btn renstra-btn--danger" disabled={busy} onClick={() => hapusPeranTim(item)}>Hapus</button>}
                  </>
                )}
              </li>
            ))}
            {peranTim.length === 0 && !loading && <li className="renstra-muted">Belum ada peran tim.</li>}
          </ul>
          <TablePagination
            totalItems={peranTim.length}
            page={pagedPeran.safePage}
            pageSize={pageSizePeran}
            onPageChange={setPagePeran}
            onPageSizeChange={setPageSizePeran}
            itemLabel="peran tim"
          />
        </section>
      </div>

      {form && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label={form.jenis === 'pegawai' ? 'Tambah pegawai' : 'Tambah peran tim'}>
          <div className="modal au-modal">
            <div className="au-modal__head">
              <h2>{form.jenis === 'pegawai' ? 'Tambah pegawai' : 'Tambah peran tim'}</h2>
              <button type="button" className="renstra-btn renstra-btn--lg" disabled={busy} onClick={() => setForm(null)}>Tutup</button>
            </div>
            <label className="au-field au-field--full">{form.jenis === 'pegawai' ? 'Nama pegawai' : 'Nama peran tim'}
              <input value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} />
            </label>
            {formError && <span className="au-error au-field--full" role="alert">{formError}</span>}
            <div className="au-modal__actions">
              <button type="button" className="renstra-btn renstra-btn--lg" disabled={busy} onClick={() => setForm(null)}>Batal</button>
              <button type="button" className="renstra-new" disabled={busy} onClick={() => void simpan()}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
