import { useCallback, useEffect, useState } from 'react'
import { SPI_LEVEL, SPI_PAGES, type SpiRole } from '../../application/spi/spiTypes'
import { riwayatKonfigurasiService } from '../../application/spi/RiwayatKonfigurasiService'
import { spiAccessService, spiApprovalService } from '../../infrastructure/container'

interface PeranAksesPanelProps {
  canEdit: boolean
  /** Dipanggil setelah akses berubah agar menu dan hak ubah halaman lain dimuat ulang. */
  onAksesBerubah: () => void
}

interface BarisAkses {
  label: string
  halaman: string
  /** Baris Ya/Tidak (tanpa tingkat Lihat). */
  yaTidak?: boolean
}

const BARIS: BarisAkses[] = [
  { label: 'Data Akun', halaman: SPI_PAGES.dataAkun },
  { label: 'Beranda', halaman: SPI_PAGES.beranda },
  { label: 'PKAIT (Program Kerja Audit Internal Tahunan)', halaman: SPI_PAGES.renstra },
  { label: 'Audit Universe', halaman: SPI_PAGES.auditUniverse },
  { label: 'Penugasan', halaman: SPI_PAGES.penugasan },
  { label: 'Berkas Audit', halaman: SPI_PAGES.berkas },
  { label: 'Persetujuan', halaman: SPI_PAGES.persetujuan },
  { label: 'Alur Persetujuan', halaman: SPI_PAGES.alur },
  { label: 'Pengaturan Prosedur', halaman: SPI_PAGES.prosedur },
  { label: 'Generate draf dengan AI', halaman: SPI_PAGES.ai, yaTidak: true },
]

/** Nama peran yang dipakai jembatan akun lama; mengganti namanya memutus jembatan itu. */
const NAMA_JEMBATAN = ['Auditor Tata Kelola', 'Auditor Pelaksana Audit']

function messageOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : String(error)
}

function labelLevel(level: number, yaTidak?: boolean): string {
  if (yaTidak) return level > 0 ? 'Ya' : 'Tidak'
  if (level === SPI_LEVEL.ubah) return 'Ubah'
  if (level === SPI_LEVEL.lihat) return 'Lihat'
  return 'Tidak ada'
}

