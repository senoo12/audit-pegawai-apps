import type { BerandaData, BerandaRepository } from './berandaTypes'

/** Fasilitas baca data Beranda; perhitungan ada di `berandaCalculator`. */
export class BerandaService {
  private readonly repo: BerandaRepository

  constructor(repo: BerandaRepository) {
    this.repo = repo
  }

  load(): Promise<BerandaData> {
    return this.repo.load()
  }
}
