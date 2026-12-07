import { useCallback, useEffect, useState } from 'react'
import { spiApprovalService } from '../../infrastructure/container'
import { SPI_JENIS_DOKUMEN, SPI_JENIS_PENUGASAN } from '../../application/spi/SpiApprovalService'
import {
  SPI_KUNCI_UMUM,
  type SpiApprovalPeran,
  type SpiApprovalScope,
} from '../../application/spi/spiTypes'
import { buildFaseItems } from '../../application/spi/spiApprovalBlocks'
import './SpiAlurPage.css'

const DOKUMEN_CARDS = [
  {
    jenis: SPI_JENIS_DOKUMEN.auditUniverse,
    judul: 'Audit Universe',
    deskripsi: 'Diajukan Auditor Tata Kelola setelah daftar objek audit dan skor risikonya lengkap.',
  },
  {
    jenis: SPI_JENIS_DOKUMEN.renstra,
    judul: 'Renstra Tahunan',
    deskripsi: 'Diajukan Auditor Tata Kelola setelah draf Renstra lengkap.',
  },
  {
    jenis: SPI_JENIS_DOKUMEN.penugasan,
    judul: 'Penugasan',
    deskripsi:
      'Diajukan oleh pembuat penugasan setelah tim, periode, dan langkah disusun. Output langkah baru dapat diajukan setelah penugasan disetujui.',
  },
  {
    jenis: SPI_JENIS_DOKUMEN.outputLangkah,
    judul: 'Output langkah',
    deskripsi: 'Diajukan dari jendela Output pada langkah penugasan.',
  },
  {
    jenis: SPI_JENIS_DOKUMEN.tindakLanjutTemuan,
    judul: 'Tindak lanjut temuan',
    deskripsi:
      'Diajukan setelah bukti tindak lanjut auditee dicatat. Disetujui di tahap akhir berarti temuan ditutup.',
  },
]

const JENIS_PENUGASAN_OPTIONS = [
  { value: SPI_JENIS_PENUGASAN.assurance, label: 'Assurance' },
  { value: SPI_JENIS_PENUGASAN.advisory, label: 'Advisory' },
  { value: SPI_JENIS_PENUGASAN.investigatif, label: 'Investigatif' },
]

/** Warna blok persetujuan (berulang bila blok lebih banyak dari warna). */
const BLOCK_COLORS = [
  { bg: '#b0002a', accent: '#ff3d5f' },
  { bg: '#1f5499', accent: '#4d94ff' },
  { bg: '#007a40', accent: '#14e07d' },
  { bg: '#c8441c', accent: '#ff8a3d' },
  { bg: '#74059a', accent: '#c14dff' },
  { bg: '#7a6f18', accent: '#ffd84d' },
  { bg: '#007a74', accent: '#14e0d4' },
]

interface ChainProps {
  ids: string[]
  roles: SpiApprovalPeran[]
  disabled: boolean
  finalLabel: string
  onChange: (ids: string[]) => void
  trailing?: React.ReactNode
}

