import { useCallback, useEffect, useRef, useState } from 'react'
import type { JenisBerkas, TipeSimpanan } from '../../application/documents/BerkasAuditRepository'
import type { BerkasAuditHistoryItem } from '../../application/documents/BerkasAuditService'
import { berkasAuditService } from '../../infrastructure/container'

export type SaveStatus =
  | { state: 'idle' }
  | { state: 'saving'; tipe: TipeSimpanan }
  | { state: 'success'; message: string }
  | { state: 'error'; message: string }

function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return String(error)
}

/**
 * Status simpan ke Berkas Audit + riwayat untuk satu jenis editor.
 * Dipanggil hanya dari halaman editor yang dirender setelah SDK Power Apps
 * siap (alur login sudah menunggu initialize/getContext).
 */
export function useBerkasAuditSave(jenis: JenisBerkas, canView: boolean) {
  const [status, setStatus] = useState<SaveStatus>({ state: 'idle' })
  const [history, setHistory] = useState<BerkasAuditHistoryItem[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const savingRef = useRef(false)
  const historyRequest = useRef(0)

  const refreshHistory = useCallback(async () => {
    if (!canView) return
    const requestId = ++historyRequest.current
    setHistoryLoading(true)
    setHistoryError(null)
    try {
      const rows = await berkasAuditService.listHistory(jenis)
      if (historyRequest.current === requestId) setHistory(rows)
    } catch (error) {
      if (historyRequest.current === requestId) setHistoryError(`Gagal memuat riwayat: ${messageOf(error)}`)
    } finally {
      if (historyRequest.current === requestId) setHistoryLoading(false)
    }
  }, [jenis, canView])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshHistory()
  }, [refreshHistory])

  /**
   * `getData` dipanggil setelah status "menyimpan" aktif, sehingga ekspor
   * editor juga terhitung dalam proses (tombol nonaktif).
   * Mengembalikan true jika berhasil.
   */
  const save = useCallback(
    async (tipe: TipeSimpanan, originalFileName: string, getData: () => Promise<Blob>): Promise<boolean> => {
      if (savingRef.current) return false
      savingRef.current = true
      setStatus({ state: 'saving', tipe })
      try {
        const data = await getData()
        const result = await berkasAuditService.save({ jenis, tipe, originalFileName, data })
        setStatus({ state: 'success', message: `Tersimpan sebagai ${result.namaBerkas} (versi ${result.versi}).` })
        void refreshHistory()
        return true
      } catch (error) {
        console.error('Simpan Berkas Audit gagal:', error)
        setStatus({ state: 'error', message: `Gagal menyimpan: ${messageOf(error)}` })
        return false
      } finally {
        savingRef.current = false
      }
    },
    [jenis, refreshHistory],
  )

  const resetStatus = useCallback(() => setStatus({ state: 'idle' }), [])

  return { status, saving: status.state === 'saving', save, resetStatus, history, historyLoading, historyError, refreshHistory }
}
