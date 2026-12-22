import { FileAccessService } from '../application/access/FileAccessService'
import { AnnualPlanService } from '../application/plan/AnnualPlanService'
import { TeamService } from '../application/team/TeamService'
import { AccountService } from '../application/accounts/AccountService'
import { AuthService } from '../application/auth/AuthService'
import { BerkasAuditService } from '../application/documents/BerkasAuditService'
import { BerandaService } from '../application/spi/BerandaService'
import { SpiAccessService } from '../application/spi/SpiAccessService'
import { SpiApprovalService } from '../application/spi/SpiApprovalService'
import { SpiDataService } from '../application/spi/SpiDataService'
import { ProsedurConfigService } from '../application/spi/ProsedurConfigService'
import { SpiResetDataService } from '../application/spi/SpiResetDataService'
import { readCurrentUserContext } from './auth/powerAppsUserContext'
import { DataverseAccountRepository } from './repositories/DataverseAccountRepository'
import { DataverseBerandaRepository } from './repositories/DataverseBerandaRepository'
import { AccountPeopleDirectory, DataverseTeamRepository } from './repositories/DataverseTeamRepository'
import { DataverseAnnualPlanRepository } from './repositories/DataverseAnnualPlanRepository'
import { DataverseFileAccessRepository } from './repositories/DataverseFileAccessRepository'
import { DataverseBerkasAuditRepository } from './repositories/DataverseBerkasAuditRepository'
import { DataverseSpiAccessRepository } from './repositories/DataverseSpiAccessRepository'
import { DataverseSpiApprovalRepository } from './repositories/DataverseSpiApprovalRepository'
import { DataverseSpiRepository } from './repositories/DataverseSpiRepository'
import { DataverseSpiEmployeeAuthRepository } from './repositories/DataverseSpiEmployeeAuthRepository'
import { DataverseSpiEmployeeAccountRepository } from './repositories/DataverseSpiEmployeeAccountRepository'
import { DataverseSpiResetDataRepository } from './repositories/DataverseSpiResetDataRepository'

/**
 * Composition root: satu tempat merangkai adapter Power Apps/Dataverse
 * dengan lapisan application.
 */
const accountRepository = new DataverseAccountRepository()
const spiEmployeeAccountRepository = new DataverseSpiEmployeeAccountRepository()
const spiEmployeeAuthRepository = new DataverseSpiEmployeeAuthRepository()

export const authService = new AuthService(spiEmployeeAuthRepository, readCurrentUserContext)
export const accountService = new AccountService(spiEmployeeAccountRepository)
export const berkasAuditService = new BerkasAuditService(
  new DataverseBerkasAuditRepository(),
  accountRepository,
  readCurrentUserContext,
)

/** Pembatas UI fitur berkas per role; bukan batas keamanan (lihat FileAccessService). */
export const fileAccessService = new FileAccessService(new DataverseFileAccessRepository())

/** Annual Plan; tambah/edit/hapus dibatasi Admin di UI (bukan batas keamanan). */
export const annualPlanService = new AnnualPlanService(new DataverseAnnualPlanRepository())

/** Tim audit; tambah/edit/hapus dibatasi Admin di UI (bukan batas keamanan). */
export const teamService = new TeamService(
  new DataverseTeamRepository(),
  new AccountPeopleDirectory(accountRepository),
)

/**
 * SPI: level akses dan alur persetujuan dibaca dari Dataverse
 * (`asdp_spi_akses_peran`, `asdp_spi_alur_tahap`), bukan konstanta aplikasi.
 */
export const spiAccessService = new SpiAccessService(new DataverseSpiAccessRepository())
export const spiApprovalService = new SpiApprovalService(new DataverseSpiApprovalRepository())
export const spiDataService = new SpiDataService(new DataverseSpiRepository())
export const berandaService = new BerandaService(new DataverseBerandaRepository())
export const prosedurConfigService = new ProsedurConfigService(spiAccessService, spiApprovalService, spiDataService)
export const spiResetDataService = new SpiResetDataService(new DataverseSpiResetDataRepository())
