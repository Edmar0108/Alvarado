import { useEffect, useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, CalendarDays, Filter } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import type { ReservationWithDetails, ReservationStatus } from '@/types/database'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import EmptyState from '@/components/ui/EmptyState'
import StatusBadge from '@/components/ui/StatusBadge'
import {
  formatDate,
  formatDateTime,
  formatCurrency,
  RESERVATION_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from '@/lib/constants'

const STATUS_FILTERS: { value: string; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'confirmada', label: 'Confirmada' },
  { value: 'entregada', label: 'Entregada' },
  { value: 'devolucion_parcial', label: 'Devolución parcial' },
  { value: 'devuelta', label: 'Devuelta' },
  { value: 'cerrada', label: 'Cerrada' },
  { value: 'cancelada', label: 'Cancelada' },
]

export default function ReservationsPage() {
  const navigate = useNavigate()
  const [reservations, setReservations] = useState<ReservationWithDetails[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('todas')

  useEffect(() => {
    fetchReservations()
  }, [])

  const fetchReservations = async () => {
    setLoading(true)
    setError(null)
    const { data, error: err } = await supabase
      .from('reservations')
      .select('*, quotations(*, clients(*))')
      .order('logistics_start', { ascending: false })

    if (err) {
      setError('Error al cargar las reservas')
      console.error(err)
    } else {
      setReservations((data as unknown as ReservationWithDetails[]) ?? [])
    }
    setLoading(false)
  }

  const filtered = useMemo(() => {
    return reservations.filter((r) => {
      if (statusFilter !== 'todas' && r.status !== statusFilter) return false
      if (search) {
        const term = search.toLowerCase()
        const clientName = r.quotations?.clients?.name?.toLowerCase() ?? ''
        const folio = r.quotations?.folio?.toLowerCase() ?? ''
        if (!clientName.includes(term) && !folio.includes(term)) return false
      }
      return true
    })
  }, [reservations, statusFilter, search])

  if (loading) return <LoadingSpinner />

  if (error) {
    return (
      <div className="text-center py-12">
        <p className="text-red-600 mb-4">{error}</p>
        <button
          onClick={fetchReservations}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          Reintentar
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-2xl font-bold text-gray-900">Reservas</h1>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Buscar por cliente o folio..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          />
        </div>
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

      {filtered.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-6 w-6" />}
          title="Sin reservas"
          description={search || statusFilter !== 'todas' ? 'No se encontraron reservas con esos filtros' : 'Aún no hay reservas registradas'}
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Folio</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Cliente</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Fecha evento</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Logística</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Estado</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Pago</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filtered.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => navigate(`/reservas/${r.id}`)}
                    className="hover:bg-gray-50 cursor-pointer transition-colors"
                  >
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-blue-600">
                      {r.quotations?.folio ?? '—'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {r.quotations?.clients?.name ?? '—'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                      {r.quotations?.event_date ? formatDate(r.quotations.event_date) : '—'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                      <div className="text-xs">
                        <div>Inicio: {formatDateTime(r.logistics_start)}</div>
                        <div>Fin: {formatDateTime(r.logistics_end)}</div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {formatCurrency(r.quotations?.total ?? 0)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <StatusBadge status={r.status} labels={RESERVATION_STATUS_LABELS} />
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <StatusBadge status={r.payment_status} labels={PAYMENT_STATUS_LABELS} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {filtered.map((r) => (
              <div
                key={r.id}
                onClick={() => navigate(`/reservas/${r.id}`)}
                className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 cursor-pointer hover:shadow-md transition-shadow"
              >
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <p className="text-sm font-medium text-blue-600">{r.quotations?.folio ?? '—'}</p>
                    <p className="text-sm font-semibold text-gray-900">{r.quotations?.clients?.name ?? '—'}</p>
                  </div>
                  <StatusBadge status={r.status} labels={RESERVATION_STATUS_LABELS} />
                </div>
                <div className="flex items-center gap-2 text-xs text-gray-500 mb-2">
                  <CalendarDays className="h-3.5 w-3.5" />
                  <span>{r.quotations?.event_date ? formatDate(r.quotations.event_date) : '—'}</span>
                </div>
                <div className="text-xs text-gray-500 mb-3">
                  <div>Logística: {formatDateTime(r.logistics_start)} → {formatDateTime(r.logistics_end)}</div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-gray-900">{formatCurrency(r.quotations?.total ?? 0)}</span>
                  <StatusBadge status={r.payment_status} labels={PAYMENT_STATUS_LABELS} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
