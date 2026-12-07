import type { SpiApprovalStep } from '../../application/spi/spiTypes'

interface SpiApprovalTimelineProps {
  steps: SpiApprovalStep[]
  /** Tahap yang sedang berjalan; 0 = belum diajukan. */
  tahapSaatIni?: number
  kosongLabel?: string
}

/**
 * Urutan dan nama penyetuju selalu berasal dari `asdp_spi_alur_tahap`
 * yang sudah diterjemahkan repository menjadi `SpiApprovalStep`.
 */
export function SpiApprovalTimeline({
  steps,
  tahapSaatIni = 0,
  kosongLabel = 'Belum ada aturan alur persetujuan pada tabel.',
}: SpiApprovalTimelineProps) {
  if (steps.length === 0) return <p className="spi-note">{kosongLabel}</p>

  return (
    <ol className="spi-timeline">
      {steps.map((step) => (
        <li key={step.id} className={step.urutan === tahapSaatIni ? 'is-current' : undefined}>
          <span className="spi-timeline__step">{step.urutan}</span>
          <span className="spi-timeline__body">
            <strong>{step.namaAturan}</strong>
            <span>Penyetuju: {step.peranPenyetuju}</span>
            {step.kunciBlok && step.kunciBlok !== '-' && (
              <small>Kunci blok: {step.kunciBlok}</small>
            )}
          </span>
        </li>
      ))}
    </ol>
  )
}