/** Pengaju → tahap 1..N → label akhir; semua perubahan dikembalikan sebagai daftar peran baru. */
function ApprovalChain({ ids, roles, disabled, finalLabel, onChange, trailing }: ChainProps) {
  const move = (index: number) => {
    const next = [...ids]
    ;[next[index - 1], next[index]] = [next[index], next[index - 1]]
    onChange(next)
  }
  return (
    <div className="alur-chain">
      <span className="alur-pill alur-pill--pengaju">Pengaju</span>
      <span className="alur-arrow">→</span>
      {ids.map((peranId, index) => (
        <span className="alur-chain__item" key={index}>
          <span className="alur-stage">
            <span className="alur-stage__no">{index + 1}</span>
            <select
              className="alur-select"
              value={peranId}
              disabled={disabled}
              aria-label={`Peran penyetuju tahap ${index + 1}`}
              onChange={(event) => {
                const next = [...ids]
                next[index] = event.target.value
                onChange(next)
              }}
            >
              {!roles.some((role) => role.id === peranId) && <option value={peranId}>Peran tidak ditemukan</option>}
              {roles.map((role) => (
                <option key={role.id} value={role.id}>{role.nama}</option>
              ))}
            </select>
            <button
              type="button"
              className="alur-icon alur-icon--up"
              disabled={disabled || index === 0}
              aria-label={`Naikkan tahap ${index + 1}`}
              onClick={() => move(index)}
            >
              ↑
            </button>
            <button
              type="button"
              className="alur-icon alur-icon--remove"
              disabled={disabled || ids.length <= 1}
              aria-label={`Hapus tahap ${index + 1}`}
              onClick={() => onChange(ids.filter((_, i) => i !== index))}
            >
              ×
            </button>
          </span>
          <span className="alur-arrow">→</span>
        </span>
      ))}
      <span className="alur-pill alur-pill--final">{finalLabel}</span>
      {trailing}
    </div>
  )
}

