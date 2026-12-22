/** Kode jenis penugasan (choice `asdp_spi_jenis`). */
export const JENIS_ASSURANCE = 10
export const JENIS_ADVISORY = 20
export const JENIS_INVESTIGATIF = 30

/**
 * Pemetaan nilai choice `asdp_spi_tingkat_risiko` pada tabel temuan Dataverse
 * ke label UI "Kategori umum" (Mayor, Minor, Catatan).
 */
export const KATEGORI_UMUM_OPTIONS: { value: number; label: string; pillClass: string }[] = [
  { value: 10, label: 'Mayor', pillClass: 'pd-pill--merah' },
  { value: 20, label: 'Minor', pillClass: 'pd-pill--kuning' },
  { value: 30, label: 'Catatan', pillClass: 'pd-pill--hijau' },
]

export function infoKategoriUmum(kode: number): { label: string; pillClass: string } | null {
  const item = KATEGORI_UMUM_OPTIONS.find((opt) => opt.value === kode)
  return item ? { label: item.label, pillClass: item.pillClass } : null
}

export type StatusProsedurKerja = 'Selesai' | 'Berjalan' | 'Belum mulai'

export interface ProsedurKerjaItem {
  id: string
  kode: string
  area: string
  uraian: string
  tujuan: string
  pelaksana: string
  status: StatusProsedurKerja
  catatan: string
}

export interface KonfigurasiTabDetail {
  /** Tab 1: selalu "Penugasan" (daftar langkah/fase penugasan dari Dataverse). */
  tabPenugasan: string
  /** Tab 2: "Prosedur audit" (Assurance & Investigatif) atau "Langkah kerja" (Advisory). */
  tabProsedur: string
  /** Tab 3: "Temuan" (Assurance & Investigatif) atau "Ruang perbaikan" (Advisory). */
  tabTemuan: string
  /** Tab 4: "Tindak lanjut" (Assurance & Investigatif) atau "Saran" (Advisory). */
  tabTindakLanjut: string
  /** Label tab 2 (prosedur audit / langkah kerja). */
  kolomUraianProsedur: string
  itemLabelProsedur: string
  kosongProsedur: string
  /** Label kolom utama, kolom catatan, tombol tambah, judul modal, pagination, dan pesan kosong tab 3. */
  kolomUtamaTemuan: string
  kolomCatatanTemuan: string
  tombolTambahTemuan: string
  judulModalTambahTemuan: string
  itemLabelTemuan: string
  kosongTemuan: string
  /** Label kolom catatan, tombol tambah, judul modal, placeholder, pagination, dan pesan kosong tab 4. */
  kolomCatatanTindakLanjut: string
  tombolTambahTindakLanjut: string
  judulModalTambahTindakLanjut: string
  labelInputTindakLanjut: string
  placeholderInputTindakLanjut: string
  syaratKosongTindakLanjut: string
  itemLabelTindakLanjut: string
  kosongTindakLanjut: string
}

/**
 * Menentukan konfigurasi 4 tab pada halaman detail penugasan berdasarkan jenis penugasan:
 * - Assurance (10): Penugasan, Prosedur audit, Temuan, Tindak lanjut
 * - Investigatif (30): Penugasan, Prosedur audit, Temuan, Tindak lanjut
 * - Advisory (20): Penugasan, Langkah kerja, Ruang perbaikan, Saran
 */
