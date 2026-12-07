"""Buat 22 tabel + kolom non-lookup sesuai spesifikasi Tahap 1."""
from __future__ import annotations

from dv_client import Dataverse, show

dv = Dataverse()


def lbl(t):
    return {
        '@odata.type': 'Microsoft.Dynamics.CRM.Label',
        'LocalizedLabels': [{'@odata.type': 'Microsoft.Dynamics.CRM.LocalizedLabel', 'Label': t, 'LanguageCode': 1033}],
        'UserLocalizedLabel': {'@odata.type': 'Microsoft.Dynamics.CRM.LocalizedLabel', 'Label': t, 'LanguageCode': 1033},
    }


def req(v, can=True):
    return {'Value': v, 'CanBeChanged': can, 'ManagedPropertyLogicalName': 'canmodifyrequirementlevelsettings'}


def sn(ln):
    return 'asdp_spi_' + '_'.join(x.capitalize() for x in ln[9:].split('_'))


def base(ln, display, typ, reqv='None'):
    return {
        '@odata.type': 'Microsoft.Dynamics.CRM.' + typ,
        'SchemaName': sn(ln), 'LogicalName': ln, 'DisplayName': lbl(display),
        'RequiredLevel': req(reqv),
    }


def text(ln, display, primary=False, reqv='None', maxlen=100):
    a = base(ln, display, 'StringAttributeMetadata', reqv)
    a.update({'IsPrimaryName': primary, 'MaxLength': maxlen, 'FormatName': {'Value': 'Text'}})
    return a


def memo(ln, display, reqv='None', maxlen=2000):
    a = base(ln, display, 'MemoAttributeMetadata', reqv)
    a.update({'Format': 'TextArea', 'MaxLength': maxlen})
    return a


def integer(ln, display, reqv='None', minv=None, maxv=None):
    a = base(ln, display, 'IntegerAttributeMetadata', reqv)
    a.update({'Format': 'None', 'SourceTypeMask': 0})
    if minv is not None:
        a['MinValue'] = minv
    if maxv is not None:
        a['MaxValue'] = maxv
    return a


def money(ln, display, reqv='None'):
    a = base(ln, display, 'MoneyAttributeMetadata', reqv)
    a.update({'PrecisionSource': 2})
    return a


def date(ln, display, reqv='None', fmt='DateOnly'):
    a = base(ln, display, 'DateTimeAttributeMetadata', reqv)
    a['Format'] = fmt
    return a


def boolean(ln, display, reqv='None', default=False):
    a = base(ln, display, 'BooleanAttributeMetadata', reqv)
    a.update({
        'DefaultValue': default,
        'OptionSet': {
            '@odata.type': 'Microsoft.Dynamics.CRM.BooleanOptionSetMetadata',
            'OptionSetType': 'Boolean',
            'TrueOption': {'Value': 1, 'Label': lbl('Ya')},
            'FalseOption': {'Value': 0, 'Label': lbl('Tidak')},
        },
    })
    return a


def global_choice(ln, display, name, reqv='None'):
    a = base(ln, display, 'PicklistAttributeMetadata', reqv)
    a['OptionSet'] = {
        '@odata.type': 'Microsoft.Dynamics.CRM.OptionSetMetadata',
        'IsGlobal': True, 'Name': name, 'OptionSetType': 'Picklist',
    }
    return a


def local_choice(ln, display, options, reqv='None'):
    a = base(ln, display, 'PicklistAttributeMetadata', reqv)
    a['OptionSet'] = {
        '@odata.type': 'Microsoft.Dynamics.CRM.OptionSetMetadata',
        'IsGlobal': False, 'OptionSetType': 'Picklist',
        'Options': [{'Value': v, 'Label': lbl(t)} for v, t in options],
    }
    return a


def file_col(ln, display, reqv='None'):
    a = base(ln, display, 'FileAttributeMetadata', reqv)
    a['MaxSizeInKB'] = 10240
    return a


