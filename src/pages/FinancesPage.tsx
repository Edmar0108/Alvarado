import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  DollarSign,
  Receipt,
  TrendingUp,
  ArrowDownUp,
  Plus,
  Calendar,
  ShieldCheck,
  ShieldAlert,
  ArrowDownCircle,
  ArrowUpCircle,
  Info,
  Ban,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import type { ExpenseCategory } from '@/types/database'
import { formatCurrency, formatShortDate, PAYMENT_TYPE_LABELS } from '@/lib/constants'
import Modal from '@/components/ui/Modal'
import EmptyState from '@/components/ui/EmptyState'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

type TabKey = 'cobros' | 'gastos' | 'rentabilidad' | 'flujo'

const TABS: { key: TabKey; label: string; icon: typeof DollarSign }[] = [
  { key: 'cobros', label: 'Cobros', icon: DollarSign },
  { key: 'gastos', label: 'Gastos', icon: Receipt },
  { key: 'rentabilidad', label: 'Rentabilidad', icon: TrendingUp },
  { key: 'flujo', label: 'Flujo de caja', icon: ArrowDownUp },
]

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  tarjeta: 'Tarjeta',
  otro: 'Otro',
}

const INCOME_TYPES = new Set(['anticipo', 'abono', 'liquidacion', 'garantia_recibida'])