export function konfigurasiTabDetail(jenis: number): KonfigurasiTabDetail {
  if (jenis === JENIS_ADVISORY) {
    return {
      tabPenugasan: 'Penugasan',
      tabProsedur: 'Langkah kerja',
      tabTemuan: 'Ruang perbaikan',
      tabTindakLanjut: 'Saran',
      kolomUraianProsedur: 'Uraian langkah kerja',
      itemLabelProsedur: 'langkah kerja',
      kosongProsedur: 'Belum ada langkah kerja.',
      kolomUtamaTemuan: 'Ruang perbaikan',
      kolomCatatanTemuan: 'Saran',
      tombolTambahTemuan: 'Catat ruang perbaikan',
      judulModalTambahTemuan: 'Catat ruang perbaikan',
      itemLabelTemuan: 'ruang perbaikan',
      kosongTemuan: 'Belum ada ruang perbaikan.',
      kolomCatatanTindakLanjut: 'Catatan saran',
      tombolTambahTindakLanjut: 'Catat saran',
      judulModalTambahTindakLanjut: 'Catat saran',
      labelInputTindakLanjut: 'Catatan saran',
      placeholderInputTindakLanjut: 'Tuliskan saran perbaikan untuk auditee…',
      syaratKosongTindakLanjut: 'Catat ruang perbaikan terlebih dahulu',
      itemLabelTindakLanjut: 'saran',
      kosongTindakLanjut: 'Belum ada saran.',
    }
  }
  return {
    tabPenugasan: 'Penugasan',
    tabProsedur: 'Prosedur audit',
    tabTemuan: 'Temuan',
    tabTindakLanjut: 'Tindak lanjut',
    kolomUraianProsedur: 'Uraian prosedur audit',
    itemLabelProsedur: 'prosedur audit',
    kosongProsedur: 'Belum ada prosedur audit.',
    kolomUtamaTemuan: 'Temuan',
    kolomCatatanTemuan: 'Tindak lanjut',
    tombolTambahTemuan: 'Catat temuan',
    judulModalTambahTemuan: 'Catat temuan',
    itemLabelTemuan: 'temuan',
    kosongTemuan: 'Belum ada temuan.',
    kolomCatatanTindakLanjut: 'Catatan tindak lanjut',
    tombolTambahTindakLanjut: 'Catat tindak lanjut',
    judulModalTambahTindakLanjut: 'Catat tindak lanjut',
    labelInputTindakLanjut: 'Catatan tindak lanjut',
    placeholderInputTindakLanjut: 'Tuliskan catatan perkembangan tindak lanjut…',
    syaratKosongTindakLanjut: 'Catat temuan terlebih dahulu',
    itemLabelTindakLanjut: 'tindak lanjut',
    kosongTindakLanjut: 'Belum ada tindak lanjut.',
  }
}

const PROSEDUR_ASSURANCE_CONTOH: ProsedurKerjaItem[] = [
  {
    id: 'pa-as-1',
    kode: 'PA-01',
    area: 'Tata Kelola & Kebijakan',
    uraian: 'Reviu kelengkapan SOP, kebijakan internal, dan pembagian kewenangan unit auditee.',
    tujuan: 'Memastikan kebijakan operasional tersedia, mutakhir, dan disahkan pejabat berwenang.',
    pelaksana: 'Ketua Tim Audit',
    status: 'Selesai',
    catatan: 'Dokumen SOP versi terbaru telah diterima dan diuji kecukupannya.',
  },
  {
    id: 'pa-as-2',
    kode: 'PA-02',
    area: 'Pengendalian Akses & Otorisasi',
    uraian: 'Pengujian sampling hak akses pengguna serta matriks persetujuan transaksi operasional.',
    tujuan: 'Memverifikasi penerapan segregation of duties dan pencegahan akses tidak sah.',
    pelaksana: 'Tim Audit',
    status: 'Berjalan',
    catatan: 'Sampling 25 transaksi kuartal berjalan sedang divalidasi.',
  },
  {
    id: 'pa-as-3',
    kode: 'PA-03',
    area: 'Kepatuhan & Pelaporan',
    uraian: 'Rekonsiliasi laporan berkala dengan data sumber dan bukti pendukung transaksi.',
    tujuan: 'Memastikan akurasi, kelengkapan, dan ketepatan waktu pelaporan manajemen.',
    pelaksana: 'Tim Audit',
    status: 'Berjalan',
    catatan: 'Menunggu konfirmasi selisih pencatatan dari PIC auditee.',
  },
  {
    id: 'pa-as-4',
    kode: 'PA-04',
    area: 'Pemantauan Risiko',
    uraian: 'Evaluasi efektivitas mitigasi risiko utama serta rencana tindak perbaikan unit.',
    tujuan: 'Menilai kesesuaian mitigasi terhadap profil risiko yang ditetapkan perusahaan.',
    pelaksana: 'Inspektur Operasional Audit',
    status: 'Belum mulai',
    catatan: 'Dijadwalkan setelah pengujian substantif selesai.',
  },
]