export default function SpiAlurPage() {
  const [, setVersion] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [jenisPenugasan, setJenisPenugasan] = useState<number>(SPI_JENIS_PENUGASAN.assurance)

  const refresh = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let active = true
    void spiApprovalService
      .loadAll()
      .then(() => {
        if (active) refresh()
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [refresh])

  const roles = spiApprovalService.roles()
  const defaultRoleId = (roles.find((role) => role.nama === 'Kepala SPI') ?? roles[0])?.id ?? ''

  const save = async (scope: SpiApprovalScope, ids: string[]) => {
    setBusy(true)
    setError(null)
    try {
      await spiApprovalService.saveChain(scope, ids)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      try {
        await spiApprovalService.loadAll()
      } catch {
        /* galat pemuatan ulang diabaikan; galat simpan sudah ditampilkan */
      }
    } finally {
      setBusy(false)
      refresh()
    }
  }

  const umumScope = (jenisDokumen: number): SpiApprovalScope => ({
    jenisDokumen,
    jenisPenugasan: null,
    kunciBlok: SPI_KUNCI_UMUM,
  })
  const idsOf = (scope: SpiApprovalScope) => spiApprovalService.stepsInScope(scope).map((step) => step.peranId)
  const nameOf = (id: string) => roles.find((role) => role.id === id)?.nama ?? 'Peran tidak ditemukan'

  const outputUmumIds = idsOf(umumScope(SPI_JENIS_DOKUMEN.outputLangkah))

  const faseItems = buildFaseItems(spiApprovalService.templateFor(jenisPenugasan))

  return (
    <div className="alur-page">
      <header className="alur-head">
        <h1>Alur Persetujuan</h1>
        <p>Urutan peran penyetuju untuk tiap jenis dokumen. Perubahan berlaku untuk pengajuan berikutnya.</p>
      </header>

      {error && <div className="alur-alert" role="alert">{error}</div>}
      {loading && <p className="alur-muted">Memuat…</p>}

      {!loading && DOKUMEN_CARDS.map((card) => {
        const scope = umumScope(card.jenis)
        const ids = idsOf(scope)
        return (
          <section className="alur-card" key={card.jenis}>
            <div className="alur-card__head">
              <div>
                <h2>{card.judul}</h2>
                <p>{card.deskripsi}</p>
              </div>
              <button
                type="button"
                className="alur-add"
                disabled={busy || !defaultRoleId}
                onClick={() => void save(scope, [...ids, defaultRoleId])}
              >
                Tambah tahap
              </button>
            </div>
            {ids.length === 0 ? (
              <p className="alur-muted">Belum ada tahap persetujuan.</p>
            ) : (
              <ApprovalChain
                ids={ids}
                roles={roles}
                disabled={busy}
                finalLabel="Final"
                onChange={(next) => void save(scope, next)}
              />
            )}
          </section>
        )
      })}

      {!loading && (
        <section className="alur-card">
          <h2>Alur persetujuan per langkah penugasan</h2>
          <p className="alur-lead">
            Tiap blok berwarna diajukan sebagai satu pengajuan. Langkah yang sewarna diajukan dan disetujui bersama.
            Langkah tanpa warna tidak memerlukan persetujuan. Susunan ini mengikuti templat di Pengaturan Prosedur.
          </p>
          <select
            className="alur-select alur-select--type"
            value={jenisPenugasan}
            aria-label="Jenis penugasan"
            onChange={(event) => setJenisPenugasan(Number(event.target.value))}
          >
            {JENIS_PENUGASAN_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>

          <p className="alur-lead alur-lead--umum">
            Alur umum (dipakai blok yang belum diatur khusus; diubah pada kartu Output langkah di atas):
          </p>
          <div className="alur-umum">
            {outputUmumIds.map((id, index) => (
              <span className="alur-umum__item" key={index}>
                {index > 0 && <span className="alur-arrow">→</span>}
                <span className="alur-pill alur-pill--role">{nameOf(id)}</span>
              </span>
            ))}
            {outputUmumIds.length > 0 && <span className="alur-arrow">→</span>}
            <span className="alur-pill alur-pill--final">Disetujui</span>
          </div>

          {faseItems.length === 0 && <p className="alur-muted">Belum ada templat fase untuk jenis ini.</p>}

          {faseItems.map(({ fase, items }) => (
            <div className="alur-fase" key={fase.id}>
              <h3>{fase.nama}</h3>
              {items.map((item) => {
                if (item.type === 'free') {
                  return (
                    <div className="alur-free" key={item.langkah.id}>
                      <span>
                        <strong>{item.langkah.kode}</strong> {item.langkah.rincian}
                      </span>
                      <span className="alur-free__note">Tanpa persetujuan</span>
                    </div>
                  )
                }
                const { block, colorIndex } = item
                const color = BLOCK_COLORS[colorIndex % BLOCK_COLORS.length]
                const scope: SpiApprovalScope = {
                  jenisDokumen: SPI_JENIS_DOKUMEN.outputLangkah,
                  jenisPenugasan,
                  kunciBlok: block.key,
                }
                const custom = spiApprovalService.stepsInScope(scope)
                const ids = custom.length > 0 ? custom.map((step) => step.peranId) : outputUmumIds
                const joined = block.langkahs.length > 1
                return (
                  <div
                    className="alur-block"
                    key={block.key}
                    style={{ '--blk': color.bg, '--blk-accent': color.accent } as React.CSSProperties}
                  >
                    {joined && block.kelompok && (
                      <div className="alur-block__group">Satu pengajuan: {block.kelompok}</div>
                    )}
                    {block.langkahs.map((langkah) => (
                      <div className="alur-block__step" key={langkah.id}>
                        <strong>{langkah.kode}</strong> {langkah.rincian}
                      </div>
                    ))}
                    <ApprovalChain
                      ids={ids}
                      roles={roles}
                      disabled={busy}
                      finalLabel="Disetujui"
                      onChange={(next) => {
                        // Susunan yang sama dengan alur umum tidak perlu disimpan sebagai alur khusus.
                        const sameAsUmum = next.length === outputUmumIds.length && next.every((id, i) => id === outputUmumIds[i])
                        void save(scope, sameAsUmum ? [] : next)
                      }}
                      trailing={
                        <>
                          <button
                            type="button"
                            className="alur-add alur-add--inline"
                            disabled={busy || !defaultRoleId}
                            onClick={() => void save(scope, [...ids, defaultRoleId])}
                          >
                            Tambah tahap
                          </button>
                          <span className="alur-follow">
                            {custom.length === 0 ? 'Mengikuti alur umum' : 'Alur khusus'}
                          </span>
                        </>
                      }
                    />
                  </div>
                )
              })}
            </div>
          ))}
        </section>
      )}
    </div>
  )
}

