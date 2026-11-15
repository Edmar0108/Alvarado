import { useEffect, useState, useCallback } from 'react'
import { useParams, Link } from 'react-router-dom'
import {
  ArrowLeft,
  Truck,
  RotateCcw,
  Lock,
  XCircle,
  Plus,
  MapPin,
  Clock,
  CalendarDays,
  Package,
  DollarSign,
  Receipt,
  BarChart3,
  AlertTriangle,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import type {
  ReservationWithDetails,
  ReservationItemWithProduct,
  DeliveryWithItems,
  ReturnWithItems,
  PaymentWithUser,
  PaymentType,
  ExpenseWithCategory,
  ExpenseCategory,
  EventFinancials,
} from '@/types/database'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import StatusBadge from '@/components/ui/StatusBadge'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import Modal from '@/components/ui/Modal'
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  RESERVATION_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_TYPE_LABELS,
} from '@/lib/constants'

/* ───────────────────── helpers ───────────────────── */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any

const PAYMENT_METHODS = [
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'transferencia', label: 'Transferencia' },
  { value: 'tarjeta', label: 'Tarjeta' },
  { value: 'otro', label: 'Otro' },
]

const PAYMENT_TYPES: { value: PaymentType; label: string }[] = [
  { value: 'anticipo', label: 'Anticipo' },
  { value: 'abono', label: 'Abono' },
  { value: 'liquidacion', label: 'Liquidación' },
  { value: 'reembolso', label: 'Reembolso' },
  { value: 'garantia_recibida', label: 'Garantía recibida' },
  { value: 'garantia_devuelta', label: 'Garantía devuelta' },
  { value: 'cargo_garantia', label: 'Cargo a garantía' },
]

function computeFinancials(
  quotationTotal: number,
  payments: PaymentWithUser[],
  expenses: ExpenseWithCategory[],
): EventFinancials {
  let totalPayments = 0
  let guaranteeReceived = 0
  let guaranteeReturned = 0

  for (const p of payments) {
    if (['anticipo', 'abono', 'liquidacion'].includes(p.payment_type)) totalPayments += p.amount
    if (p.payment_type === 'reembolso') totalPayments -= p.amount
    if (p.payment_type === 'garantia_recibida') guaranteeReceived += p.amount
    if (p.payment_type === 'garantia_devuelta') guaranteeReturned += p.amount
  }

  const directExpenses = expenses.reduce((s, e) => s + e.amount, 0)

  return {
    total_event: quotationTotal,
    additional_charges: 0,
    total_payments: totalPayments,
    guarantee_received: guaranteeReceived,
    guarantee_returned: guaranteeReturned,
    guarantee_balance: guaranteeReceived - guaranteeReturned,
    pending_balance: quotationTotal - totalPayments,
    direct_expenses: directExpenses,
    operative_profit: quotationTotal - directExpenses,
    net_cash_flow: totalPayments + guaranteeReceived - guaranteeReturned - directExpenses,
  }
}

/* ───────────────────── component ───────────────────── */

