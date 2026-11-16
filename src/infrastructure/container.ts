import { FileAccessService } from '../application/access/FileAccessService'
import { AnnualPlanService } from '../application/plan/AnnualPlanService'
import { TeamService } from '../application/team/TeamService'
import { AccountService } from '../application/accounts/AccountService'
import { AuthService } from '../application/auth/AuthService'
import { BerkasAuditService } from '../application/documents/BerkasAuditService'
import { readCurrentUserContext } from './auth/powerAppsUserContext'
import { DataverseAccountRepository } from './repositories/DataverseAccountRepository'
import { AccountPeopleDirectory, DataverseTeamRepository } from './repositories/DataverseTeamRepository'
import { DataverseAnnualPlanRepository } from './repositories/DataverseAnnualPlanRepository'
import { DataverseFileAccessRepository } from './repositories/DataverseFileAccessRepository'
import { DataverseBerkasAuditRepository } from './repositories/DataverseBerkasAuditRepository'

/**
 * Composition root: satu tempat merangkai adapter Power Apps/Dataverse
 * dengan lapisan application.
 */
const accountRepository = new DataverseAccountRepository()

export const authService = new AuthService(accountRepository, readCurrentUserContext)
export const accountService = new AccountService(accountRepository)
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