export default function PeranAksesPanel({ canEdit, onAksesBerubah }: PeranAksesPanelProps) {
  const [, setVersion] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [namaForm, setNamaForm] = useState<{ role: SpiRole | null; nama: string } | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  /** Alasan peran tidak bisa dihapus, ditampilkan tepat di bawah peran itu. */
  const [alasanHapus, setAlasanHapus] = useState<{ roleId: string; pesan: string } | null>(null)

  const refresh = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let active = true
    void Promise.all([spiAccessService.load(true), spiApprovalService.load()])
      .then(() => {
        if (active) refresh()
      })
      .catch((err: unknown) => {
        if (active) setError(`Gagal memuat peran dan akses: ${messageOf(err)}`)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [refresh])

  const roles = spiAccessService.roles()
  const kolom = roles.filter((role) => !role.bawaanSistem)
  const bawaan = roles.filter((role) => role.bawaanSistem)
  const rules = spiAccessService.allRules()

  const levelOf = (role: SpiRole, halaman: string) =>
    rules.find((rule) => rule.peranId === role.id && rule.halaman === halaman)?.level ?? SPI_LEVEL.tidakAda

  const run = async (action: () => Promise<void>): Promise<boolean> => {
    setBusy(true)
    setError(null)
    try {
      await action()
      onAksesBerubah()
      return true
    } catch (err) {
      setError(messageOf(err))
      try {
        await spiAccessService.load(true)
      } catch {
        /* galat muat ulang diabaikan; galat utama sudah tampil */
      }
      return false
    } finally {
      setBusy(false)
      refresh()
    }
  }

  const simpanNama = async () => {
    if (!namaForm) return
    const nama = namaForm.nama.trim()
    if (!nama) return setFormError('Nama peran wajib diisi.')
    if (nama.length > 100) return setFormError('Nama peran maksimal 100 karakter.')
    if (roles.some((role) => role.id !== namaForm.role?.id && role.nama.trim().toLowerCase() === nama.toLowerCase())) {
      return setFormError('Sudah ada peran dengan nama ini.')
    }
    const target = namaForm.role
    if (target && NAMA_JEMBATAN.includes(target.nama) && target.nama !== nama) {
      if (!window.confirm(`"${target.nama}" dipakai untuk mencocokkan akun lama yang belum punya baris Pegawai. Mengganti namanya dapat membuat akun itu kehilangan akses. Lanjutkan?`)) return
    }
    const ok = await run(() => (target ? spiAccessService.ubahNamaPeran(target, nama) : spiAccessService.buatPeran(nama)))
    if (ok) {
      if (target) {
        riwayatKonfigurasiService.catat({
          area: 'Peran & Akses',
          aksi: 'Ubah nama peran',
          ringkasan: `Nama peran diubah: ${target.nama} → ${nama}`,
          detail: [{ label: 'Nama peran', sebelum: target.nama, sesudah: nama }],
        })
      } else {
        riwayatKonfigurasiService.catat({
          area: 'Peran & Akses',
          aksi: 'Tambah peran',
          ringkasan: `Peran baru ditambahkan: ${nama}`,
          detail: [{ label: 'Peran baru', sesudah: nama }],
        })
      }
      setNamaForm(null)
    }
  }

  const hapus = (role: SpiRole) => {
    const dipakaiAlur = spiApprovalService.all().filter((step) => step.peranId === role.id).length
    const pegawai = spiAccessService.jumlahPegawai(role.id)
    const jabatan = spiAccessService.jumlahJabatan(role.id)
    const tolak = (pesan: string) => setAlasanHapus({ roleId: role.id, pesan })
    setAlasanHapus(null)
    if (dipakaiAlur > 0) {
      return tolak(`Peran "${role.nama}" tidak bisa dihapus karena dipakai di ${dipakaiAlur} tahap Alur Persetujuan. Ganti penyetujunya di halaman Alur Persetujuan dulu.`)
    }
    if (pegawai > 0) {
      return tolak(`Peran "${role.nama}" tidak bisa dihapus karena masih dipakai ${pegawai} pegawai (sebagai peran tambahan atau lewat jabatan). Pindahkan pegawainya ke peran lain dulu di Data Akun.`)
    }
    if (jabatan > 0) {
      return tolak(`Peran "${role.nama}" tidak bisa dihapus karena masih dipetakan ke ${jabatan} jabatan. Lepas pemetaannya dulu.`)
    }
    if (!window.confirm(`Hapus peran "${role.nama}" beserta seluruh aturan aksesnya?`)) return
    void run(() => spiAccessService.hapusPeran(role)).then((ok) => {
      if (ok) {
        riwayatKonfigurasiService.catat({
          area: 'Peran & Akses',
          aksi: 'Hapus peran',
          ringkasan: `Peran "${role.nama}" dihapus beserta aturan aksesnya`,
          detail: [
            { label: 'Peran dihapus', sebelum: role.nama },
            { label: 'Dampak', keterangan: 'Seluruh aturan akses halaman milik peran ini ikut dihapus' },
          ],
        })
      }
    })
  }

  return (
    <>
      {error && <div className="renstra-alert" role="alert">{error}</div>}
      {loading && <p className="renstra-muted">Memuat…</p>}

      <p className="renstra-muted pp-catatan">
        Tidak ada = menu tersembunyi. Lihat = menu muncul tetapi tombol tambah, ubah, dan hapus terkunci. Ubah = akses
        penuh. Memutuskan persetujuan mengikuti Alur Persetujuan dan memerlukan akses Ubah pada halaman Persetujuan.
        Superuser selalu beraksesnya penuh.
      </p>

      <div className="pp-akses-grid">
      <section className="pp-card pp-matriks">
        <table className="pp-table">
          <thead>
            <tr>
              <th>Halaman / fitur</th>
              {kolom.map((role) => <th key={role.id}>{role.nama}</th>)}
              {bawaan.map((role) => <th key={role.id}>{role.nama}</th>)}
            </tr>
          </thead>
          <tbody>
            {BARIS.map((baris) => (
              <tr key={baris.halaman}>
                <td className="pp-kode">{baris.label}</td>
                {kolom.map((role) => {
                  const level = levelOf(role, baris.halaman)
                  return (
                    <td key={role.id}>
                      <select
                        className="pn-select pp-level"
                        value={baris.yaTidak ? (level > 0 ? SPI_LEVEL.ubah : SPI_LEVEL.tidakAda) : level}
                        disabled={!canEdit || busy}
                        aria-label={`${baris.label} untuk ${role.nama}`}
                        onChange={(e) => {
                          const baru = Number(e.target.value)
                          const lama = baris.yaTidak ? (level > 0 ? SPI_LEVEL.ubah : SPI_LEVEL.tidakAda) : level
                          void run(() => spiAccessService.aturLevel(role, baris.halaman, baru)).then((ok) => {
                            if (ok) {
                              riwayatKonfigurasiService.catat({
                                area: 'Peran & Akses',
                                aksi: 'Ubah hak akses',
                                ringkasan: `Hak akses ${baris.label} untuk ${role.nama} diubah`,
                                detail: [
                                  { label: 'Peran', keterangan: role.nama },
                                  { label: 'Halaman / fitur', keterangan: baris.label },
                                  {
                                    label: 'Tingkat akses',
                                    sebelum: labelLevel(lama, baris.yaTidak),
                                    sesudah: labelLevel(baru, baris.yaTidak),
                                  },
                                ],
                              })
                            }
                          })
                        }}
                      >
                        {baris.yaTidak ? (
                          <>
                            <option value={SPI_LEVEL.ubah}>Ya</option>
                            <option value={SPI_LEVEL.tidakAda}>Tidak</option>
                          </>
                        ) : (
                          <>
                            <option value={SPI_LEVEL.tidakAda}>Tidak ada</option>
                            <option value={SPI_LEVEL.lihat}>Lihat</option>
                            <option value={SPI_LEVEL.ubah}>Ubah</option>
                          </>
                        )}
                      </select>
                    </td>
                  )
                })}
                {bawaan.map((role) => <td key={role.id} className="renstra-muted">Ubah (tetap)</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="pp-card">
        <div className="pp-fase__head">
          <h2>Peran pengguna</h2>
          {canEdit && (
            <button type="button" className="renstra-new" disabled={busy} onClick={() => { setFormError(null); setNamaForm({ role: null, nama: '' }) }}>
              Tambah peran
            </button>
          )}
        </div>
        <ul className="pp-peran">
          {kolom.map((role) => (
            <li key={role.id}>
              <strong>{role.nama}</strong>
              {alasanHapus?.roleId === role.id && (
                <div className="renstra-alert" role="alert">
                  {alasanHapus.pesan}{' '}
                  <button type="button" className="renstra-btn" onClick={() => setAlasanHapus(null)}>Tutup</button>
                </div>
              )}
              {canEdit && (
                <span className="pp-aksi">
                  <button type="button" className="renstra-btn" disabled={busy} onClick={() => { setFormError(null); setNamaForm({ role, nama: role.nama }) }}>Ubah nama</button>
                  <button type="button" className="renstra-btn renstra-btn--danger" disabled={busy} onClick={() => hapus(role)}>Hapus</button>
                </span>
              )}
            </li>
          ))}
          {bawaan.map((role) => (
            <li key={role.id} className="pp-peran--sistem">
              <div>
                <strong>{role.nama}</strong>
                <div className="renstra-muted">Bawaan sistem. Tidak dapat diubah atau dihapus.</div>
              </div>
            </li>
          ))}
        </ul>
      </section>
      </div>

      {namaForm && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label={namaForm.role ? 'Ubah nama peran' : 'Tambah peran'}>
          <div className="modal au-modal">
            <div className="au-modal__head">
              <h2>{namaForm.role ? 'Ubah nama peran' : 'Tambah peran'}</h2>
              <button type="button" className="renstra-btn renstra-btn--lg" disabled={busy} onClick={() => setNamaForm(null)}>Tutup</button>
            </div>
            <label className="au-field au-field--full">Nama peran
              <input value={namaForm.nama} onChange={(e) => setNamaForm({ ...namaForm, nama: e.target.value })} />
            </label>
            {formError && <span className="au-error au-field--full" role="alert">{formError}</span>}
            <div className="au-modal__actions">
              <button type="button" className="renstra-btn renstra-btn--lg" disabled={busy} onClick={() => setNamaForm(null)}>Batal</button>
              <button type="button" className="renstra-new" disabled={busy} onClick={() => void simpanNama()}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