A = 'ApplicationRequired'
R = 'None'
G1 = 'asdp_spi_status_dokumen'
G2 = 'asdp_spi_jenis_penugasan'
G3 = 'asdp_spi_halaman_akses'
G4 = 'asdp_spi_level_akses'
G5 = 'asdp_spi_jenis_dokumen'
G6 = 'asdp_spi_status_langkah'
G7 = 'asdp_spi_status_persetujuan'
G8 = 'asdp_spi_keputusan_persetujuan'
G9 = 'asdp_spi_tingkat_risiko'
L1 = [(10, 'TW I'), (20, 'TW II'), (30, 'TW III'), (40, 'TW IV')]
L2 = [(10, 'Operasional'), (20, 'Keuangan'), (30, 'Teknologi'), (40, 'Strategis'), (50, 'Kepatuhan'), (60, 'SDM')]
L4 = [(10, 'Open'), (20, 'Dalam proses'), (30, 'Menunggu verifikasi'), (40, 'Closed')]
L5 = [(10, 'Lampiran'), (20, 'Output langkah'), (30, 'Bukti tindak lanjut'), (40, 'Draf AI')]
L6 = [(10, 'Draf'), (20, 'Dipakai'), (30, 'Dipakai disunting')]

TABLES = [
 ('asdp_spi_pegawai', 'Pegawai', 'Pegawai', 'UserOwned', False, [
   text('asdp_spi_nama_pegawai', 'Nama', True, A), boolean('asdp_spi_aktif', 'Aktif', A, True)]),
 ('asdp_spi_peran', 'Peran', 'Peran', 'OrganizationOwned', True, [
   text('asdp_spi_nama_peran', 'Nama', True, A), memo('asdp_spi_keterangan', 'Keterangan'),
   boolean('asdp_spi_bawaan_sistem', 'Bawaan sistem', A)]),
 ('asdp_spi_akses_peran', 'Akses Peran', 'Akses Peran', 'OrganizationOwned', True, [
   text('asdp_spi_nama_aturan', 'Nama aturan', True, A),
   global_choice('asdp_spi_halaman', 'Halaman', G3, A),
   global_choice('asdp_spi_level', 'Level', G4, A)]),
 ('asdp_spi_peran_tim', 'Peran Tim', 'Peran Tim', 'OrganizationOwned', False, [
   text('asdp_spi_nama_peran_tim', 'Nama', True, A), boolean('asdp_spi_penanda_qa', 'Penanda QA', A)]),
 ('asdp_spi_templat_fase', 'Templat Fase', 'Templat Fase', 'OrganizationOwned', True, [
   text('asdp_spi_nama_fase', 'Nama fase', True, A),
   global_choice('asdp_spi_jenis_penugasan', 'Jenis penugasan', G2, A),
   integer('asdp_spi_urutan_fase', 'Urutan', A, 1), boolean('asdp_spi_aktif', 'Aktif', A, True)]),
 ('asdp_spi_templat_langkah', 'Templat Langkah', 'Templat Langkah', 'OrganizationOwned', True, [
   text('asdp_spi_rincian_prosedur', 'Rincian prosedur', True, A),
   text('asdp_spi_kode', 'Kode'), text('asdp_spi_deliverable', 'Deliverable'),
   text('asdp_spi_sub_kegiatan_dari', 'Sub-kegiatan dari'), text('asdp_spi_kelompok_persetujuan', 'Kelompok persetujuan'),
   boolean('asdp_spi_perlu_persetujuan', 'Perlu persetujuan', A, True),
   boolean('asdp_spi_langkah_laporan_akhir', 'Langkah laporan akhir', A),
   integer('asdp_spi_urutan_langkah', 'Urutan', A, 1)]),
 ('asdp_spi_alur_tahap', 'Alur Tahap', 'Alur Tahap', 'OrganizationOwned', True, [
   text('asdp_spi_nama_aturan', 'Nama aturan', True, A),
   global_choice('asdp_spi_jenis_dokumen', 'Jenis dokumen', G5, A),
   global_choice('asdp_spi_jenis_penugasan', 'Jenis penugasan', G2),
   text('asdp_spi_kunci_blok', 'Kunci blok', reqv=A), integer('asdp_spi_urutan_tahap', 'Urutan tahap', A, 1)]),
 ('asdp_spi_universe_versi', 'Versi Audit Universe', 'Versi Audit Universe', 'UserOwned', True, [
   text('asdp_spi_nama_versi', 'Nama versi', True, A),
   global_choice('asdp_spi_status', 'Status', G1, A)]),
 ('asdp_spi_audit_universe', 'Objek Audit Universe', 'Objek Audit Universe', 'UserOwned', False, [
   text('asdp_spi_nama_objek', 'Nama objek', True, A), text('asdp_spi_unit_fungsi', 'Unit atau fungsi', reqv=A),
   local_choice('asdp_spi_kategori', 'Kategori', L2, A),
   integer('asdp_spi_kemungkinan', 'Kemungkinan', A, 1, 5), integer('asdp_spi_dampak', 'Dampak', A, 1, 5),
   date('asdp_spi_audit_terakhir', 'Audit terakhir')]),
 ('asdp_spi_renstra', 'Renstra', 'Renstra', 'UserOwned', False, [
   text('asdp_spi_nama_renstra', 'Nama renstra', True, A),
   integer('asdp_spi_tahun', 'Tahun', A, 1900, 2100), global_choice('asdp_spi_status', 'Status', G1, A)]),
 ('asdp_spi_renstra_item', 'Item Renstra', 'Item Renstra', 'UserOwned', False, [
   text('asdp_spi_judul', 'Judul', True, A), global_choice('asdp_spi_jenis_penugasan', 'Jenis penugasan', G2, A),
   local_choice('asdp_spi_triwulan', 'Triwulan', L1, A),
   integer('asdp_spi_perkiraan_hari_kerja', 'Perkiraan hari kerja', A, 1)]),
 ('asdp_spi_penugasan', 'Penugasan', 'Penugasan', 'UserOwned', False, [
   text('asdp_spi_nama_penugasan', 'Nama', True, A), global_choice('asdp_spi_jenis', 'Jenis', G2, A),
   text('asdp_spi_auditee', 'Auditee', reqv=A), text('asdp_spi_pic_auditee', 'PIC auditee'),
   date('asdp_spi_mulai', 'Mulai', A), date('asdp_spi_rencana_selesai', 'Rencana selesai', A),
   global_choice('asdp_spi_status_persetujuan', 'Status persetujuan', G1, A),
   money('asdp_spi_realisasi_biaya', 'Realisasi biaya')]),
 ('asdp_spi_tim_penugasan', 'Anggota Tim Penugasan', 'Anggota Tim Penugasan', 'UserOwned', False, [
   text('asdp_spi_nama_anggota', 'Nama anggota', True, A)]),
 ('asdp_spi_langkah', 'Langkah Penugasan', 'Langkah Penugasan', 'UserOwned', False, [
   text('asdp_spi_rincian_prosedur', 'Rincian prosedur', True, A), text('asdp_spi_fase', 'Fase', reqv=A),
   integer('asdp_spi_urutan_fase', 'Urutan fase', A), integer('asdp_spi_urutan_langkah', 'Urutan langkah', A),
   text('asdp_spi_kode', 'Kode'), text('asdp_spi_deliverable', 'Deliverable'),
   text('asdp_spi_sub_kegiatan_dari', 'Sub-kegiatan dari'), text('asdp_spi_kelompok_persetujuan', 'Kelompok persetujuan'),
   boolean('asdp_spi_perlu_persetujuan', 'Perlu persetujuan', A, True),
   date('asdp_spi_rencana_selesai', 'Rencana selesai', A), date('asdp_spi_realisasi_selesai', 'Realisasi selesai'),
   boolean('asdp_spi_penanda_qa', 'Penanda QA'), date('asdp_spi_tanggal_qa', 'Tanggal QA'),
   memo('asdp_spi_ringkasan_output', 'Ringkasan output'),
   global_choice('asdp_spi_status_persetujuan', 'Status persetujuan', G6, A)]),
 ('asdp_spi_berkas', 'Berkas', 'Berkas', 'UserOwned', False, [
   text('asdp_spi_nama_berkas', 'Nama berkas', True, A), local_choice('asdp_spi_jenis', 'Jenis', L5, A),
   file_col('asdp_spi_file', 'File', A), text('asdp_spi_nama_dokumen', 'Nama dokumen'),
   text('asdp_spi_versi_prompt', 'Versi prompt'), boolean('asdp_spi_sudah_disunting_manual', 'Sudah disunting manual')]),
 ('asdp_spi_komentar', 'Komentar Langkah', 'Komentar Langkah', 'UserOwned', False, [
   text('asdp_spi_judul_komentar', 'Judul', True, A), memo('asdp_spi_isi', 'Isi komentar', A)]),
 ('asdp_spi_log_ai', 'Log Generate AI', 'Log Generate AI', 'UserOwned', False, [
   text('asdp_spi_nama_generate', 'Nama generate', True, A), text('asdp_spi_nama_dokumen', 'Nama dokumen', reqv=A),
   local_choice('asdp_spi_status', 'Status', L6, A), text('asdp_spi_versi_prompt', 'Versi prompt', reqv=A),
   integer('asdp_spi_jumlah_regenerate', 'Jumlah regenerate', A, 0)]),
 ('asdp_spi_temuan', 'Temuan', 'Temuan', 'UserOwned', False, [
   text('asdp_spi_judul', 'Judul', True, A), text('asdp_spi_kode', 'Kode', reqv=A),
   memo('asdp_spi_kondisi', 'Kondisi', A), memo('asdp_spi_kriteria', 'Kriteria', A),
   memo('asdp_spi_rekomendasi', 'Rekomendasi', A), global_choice('asdp_spi_tingkat_risiko', 'Tingkat risiko', G9, A),
   text('asdp_spi_pic_auditee', 'PIC auditee', reqv=A), date('asdp_spi_target_penyelesaian', 'Target penyelesaian', A),
   local_choice('asdp_spi_status', 'Status', L4, A), date('asdp_spi_tanggal_closed', 'Tanggal closed')]),
 ('asdp_spi_tindak_lanjut', 'Tindak Lanjut', 'Tindak Lanjut', 'UserOwned', False, [
   text('asdp_spi_judul_tindak_lanjut', 'Judul', True, A), date('asdp_spi_tanggal', 'Tanggal', A),
   memo('asdp_spi_catatan', 'Catatan', A)]),
 ('asdp_spi_persetujuan', 'Persetujuan', 'Persetujuan', 'UserOwned', False, [
   text('asdp_spi_judul', 'Judul', True, A), global_choice('asdp_spi_jenis_dokumen', 'Jenis dokumen', G5, A),
   date('asdp_spi_tanggal_diajukan', 'Tanggal diajukan', A, 'DateAndTime'),
   integer('asdp_spi_tahap_saat_ini', 'Tahap saat ini', A), integer('asdp_spi_jumlah_tahap', 'Jumlah tahap', A),
   global_choice('asdp_spi_status', 'Status', G7, A)]),
 ('asdp_spi_persetujuan_tahap', 'Tahap Persetujuan', 'Tahap Persetujuan', 'OrganizationOwned', False, [
   text('asdp_spi_nama_tahap', 'Nama tahap', True, A), integer('asdp_spi_urutan', 'Urutan', A)]),
 ('asdp_spi_persetujuan_log', 'Riwayat Persetujuan', 'Riwayat Persetujuan', 'OrganizationOwned', False, [
   text('asdp_spi_nama_log', 'Nama log', True, A), integer('asdp_spi_tahap', 'Tahap', A),
   date('asdp_spi_tanggal', 'Tanggal', A, 'DateAndTime'), global_choice('asdp_spi_keputusan', 'Keputusan', G8, A),
   memo('asdp_spi_catatan', 'Catatan')]),
]

created = 0
failed = []
for logical, display, plural, ownership, audit, attrs in TABLES:
    s, p = dv.get(f"EntityDefinitions(LogicalName='{logical}')?$select=MetadataId")
    if s == 200:
        print('SKIP sudah ada', logical)
        continue
    body = {
        '@odata.type': 'Microsoft.Dynamics.CRM.EntityMetadata',
        'SchemaName': sn(logical), 'LogicalName': logical,
        'DisplayName': lbl(display), 'DisplayCollectionName': lbl(plural),
        'OwnershipType': ownership, 'HasActivities': False, 'HasNotes': False, 'IsActivity': False,
        'IsAuditEnabled': {'Value': audit}, 'PrimaryNameAttribute': attrs[0]['LogicalName'],
        'Attributes': attrs,
    }
    s, p = dv.post('EntityDefinitions', body)
    if s in (200, 201, 204):
        print('OK  ', logical)
        created += 1
    else:
        print('FAIL', logical, s, str(p)[:600])
        failed.append(logical)

print('DIBUAT=', created, 'GAGAL=', failed)