function getDefaultRange(): { start: string; end: string } {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return { start: `${y}-${m}-01`, end: `${y}-${m}-${d}` }
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function FinancesPage() {
  const { isAdmin } = useAuth()
  const [activeTab, setActiveTab] = useState<TabKey>('cobros')

  if (!isAdmin) {
    return (
      <EmptyState
        icon={<Ban className="h-6 w-6" />}
        title="Acceso restringido"
        description="Solo los administradores pueden acceder a la sección de finanzas."
      />
    )
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Finanzas</h1>

      {/* Tabs */}
      <div className="border-b border-gray-200 overflow-x-auto">
        <nav className="-mb-px flex gap-4" aria-label="Pestañas">
          {TABS.map((tab) => {
            const Icon = tab.icon
            const active = activeTab === tab.key
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-1 pb-3 text-sm font-medium transition-colors ${
                  active
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            )
          })}
        </nav>
      </div>

      {/* Tab content */}
      {activeTab === 'cobros' && <CobrosTab />}
      {activeTab === 'gastos' && <GastosTab />}
      {activeTab === 'rentabilidad' && <RentabilidadTab />}
      {activeTab === 'flujo' && <FlujoTab onSwitchTab={setActiveTab} />}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Shared: PeriodFilter
// ---------------------------------------------------------------------------

function PeriodFilter({
  start,
  end,
  onChange,
}: {
  start: string
  end: string
  onChange: (s: string, e: string) => void
}) {
  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
      <Calendar className="h-4 w-4 text-gray-400 hidden sm:block" />
      <label className="text-sm text-gray-600">Desde</label>
      <input
        type="date"
        value={start}
        onChange={(e) => onChange(e.target.value, end)}
        className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none bg-white"
      />
      <label className="text-sm text-gray-600">Hasta</label>
      <input
        type="date"
        value={end}
        onChange={(e) => onChange(start, e.target.value)}
        className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none bg-white"
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Shared: SummaryCard
// ---------------------------------------------------------------------------

function SummaryCard({
  label,
  value,
  color = 'gray',
  icon,
}: {
  label: string
  value: string
  color?: 'green' | 'red' | 'blue' | 'yellow' | 'gray'
  icon?: React.ReactNode
}) {
  const palette: Record<string, string> = {
    green: 'bg-green-50 text-green-700 border-green-200',
    red: 'bg-red-50 text-red-700 border-red-200',
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
    yellow: 'bg-yellow-50 text-yellow-700 border-yellow-200',
    gray: 'bg-gray-50 text-gray-700 border-gray-200',
  }
  return (
    <div className={`rounded-xl border p-4 ${palette[color]}`}>
      <div className="flex items-center gap-2 mb-1">
        {icon}
        <span className="text-xs font-medium uppercase tracking-wide opacity-80">{label}</span>
      </div>
      <p className="text-lg font-bold">{value}</p>
    </div>
  )
}

// ===========================================================================
// TAB 1: COBROS
// ===========================================================================

function CobrosTab() {
  const defaults = getDefaultRange()
  const [start, setStart] = useState(defaults.start)
  const [end, setEnd] = useState(defaults.end)
  const [payments, setPayments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const fetchPayments = useCallback(async () => {
    setLoading(true)
    const endPlusOne = new Date(end)
    endPlusOne.setDate(endPlusOne.getDate() + 1)
    const endStr = endPlusOne.toISOString().slice(0, 10)

    const { data, error } = await supabase
      .from('payments')
      .select('*, profiles(*), reservations(quotations(folio, clients(name)))')
      .gte('created_at', `${start}T00:00:00`)
      .lte('created_at', `${endStr}T00:00:00`)
      .order('created_at', { ascending: false })

    if (!error && data) {
      setPayments(data)
    }
    setLoading(false)
  }, [start, end])

  useEffect(() => {
    fetchPayments()
  }, [fetchPayments])

  // Summaries
  const totalCobrado = payments
    .filter((p) => ['anticipo', 'abono', 'liquidacion'].includes(p.payment_type))
    .reduce((s, p) => s + (p.amount ?? 0), 0)

  const totalGarantiasRecibidas = payments
    .filter((p) => p.payment_type === 'garantia_recibida')
    .reduce((s, p) => s + (p.amount ?? 0), 0)

  const totalReembolsos = payments
    .filter((p) => p.payment_type === 'reembolso')
    .reduce((s, p) => s + (p.amount ?? 0), 0)

  const totalGarantiasDevueltas = payments
    .filter((p) => p.payment_type === 'garantia_devuelta')
    .reduce((s, p) => s + (p.amount ?? 0), 0)

  const flujoNeto = totalCobrado + totalGarantiasRecibidas - totalReembolsos - totalGarantiasDevueltas

  return (
    <div className="space-y-6">
      <PeriodFilter
        start={start}
        end={end}
        onChange={(s, e) => {
          setStart(s)
          setEnd(e)
        }}
      />

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <SummaryCard
          label="Total cobrado"
          value={formatCurrency(totalCobrado)}
          color="green"
          icon={<DollarSign className="h-4 w-4" />}
        />
        <SummaryCard
          label="Garantías recibidas"
          value={formatCurrency(totalGarantiasRecibidas)}
          color="blue"
          icon={<ShieldCheck className="h-4 w-4" />}
        />
        <SummaryCard
          label="Reembolsos"
          value={formatCurrency(totalReembolsos)}
          color="red"
          icon={<ArrowDownCircle className="h-4 w-4" />}
        />
        <SummaryCard
          label="Garantías devueltas"
          value={formatCurrency(totalGarantiasDevueltas)}
          color="yellow"
          icon={<ShieldAlert className="h-4 w-4" />}
        />
        <SummaryCard
          label="Flujo neto"
          value={formatCurrency(flujoNeto)}
          color={flujoNeto >= 0 ? 'green' : 'red'}
          icon={<ArrowDownUp className="h-4 w-4" />}
        />
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : payments.length === 0 ? (
        <EmptyState
          icon={<DollarSign className="h-6 w-6" />}
          title="Sin cobros en este periodo"
          description="Ajusta las fechas para buscar movimientos."
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block bg-white rounded-xl border border-gray-200 overflow-hidden">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Fecha</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Folio evento</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Cliente</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Tipo</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Método</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Importe</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Referencia</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {payments.map((p: any) => {
                  const isIncome = INCOME_TYPES.has(p.payment_type)
                  const folio = p.reservations?.quotations?.folio ?? '—'
                  const client = p.reservations?.quotations?.clients?.name ?? '—'
                  return (
                    <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {formatShortDate(p.created_at)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-blue-600">
                        {folio}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{client}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                        {PAYMENT_TYPE_LABELS[p.payment_type] ?? p.payment_type}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {PAYMENT_METHOD_LABELS[p.payment_method] ?? p.payment_method ?? '—'}
                      </td>
                      <td
                        className={`px-6 py-4 whitespace-nowrap text-sm font-medium text-right ${
                          isIncome ? 'text-green-600' : 'text-red-600'
                        }`}
                      >
                        {isIncome ? '+' : '-'}{formatCurrency(p.amount ?? 0)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {p.reference ?? '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {payments.map((p: any) => {
              const isIncome = INCOME_TYPES.has(p.payment_type)
              const folio = p.reservations?.quotations?.folio ?? '—'
              const client = p.reservations?.quotations?.clients?.name ?? '—'
              return (
                <div key={p.id} className="bg-white rounded-xl border border-gray-200 p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-gray-500">{formatShortDate(p.created_at)}</span>
                    <span
                      className={`text-sm font-bold ${isIncome ? 'text-green-600' : 'text-red-600'}`}
                    >
                      {isIncome ? '+' : '-'}{formatCurrency(p.amount ?? 0)}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-gray-900">{client}</p>
                  <div className="flex items-center justify-between mt-1 text-xs text-gray-500">
                    <span>{PAYMENT_TYPE_LABELS[p.payment_type] ?? p.payment_type}</span>
                    <span className="font-medium text-blue-600">{folio}</span>
                  </div>
                  {p.reference && (
                    <p className="text-xs text-gray-400 mt-1">Ref: {p.reference}</p>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

// ===========================================================================
// TAB 2: GASTOS
// ===========================================================================

function GastosTab() {
  const defaults = getDefaultRange()
  const [start, setStart] = useState(defaults.start)
  const [end, setEnd] = useState(defaults.end)
  const [expenses, setExpenses] = useState<any[]>([])
  const [categories, setCategories] = useState<ExpenseCategory[]>([])
  const [reservations, setReservations] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [saving, setSaving] = useState(false)

  // Form state
  const [form, setForm] = useState({
    category_id: '',
    description: '',
    amount: '',
    expense_date: new Date().toISOString().slice(0, 10),
    reservation_id: '',
  })

  const fetchExpenses = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('expenses')
      .select('*, expense_categories(*), profiles(*)')
      .gte('expense_date', start)
      .lte('expense_date', end)
      .order('expense_date', { ascending: false })

    if (!error && data) {
      setExpenses(data)
    }
    setLoading(false)
  }, [start, end])

  const fetchCategories = useCallback(async () => {
    const { data } = await supabase.from('expense_categories').select('*').order('name')
    if (data) setCategories(data)
  }, [])

  const fetchReservations = useCallback(async () => {
    const { data } = await supabase
      .from('reservations')
      .select('id, quotations(folio, clients(name))')
      .in('status', ['confirmada', 'entregada', 'devolucion_parcial', 'devuelta'])
      .order('created_at', { ascending: false })
    if (data) setReservations(data)
  }, [])

  useEffect(() => {
    fetchExpenses()
  }, [fetchExpenses])

  useEffect(() => {
    fetchCategories()
    fetchReservations()
  }, [fetchCategories, fetchReservations])

  // Summaries
  const totalDirectos = expenses
    .filter((e) => e.reservation_id != null)
    .reduce((s, e) => s + (e.amount ?? 0), 0)

  const totalGenerales = expenses
    .filter((e) => e.reservation_id == null)
    .reduce((s, e) => s + (e.amount ?? 0), 0)

  const totalGastos = totalDirectos + totalGenerales

  // Save expense
  const handleSave = async () => {
    if (!form.description.trim() || !form.amount || !form.expense_date) return
    setSaving(true)
    const { error } = await supabase.from('expenses').insert({
      category_id: form.category_id || null,
      description: form.description.trim(),
      amount: parseFloat(form.amount),
      expense_date: form.expense_date,
      reservation_id: form.reservation_id || null,
    })
    setSaving(false)
    if (!error) {
      setShowModal(false)
      setForm({ category_id: '', description: '', amount: '', expense_date: new Date().toISOString().slice(0, 10), reservation_id: '' })
      fetchExpenses()
    }
  }

  // Helper to get folio for an expense with reservation
  const getFolio = (exp: any): string => {
    // Expense has reservation_id → find the reservation in our cache
    if (!exp.reservation_id) return 'General'
    const r = reservations.find((r: any) => r.id === exp.reservation_id)
    return (r as any)?.quotations?.folio ?? exp.reservation_id.slice(0, 8)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <PeriodFilter
          start={start}
          end={end}
          onChange={(s, e) => {
            setStart(s)
            setEnd(e)
          }}
        />
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium shrink-0"
        >
          <Plus className="h-4 w-4" />
          Registrar gasto
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <SummaryCard
          label="Gastos directos"
          value={formatCurrency(totalDirectos)}
          color="red"
          icon={<Receipt className="h-4 w-4" />}
        />
        <SummaryCard
          label="Gastos generales"
          value={formatCurrency(totalGenerales)}
          color="yellow"
          icon={<Receipt className="h-4 w-4" />}
        />
        <SummaryCard
          label="Total gastos"
          value={formatCurrency(totalGastos)}
          color="gray"
          icon={<Receipt className="h-4 w-4" />}
        />
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : expenses.length === 0 ? (
        <EmptyState
          icon={<Receipt className="h-6 w-6" />}
          title="Sin gastos en este periodo"
          description="Registra un gasto o ajusta las fechas."
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block bg-white rounded-xl border border-gray-200 overflow-hidden">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Fecha</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Categoría</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Descripción</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Evento</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Importe</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {expenses.map((e: any) => (
                  <tr key={e.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatShortDate(e.expense_date)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                      {e.expense_categories?.name ?? '—'}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900 max-w-xs truncate">
                      {e.description}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {getFolio(e)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-red-600 text-right">
                      {formatCurrency(e.amount ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {expenses.map((e: any) => (
              <div key={e.id} className="bg-white rounded-xl border border-gray-200 p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-gray-500">{formatShortDate(e.expense_date)}</span>
                  <span className="text-sm font-bold text-red-600">
                    {formatCurrency(e.amount ?? 0)}
                  </span>
                </div>
                <p className="text-sm font-medium text-gray-900">{e.description}</p>
                <div className="flex items-center justify-between mt-1 text-xs text-gray-500">
                  <span>{e.expense_categories?.name ?? '—'}</span>
                  <span>{getFolio(e)}</span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Modal: Registrar gasto */}
      <Modal open={showModal} onClose={() => setShowModal(false)} title="Registrar gasto">
        <div className="space-y-4">
          {/* Categoría */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Categoría</label>
            <select
              value={form.category_id}
              onChange={(e) => setForm({ ...form, category_id: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none bg-white"
            >
              <option value="">Sin categoría</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Descripción */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Descripción *</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Describe el gasto..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>

          {/* Importe */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Importe *</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              placeholder="0.00"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>

          {/* Fecha */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Fecha *</label>
            <input
              type="date"
              value={form.expense_date}
              onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>

          {/* Evento (opcional) */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Evento (opcional)</label>
            <select
              value={form.reservation_id}
              onChange={(e) => setForm({ ...form, reservation_id: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none bg-white"
            >
              <option value="">General (sin evento)</option>
              {reservations.map((r: any) => (
                <option key={r.id} value={r.id}>
                  {(r as any).quotations?.folio ?? '—'} — {(r as any).quotations?.clients?.name ?? ''}
                </option>
              ))}
            </select>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-2">
            <button
              onClick={() => setShowModal(false)}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
            >
              Cancelar
            </button>
            <button
              onClick={handleSave}
              disabled={saving || !form.description.trim() || !form.amount || !form.expense_date}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

// ===========================================================================
// TAB 3: RENTABILIDAD
// ===========================================================================

function RentabilidadTab() {
  const defaults = getDefaultRange()
  const [start, setStart] = useState(defaults.start)
  const [end, setEnd] = useState(defaults.end)
  const [rows, setRows] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const fetchData = useCallback(async () => {
    setLoading(true)

    // 1. Fetch reservations in period (by event_date on quotation)
    const { data: resData } = await supabase
      .from('reservations')
      .select('id, status, payment_status, quotations(id, folio, total, event_date, clients(name))')
      .not('quotations.event_date', 'is', null)
      .gte('quotations.event_date', start)
      .lte('quotations.event_date', end)
      .order('created_at', { ascending: false })

    // Filter out reservations whose quotation was filtered (null from inner filter)
    const reservations = (resData ?? []).filter((r: any) => r.quotations != null)
    const resIds = reservations.map((r: any) => r.id)

    if (resIds.length === 0) {
      setRows([])
      setLoading(false)
      return
    }

    // 2. Fetch all payments for those reservations
    const { data: paymentsData } = await supabase
      .from('payments')
      .select('*')
      .in('reservation_id', resIds)

    // 3. Fetch all expenses for those reservations
    const { data: expensesData } = await supabase
      .from('expenses')
      .select('*')
      .in('reservation_id', resIds)

    const payments = paymentsData ?? []
    const expenses = expensesData ?? []

    // 4. Build rows
    const built = reservations.map((r: any) => {
      const q = r.quotations
      const rPayments = payments.filter((p: any) => p.reservation_id === r.id)
      const rExpenses = expenses.filter((e: any) => e.reservation_id === r.id)

      const cobrado = rPayments
        .filter((p: any) => ['anticipo', 'abono', 'liquidacion'].includes(p.payment_type))
        .reduce((s: number, p: any) => s + (p.amount ?? 0), 0)

      const totalEvento = q?.total ?? 0
      const pendiente = Math.max(0, totalEvento - cobrado)
      const gastos = rExpenses.reduce((s: number, e: any) => s + (e.amount ?? 0), 0)
      const ganancia = cobrado - gastos

      return {
        id: r.id,
        folio: q?.folio ?? '—',
        cliente: q?.clients?.name ?? '—',
        eventDate: q?.event_date ?? '',
        totalEvento,
        cobrado,
        pendiente,
        gastos,
        ganancia,
      }
    })

    setRows(built)
    setLoading(false)
  }, [start, end])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Summaries
  const totalEventos = rows.length
  const totalCobrado = rows.reduce((s, r) => s + r.cobrado, 0)
  const totalGastosDirectos = rows.reduce((s, r) => s + r.gastos, 0)
  const gananciaTotal = totalCobrado - totalGastosDirectos
  const margenPromedio =
    totalCobrado > 0 ? ((gananciaTotal / totalCobrado) * 100).toFixed(1) : '0.0'

  return (
    <div className="space-y-6">
      <PeriodFilter
        start={start}
        end={end}
        onChange={(s, e) => {
          setStart(s)
          setEnd(e)
        }}
      />

      {loading ? (
        <LoadingSpinner />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<TrendingUp className="h-6 w-6" />}
          title="Sin eventos en este periodo"
          description="Ajusta las fechas para buscar eventos."
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block bg-white rounded-xl border border-gray-200 overflow-hidden">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Folio</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Cliente</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Fecha evento</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Total evento</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Cobrado</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Pendiente</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Gastos</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Ganancia</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {rows.map((r) => (
                  <tr
                    key={r.id}
                    className={`hover:bg-gray-50 transition-colors ${
                      r.pendiente > 0 ? 'bg-red-50/40' : 'bg-green-50/40'
                    }`}
                  >
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-blue-600">
                      <Link to={`/reservas/${r.id}`} className="hover:underline">
                        {r.folio}
                      </Link>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{r.cliente}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {r.eventDate ? formatShortDate(r.eventDate) : '—'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 text-right font-medium">
                      {formatCurrency(r.totalEvento)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-green-600 text-right font-medium">
                      {formatCurrency(r.cobrado)}
                    </td>
                    <td
                      className={`px-6 py-4 whitespace-nowrap text-sm text-right font-medium ${
                        r.pendiente > 0 ? 'text-red-600' : 'text-gray-400'
                      }`}
                    >
                      {formatCurrency(r.pendiente)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-red-600 text-right font-medium">
                      {formatCurrency(r.gastos)}
                    </td>
                    <td
                      className={`px-6 py-4 whitespace-nowrap text-sm text-right font-bold ${
                        r.ganancia >= 0 ? 'text-green-700' : 'text-red-700'
                      }`}
                    >
                      {formatCurrency(r.ganancia)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {rows.map((r) => (
              <Link
                key={r.id}
                to={`/reservas/${r.id}`}
                className={`block bg-white rounded-xl border p-4 ${
                  r.pendiente > 0 ? 'border-red-200' : 'border-green-200'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-blue-600">{r.folio}</span>
                  <span className="text-xs text-gray-500">
                    {r.eventDate ? formatShortDate(r.eventDate) : '—'}
                  </span>
                </div>
                <p className="text-sm font-medium text-gray-900">{r.cliente}</p>
                <div className="grid grid-cols-2 gap-2 mt-3 text-xs">
                  <div>
                    <span className="text-gray-500">Total: </span>
                    <span className="font-medium text-gray-900">{formatCurrency(r.totalEvento)}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Cobrado: </span>
                    <span className="font-medium text-green-600">{formatCurrency(r.cobrado)}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Pendiente: </span>
                    <span className={`font-medium ${r.pendiente > 0 ? 'text-red-600' : 'text-gray-400'}`}>
                      {formatCurrency(r.pendiente)}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-500">Ganancia: </span>
                    <span className={`font-bold ${r.ganancia >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                      {formatCurrency(r.ganancia)}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {/* Summary footer */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <SummaryCard label="Total eventos" value={String(totalEventos)} color="gray" />
            <SummaryCard
              label="Total cobrado"
              value={formatCurrency(totalCobrado)}
              color="green"
              icon={<DollarSign className="h-4 w-4" />}
            />
            <SummaryCard
              label="Gastos directos"
              value={formatCurrency(totalGastosDirectos)}
              color="red"
              icon={<Receipt className="h-4 w-4" />}
            />
            <SummaryCard
              label="Ganancia operativa"
              value={formatCurrency(gananciaTotal)}
              color={gananciaTotal >= 0 ? 'green' : 'red'}
              icon={<TrendingUp className="h-4 w-4" />}
            />
            <SummaryCard
              label="Margen promedio"
              value={`${margenPromedio}%`}
              color="blue"
              icon={<TrendingUp className="h-4 w-4" />}
            />
          </div>
        </>
      )}
    </div>
  )
}

// ===========================================================================
// TAB 4: FLUJO DE CAJA
// ===========================================================================

function FlujoTab({ onSwitchTab }: { onSwitchTab: (tab: TabKey) => void }) {
  const defaults = getDefaultRange()
  const [start, setStart] = useState(defaults.start)
  const [end, setEnd] = useState(defaults.end)
  const [payments, setPayments] = useState<any[]>([])
  const [expenses, setExpenses] = useState<any[]>([])
  const [expenseCategories, setExpenseCategories] = useState<ExpenseCategory[]>([])
  const [loading, setLoading] = useState(true)

  const fetchData = useCallback(async () => {
    setLoading(true)
    const endPlusOne = new Date(end)
    endPlusOne.setDate(endPlusOne.getDate() + 1)
    const endStr = endPlusOne.toISOString().slice(0, 10)

    const [paymentsRes, expensesRes, catsRes] = await Promise.all([
      supabase
        .from('payments')
        .select('*')
        .gte('created_at', `${start}T00:00:00`)
        .lte('created_at', `${endStr}T00:00:00`),
      supabase
        .from('expenses')
        .select('*, expense_categories(*)')
        .gte('expense_date', start)
        .lte('expense_date', end),
      supabase.from('expense_categories').select('*'),
    ])

    setPayments(paymentsRes.data ?? [])
    setExpenses(expensesRes.data ?? [])
    setExpenseCategories(catsRes.data ?? [])
    setLoading(false)
  }, [start, end])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // --- ENTRADAS ---
  const cobrosMap: Record<string, number> = {}
  payments.forEach((p: any) => {
    if (['anticipo', 'abono', 'liquidacion', 'garantia_recibida'].includes(p.payment_type)) {
      cobrosMap[p.payment_type] = (cobrosMap[p.payment_type] ?? 0) + (p.amount ?? 0)
    }
  })
  const totalEntradas = Object.values(cobrosMap).reduce((a, b) => a + b, 0)

  // --- SALIDAS ---
  // Expenses by category
  const gastosCatMap: Record<string, { name: string; total: number }> = {}
  expenses.forEach((e: any) => {
    const catId = e.category_id ?? '_sin_categoria'
    const catName = e.expense_categories?.name ?? 'Sin categoría'
    if (!gastosCatMap[catId]) gastosCatMap[catId] = { name: catName, total: 0 }
    gastosCatMap[catId].total += e.amount ?? 0
  })
  const totalGastos = Object.values(gastosCatMap).reduce((a, b) => a + b.total, 0)

  // Guarantees returned + refunds
  const garantiasDevueltas = payments
    .filter((p: any) => p.payment_type === 'garantia_devuelta')
    .reduce((s: number, p: any) => s + (p.amount ?? 0), 0)
  const reembolsos = payments
    .filter((p: any) => p.payment_type === 'reembolso')
    .reduce((s: number, p: any) => s + (p.amount ?? 0), 0)

  const totalSalidas = totalGastos + garantiasDevueltas + reembolsos
  const flujoNeto = totalEntradas - totalSalidas

  return (
    <div className="space-y-6">
      <PeriodFilter
        start={start}
        end={end}
        onChange={(s, e) => {
          setStart(s)
          setEnd(e)
        }}
      />

      {loading ? (
        <LoadingSpinner />
      ) : (
        <>
          {/* Two-column layout */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Entradas */}
            <div className="bg-white rounded-xl border border-green-200 p-6">
              <div className="flex items-center gap-2 mb-4">
                <ArrowDownCircle className="h-5 w-5 text-green-600" />
                <h3 className="text-lg font-semibold text-green-700">Entradas</h3>
              </div>
              <div className="space-y-3">
                {Object.entries(cobrosMap).map(([type, amount]) => (
                  <div key={type} className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">{PAYMENT_TYPE_LABELS[type] ?? type}</span>
                    <span className="font-medium text-green-700">{formatCurrency(amount)}</span>
                  </div>
                ))}
                {Object.keys(cobrosMap).length === 0 && (
                  <p className="text-sm text-gray-400">Sin entradas en el periodo</p>
                )}
              </div>
              <div className="mt-4 pt-4 border-t border-green-100 flex items-center justify-between">
                <span className="text-sm font-semibold text-green-800">Total entradas</span>
                <span className="text-lg font-bold text-green-700">{formatCurrency(totalEntradas)}</span>
              </div>
            </div>

            {/* Salidas */}
            <div className="bg-white rounded-xl border border-red-200 p-6">
              <div className="flex items-center gap-2 mb-4">
                <ArrowUpCircle className="h-5 w-5 text-red-600" />
                <h3 className="text-lg font-semibold text-red-700">Salidas</h3>
              </div>
              <div className="space-y-3">
                {/* Expenses by category */}
                {Object.entries(gastosCatMap).map(([catId, data]) => (
                  <div key={catId} className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">{data.name}</span>
                    <span className="font-medium text-red-700">{formatCurrency(data.total)}</span>
                  </div>
                ))}
                {/* Guarantees returned */}
                {garantiasDevueltas > 0 && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">Garantías devueltas</span>
                    <span className="font-medium text-red-700">{formatCurrency(garantiasDevueltas)}</span>
                  </div>
                )}
                {/* Refunds */}
                {reembolsos > 0 && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">Reembolsos</span>
                    <span className="font-medium text-red-700">{formatCurrency(reembolsos)}</span>
                  </div>
                )}
                {totalSalidas === 0 && (
                  <p className="text-sm text-gray-400">Sin salidas en el periodo</p>
                )}
              </div>
              <div className="mt-4 pt-4 border-t border-red-100 flex items-center justify-between">
                <span className="text-sm font-semibold text-red-800">Total salidas</span>
                <span className="text-lg font-bold text-red-700">{formatCurrency(totalSalidas)}</span>
              </div>
            </div>
          </div>

          {/* Net flow */}
          <div
            className={`rounded-xl border-2 p-6 text-center ${
              flujoNeto >= 0 ? 'border-green-300 bg-green-50' : 'border-red-300 bg-red-50'
            }`}
          >
            <p className="text-sm font-medium text-gray-600 mb-1">Flujo neto del periodo</p>
            <p
              className={`text-3xl font-bold ${
                flujoNeto >= 0 ? 'text-green-700' : 'text-red-700'
              }`}
            >
              {flujoNeto >= 0 ? '+' : ''}{formatCurrency(flujoNeto)}
            </p>
          </div>

          {/* Notes */}
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-5">
            <div className="flex gap-3">
              <Info className="h-5 w-5 text-blue-500 shrink-0 mt-0.5" />
              <div className="text-sm text-blue-800 space-y-2">
                <p>
                  El flujo de caja muestra las entradas y salidas reales de dinero en el periodo
                  seleccionado. La fecha de filtro corresponde a la fecha del movimiento, no la
                  fecha del evento.
                </p>
                <p>
                  Para ver la rentabilidad por evento, consulte la pestaña de{' '}
                  <button
                    onClick={() => onSwitchTab('rentabilidad')}
                    className="font-semibold underline"
                    type="button"
                  >
                    Rentabilidad
                  </button>
                  .
                </p>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
