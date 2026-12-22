import type { IOperationResult } from '@microsoft/power-apps/data'
import type { ResetTableKey, SpiResetDataRepository } from '../../application/spi/SpiResetDataService'
import { Asdp_spi_audit_universesService } from '../../generated/services/Asdp_spi_audit_universesService'
import { Asdp_spi_berkasesService } from '../../generated/services/Asdp_spi_berkasesService'
import { Asdp_spi_komentarsService } from '../../generated/services/Asdp_spi_komentarsService'
import { Asdp_spi_langkahsService } from '../../generated/services/Asdp_spi_langkahsService'
import { Asdp_spi_log_aisService } from '../../generated/services/Asdp_spi_log_aisService'
import { Asdp_spi_penugasan_alursService } from '../../generated/services/Asdp_spi_penugasan_alursService'
import { Asdp_spi_penugasansService } from '../../generated/services/Asdp_spi_penugasansService'
import { Asdp_spi_persetujuan_logsService } from '../../generated/services/Asdp_spi_persetujuan_logsService'
import { Asdp_spi_persetujuan_tahapsService } from '../../generated/services/Asdp_spi_persetujuan_tahapsService'
import { Asdp_spi_persetujuansService } from '../../generated/services/Asdp_spi_persetujuansService'
import { Asdp_spi_renstra_itemsService } from '../../generated/services/Asdp_spi_renstra_itemsService'
import { Asdp_spi_renstrasService } from '../../generated/services/Asdp_spi_renstrasService'
import { Asdp_spi_temuansService } from '../../generated/services/Asdp_spi_temuansService'
import { Asdp_spi_tim_penugasansService } from '../../generated/services/Asdp_spi_tim_penugasansService'
import { Asdp_spi_tindak_lanjutsService } from '../../generated/services/Asdp_spi_tindak_lanjutsService'
import { Asdp_spi_universe_versisService } from '../../generated/services/Asdp_spi_universe_versisService'

interface TableAdapter {
  listIds(): Promise<string[]>
  deleteById(id: string): Promise<void>
}

function ensureSuccess<T>(result: IOperationResult<T>): T {
  if (!result.success) throw new Error(result.error?.message || 'Operasi Dataverse gagal.')
  return result.data
}

function makeAdapter<T extends object, K extends keyof T & string>(
  service: {
    getAll(options?: { select?: string[] }): Promise<IOperationResult<T[]>>
    delete(id: string): Promise<IOperationResult<void>>
  },
  idField: K,
): TableAdapter {
  return {
    async listIds() {
      const rows = ensureSuccess(await service.getAll({ select: [idField] })) ?? []
      return rows
        .map((row) => row[idField])
        .filter((val): val is T[K] & string => typeof val === 'string' && val.length > 0)
    },
    async deleteById(id: string) {
      ensureSuccess(await service.delete(id))
    },
  }
}

const ADAPTERS: Record<ResetTableKey, TableAdapter> = {
  logAi: makeAdapter(Asdp_spi_log_aisService, 'asdp_spi_log_aiid'),
  komentar: makeAdapter(Asdp_spi_komentarsService, 'asdp_spi_komentarid'),
  persetujuanLog: makeAdapter(Asdp_spi_persetujuan_logsService, 'asdp_spi_persetujuan_logid'),
  persetujuanTahap: makeAdapter(Asdp_spi_persetujuan_tahapsService, 'asdp_spi_persetujuan_tahapid'),
  persetujuan: makeAdapter(Asdp_spi_persetujuansService, 'asdp_spi_persetujuanid'),
  berkas: makeAdapter(Asdp_spi_berkasesService, 'asdp_spi_berkasid'),
  tindakLanjut: makeAdapter(Asdp_spi_tindak_lanjutsService, 'asdp_spi_tindak_lanjutid'),
  temuan: makeAdapter(Asdp_spi_temuansService, 'asdp_spi_temuanid'),
  langkah: makeAdapter(Asdp_spi_langkahsService, 'asdp_spi_langkahid'),
  timPenugasan: makeAdapter(Asdp_spi_tim_penugasansService, 'asdp_spi_tim_penugasanid'),
  penugasanAlur: makeAdapter(Asdp_spi_penugasan_alursService, 'asdp_spi_penugasan_alurid'),
  penugasan: makeAdapter(Asdp_spi_penugasansService, 'asdp_spi_penugasanid'),
  renstraItem: makeAdapter(Asdp_spi_renstra_itemsService, 'asdp_spi_renstra_itemid'),
  renstra: makeAdapter(Asdp_spi_renstrasService, 'asdp_spi_renstraid'),
  auditUniverse: makeAdapter(Asdp_spi_audit_universesService, 'asdp_spi_audit_universeid'),
  universeVersi: makeAdapter(Asdp_spi_universe_versisService, 'asdp_spi_universe_versiid'),
}

export class DataverseSpiResetDataRepository implements SpiResetDataRepository {
  async listIds(key: ResetTableKey): Promise<string[]> {
    return ADAPTERS[key].listIds()
  }

  async deleteById(key: ResetTableKey, id: string): Promise<void> {
    return ADAPTERS[key].deleteById(id)
  }
}
