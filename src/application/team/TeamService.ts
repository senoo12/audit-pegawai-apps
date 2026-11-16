import type { ChoiceOption } from '../plan/AnnualPlanService'

/** Tim audit. Ketua & anggota = baris Employee Account. */
export interface Team {
  id: string
  namaTim: string
  ketuaAccountId: string
  /** Nilai choice Status dari model hasil generate. */
  status: number
  deskripsi: string
}

/** Satu baris tabel penghubung Anggota Tim. */
export interface TeamMemberLink {
  id: string
  teamId: string
  accountId: string
}

/** Akun yang bisa dipilih sebagai ketua/anggota (tanpa Password Hash). */
export interface TeamPerson {
  accountId: string
  name: string
  role?: string
  active: boolean
}

export interface TeamInput {
  namaTim: string
  ketuaAccountId: string
  status: number
  deskripsi: string
  /** Akun anggota yang dicentang (tanpa ketua). */
  memberAccountIds: string[]
}

export interface TeamRepository {
  listTeams(): Promise<Team[]>
  listMembers(): Promise<TeamMemberLink[]>
  createTeam(team: Omit<Team, 'id'>): Promise<string>
  updateTeam(id: string, team: Omit<Team, 'id'>): Promise<void>
  removeTeam(id: string): Promise<void>
  /** `nama` = kolom primary Anggota Tim (teks wajib). */
  addMember(teamId: string, accountId: string, nama: string): Promise<void>
  removeMember(linkId: string): Promise<void>
  statusOptions(): ChoiceOption[]
}

export interface PeopleDirectory {
  listPeople(): Promise<TeamPerson[]>
}

export type TeamErrors = Partial<Record<'namaTim' | 'ketuaAccountId' | 'status' | 'deskripsi', string>>

const MAX_NAMA = 850
const MAX_DESKRIPSI = 100

export function validateTeam(input: TeamInput): TeamErrors {
  const errors: TeamErrors = {}
  if (!input.namaTim.trim()) errors.namaTim = 'Nama tim wajib diisi.'
  else if (input.namaTim.trim().length > MAX_NAMA) errors.namaTim = `Maksimal ${MAX_NAMA} karakter.`
  if (!input.ketuaAccountId) errors.ketuaAccountId = 'Pilih ketua tim.'
  if (!Number.isFinite(input.status)) errors.status = 'Pilih status.'
  if (input.deskripsi.trim().length > MAX_DESKRIPSI) errors.deskripsi = `Maksimal ${MAX_DESKRIPSI} karakter.`
  return errors
}

export interface TeamView extends Team {
  ketuaName: string
  members: { linkId: string; accountId: string; name: string }[]
}

/**
 * Kelola tim & anggotanya. Tambah/edit/hapus dibatasi Admin di UI saja;
 * batas keamanan sebenarnya adalah security role Dataverse.
 */
export class TeamService {
  private readonly repo: TeamRepository
  private readonly people: PeopleDirectory

  constructor(repo: TeamRepository, people: PeopleDirectory) {
    this.repo = repo
    this.people = people
  }

  statusOptions(): ChoiceOption[] {
    return this.repo.statusOptions()
  }

  listPeople(): Promise<TeamPerson[]> {
    return this.people.listPeople()
  }

  /** Nama tim untuk pilihan di Annual Plan (urut nama), dengan penanda tim berstatus Aktif. */
  async listTeamNames(): Promise<{ name: string; active: boolean }[]> {
    const activeValue = this.repo.statusOptions().find((o) => o.label === 'Aktif')?.value
    const teams = await this.repo.listTeams()
    return teams
      .filter((t) => t.namaTim.trim())
      .map((t) => ({ name: t.namaTim.trim(), active: t.status === activeValue }))
      .sort((a, b) => a.name.localeCompare(b.name, 'id'))
  }

  async list(): Promise<{ teams: TeamView[]; people: TeamPerson[] }> {
    const [teams, links, people] = await Promise.all([
      this.repo.listTeams(),
      this.repo.listMembers(),
      this.people.listPeople(),
    ])
    const nameOf = (id: string) =>
      people.find((p) => p.accountId.toLowerCase() === id.toLowerCase())?.name ?? '(akun tidak ditemukan)'
    const views = teams.map((team) => ({
      ...team,
      ketuaName: team.ketuaAccountId ? nameOf(team.ketuaAccountId) : '—',
      members: links
        .filter((l) => l.teamId.toLowerCase() === team.id.toLowerCase())
        .map((l) => ({ linkId: l.id, accountId: l.accountId, name: nameOf(l.accountId) }))
        .sort((a, b) => a.name.localeCompare(b.name, 'id')),
    }))
    return { teams: views, people }
  }

  /**
   * Simpan tim lalu sinkronkan anggota: tambah yang baru dicentang, hapus
   * yang tidak lagi dicentang. Ketua tidak dicatat sebagai anggota.
   */
  async save(existing: TeamView | null, input: TeamInput, people: TeamPerson[]): Promise<void> {
    const errors = validateTeam(input)
    const first = Object.values(errors)[0]
    if (first) throw new Error(first)

    const team = {
      namaTim: input.namaTim.trim(),
      ketuaAccountId: input.ketuaAccountId,
      status: input.status,
      deskripsi: input.deskripsi.trim(),
    }
    const teamId = existing ? existing.id : await this.repo.createTeam(team)
    if (existing) await this.repo.updateTeam(existing.id, team)

    const wanted = new Set(
      input.memberAccountIds.map((id) => id.toLowerCase()).filter((id) => id !== input.ketuaAccountId.toLowerCase()),
    )
    const current = existing?.members ?? []
    const currentIds = new Set(current.map((m) => m.accountId.toLowerCase()))

    const failures: string[] = []
    for (const member of current) {
      if (wanted.has(member.accountId.toLowerCase())) continue
      try {
        await this.repo.removeMember(member.linkId)
      } catch (error) {
        failures.push(`hapus ${member.name}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    for (const accountId of input.memberAccountIds) {
      const key = accountId.toLowerCase()
      if (!wanted.has(key) || currentIds.has(key)) continue
      const name = people.find((p) => p.accountId.toLowerCase() === key)?.name ?? accountId
      try {
        await this.repo.addMember(teamId, accountId, `${team.namaTim} - ${name}`.slice(0, MAX_NAMA))
      } catch (error) {
        failures.push(`tambah ${name}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    if (failures.length) {
      throw new Error(`Tim tersimpan, tetapi sebagian anggota gagal diperbarui (${failures.join('; ')}).`)
    }
  }

  /** Hapus baris anggota dulu, baru timnya (hindari baris anggota yatim). */
  async remove(team: TeamView): Promise<void> {
    for (const member of team.members) await this.repo.removeMember(member.linkId)
    await this.repo.removeTeam(team.id)
  }
}
