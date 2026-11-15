import { useEffect, useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Truck,
  RotateCcw,
  DollarSign,
  Wallet,
  CalendarDays,
  AlertTriangle,
  BarChart3,
  ChevronRight,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import type { ReservationWithDetails, Payment, Expense } from '@/types/database'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import StatusBadge from '@/components/ui/StatusBadge'
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  RESERVATION_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from '@/lib/constants'

/* ── Period helpers ── */

type Period = 'hoy' | 'semana' | 'mes' | 'personalizado'

function getPeriodRange(period: Period, customStart?: string, customEnd?: string): { start: string; end: string } {
  const now = new Date()
  if (period === 'hoy') {
    const s = new Date(now)
    s.setHours(0, 0, 0, 0)
    const e = new Date(now)
    e.setHours(23, 59, 59, 999)
    return { start: s.toISOString(), end: e.toISOString() }
  }
  if (period === 'semana') {
    const day = now.getDay()
    const diff = now.getDate() - day + (day === 0 ? -6 : 1)
    const s = new Date(now)
    s.setDate(diff)
    s.setHours(0, 0, 0, 0)
    const e = new Date(s)
    e.setDate(s.getDate() + 6)
    e.setHours(23, 59, 59, 999)
    return { start: s.toISOString(), end: e.toISOString() }
  }
  if (period === 'mes') {
    const s = new Date(now.getFullYear(), now.getMonth(), 1)
    const e = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999)
    return { start: s.toISOString(), end: e.toISOString() }
  }
  // personalizado
  return {
    start: customStart ? new Date(customStart + 'T00:00:00').toISOString() : new Date().toISOString(),
    end: customEnd ? new Date(customEnd + 'T23:59:59').toISOString() : new Date().toISOString(),
  }
}

/* ── Component ── */

