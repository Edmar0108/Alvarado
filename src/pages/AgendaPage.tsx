import { useEffect, useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Clock,
  MapPin,
  Filter,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import type { ReservationWithDetails, ReservationStatus } from '@/types/database'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import EmptyState from '@/components/ui/EmptyState'
import StatusBadge from '@/components/ui/StatusBadge'
import { formatDateTime, RESERVATION_STATUS_LABELS } from '@/lib/constants'

/* ── helpers ── */

function startOfWeek(d: Date): Date {
  const day = d.getDay()
  const diff = d.getDate() - day + (day === 0 ? -6 : 1) // Monday
  const start = new Date(d)
  start.setDate(diff)
  start.setHours(0, 0, 0, 0)
  return start
}

function endOfWeek(d: Date): Date {
  const start = startOfWeek(d)
  const end = new Date(start)
  end.setDate(start.getDate() + 6)
  end.setHours(23, 59, 59, 999)
  return end
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

function toLocalDateStr(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function formatWeekLabel(start: Date, end: Date): string {
  const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }
  const s = start.toLocaleDateString('es-MX', opts)
  const e = end.toLocaleDateString('es-MX', { ...opts, year: 'numeric' })
  return `${s} – ${e}`
}

function formatDayHeader(d: Date): string {
  return d.toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

const STATUS_COLOR: Record<string, string> = {
  confirmada: 'border-l-blue-500 bg-blue-50',
  entregada: 'border-l-purple-500 bg-purple-50',
  devolucion_parcial: 'border-l-orange-500 bg-orange-50',
  devuelta: 'border-l-teal-500 bg-teal-50',
  cerrada: 'border-l-gray-400 bg-gray-50',
}

const STATUS_FILTERS: { value: string; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'confirmada', label: 'Confirmada' },
  { value: 'entregada', label: 'Entregada' },
  { value: 'devolucion_parcial', label: 'Devolución parcial' },
]

/* ── component ── */

export default function AgendaPage() {
  const navigate = useNavigate()
  const [reservations, setReservations] = useState<ReservationWithDetails[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState('todas')

  // Week navigation
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()))
  const weekEnd = useMemo(() => endOfWeek(weekStart), [weekStart])

  useEffect(() => {
    fetchAgenda()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekStart])

  const fetchAgenda = async () => {
    setLoading(true)
    setError(null)

    const startStr = weekStart.toISOString()
    const endStr = weekEnd.toISOString()

    const { data, error: err } = await supabase
      .from('reservations')
      .select('*, quotations(*, clients(*))')
      .gte('logistics_end', startStr)
      .lte('logistics_start', endStr)
      .neq('status', 'cancelada')
      .order('logistics_start')

    if (err) {
      setError('Error al cargar la agenda')
      console.error(err)
    } else {
      setReservations((data as unknown as ReservationWithDetails[]) ?? [])
    }
    setLoading(false)
  }

  const filtered = useMemo(() => {
    if (statusFilter === 'todas') return reservations
    return reservations.filter((r) => r.status === statusFilter)
  }, [reservations, statusFilter])

  // Group by day
  const grouped = useMemo(() => {
    const days: { date: Date; label: string; items: ReservationWithDetails[] }[] = []
    for (let i = 0; i < 7; i++) {
      const day = addDays(weekStart, i)
      const dateStr = toLocalDateStr(day)
      const items = filtered.filter((r) => {
        const start = toLocalDateStr(new Date(r.logistics_start))
        const end = toLocalDateStr(new Date(r.logistics_end))
        return dateStr >= start && dateStr <= end
      })
      days.push({ date: day, label: formatDayHeader(day), items })
    }
    return days
  }, [weekStart, filtered])

  const prevWeek = () => setWeekStart((s) => addDays(s, -7))
  const nextWeek = () => setWeekStart((s) => addDays(s, 7))
  const goToday = () => setWeekStart(startOfWeek(new Date()))

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-2xl font-bold text-gray-900">Agenda</h1>
        <div className="relative">
          <Filter className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="pl-10 pr-8 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none appearance-none bg-white"
          >
            {STATUS_FILTERS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Week navigation */}
      <div className="flex items-center justify-between bg-white rounded-xl shadow-sm border border-gray-200 px-4 py-3">
        <button onClick={prevWeek} className="p-1.5 rounded-md hover:bg-gray-100 transition-colors">
          <ChevronLeft className="h-5 w-5 text-gray-600" />
        </button>
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold text-gray-900">{formatWeekLabel(weekStart, weekEnd)}</span>
          <button onClick={goToday} className="text-xs text-blue-600 hover:text-blue-700 font-medium">
            Hoy
          </button>
        </div>
        <button onClick={nextWeek} className="p-1.5 rounded-md hover:bg-gray-100 transition-colors">
          <ChevronRight className="h-5 w-5 text-gray-600" />
        </button>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : error ? (
        <div className="text-center py-12">
          <p className="text-red-600 mb-4">{error}</p>
          <button onClick={fetchAgenda} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
            Reintentar
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-6 w-6" />}
          title="Sin eventos esta semana"
          description="No hay reservas programadas en este periodo"
        />
      ) : (
        <div className="space-y-4">
          {grouped.map((day) => (
            <div key={day.label}>
              {/* Day header */}
              <div className="flex items-center gap-2 mb-2">
                <div
                  className={`h-2.5 w-2.5 rounded-full ${
                    toLocalDateStr(day.date) === toLocalDateStr(new Date())
                      ? 'bg-blue-600'
                      : 'bg-gray-300'
                  }`}
                />
                <h3
                  className={`text-sm font-semibold capitalize ${
                    toLocalDateStr(day.date) === toLocalDateStr(new Date())
                      ? 'text-blue-600'
                      : 'text-gray-700'
                  }`}
                >
                  {day.label}
                </h3>
                <span className="text-xs text-gray-400">{day.items.length} evento{day.items.length !== 1 ? 's' : ''}</span>
              </div>

              {day.items.length === 0 ? (
                <p className="text-xs text-gray-400 ml-5 mb-2">Sin eventos</p>
              ) : (
                <div className="space-y-2 ml-5">
                  {day.items.map((r) => (
                    <div
                      key={r.id}
                      onClick={() => navigate(`/reservas/${r.id}`)}
                      className={`border-l-4 rounded-lg p-4 cursor-pointer hover:shadow-md transition-shadow ${
                        STATUS_COLOR[r.status] ?? 'border-l-gray-300 bg-gray-50'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-sm font-semibold text-gray-900 truncate">
                              {r.quotations?.clients?.name ?? '—'}
                            </span>
                            <StatusBadge status={r.status} labels={RESERVATION_STATUS_LABELS} />
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" />
                              {formatDateTime(r.logistics_start)} → {formatDateTime(r.logistics_end)}
                            </span>
                            {r.quotations?.event_address && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5" />
                                {r.quotations.event_address}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="text-xs text-gray-400 whitespace-nowrap">{r.quotations?.folio ?? ''}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
