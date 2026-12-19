import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Users, FileCheck, Clock, AlertTriangle, Calendar, Milestone, Image, FileText, ArrowUpRight, CreditCard } from 'lucide-react'
import Card from '../../components/ui/Card'
import Skeleton from '../../components/ui/Skeleton'
import StatCard from '../../components/ui/StatCard'
import BarChart from '../../components/ui/BarChart'
import DonutChart from '../../components/ui/DonutChart'
import ProgressBar from '../../components/ui/ProgressBar'
import ResponsiveTable from '../../components/ui/ResponsiveTable'
import { api } from '../../services/api'
import { formatWIBShort } from '../../utils/dateUtils'
import { useAuthStore } from '../../store/authStore'

const JURUSAN_PALETTE = ['#007643', '#38bdf8', '#f59e0b', '#14b8a6', '#8b5cf6', '#f472b6']
const SEKOLAH_BAR_COLORS = ['bg-brand-green', 'bg-blue-500', 'bg-amber-500', 'bg-teal-500', 'bg-violet-500', 'bg-pink-500']

function StatusBadge({ status }: { status?: string }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
        status === 'Terverifikasi'
          ? 'bg-brand-green/10 text-brand-green'
          : status === 'Selesai'
          ? 'bg-blue-50 text-blue-600'
          : 'bg-slate-100 text-slate-500'
      }`}
    >
      {status || 'Draft'}
    </span>
  )
}

function getSapaanWIB(): string {
  const h = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' })).getHours()
  if (h < 10) return 'Selamat pagi'
  if (h < 15) return 'Selamat siang'
  if (h < 19) return 'Selamat sore'
  return 'Selamat malam'
}

interface Stats {
  total: number
  terverifikasi: number
  selesai: number
  draft: number
}

export default function AdminDashboard() {
  const { user } = useAuthStore()
  const [stats, setStats] = useState<Stats>({ total: 0, terverifikasi: 0, selesai: 0, draft: 0 })
  const [jurusanCounts, setJurusanCounts] = useState<Record<string, number>>({})
  const [gelombangCounts, setGelombangCounts] = useState<Record<string, number>>({})
  const [sekolahList, setSekolahList] = useState<Array<{ nama: string; count: number }>>([])
  const [recent, setRecent] = useState<Array<Record<string, string>>>([])
  const [gelombangAktif, setGelombangAktif] = useState<{ gelombang: string; tanggalMulai: string; tanggalSelesai: string } | null>(null)
  const [tahunAjaran, setTahunAjaran] = useState('2026/2027')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [siswaRes, gelombangRes, configRes] = await Promise.all([
          api.siswa.getAll(),
          api.gelombang.get(),
          api.config.get(),
        ])

        if (siswaRes.status === 'ok') {
          const list = siswaRes.data as Array<Record<string, string>>
          const terverifikasi = list.filter((s) => s.status_pendaftaran === 'Terverifikasi').length
          const selesai = list.filter((s) => s.status_pendaftaran === 'Selesai').length
          const draft = list.filter((s) => s.status_pendaftaran === 'Draft').length

          setStats({
            total: list.length,
            terverifikasi,
            selesai,
            draft,
          })

          const counts: Record<string, number> = {}
          const gelCounts: Record<string, number> = {}
          const sekolah: Record<string, { nama: string; count: number }> = {}
          list.forEach((s) => {
            if (s.pilihan_jurusan) {
              counts[s.pilihan_jurusan] = (counts[s.pilihan_jurusan] || 0) + 1
            }
            if (s.gelombang) {
              gelCounts[s.gelombang] = (gelCounts[s.gelombang] || 0) + 1
            }
            const namaSekolah = String(s.asal_sekolah || '').trim().replace(/\s+/g, ' ') || 'Belum Diisi'
            const key = namaSekolah.toLowerCase()
            if (sekolah[key]) {
              sekolah[key].count += 1
            } else {
              sekolah[key] = { nama: namaSekolah, count: 1 }
            }
          })
          setJurusanCounts(counts)
          setGelombangCounts(gelCounts)
          setSekolahList(
            Object.values(sekolah).sort((a, b) => b.count - a.count || a.nama.localeCompare(b.nama, 'id')),
          )

          const sorted = [...list].sort((a, b) => {
            const ta = new Date(String(a.waktu_daftar || '')).getTime() || 0
            const tb = new Date(String(b.waktu_daftar || '')).getTime() || 0
            return tb - ta
          })
          setRecent(sorted.slice(0, 5))
        }

        if (gelombangRes.status === 'ok') {
          const gelList = gelombangRes.data as Array<Record<string, string>>
          const aktif = gelList.find((g) => g.status === 'Aktif')
          if (aktif) {
            setGelombangAktif({
              gelombang: aktif.gelombang,
              tanggalMulai: aktif.tanggal_mulai,
              tanggalSelesai: aktif.tanggal_selesai,
            })
          }
        }

        if (configRes?.status === 'ok') {
          const config = configRes.data as Record<string, string>
          if (config.TAHUN_AJARAN_AKTIF) setTahunAjaran(config.TAHUN_AJARAN_AKTIF)
        }
      } catch {
        // Handle error silently
      } finally {
        setLoading(false)
      }
    }

    fetchData()
  }, [])

  const donutData = Object.entries(jurusanCounts).map(([label, value], i) => ({
    label,
    value,
    color: JURUSAN_PALETTE[i % JURUSAN_PALETTE.length],
  }))

  const quickActions = [
    { to: '/admin/siswa', icon: Users, label: 'Data Siswa', tone: 'bg-gradient-to-br from-sky-400 to-blue-500' },
    { to: '/admin/gelombang', icon: Calendar, label: 'Gelombang', tone: 'bg-gradient-to-br from-amber-400 to-orange-500' },
    { to: '/admin/broadcast', icon: Image, label: 'Postingan', tone: 'bg-gradient-to-br from-fuchsia-400 to-purple-500' },
    { to: '/admin/formulir', icon: FileText, label: 'Formulir', tone: 'bg-gradient-to-br from-teal-400 to-brand-teal' },
    { to: '/admin/cetak-kartu', icon: CreditCard, label: 'Cetak Kartu', tone: 'bg-gradient-to-br from-emerald-400 to-brand-green' },
  ]

  return (
    <div className="space-y-6">
      <Card glass className="p-4 sm:p-6 relative overflow-hidden">
        <div className="absolute -right-16 -top-16 w-56 h-56 rounded-full bg-brand-green/10 blur-2xl pointer-events-none" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-brand-green">{getSapaanWIB()}</p>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-800 mt-1">
              {user?.nama}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Ringkasan pendaftaran SPMB — Tahun Ajaran {tahunAjaran}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {gelombangAktif ? (
              <>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-brand-green/10 text-brand-green text-xs font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-brand-green animate-pulse" />
                  {gelombangAktif.gelombang} Aktif
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-badge text-slate-600 text-xs font-medium">
                  <Milestone className="w-3.5 h-3.5 text-brand-green" />
                  {formatWIBShort(gelombangAktif.tanggalMulai)} s.d. {formatWIBShort(gelombangAktif.tanggalSelesai)}
                </span>
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 text-amber-700 text-xs font-medium">
                <AlertTriangle className="w-3.5 h-3.5" />
                Belum ada gelombang aktif
              </span>
            )}
          </div>
        </div>
      </Card>

      {loading ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} glass className="p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-2 flex-1">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-8 w-16" />
                    <Skeleton className="h-3 w-28" />
                  </div>
                  <Skeleton className="h-10 w-10 rounded-xl shrink-0" />
                </div>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card glass className="p-4 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="space-y-2">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-3 w-40" />
                </div>
                <Skeleton className="h-4 w-16" />
              </div>
              <div className="flex items-center gap-6">
                <Skeleton className="h-40 w-40 rounded-full shrink-0" />
                <div className="flex-1 space-y-3">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-3">
                      <Skeleton className="h-3 w-3 rounded-full" />
                      <Skeleton className="h-3 flex-1" />
                      <Skeleton className="h-3 w-10" />
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            <Card glass className="p-4 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="space-y-2">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-40" />
                </div>
                <Skeleton className="h-4 w-14" />
              </div>
              <div className="space-y-4">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <Skeleton className="h-4 w-28 sm:w-36 shrink-0" />
                    <Skeleton className="h-7 flex-1 rounded-lg" />
                    <Skeleton className="h-4 w-16 shrink-0" />
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <Card glass className="p-4 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="space-y-2">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-3 w-56 max-w-full" />
              </div>
              <Skeleton className="h-4 w-16" />
            </div>
            <div className="space-y-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <div className="flex justify-between gap-3">
                    <Skeleton className="h-3 w-40 max-w-full" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                  <Skeleton className="h-2 w-full rounded-full" />
                </div>
              ))}
            </div>
          </Card>
        </>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard icon={Users} label="Total Pendaftar" value={stats.total} tone="blue" hint="Seluruh calon siswa" />
            <StatCard icon={FileCheck} label="Terverifikasi" value={stats.terverifikasi} tone="green" hint="Berkas lolos verifikasi" />
            <StatCard icon={Clock} label="Selesai" value={stats.selesai} tone="amber" hint="Pendaftaran difinalisasi" />
            <StatCard icon={AlertTriangle} label="Draft" value={stats.draft} tone="slate" hint="Masih dilengkapi siswa" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card glass className="p-4 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Pendaftar per Program Keahlian</h3>
                  <p className="text-xs text-slate-400">Distribusi kompetensi keahlian utama</p>
                </div>
                <Link
                  to="/admin/siswa"
                  className="inline-flex min-h-touch min-w-touch items-center justify-center gap-1 text-xs font-medium text-brand-green hover:text-brand-green-dark transition-colors"
                >
                  Lihat data
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              {donutData.length > 0 ? (
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <DonutChart data={donutData} centerLabel="Pendaftar" />
                </div>
              ) : (
                <p className="text-sm text-slate-400 text-center py-10">Belum ada data</p>
              )}
            </Card>

            <Card glass className="p-4 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Pendaftar per Gelombang</h3>
                  <p className="text-xs text-slate-400">Sebaran pendaftar per gelombang aktif</p>
                </div>
                <Link
                  to="/admin/gelombang"
                  className="inline-flex min-h-touch min-w-touch items-center justify-center gap-1 text-xs font-medium text-brand-green hover:text-brand-green-dark transition-colors"
                >
                  Kelola
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              {Object.entries(gelombangCounts).length > 0 ? (
                <BarChart
                  data={Object.entries(gelombangCounts).map(([gelombang, count]) => ({
                    label: gelombang,
                    value: count,
                    color: '#2f7d4f',
                  }))}
                  valueSuffix="siswa"
                />
              ) : (
                <p className="text-sm text-slate-400 text-center py-10">Belum ada data</p>
              )}
            </Card>
          </div>

          <Card glass className="p-4 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-800">Pendaftar per Asal Sekolah</h3>
                <p className="text-xs text-slate-400">
                  Distribusi pendaftar dari setiap sekolah asal — total {stats.total} pendaftar
                </p>
              </div>
              <Link
                to="/admin/siswa"
                className="inline-flex min-h-touch min-w-touch items-center justify-center gap-1 text-xs font-medium text-brand-green hover:text-brand-green-dark transition-colors"
              >
                Lihat data
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            {sekolahList.length > 0 ? (
              <div className="max-h-96 space-y-4 overflow-y-auto pr-1">
                {sekolahList.map((sekolah, i) => (
                  <ProgressBar
                    key={sekolah.nama}
                    label={sekolah.nama}
                    count={sekolah.count}
                    total={stats.total}
                    color={SEKOLAH_BAR_COLORS[i % SEKOLAH_BAR_COLORS.length]}
                  />
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-400 text-center py-10">Belum ada data</p>
            )}
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card glass className="p-4 sm:p-6 lg:col-span-2">
              <h3 className="text-sm font-bold text-slate-800 mb-4">Akses Cepat</h3>
              <div className="grid grid-cols-2 gap-3 mb-5">
                {quickActions.map(({ to, icon: Icon, label, tone }) => (
                  <Link
                    key={to}
                    to={to}
                    className="glass-card-hover flex min-h-touch min-w-touch items-center gap-3 p-3.5 rounded-2xl glass-badge hover:bg-white/80"
                  >
                    <div className={`w-10 h-10 rounded-xl ${tone} flex items-center justify-center shrink-0 shadow-md shadow-black/5`}>
                      <Icon className="w-5 h-5 text-white" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-700 leading-tight">{label}</p>
                      <p className="text-xs text-slate-400">Kelola sekarang</p>
                    </div>
                  </Link>
                ))}
              </div>
              <div className="rounded-2xl bg-brand-green/[0.06] border border-brand-green/10 p-4">
                <div className="space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Tahun Ajaran</span>
                    <span className="font-bold text-slate-800">{tahunAjaran}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Gelombang Aktif</span>
                    <span className="font-bold text-brand-green">{gelombangAktif?.gelombang || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Periode Aktif</span>
                    <span className="font-semibold text-slate-700">
                      {gelombangAktif ? `${formatWIBShort(gelombangAktif.tanggalMulai)} s.d. ${formatWIBShort(gelombangAktif.tanggalSelesai)}` : '-'}
                    </span>
                  </div>
                </div>
              </div>
            </Card>
          </div>

          {recent.length > 0 && (
            <Card glass className="overflow-hidden">
              <div className="flex flex-col gap-3 p-4 pb-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:pb-3 sm:pt-5">
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Pendaftar Terbaru</h3>
                  <p className="text-xs text-slate-400">Aktivitas pendaftaran paling baru</p>
                </div>
                <Link
                  to="/admin/siswa"
                  className="inline-flex min-h-touch min-w-touch items-center justify-center gap-1 text-xs font-medium text-brand-green hover:text-brand-green-dark transition-colors"
                >
                  Semua data
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <ResponsiveTable
                caption="Daftar pendaftar terbaru"
                className="px-4 pb-4 sm:px-0"
                minWidth={640}
                columns={[
                  {
                    key: 'nama',
                    header: 'Nama',
                    render: (s) => <span className="font-medium text-slate-800">{s.nama_lengkap || '-'}</span>,
                  },
                  {
                    key: 'id',
                    header: 'ID Pendaftaran',
                    render: (s) => <span className="font-mono text-xs text-brand-green">{s.id_pendaftaran || '-'}</span>,
                  },
                  {
                    key: 'jurusan',
                    header: 'Program Keahlian',
                    render: (s) => s.pilihan_jurusan || '-',
                  },
                  {
                    key: 'status',
                    header: 'Status',
                    render: (s) => <StatusBadge status={s.status_pendaftaran} />,
                  },
                ]}
                data={recent}
                getRowId={(s) => s.id_pendaftaran}
                mobileCard={(s) => (
                  <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-800">{s.nama_lengkap || '-'}</p>
                        <p className="mt-0.5 font-mono text-xs text-brand-green">{s.id_pendaftaran || '-'}</p>
                      </div>
                      <div className="shrink-0">
                        <StatusBadge status={s.status_pendaftaran} />
                      </div>
                    </div>
                    <p className="mt-3 text-xs text-slate-500">
                      Program Keahlian: <span className="font-medium text-slate-700">{s.pilihan_jurusan || '-'}</span>
                    </p>
                  </div>
                )}
                emptyMessage="Belum ada pendaftar terbaru."
              />
            </Card>
          )}
        </>
      )}
    </div>
  )
}