const PROSEDUR_INVESTIGATIF_CONTOH: ProsedurKerjaItem[] = [
  {
    id: 'pa-inv-1',
    kode: 'PI-01',
    area: 'Pengumpulan Bukti Awal',
    uraian: 'Identifikasi, pengamanan, dan inventarisasi dokumen serta data elektronik terkait indikasi penyimpangan.',
    tujuan: 'Menjaga keutuhan rantai bukti (chain of custody) untuk keperluan pembuktian.',
    pelaksana: 'Ketua Tim Audit',
    status: 'Selesai',
    catatan: 'Berita acara serah terima bukti awal telah ditandatangani.',
  },
  {
    id: 'pa-inv-2',
    kode: 'PI-02',
    area: 'Analisis Forensik Transaksi',
    uraian: 'Penelusuran alur transaksi, dokumen pendukung, dan anomali pencatatan pada periode kejadian.',
    tujuan: 'Mengidentifikasi pola penyimpangan, pihak terkait, serta kronologi kejadian.',
    pelaksana: 'Tim Audit',
    status: 'Berjalan',
    catatan: 'Analisis kronologi transaksi dan perbandingan dokumen sedang berlangsung.',
  },
  {
    id: 'pa-inv-3',
    kode: 'PI-03',
    area: 'Klarifikasi & Wawancara',
    uraian: 'Pelaksanaan wawancara terstruktur dan permintaan klarifikasi tertulis dari pihak terkait.',
    tujuan: 'Mengonfirmasi fakta lapangan dan memperoleh penjelasan resmi dari pihak terlibat.',
    pelaksana: 'Ketua Tim Audit',
    status: 'Belum mulai',
    catatan: 'Daftar pertanyaan klarifikasi sedang disusun.',
  },
  {
    id: 'pa-inv-4',
    kode: 'PI-04',
    area: 'Perhitungan Dampak',
    uraian: 'Verifikasi potensi kerugian finansial maupun dampak kepatuhan atas penyimpangan yang ditemukan.',
    tujuan: 'Menetapkan besaran dampak secara objektif sebagai dasar laporan investigatif.',
    pelaksana: 'Inspektur Operasional Audit',
    status: 'Belum mulai',
    catatan: 'Menunggu hasil klarifikasi dan kelengkapan bukti transaksi.',
  },
]

const LANGKAH_KERJA_ADVISORY_CONTOH: ProsedurKerjaItem[] = [
  {
    id: 'lk-adv-1',
    kode: 'LK-01',
    area: 'Pemetaan Kondisi Awal',
    uraian: 'Memetakan alur proses bisnis eksisting, kendala utama, dan kebutuhan pemangku kepentingan.',
    tujuan: 'Memperoleh pemahaman menyeluruh atas kondisi saat ini dan ekspektasi unit.',
    pelaksana: 'Ketua Tim Audit',
    status: 'Selesai',
    catatan: 'Dokumen pemetaan proses awal telah disepakati bersama auditee.',
  },
  {
    id: 'lk-adv-2',
    kode: 'LK-02',
    area: 'Analisis Kesenjangan & Praktik Terbaik',
    uraian: 'Membandingkan proses berjalan dengan regulasi, standar internal, dan praktik terbaik industri.',
    tujuan: 'Mengidentifikasi ruang perbaikan yang berdampak tinggi dan realistis diterapkan.',
    pelaksana: 'Tim Audit',
    status: 'Berjalan',
    catatan: 'Matriks gap analysis sedang difinalisasi.',
  },
  {
    id: 'lk-adv-3',
    kode: 'LK-03',
    area: 'Diskusi & Validasi Auditee',
    uraian: 'Lokakarya pembahasan opsi perbaikan dan kelayakan implementasi bersama unit terkait.',
    tujuan: 'Menyelaraskan saran perbaikan dengan kapasitas operasional dan prioritas unit.',
    pelaksana: 'Tim Audit',
    status: 'Belum mulai',
    catatan: 'Agenda pembahasan akan dikirimkan H-3 sebelum sesi diskusi.',
  },
  {
    id: 'lk-adv-4',
    kode: 'LK-04',
    area: 'Penyusunan Peta Jalan Saran',
    uraian: 'Merumuskan saran perbaikan terstruktur beserta prioritas, PIC, dan tahapan implementasi.',
    tujuan: 'Menyediakan panduan tindak perbaikan yang konkret bagi manajemen unit.',
    pelaksana: 'Ketua Tim Audit',
    status: 'Belum mulai',
    catatan: 'Disusun setelah validasi opsi perbaikan bersama auditee.',
  },
]

/**
 * Data contoh hardcode sementara untuk tab Prosedur audit (Assurance & Investigatif)
 * dan tab Langkah kerja (Advisory) sebelum tabel Dataverse terpisah tersedia.
 */
export function dataProsedurKerjaContoh(jenis: number): ProsedurKerjaItem[] {
  if (jenis === JENIS_ADVISORY) return LANGKAH_KERJA_ADVISORY_CONTOH
  if (jenis === JENIS_INVESTIGATIF) return PROSEDUR_INVESTIGATIF_CONTOH
  return PROSEDUR_ASSURANCE_CONTOH
}