export default function ReservationDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { profile, isAdmin } = useAuth()

  // Data
  const [reservation, setReservation] = useState<ReservationWithDetails | null>(null)
  const [items, setItems] = useState<ReservationItemWithProduct[]>([])
  const [deliveries, setDeliveries] = useState<DeliveryWithItems[]>([])
  const [returns, setReturns] = useState<ReturnWithItems[]>([])
  const [payments, setPayments] = useState<PaymentWithUser[]>([])
  const [expenses, setExpenses] = useState<ExpenseWithCategory[]>([])
  const [financials, setFinancials] = useState<EventFinancials | null>(null)
  const [expenseCategories, setExpenseCategories] = useState<ExpenseCategory[]>([])

  // UI
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionLoading, setActionLoading] = useState(false)

  // Modals
  const [showDeliveryModal, setShowDeliveryModal] = useState(false)
  const [showReturnModal, setShowReturnModal] = useState(false)
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [showExpenseModal, setShowExpenseModal] = useState(false)
  const [showCancelDialog, setShowCancelDialog] = useState(false)
  const [showCloseDialog, setShowCloseDialog] = useState(false)

  /* ── Delivery form state ── */
  const [deliveryItems, setDeliveryItems] = useState<
    { reservationItemId: string; productId: string; productName: string; max: number; qty: number }[]
  >([])
  const [deliveryNotes, setDeliveryNotes] = useState('')

  /* ── Return form state ── */
  const [returnItems, setReturnItems] = useState<
    { reservationItemId: string; productId: string; productName: string; pending: number; ok: number; damaged: number; lost: number }[]
  >([])
  const [returnNotes, setReturnNotes] = useState('')

  /* ── Payment form state ── */
  const [paymentForm, setPaymentForm] = useState({
    payment_type: 'anticipo' as PaymentType,
    amount: '',
    payment_method: 'efectivo',
    reference: '',
    notes: '',
  })

  /* ── Expense form state ── */
  const [expenseForm, setExpenseForm] = useState({
    category_id: '',
    description: '',
    amount: '',
    expense_date: new Date().toISOString().slice(0, 10),
  })

  /* ── Fetch all data ── */
  const fetchAll = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setError(null)

    try {
      const [resRes, itemsRes, delRes, retRes, payRes, expRes] = await Promise.all([
        supabase
          .from('reservations')
          .select('*, quotations(*, clients(*))')
          .eq('id', id)
          .single(),
        supabase
          .from('reservation_items')
          .select('*, products(*)')
          .eq('reservation_id', id),
        supabase
          .from('deliveries')
          .select('*, delivery_items(*), profiles(*)')
          .eq('reservation_id', id)
          .order('delivered_at'),
        supabase
          .from('returns')
          .select('*, return_items(*), profiles(*)')
          .eq('reservation_id', id)
          .order('returned_at'),
        supabase
          .from('payments')
          .select('*, profiles(*)')
          .eq('reservation_id', id)
          .order('created_at'),
        supabase
          .from('expenses')
          .select('*, expense_categories(*), profiles(*)')
          .eq('reservation_id', id)
          .order('expense_date'),
      ])

      if (resRes.error) throw resRes.error
      setReservation(resRes.data as unknown as ReservationWithDetails)
      setItems((itemsRes.data as unknown as ReservationItemWithProduct[]) ?? [])
      setDeliveries((delRes.data as unknown as DeliveryWithItems[]) ?? [])
      setReturns((retRes.data as unknown as ReturnWithItems[]) ?? [])
      setPayments((payRes.data as unknown as PaymentWithUser[]) ?? [])
      setExpenses((expRes.data as unknown as ExpenseWithCategory[]) ?? [])

      // Financials via RPC, fallback to local
      const { data: fin } = await db.rpc('get_event_financials', { p_reservation_id: id })
      if (fin && Array.isArray(fin) && fin.length > 0) {
        setFinancials(fin[0] as EventFinancials)
      } else {
        const quotationTotal = (resRes.data as unknown as ReservationWithDetails).quotations?.total ?? 0
        setFinancials(
          computeFinancials(
            quotationTotal,
            (payRes.data as unknown as PaymentWithUser[]) ?? [],
            (expRes.data as unknown as ExpenseWithCategory[]) ?? [],
          ),
        )
      }
    } catch (err) {
      console.error(err)
      setError('Error al cargar los datos de la reserva')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    fetchAll()
  }, [fetchAll])

  // Fetch expense categories when expense modal opens
  useEffect(() => {
    if (showExpenseModal && expenseCategories.length === 0) {
      supabase
        .from('expense_categories')
        .select('*')
        .eq('is_direct', true)
        .then(({ data }) => {
          if (data) setExpenseCategories(data as unknown as ExpenseCategory[])
        })
    }
  }, [showExpenseModal, expenseCategories.length])

  /* ── Actions ── */

  const openDeliveryModal = () => {
    const pending = items
      .filter((i) => i.quantity - i.delivered_quantity > 0)
      .map((i) => ({
        reservationItemId: i.id,
        productId: i.product_id,
        productName: i.products?.name ?? 'Producto',
        max: i.quantity - i.delivered_quantity,
        qty: i.quantity - i.delivered_quantity,
      }))
    setDeliveryItems(pending)
    setDeliveryNotes('')
    setShowDeliveryModal(true)
  }

  const handleSaveDelivery = async () => {
    if (!id || !profile) return
    const toDeliver = deliveryItems.filter((d) => d.qty > 0)
    if (toDeliver.length === 0) return

    setActionLoading(true)
    try {
      // 1. Insert delivery
      const { data: delivery, error: delErr } = await db
        .from('deliveries')
        .insert({
          reservation_id: id,
          delivered_at: new Date().toISOString(),
          delivered_by: profile.id,
          notes: deliveryNotes || null,
        })
        .select()
        .single()
      if (delErr || !delivery) throw delErr

      // 2. Insert delivery_items
      const delItems = toDeliver.map((d) => ({
        delivery_id: delivery.id,
        product_id: d.productId,
        quantity: d.qty,
        product_unit_ids: null,
      }))
      const { error: diErr } = await db.from('delivery_items').insert(delItems)
      if (diErr) throw diErr

      // 3. Update reservation_items.delivered_quantity
      for (const d of toDeliver) {
        const item = items.find((i) => i.id === d.reservationItemId)
        if (!item) continue
        const { error: uErr } = await db
          .from('reservation_items')
          .update({ delivered_quantity: item.delivered_quantity + d.qty })
          .eq('id', d.reservationItemId)
        if (uErr) throw uErr
      }

      // 4. Update reservation status
      await db.from('reservations').update({ status: 'entregada' }).eq('id', id)

      // 5. Insert inventory_movements
      const movements = toDeliver.map((d) => ({
        product_id: d.productId,
        movement_type: 'salida',
        quantity: d.qty,
        reason: 'Entrega de reserva',
        reference_id: id,
        performed_by: profile.id,
      }))
      await db.from('inventory_movements').insert(movements)

      setShowDeliveryModal(false)
      await fetchAll()
    } catch (err) {
      console.error(err)
      alert('Error al registrar la entrega')
    } finally {
      setActionLoading(false)
    }
  }

  const openReturnModal = () => {
    const pending = items
      .filter((i) => {
        const p = i.delivered_quantity - i.returned_quantity - i.damaged_quantity - i.lost_quantity
        return p > 0
      })
      .map((i) => ({
        reservationItemId: i.id,
        productId: i.product_id,
        productName: i.products?.name ?? 'Producto',
        pending: i.delivered_quantity - i.returned_quantity - i.damaged_quantity - i.lost_quantity,
        ok: i.delivered_quantity - i.returned_quantity - i.damaged_quantity - i.lost_quantity,
        damaged: 0,
        lost: 0,
      }))
    setReturnItems(pending)
    setReturnNotes('')
    setShowReturnModal(true)
  }

  const handleSaveReturn = async () => {
    if (!id || !profile) return
    const toReturn = returnItems.filter((r) => r.ok + r.damaged + r.lost > 0)
    if (toReturn.length === 0) return

    // Validate sums
    for (const r of toReturn) {
      if (r.ok + r.damaged + r.lost > r.pending) {
        alert(`La suma de devueltos, dañados y perdidos no puede exceder lo pendiente para ${r.productName}`)
        return
      }
    }

    setActionLoading(true)
    try {
      // 1. Insert return
      const { data: ret, error: retErr } = await db
        .from('returns')
        .insert({
          reservation_id: id,
          returned_at: new Date().toISOString(),
          received_by: profile.id,
          notes: returnNotes || null,
        })
        .select()
        .single()
      if (retErr || !ret) throw retErr

      // 2. Insert return_items
      const retItems = toReturn.map((r) => ({
        return_id: ret.id,
        product_id: r.productId,
        quantity_ok: r.ok,
        quantity_damaged: r.damaged,
        quantity_lost: r.lost,
        product_unit_ids_ok: null,
        product_unit_ids_damaged: null,
      }))
      const { error: riErr } = await db.from('return_items').insert(retItems)
      if (riErr) throw riErr

      // 3. Update reservation_items
      for (const r of toReturn) {
        const item = items.find((i) => i.id === r.reservationItemId)
        if (!item) continue
        const { error: uErr } = await db
          .from('reservation_items')
          .update({
            returned_quantity: item.returned_quantity + r.ok,
            damaged_quantity: item.damaged_quantity + r.damaged,
            lost_quantity: item.lost_quantity + r.lost,
          })
          .eq('id', r.reservationItemId)
        if (uErr) throw uErr
      }

      // 4. Insert inventory_movements
      const movements: {
        product_id: string
        movement_type: string
        quantity: number
        reason: string
        reference_id: string
        performed_by: string
      }[] = []
      for (const r of toReturn) {
        if (r.ok > 0) movements.push({ product_id: r.productId, movement_type: 'devolucion', quantity: r.ok, reason: 'Devolución de reserva', reference_id: id, performed_by: profile.id })
        if (r.damaged > 0) movements.push({ product_id: r.productId, movement_type: 'dano', quantity: r.damaged, reason: 'Daño en devolución', reference_id: id, performed_by: profile.id })
        if (r.lost > 0) movements.push({ product_id: r.productId, movement_type: 'perdida', quantity: r.lost, reason: 'Pérdida en devolución', reference_id: id, performed_by: profile.id })
      }
      if (movements.length > 0) await db.from('inventory_movements').insert(movements)

      // 5. Determine new status
      const updatedItems = await supabase.from('reservation_items').select('*').eq('reservation_id', id)
      const itemsData = (updatedItems.data ?? []) as unknown as { returned_quantity: number; damaged_quantity: number; lost_quantity: number; delivered_quantity: number }[]
      const allAccounted = itemsData.every((i) => {
        return i.returned_quantity + i.damaged_quantity + i.lost_quantity >= i.delivered_quantity
      })
      const newStatus = allAccounted ? 'devuelta' : 'devolucion_parcial'
      await db.from('reservations').update({ status: newStatus }).eq('id', id)

      setShowReturnModal(false)
      await fetchAll()
    } catch (err) {
      console.error(err)
      alert('Error al registrar la devolución')
    } finally {
      setActionLoading(false)
    }
  }

  const handleSavePayment = async () => {
    if (!id || !profile) return
    const amount = parseFloat(paymentForm.amount)
    if (isNaN(amount) || amount <= 0) {
      alert('Ingresa un importe válido')
      return
    }

    setActionLoading(true)
    try {
      const { error: pErr } = await db.from('payments').insert({
        reservation_id: id,
        payment_type: paymentForm.payment_type,
        amount,
        payment_method: paymentForm.payment_method,
        reference: paymentForm.reference || null,
        notes: paymentForm.notes || null,
        performed_by: profile.id,
      })
      if (pErr) throw pErr

      // Recalculate payment status
      const { data: allPayments } = await supabase
        .from('payments')
        .select('amount, payment_type')
        .eq('reservation_id', id)
      const total = reservation?.quotations?.total ?? 0
      let paid = 0
      const allPay = (allPayments ?? []) as unknown as { amount: number; payment_type: string }[]
      for (const p of allPay) {
        if (['anticipo', 'abono', 'liquidacion'].includes(p.payment_type)) paid += p.amount
        if (p.payment_type === 'reembolso') paid -= p.amount
      }
      let payStatus: 'pendiente' | 'parcial' | 'pagado' | 'reembolsado' = 'pendiente'
      if (paid >= total) payStatus = 'pagado'
      else if (paid > 0) payStatus = 'parcial'
      if (paid < 0) payStatus = 'reembolsado'

      await db.from('reservations').update({ payment_status: payStatus }).eq('id', id)

      setShowPaymentModal(false)
      setPaymentForm({ payment_type: 'anticipo', amount: '', payment_method: 'efectivo', reference: '', notes: '' })
      await fetchAll()
    } catch (err) {
      console.error(err)
      alert('Error al registrar el cobro')
    } finally {
      setActionLoading(false)
    }
  }

  const handleSaveExpense = async () => {
    if (!id || !profile) return
    const amount = parseFloat(expenseForm.amount)
    if (isNaN(amount) || amount <= 0) {
      alert('Ingresa un importe válido')
      return
    }
    if (!expenseForm.description.trim()) {
      alert('Ingresa una descripción')
      return
    }

    setActionLoading(true)
    try {
      const { error: eErr } = await db.from('expenses').insert({
        reservation_id: id,
        category_id: expenseForm.category_id || null,
        description: expenseForm.description.trim(),
        amount,
        expense_date: expenseForm.expense_date,
        performed_by: profile.id,
      })
      if (eErr) throw eErr

      setShowExpenseModal(false)
      setExpenseForm({ category_id: '', description: '', amount: '', expense_date: new Date().toISOString().slice(0, 10) })
      await fetchAll()
    } catch (err) {
      console.error(err)
      alert('Error al registrar el gasto')
    } finally {
      setActionLoading(false)
    }
  }

  const handleCancel = async () => {
    if (!id) return
    setActionLoading(true)
    try {
      const { error } = await db.rpc('cancel_reservation', { p_reservation_id: id })
      if (error) throw error
      setShowCancelDialog(false)
      await fetchAll()
    } catch (err) {
      console.error(err)
      alert('Error al cancelar la reserva')
    } finally {
      setActionLoading(false)
    }
  }

  const handleClose = async () => {
    if (!id) return
    setActionLoading(true)
    try {
      const { error } = await db.from('reservations').update({ status: 'cerrada' }).eq('id', id)
      if (error) throw error
      setShowCloseDialog(false)
      await fetchAll()
    } catch (err) {
      console.error(err)
      alert('Error al cerrar el evento')
    } finally {
      setActionLoading(false)
    }
  }

  /* ── Render ── */

  if (loading) return <LoadingSpinner />

  if (error || !reservation) {
    return (
      <div className="text-center py-12">
        <p className="text-red-600 mb-4">{error ?? 'Reserva no encontrada'}</p>
        <Link to="/reservas" className="text-blue-600 hover:underline">Volver a reservas</Link>
      </div>
    )
  }

  const q = reservation.quotations
  const client = q?.clients

  return (
    <div className="space-y-6">
      {/* ── Back ── */}
      <Link to="/reservas" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700">
        <ArrowLeft className="h-4 w-4" /> Volver a reservas
      </Link>

      {/* ── Header ── */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-2xl font-bold text-gray-900">{q?.folio ?? 'Reserva'}</h1>
              <StatusBadge status={reservation.status} labels={RESERVATION_STATUS_LABELS} />
              <StatusBadge status={reservation.payment_status} labels={PAYMENT_STATUS_LABELS} />
            </div>
            <p className="text-gray-600">{client?.name ?? '—'}</p>
            {q?.event_date && (
              <p className="text-sm text-gray-500 mt-1">
                <CalendarDays className="inline h-4 w-4 mr-1" />
                {formatDate(q.event_date)}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {reservation.status === 'confirmada' && (
              <button onClick={openDeliveryModal} className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors">
                <Truck className="h-4 w-4" /> Registrar entrega
              </button>
            )}
            {(reservation.status === 'entregada' || reservation.status === 'devolucion_parcial') && (
              <>
                <button onClick={openDeliveryModal} className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors">
                  <Truck className="h-4 w-4" /> Registrar entrega
                </button>
                <button onClick={openReturnModal} className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-600 text-white text-sm font-medium rounded-lg hover:bg-teal-700 transition-colors">
                  <RotateCcw className="h-4 w-4" /> Registrar devolución
                </button>
              </>
            )}
            {reservation.status === 'devuelta' && (
              <button onClick={() => setShowCloseDialog(true)} className="inline-flex items-center gap-1.5 px-4 py-2 bg-gray-700 text-white text-sm font-medium rounded-lg hover:bg-gray-800 transition-colors">
                <Lock className="h-4 w-4" /> Cerrar evento
              </button>
            )}
            {!['cerrada', 'cancelada'].includes(reservation.status) && (
              <button onClick={() => setShowCancelDialog(true)} className="inline-flex items-center gap-1.5 px-4 py-2 border border-red-300 text-red-600 text-sm font-medium rounded-lg hover:bg-red-50 transition-colors">
                <XCircle className="h-4 w-4" /> Cancelar reserva
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Datos del evento ── */}
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <MapPin className="h-5 w-5 text-gray-400" /> Datos del evento
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
          <div>
            <span className="text-gray-500">Dirección</span>
            <p className="font-medium text-gray-900">{q?.event_address || '—'}</p>
          </div>
          <div>
            <span className="text-gray-500">Fecha del evento</span>
            <p className="font-medium text-gray-900">{q?.event_date ? formatDate(q.event_date) : '—'}</p>
          </div>
          <div>
            <span className="text-gray-500">Salida</span>
            <p className="font-medium text-gray-900">{q?.departure_time ? q.departure_time.slice(0, 5) : '—'}</p>
          </div>
          <div>
            <span className="text-gray-500">Montaje</span>
            <p className="font-medium text-gray-900">{q?.setup_time ? q.setup_time.slice(0, 5) : '—'}</p>
          </div>
          <div>
            <span className="text-gray-500">Inicio evento</span>
            <p className="font-medium text-gray-900">{q?.event_start ? q.event_start.slice(0, 5) : '—'}</p>
          </div>
          <div>
            <span className="text-gray-500">Fin evento</span>
            <p className="font-medium text-gray-900">{q?.event_end ? q.event_end.slice(0, 5) : '—'}</p>
          </div>
          <div>
            <span className="text-gray-500">Recolección</span>
            <p className="font-medium text-gray-900">{q?.pickup_time ? q.pickup_time.slice(0, 5) : '—'}</p>
          </div>
          <div>
            <span className="text-gray-500">Logística inicio</span>
            <p className="font-medium text-gray-900">{reservation.logistics_start ? formatDateTime(reservation.logistics_start) : '—'}</p>
          </div>
          <div>
            <span className="text-gray-500">Logística fin</span>
            <p className="font-medium text-gray-900">{reservation.logistics_end ? formatDateTime(reservation.logistics_end) : '—'}</p>
          </div>
        </div>
      </section>

      {/* ── Equipo reservado ── */}
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <Package className="h-5 w-5 text-gray-400" /> Equipo reservado
        </h2>
        {items.length === 0 ? (
          <p className="text-sm text-gray-500">Sin artículos</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Producto</th>
                  <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase">Reservado</th>
                  <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase">Entregado</th>
                  <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase">Devuelto</th>
                  <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase">Dañado</th>
                  <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase">Perdido</th>
                  <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase">Pendiente</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {items.map((item) => {
                  const pending = item.delivered_quantity - item.returned_quantity - item.damaged_quantity - item.lost_quantity
                  return (
                    <tr key={item.id}>
                      <td className="px-4 py-3 font-medium text-gray-900">{item.products?.name ?? '—'}</td>
                      <td className="px-4 py-3 text-center text-gray-700">{item.quantity}</td>
                      <td className="px-4 py-3 text-center text-gray-700">{item.delivered_quantity}</td>
                      <td className="px-4 py-3 text-center text-gray-700">{item.returned_quantity}</td>
                      <td className="px-4 py-3 text-center text-orange-600">{item.damaged_quantity || '—'}</td>
                      <td className="px-4 py-3 text-center text-red-600">{item.lost_quantity || '—'}</td>
                      <td className={`px-4 py-3 text-center font-medium ${pending > 0 ? 'text-yellow-600' : 'text-green-600'}`}>
                        {pending > 0 ? pending : '✓'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ── Entregas ── */}
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <Truck className="h-5 w-5 text-gray-400" /> Entregas
          </h2>
          {['confirmada', 'entregada', 'devolucion_parcial'].includes(reservation.status) && (
            <button onClick={openDeliveryModal} className="inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-700 font-medium">
              <Plus className="h-4 w-4" /> Nueva
            </button>
          )}
        </div>
        {deliveries.length === 0 ? (
          <p className="text-sm text-gray-500">Sin entregas registradas</p>
        ) : (
          <div className="space-y-3">
            {deliveries.map((d) => (
              <div key={d.id} className="border border-gray-100 rounded-lg p-4 bg-gray-50">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-900">{formatDateTime(d.delivered_at)}</span>
                  <span className="text-xs text-gray-500">Por: {d.profiles?.full_name ?? '—'}</span>
                </div>
                {d.notes && <p className="text-xs text-gray-500 mb-2">{d.notes}</p>}
                <div className="flex flex-wrap gap-2">
                  {d.delivery_items.map((di) => {
                    const product = items.find((i) => i.product_id === di.product_id)
                    return (
                      <span key={di.id} className="inline-flex items-center px-2 py-1 rounded bg-blue-50 text-xs text-blue-700">
                        {product?.products?.name ?? 'Producto'}: {di.quantity}
                      </span>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ── Devoluciones ── */}
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <RotateCcw className="h-5 w-5 text-gray-400" /> Devoluciones
          </h2>
          {(reservation.status === 'entregada' || reservation.status === 'devolucion_parcial') && (
            <button onClick={openReturnModal} className="inline-flex items-center gap-1 text-sm text-teal-600 hover:text-teal-700 font-medium">
              <Plus className="h-4 w-4" /> Nueva
            </button>
          )}
        </div>
        {returns.length === 0 ? (
          <p className="text-sm text-gray-500">Sin devoluciones registradas</p>
        ) : (
          <div className="space-y-3">
            {returns.map((r) => (
              <div key={r.id} className="border border-gray-100 rounded-lg p-4 bg-gray-50">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-900">{formatDateTime(r.returned_at)}</span>
                  <span className="text-xs text-gray-500">Por: {r.profiles?.full_name ?? '—'}</span>
                </div>
                {r.notes && <p className="text-xs text-gray-500 mb-2">{r.notes}</p>}
                <div className="flex flex-wrap gap-2">
                  {r.return_items.map((ri) => {
                    const product = items.find((i) => i.product_id === ri.product_id)
                    return (
                      <span key={ri.id} className="inline-flex items-center px-2 py-1 rounded bg-teal-50 text-xs text-teal-700">
                        {product?.products?.name ?? 'Producto'}: {ri.quantity_ok} ok
                        {ri.quantity_damaged > 0 && `, ${ri.quantity_damaged} dañado`}
                        {ri.quantity_lost > 0 && `, ${ri.quantity_lost} perdido`}
                      </span>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ── Cobros ── */}
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-gray-400" /> Cobros
          </h2>
          {isAdmin && !['cerrada', 'cancelada'].includes(reservation.status) && (
            <button
              onClick={() => {
                setPaymentForm({ payment_type: 'anticipo', amount: '', payment_method: 'efectivo', reference: '', notes: '' })
                setShowPaymentModal(true)
              }}
              className="inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-700 font-medium"
            >
              <Plus className="h-4 w-4" /> Registrar cobro
            </button>
          )}
        </div>
        {payments.length === 0 ? (
          <p className="text-sm text-gray-500">Sin cobros registrados</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Fecha</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Tipo</th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Importe</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Método</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Referencia</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Notas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 text-gray-700 whitespace-nowrap">{formatDateTime(p.created_at)}</td>
                    <td className="px-4 py-3 text-gray-900">{PAYMENT_TYPE_LABELS[p.payment_type] ?? p.payment_type}</td>
                    <td className="px-4 py-3 text-right font-medium text-gray-900">{formatCurrency(p.amount)}</td>
                    <td className="px-4 py-3 text-gray-700 capitalize">{p.payment_method ?? '—'}</td>
                    <td className="px-4 py-3 text-gray-500">{p.reference ?? '—'}</td>
                    <td className="px-4 py-3 text-gray-500 max-w-[200px] truncate">{p.notes ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ── Gastos directos ── */}
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <Receipt className="h-5 w-5 text-gray-400" /> Gastos directos
          </h2>
          {isAdmin && !['cerrada', 'cancelada'].includes(reservation.status) && (
            <button
              onClick={() => {
                setExpenseForm({ category_id: '', description: '', amount: '', expense_date: new Date().toISOString().slice(0, 10) })
                setShowExpenseModal(true)
              }}
              className="inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-700 font-medium"
            >
              <Plus className="h-4 w-4" /> Registrar gasto
            </button>
          )}
        </div>
        {expenses.length === 0 ? (
          <p className="text-sm text-gray-500">Sin gastos registrados</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Fecha</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Categoría</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Descripción</th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Importe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {expenses.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-3 text-gray-700 whitespace-nowrap">{formatDate(e.expense_date)}</td>
                    <td className="px-4 py-3 text-gray-700">{e.expense_categories?.name ?? '—'}</td>
                    <td className="px-4 py-3 text-gray-900">{e.description}</td>
                    <td className="px-4 py-3 text-right font-medium text-gray-900">{formatCurrency(e.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ── Resumen financiero ── */}
      {financials && (
        <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-gray-400" /> Resumen financiero
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <FinancialCard label="Total del evento" value={financials.total_event} />
            <FinancialCard label="Cargos adicionales" value={financials.additional_charges} />
            <FinancialCard label="Cobros aplicados" value={financials.total_payments} color="text-green-700" />
            <FinancialCard
              label="Saldo pendiente"
              value={financials.pending_balance}
              color={financials.pending_balance > 0 ? 'text-red-600' : 'text-green-700'}
              highlight={financials.pending_balance > 0}
            />
            <FinancialCard label="Garantía recibida" value={financials.guarantee_received} />
            <FinancialCard label="Garantía devuelta" value={financials.guarantee_returned} />
            <FinancialCard label="Gastos directos" value={financials.direct_expenses} color="text-orange-600" />
            <FinancialCard label="Ganancia operativa" value={financials.operative_profit} color="text-blue-700" />
            <FinancialCard
              label="Flujo neto"
              value={financials.net_cash_flow}
              color={financials.net_cash_flow >= 0 ? 'text-green-700' : 'text-red-600'}
            />
          </div>
        </section>
      )}

      {/* ══════════ MODALS ══════════ */}

      {/* ── Delivery Modal ── */}
      <Modal open={showDeliveryModal} onClose={() => setShowDeliveryModal(false)} title="Registrar entrega" maxWidth="max-w-2xl">
        {deliveryItems.length === 0 ? (
          <p className="text-sm text-gray-500">Todos los artículos ya fueron entregados</p>
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-2 text-xs font-medium text-gray-500">Producto</th>
                    <th className="text-center py-2 text-xs font-medium text-gray-500">Máximo</th>
                    <th className="text-center py-2 text-xs font-medium text-gray-500">Entregar</th>
                  </tr>
                </thead>
                <tbody>
                  {deliveryItems.map((d, idx) => (
                    <tr key={d.reservationItemId} className="border-b">
                      <td className="py-3 text-gray-900">{d.productName}</td>
                      <td className="py-3 text-center text-gray-500">{d.max}</td>
                      <td className="py-3 text-center">
                        <input
                          type="number"
                          min={0}
                          max={d.max}
                          value={d.qty}
                          onChange={(e) => {
                            const val = Math.min(Math.max(0, parseInt(e.target.value) || 0), d.max)
                            setDeliveryItems((prev) => prev.map((item, i) => i === idx ? { ...item, qty: val } : item))
                          }}
                          className="w-20 text-center border border-gray-300 rounded-md py-1 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Notas (opcional)</label>
              <textarea
                value={deliveryNotes}
                onChange={(e) => setDeliveryNotes(e.target.value)}
                rows={2}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>
            <div className="flex justify-end gap-3">
              <button onClick={() => setShowDeliveryModal(false)} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
                Cancelar
              </button>
              <button
                onClick={handleSaveDelivery}
                disabled={actionLoading || deliveryItems.every((d) => d.qty === 0)}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                {actionLoading ? 'Guardando...' : 'Registrar entrega'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ── Return Modal ── */}
      <Modal open={showReturnModal} onClose={() => setShowReturnModal(false)} title="Registrar devolución" maxWidth="max-w-3xl">
        {returnItems.length === 0 ? (
          <p className="text-sm text-gray-500">No hay artículos pendientes de devolución</p>
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-2 text-xs font-medium text-gray-500">Producto</th>
                    <th className="text-center py-2 text-xs font-medium text-gray-500">Pendiente</th>
                    <th className="text-center py-2 text-xs font-medium text-gray-500">OK</th>
                    <th className="text-center py-2 text-xs font-medium text-gray-500">Dañado</th>
                    <th className="text-center py-2 text-xs font-medium text-gray-500">Perdido</th>
                  </tr>
                </thead>
                <tbody>
                  {returnItems.map((r, idx) => (
                    <tr key={r.reservationItemId} className="border-b">
                      <td className="py-3 text-gray-900">{r.productName}</td>
                      <td className="py-3 text-center text-gray-500">{r.pending}</td>
                      <td className="py-3 text-center">
                        <input
                          type="number"
                          min={0}
                          max={r.pending}
                          value={r.ok}
                          onChange={(e) => {
                            const val = Math.min(Math.max(0, parseInt(e.target.value) || 0), r.pending)
                            setReturnItems((prev) => prev.map((item, i) => {
                              if (i !== idx) return item
                              const remaining = r.pending - val - item.damaged - item.lost
                              return { ...item, ok: val + (remaining < 0 ? remaining : 0) }
                            }))
                          }}
                          className="w-16 text-center border border-gray-300 rounded-md py-1 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                        />
                      </td>
                      <td className="py-3 text-center">
                        <input
                          type="number"
                          min={0}
                          max={r.pending - r.ok - r.lost}
                          value={r.damaged}
                          onChange={(e) => {
                            const maxVal = r.pending - r.ok - r.lost
                            const val = Math.min(Math.max(0, parseInt(e.target.value) || 0), Math.max(0, maxVal))
                            setReturnItems((prev) => prev.map((item, i) => i === idx ? { ...item, damaged: val } : item))
                          }}
                          className="w-16 text-center border border-gray-300 rounded-md py-1 text-sm focus:ring-2 focus:ring-orange-500 focus:border-orange-500 outline-none"
                        />
                      </td>
                      <td className="py-3 text-center">
                        <input
                          type="number"
                          min={0}
                          max={r.pending - r.ok - r.damaged}
                          value={r.lost}
                          onChange={(e) => {
                            const maxVal = r.pending - r.ok - r.damaged
                            const val = Math.min(Math.max(0, parseInt(e.target.value) || 0), Math.max(0, maxVal))
                            setReturnItems((prev) => prev.map((item, i) => i === idx ? { ...item, lost: val } : item))
                          }}
                          className="w-16 text-center border border-gray-300 rounded-md py-1 text-sm focus:ring-2 focus:ring-red-500 focus:border-red-500 outline-none"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {returnItems.some((r) => r.ok + r.damaged + r.lost > r.pending) && (
              <p className="text-sm text-red-600 flex items-center gap-1">
                <AlertTriangle className="h-4 w-4" />
                La suma no puede exceder lo pendiente
              </p>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Notas (opcional)</label>
              <textarea
                value={returnNotes}
                onChange={(e) => setReturnNotes(e.target.value)}
                rows={2}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>
            <div className="flex justify-end gap-3">
              <button onClick={() => setShowReturnModal(false)} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
                Cancelar
              </button>
              <button
                onClick={handleSaveReturn}
                disabled={actionLoading || returnItems.every((r) => r.ok + r.damaged + r.lost === 0) || returnItems.some((r) => r.ok + r.damaged + r.lost > r.pending)}
                className="px-4 py-2 text-sm font-medium text-white bg-teal-600 rounded-lg hover:bg-teal-700 transition-colors disabled:opacity-50"
              >
                {actionLoading ? 'Guardando...' : 'Registrar devolución'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ── Payment Modal ── */}
      <Modal open={showPaymentModal} onClose={() => setShowPaymentModal(false)} title="Registrar cobro">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Tipo de cobro</label>
            <select
              value={paymentForm.payment_type}
              onChange={(e) => setPaymentForm((f) => ({ ...f, payment_type: e.target.value as PaymentType }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            >
              {PAYMENT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Importe</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={paymentForm.amount}
              onChange={(e) => setPaymentForm((f) => ({ ...f, amount: e.target.value }))}
              placeholder="0.00"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Método de pago</label>
            <select
              value={paymentForm.payment_method}
              onChange={(e) => setPaymentForm((f) => ({ ...f, payment_method: e.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Referencia</label>
            <input
              type="text"
              value={paymentForm.reference}
              onChange={(e) => setPaymentForm((f) => ({ ...f, reference: e.target.value }))}
              placeholder="No. de transferencia, voucher, etc."
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notas</label>
            <textarea
              value={paymentForm.notes}
              onChange={(e) => setPaymentForm((f) => ({ ...f, notes: e.target.value }))}
              rows={2}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div className="flex justify-end gap-3">
            <button onClick={() => setShowPaymentModal(false)} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
              Cancelar
            </button>
            <button
              onClick={handleSavePayment}
              disabled={actionLoading || !paymentForm.amount}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {actionLoading ? 'Guardando...' : 'Registrar cobro'}
            </button>
          </div>
        </div>
      </Modal>

      {/* ── Expense Modal ── */}
      <Modal open={showExpenseModal} onClose={() => setShowExpenseModal(false)} title="Registrar gasto">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Categoría</label>
            <select
              value={expenseForm.category_id}
              onChange={(e) => setExpenseForm((f) => ({ ...f, category_id: e.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            >
              <option value="">Sin categoría</option>
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Descripción</label>
            <input
              type="text"
              value={expenseForm.description}
              onChange={(e) => setExpenseForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Descripción del gasto"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Importe</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={expenseForm.amount}
              onChange={(e) => setExpenseForm((f) => ({ ...f, amount: e.target.value }))}
              placeholder="0.00"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Fecha</label>
            <input
              type="date"
              value={expenseForm.expense_date}
              onChange={(e) => setExpenseForm((f) => ({ ...f, expense_date: e.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div className="flex justify-end gap-3">
            <button onClick={() => setShowExpenseModal(false)} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
              Cancelar
            </button>
            <button
              onClick={handleSaveExpense}
              disabled={actionLoading || !expenseForm.description || !expenseForm.amount}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {actionLoading ? 'Guardando...' : 'Registrar gasto'}
            </button>
          </div>
        </div>
      </Modal>

      {/* ── Cancel Dialog ── */}
      <ConfirmDialog
        open={showCancelDialog}
        onClose={() => setShowCancelDialog(false)}
        onConfirm={handleCancel}
        title="Cancelar reserva"
        message="¿Estás seguro de cancelar esta reserva? Esta acción devolverá el inventario reservado y no se puede deshacer."
        confirmLabel="Sí, cancelar"
        variant="danger"
        loading={actionLoading}
      />

      {/* ── Close Event Dialog ── */}
      <ConfirmDialog
        open={showCloseDialog}
        onClose={() => setShowCloseDialog(false)}
        onConfirm={handleClose}
        title="Cerrar evento"
        message="¿Cerrar este evento? Una vez cerrado no se podrán registrar más entregas, devoluciones ni cobros."
        confirmLabel="Sí, cerrar"
        variant="primary"
        loading={actionLoading}
      />
    </div>
  )
}

/* ── FinancialCard sub-component ── */
function FinancialCard({
  label,
  value,
  color = 'text-gray-900',
  highlight = false,
}: {
  label: string
  value: number
  color?: string
  highlight?: boolean
}) {
  return (
    <div className={`rounded-lg border p-4 ${highlight ? 'border-red-200 bg-red-50' : 'border-gray-200 bg-gray-50'}`}>
      <p className="text-xs text-gray-500 mb-1">{label}</p>
      <p className={`text-lg font-semibold ${color}`}>{formatCurrency(value)}</p>
    </div>
  )
}