export default function DashboardPage() {
  const navigate = useNavigate()
  const { isAdmin } = useAuth()

  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState<Period>('semana')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')

  // Data
  const [upcoming, setUpcoming] = useState<ReservationWithDetails[]>([])
  const [overdue, setOverdue] = useState<ReservationWithDetails[]>([])
  const [periodPayments, setPeriodPayments] = useState<Payment[]>([])
  const [periodExpenses, setPeriodExpenses] = useState<Expense[]>([])
  const [allUpcomingCount, setAllUpcomingCount] = useState(0)
  const [pendingBalance, setPendingBalance] = useState(0)

  const range = useMemo(() => getPeriodRange(period, customStart, customEnd), [period, customStart, customEnd])

  useEffect(() => {
    fetchDashboard()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.start, range.end])

  const fetchDashboard = async () => {
    setLoading(true)
    const now = new Date().toISOString()
    const in7days = new Date(Date.now() + 7 * 86400000).toISOString()

    try {
      const [upcomingRes, overdueRes, paymentsRes, expensesRes, upcomingCountRes] = await Promise.all([
        // Next 5 upcoming
        supabase
          .from('reservations')
          .select('*, quotations(*, clients(*))')
          .in('status', ['confirmada'])
          .gte('logistics_start', now)
          .order('logistics_start')
          .limit(5),
        // Overdue returns
        supabase
          .from('reservations')
          .select('*, quotations(*, clients(*))')
          .in('status', ['entregada', 'devolucion_parcial'])
          .lt('logistics_end', now)
          .order('logistics_end'),
        // Payments in period
        supabase
          .from('payments')
          .select('*')
          .gte('created_at', range.start)
          .lte('created_at', range.end),
        // Expenses in period
        supabase
          .from('expenses')
          .select('*')
          .gte('expense_date', range.start.slice(0, 10))
          .lte('expense_date', range.end.slice(0, 10)),
        // Count of upcoming deliveries (next 7 days)
        supabase
          .from('reservations')
          .select('id', { count: 'exact', head: true })
          .in('status', ['confirmada'])
          .gte('logistics_start', now)
          .lte('logistics_start', in7days),
      ])

      setUpcoming((upcomingRes.data as unknown as ReservationWithDetails[]) ?? [])
      setOverdue((overdueRes.data as unknown as ReservationWithDetails[]) ?? [])
      setPeriodPayments((paymentsRes.data as Payment[]) ?? [])
      setPeriodExpenses((expensesRes.data as Expense[]) ?? [])
      setAllUpcomingCount(upcomingCountRes.count ?? 0)

      // Compute pending balance from overdue + upcoming
      const allActive = [
        ...((upcomingRes.data as unknown as ReservationWithDetails[]) ?? []),
        ...((overdueRes.data as unknown as ReservationWithDetails[]) ?? []),
      ]
      // Sum up: total - paid for reservations that aren't fully paid
      let totalPending = 0
      for (const r of allActive) {
        if (r.payment_status !== 'pagado') {
          // Quick approach: we have quotation total, but need payments
          // We'll do a rough calculation from the data we have
          totalPending += r.quotations?.total ?? 0
        }
      }
      // Subtract period payments as an approximation or fetch all
      // Better: fetch pending balances specifically
      const { data: pendingReservations } = await supabase
        .from('reservations')
        .select('quotation_id, quotations(total)')
        .in('payment_status', ['pendiente', 'parcial'])
        .neq('status', 'cancelada')
      
      if (pendingReservations) {
        const pendingData = pendingReservations as unknown as { quotation_id: string; quotations: { total: number } | null }[]
        const resIds = pendingData.map((r) => r.quotation_id)
        
        let allPayData: { reservation_id: string | null; amount: number; payment_type: string }[] = []
        if (resIds.length > 0) {
          const { data: ap } = await supabase
            .from('payments')
            .select('reservation_id, amount, payment_type')
            .in('reservation_id', resIds)
          allPayData = (ap as unknown as typeof allPayData) ?? []
        }
        
        let balance = 0
        for (const r of pendingData) {
          balance += r.quotations?.total ?? 0
        }
        for (const p of allPayData) {
          if (['anticipo', 'abono', 'liquidacion'].includes(p.payment_type)) balance -= p.amount
          if (p.payment_type === 'reembolso') balance += p.amount
        }
        setPendingBalance(Math.max(0, balance))
      } else {
        setPendingBalance(0)
      }
    } catch (err) {
      console.error('Dashboard fetch error:', err)
    } finally {
      setLoading(false)
    }
  }

  // Summary computations
  const periodPaymentsTotal = useMemo(() => {
    return periodPayments
      .filter((p) => ['anticipo', 'abono', 'liquidacion'].includes(p.payment_type))
      .reduce((s, p) => s + p.amount, 0)
      - periodPayments
        .filter((p) => p.payment_type === 'reembolso')
        .reduce((s, p) => s + p.amount, 0)
  }, [periodPayments])

  const periodExpensesTotal = useMemo(() => {
    return periodExpenses.reduce((s, e) => s + e.amount, 0)
  }, [periodExpenses])

  if (loading) return <LoadingSpinner />

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-2xl font-bold text-gray-900">Panel de control</h1>
        <div className="flex flex-wrap items-center gap-2">
          {(['hoy', 'semana', 'mes', 'personalizado'] as Period[]).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                period === p
                  ? 'bg-blue-600 text-white'
                  : 'bg-white text-gray-600 border border-gray-300 hover:bg-gray-50'
              }`}
            >
              {p === 'hoy' ? 'Hoy' : p === 'semana' ? 'Esta semana' : p === 'mes' ? 'Este mes' : 'Personalizado'}
            </button>
          ))}
        </div>
      </div>

      {/* Custom date range */}
      {period === 'personalizado' && (
        <div className="flex flex-wrap gap-3 items-end bg-white rounded-xl shadow-sm border border-gray-200 p-4">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Desde</label>
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Hasta</label>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          icon={<Truck className="h-5 w-5" />}
          iconBg="bg-blue-100 text-blue-600"
          label="Próximas entregas"
          sublabel="próximos 7 días"
          value={allUpcomingCount.toString()}
        />
        <KpiCard
          icon={<RotateCcw className="h-5 w-5" />}
          iconBg="bg-orange-100 text-orange-600"
          label="Devoluciones vencidas"
          sublabel="pasaron fecha de recolección"
          value={overdue.length.toString()}
          alert={overdue.length > 0}
        />
        <KpiCard
          icon={<DollarSign className="h-5 w-5" />}
          iconBg="bg-yellow-100 text-yellow-600"
          label="Saldo por cobrar"
          sublabel="reservas activas"
          value={formatCurrency(pendingBalance)}
          alert={pendingBalance > 0}
        />
        <KpiCard
          icon={<Wallet className="h-5 w-5" />}
          iconBg="bg-green-100 text-green-600"
          label="Cobros del periodo"
          sublabel={period === 'hoy' ? 'hoy' : period === 'semana' ? 'esta semana' : period === 'mes' ? 'este mes' : 'periodo'}
          value={formatCurrency(periodPaymentsTotal)}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Próximos eventos */}
        <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-gray-400" />
              Próximos eventos
            </h2>
            <button onClick={() => navigate('/agenda')} className="text-xs text-blue-600 hover:text-blue-700 font-medium flex items-center gap-0.5">
              Ver agenda <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {upcoming.length === 0 ? (
            <p className="text-sm text-gray-500 py-4">No hay eventos próximos</p>
          ) : (
            <div className="space-y-3">
              {upcoming.map((r) => (
                <div
                  key={r.id}
                  onClick={() => navigate(`/reservas/${r.id}`)}
                  className="flex items-center justify-between border border-gray-100 rounded-lg p-3 cursor-pointer hover:bg-gray-50 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-900 truncate">{r.quotations?.clients?.name ?? '—'}</p>
                    <p className="text-xs text-gray-500">{r.quotations?.event_date ? formatDate(r.quotations.event_date) : formatDateTime(r.logistics_start)}</p>
                  </div>
                  <div className="flex items-center gap-2 ml-2">
                    <StatusBadge status={r.status} labels={RESERVATION_STATUS_LABELS} />
                    <ChevronRight className="h-4 w-4 text-gray-400" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Devoluciones vencidas */}
        <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-orange-400" />
              Devoluciones vencidas
            </h2>
          </div>
          {overdue.length === 0 ? (
            <p className="text-sm text-gray-500 py-4">Sin devoluciones vencidas</p>
          ) : (
            <div className="space-y-3">
              {overdue.map((r) => (
                <div
                  key={r.id}
                  onClick={() => navigate(`/reservas/${r.id}`)}
                  className="flex items-center justify-between border border-orange-100 rounded-lg p-3 bg-orange-50 cursor-pointer hover:bg-orange-100 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-900 truncate">
                      {r.quotations?.clients?.name ?? '—'}
                      <span className="text-xs text-gray-500 ml-2">{r.quotations?.folio ?? ''}</span>
                    </p>
                    <p className="text-xs text-orange-600 font-medium">
                      Recolección: {formatDateTime(r.logistics_end)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 ml-2">
                    <StatusBadge status={r.status} labels={RESERVATION_STATUS_LABELS} />
                    <ChevronRight className="h-4 w-4 text-gray-400" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Financial summary (admin) */}
      {isAdmin && (
        <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-gray-400" />
            Resumen financiero del periodo
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
              <p className="text-xs text-gray-500 mb-1">Total cobrado</p>
              <p className="text-xl font-semibold text-green-700">{formatCurrency(periodPaymentsTotal)}</p>
            </div>
            <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
              <p className="text-xs text-gray-500 mb-1">Total gastos</p>
              <p className="text-xl font-semibold text-orange-600">{formatCurrency(periodExpensesTotal)}</p>
            </div>
            <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
              <p className="text-xs text-gray-500 mb-1">Ganancia operativa</p>
              <p className={`text-xl font-semibold ${periodPaymentsTotal - periodExpensesTotal >= 0 ? 'text-blue-700' : 'text-red-600'}`}>
                {formatCurrency(periodPaymentsTotal - periodExpensesTotal)}
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}

/* ── KpiCard ── */
function KpiCard({
  icon,
  iconBg,
  label,
  sublabel,
  value,
  alert = false,
}: {
  icon: React.ReactNode
  iconBg: string
  label: string
  sublabel: string
  value: string
  alert?: boolean
}) {
  return (
    <div className={`bg-white rounded-xl shadow-sm border p-5 ${alert ? 'border-orange-200' : 'border-gray-200'}`}>
      <div className="flex items-center gap-3 mb-3">
        <div className={`inline-flex items-center justify-center h-10 w-10 rounded-lg ${iconBg}`}>
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-700 truncate">{label}</p>
          <p className="text-xs text-gray-400">{sublabel}</p>
        </div>
      </div>
      <p className={`text-2xl font-bold ${alert ? 'text-orange-600' : 'text-gray-900'}`}>{value}</p>
    </div>
  )
}
