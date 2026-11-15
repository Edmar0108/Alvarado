import { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import {
  ArrowLeft,
  Edit,
  Download,
  CheckCircle,
  XCircle,
  ClipboardCheck,
  Eye,
  MapPin,
  Calendar,
  Clock,
} from 'lucide-react'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { supabase } from '@/lib/supabase'
import type {
  QuotationWithClient,
  QuotationItemWithProduct,
  QuotationCharge,
  QuotationStatus,
} from '@/types/database'
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatShortDate,
  QUOTATION_STATUS_LABELS,
} from '@/lib/constants'
import StatusBadge from '@/components/ui/StatusBadge'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import ConfirmDialog from '@/components/ui/ConfirmDialog'

export default function QuotationDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [quotation, setQuotation] = useState<QuotationWithClient | null>(null)
  const [items, setItems] = useState<QuotationItemWithProduct[]>([])
  const [charges, setCharges] = useState<QuotationCharge[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Dialogs
  const [showAcceptDialog, setShowAcceptDialog] = useState(false)
  const [showCancelDialog, setShowCancelDialog] = useState(false)
  const [showConfirmDialog, setShowConfirmDialog] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)

  useEffect(() => {
    if (id) fetchData()
  }, [id])

  const fetchData = async () => {
    setLoading(true)
    setError(null)
    try {
      const [quotRes, itemsRes, chargesRes] = await Promise.all([
        supabase.from('quotations').select('*, clients(*)').eq('id', id!).single(),
        supabase.from('quotation_items').select('*, products(*)').eq('quotation_id', id!),
        supabase.from('quotation_charges').select('*').eq('quotation_id', id!),
      ])

      if (quotRes.error) throw quotRes.error
      setQuotation(quotRes.data as QuotationWithClient)
      setItems((itemsRes.data || []) as QuotationItemWithProduct[])
      setCharges((chargesRes.data || []) as QuotationCharge[])
    } catch {
      setError('Error al cargar la cotización.')
    }
    setLoading(false)
  }

  // ---------- Status actions ----------

  const updateStatus = async (status: QuotationStatus) => {
    setActionLoading(true)
    setError(null)
    const { error: err } = await (supabase
      .from('quotations') as any)
      .update({ status })
      .eq('id', id!)
    setActionLoading(false)

    if (err) {
      setError(`Error al actualizar estado: ${err.message}`)
    } else {
      setShowAcceptDialog(false)
      setShowCancelDialog(false)
      await fetchData()
    }
  }

  const handleConfirmReservation = async () => {
    setActionLoading(true)
    setError(null)

    const { data, error: err } = await supabase.rpc('confirm_reservation' as any, {
      p_quotation_id: id!,
    } as any)

    setActionLoading(false)
    setShowConfirmDialog(false)

    if (err) {
      setError(`Error al confirmar reserva: ${err.message}`)
    } else if (data) {
      navigate(`/reservas/${data}`)
    } else {
      await fetchData()
    }
  }

  // ---------- PDF generation ----------

  const generatePDF = () => {
    if (!quotation) return

    const doc = new jsPDF()

    // Title
    doc.setFontSize(20)
    doc.text('Renta de Equipo', 14, 22)

    doc.setFontSize(12)
    doc.text(`Cotización: ${quotation.folio}`, 14, 32)
    doc.text(`Fecha: ${formatShortDate(quotation.created_at)}`, 14, 39)
    doc.text(`Estado: ${QUOTATION_STATUS_LABELS[quotation.status] || quotation.status}`, 14, 46)

    // Client info
    doc.setFontSize(11)
    doc.text('Cliente:', 14, 58)
    doc.setFontSize(10)
    doc.text(quotation.clients?.name || '—', 14, 64)
    if (quotation.clients?.phone) {
      doc.text(`Tel: ${quotation.clients.phone}`, 14, 70)
    }
    if (quotation.clients?.email) {
      doc.text(`Email: ${quotation.clients.email}`, 14, 76)
    }

    // Event info
    let yPos = 86
    doc.setFontSize(11)
    doc.text('Datos del evento:', 14, yPos)
    doc.setFontSize(10)
    yPos += 6
    if (quotation.event_address) {
      doc.text(`Dirección: ${quotation.event_address}`, 14, yPos)
      yPos += 6
    }
    if (quotation.event_date) {
      doc.text(`Fecha: ${formatDate(quotation.event_date)}`, 14, yPos)
      yPos += 6
    }
    if (quotation.event_start) {
      doc.text(`Inicio: ${formatDateTime(quotation.event_start)}`, 14, yPos)
      yPos += 6
    }
    if (quotation.event_end) {
      doc.text(`Fin: ${formatDateTime(quotation.event_end)}`, 14, yPos)
      yPos += 6
    }

    // Items table
    yPos += 4
    autoTable(doc, {
      startY: yPos,
      head: [['Producto', 'Cantidad', 'Precio Unit.', 'Desc. %', 'Total']],
      body: items.map((item) => [
        item.products?.name || '—',
        item.quantity.toString(),
        formatCurrency(item.unit_price),
        `${item.discount_percent}%`,
        formatCurrency(item.line_total),
      ]),
      styles: { fontSize: 9 },
      headStyles: { fillColor: [59, 130, 246] },
    })

    // Get the Y position after the table
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let finalY: number = (doc as any).lastAutoTable?.finalY ?? yPos + 40

    // Charges
    if (charges.length > 0) {
      finalY += 10
      autoTable(doc, {
        startY: finalY,
        head: [['Cargo adicional', 'Monto']],
        body: charges.map((ch) => [ch.description, formatCurrency(ch.amount)]),
        styles: { fontSize: 9 },
        headStyles: { fillColor: [107, 114, 128] },
      })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      finalY = (doc as any).lastAutoTable?.finalY ?? finalY + 30
    }

    // Totals
    finalY += 10
    doc.setFontSize(10)
    doc.text(`Subtotal: ${formatCurrency(quotation.subtotal)}`, 130, finalY)
    finalY += 6
    if (quotation.discount_amount > 0) {
      doc.text(`Descuento: -${formatCurrency(quotation.discount_amount)}`, 130, finalY)
      finalY += 6
    }
    if (quotation.charges_total > 0) {
      doc.text(`Cargos: ${formatCurrency(quotation.charges_total)}`, 130, finalY)
      finalY += 6
    }
    doc.setFontSize(12)
    doc.setFont('helvetica', 'bold')
    doc.text(`Total: ${formatCurrency(quotation.total)}`, 130, finalY)
    doc.setFont('helvetica', 'normal')

    // Validity & notes
    finalY += 12
    doc.setFontSize(9)
    if (quotation.valid_until) {
      doc.text(`Vigencia: ${formatDate(quotation.valid_until)}`, 14, finalY)
      finalY += 5
    }
    if (quotation.notes) {
      doc.text(`Notas: ${quotation.notes}`, 14, finalY, { maxWidth: 180 })
    }

    doc.save(`cotizacion-${quotation.folio}.pdf`)
  }

  // ---------- Render ----------

  if (loading) return <LoadingSpinner />

  if (error && !quotation) {
    return (
      <div className="space-y-4">
        <button
          onClick={() => navigate('/cotizaciones')}
          className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a cotizaciones
        </button>
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-4 text-sm">
          {error}
        </div>
      </div>
    )
  }

  if (!quotation) return null

  const status = quotation.status
  const canEdit = status === 'borrador' || status === 'enviada' || status === 'aceptada'
  const canAccept = status === 'borrador' || status === 'enviada'
  const canConfirm = status === 'aceptada'
  const canCancel = status !== 'confirmada' && status !== 'cancelada'

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-start gap-4">
        <button
          onClick={() => navigate('/cotizaciones')}
          className="p-2 rounded-lg hover:bg-gray-100 transition-colors mt-0.5"
          aria-label="Volver a cotizaciones"
        >
          <ArrowLeft className="h-5 w-5 text-gray-600" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <h1 className="text-2xl font-bold text-gray-900">{quotation.folio}</h1>
            <StatusBadge status={status} labels={QUOTATION_STATUS_LABELS} />
          </div>
          <p className="text-sm text-gray-500 mt-1">
            {quotation.clients?.name || '—'}
            {quotation.event_date && ` · ${formatDate(quotation.event_date)}`}
          </p>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-4 text-sm">
          {error}
        </div>
      )}

      {/* Action buttons */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={generatePDF}
          className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
        >
          <Download className="h-4 w-4" />
          Descargar PDF
        </button>

        {canEdit && (
          <button
            onClick={() => navigate(`/cotizaciones/${id}/editar`)}
            className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            <Edit className="h-4 w-4" />
            Editar
          </button>
        )}

        {canAccept && (
          <button
            onClick={() => setShowAcceptDialog(true)}
            className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-white bg-yellow-600 rounded-lg hover:bg-yellow-700 transition-colors"
          >
            <CheckCircle className="h-4 w-4" />
            Marcar como aceptada
          </button>
        )}

        {canConfirm && (
          <button
            onClick={() => setShowConfirmDialog(true)}
            className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 transition-colors"
          >
            <ClipboardCheck className="h-4 w-4" />
            Confirmar reserva
          </button>
        )}

        {status === 'confirmada' && (
          <Link
            to={`/reservas`}
            className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-blue-600 border border-blue-300 rounded-lg hover:bg-blue-50 transition-colors"
          >
            <Eye className="h-4 w-4" />
            Ver reserva
          </Link>
        )}

        {canCancel && (
          <button
            onClick={() => setShowCancelDialog(true)}
            className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-red-600 border border-red-300 rounded-lg hover:bg-red-50 transition-colors"
          >
            <XCircle className="h-4 w-4" />
            Cancelar
          </button>
        )}
      </div>

      {/* Event details */}
      <section className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Datos del evento</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {quotation.event_address && (
            <div className="flex items-start gap-2">
              <MapPin className="h-4 w-4 text-gray-400 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-xs text-gray-500">Dirección</p>
                <p className="text-sm text-gray-900">{quotation.event_address}</p>
              </div>
            </div>
          )}
          {quotation.event_date && (
            <div className="flex items-start gap-2">
              <Calendar className="h-4 w-4 text-gray-400 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-xs text-gray-500">Fecha del evento</p>
                <p className="text-sm text-gray-900">{formatDate(quotation.event_date)}</p>
              </div>
            </div>
          )}
          {quotation.departure_time && (
            <div className="flex items-start gap-2">
              <Clock className="h-4 w-4 text-gray-400 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-xs text-gray-500">Hora de salida</p>
                <p className="text-sm text-gray-900">{formatDateTime(quotation.departure_time)}</p>
              </div>
            </div>
          )}
          {quotation.setup_time && (
            <div className="flex items-start gap-2">
              <Clock className="h-4 w-4 text-gray-400 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-xs text-gray-500">Hora de montaje</p>
                <p className="text-sm text-gray-900">{formatDateTime(quotation.setup_time)}</p>
              </div>
            </div>
          )}
          {quotation.event_start && (
            <div className="flex items-start gap-2">
              <Clock className="h-4 w-4 text-gray-400 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-xs text-gray-500">Inicio del evento</p>
                <p className="text-sm text-gray-900">{formatDateTime(quotation.event_start)}</p>
              </div>
            </div>
          )}
          {quotation.event_end && (
            <div className="flex items-start gap-2">
              <Clock className="h-4 w-4 text-gray-400 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-xs text-gray-500">Fin del evento</p>
                <p className="text-sm text-gray-900">{formatDateTime(quotation.event_end)}</p>
              </div>
            </div>
          )}
          {quotation.pickup_time && (
            <div className="flex items-start gap-2">
              <Clock className="h-4 w-4 text-gray-400 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-xs text-gray-500">Hora de recogida</p>
                <p className="text-sm text-gray-900">{formatDateTime(quotation.pickup_time)}</p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Items table */}
      <section className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Productos</h2>
        </div>

        {/* Desktop table */}
        <div className="hidden sm:block">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Producto
                </th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                  Cantidad
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                  Precio unit.
                </th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                  Desc. %
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                  Total
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="px-6 py-3 text-sm text-gray-900">{item.products?.name || '—'}</td>
                  <td className="px-6 py-3 text-sm text-gray-900 text-center">{item.quantity}</td>
                  <td className="px-6 py-3 text-sm text-gray-900 text-right">
                    {formatCurrency(item.unit_price)}
                  </td>
                  <td className="px-6 py-3 text-sm text-gray-900 text-center">
                    {item.discount_percent}%
                  </td>
                  <td className="px-6 py-3 text-sm font-medium text-gray-900 text-right">
                    {formatCurrency(item.line_total)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-gray-50">
              <tr>
                <td
                  colSpan={4}
                  className="px-6 py-3 text-sm font-medium text-gray-700 text-right"
                >
                  Subtotal
                </td>
                <td className="px-6 py-3 text-sm font-semibold text-gray-900 text-right">
                  {formatCurrency(quotation.subtotal)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Mobile cards */}
        <div className="sm:hidden divide-y divide-gray-200">
          {items.map((item) => (
            <div key={item.id} className="p-4 space-y-1">
              <p className="text-sm font-medium text-gray-900">{item.products?.name || '—'}</p>
              <div className="flex justify-between text-xs text-gray-500">
                <span>
                  {item.quantity} × {formatCurrency(item.unit_price)}
                  {item.discount_percent > 0 && ` (-${item.discount_percent}%)`}
                </span>
                <span className="font-medium text-gray-900">
                  {formatCurrency(item.line_total)}
                </span>
              </div>
            </div>
          ))}
          <div className="p-4 bg-gray-50 flex justify-between">
            <span className="text-sm font-medium text-gray-700">Subtotal</span>
            <span className="text-sm font-semibold text-gray-900">
              {formatCurrency(quotation.subtotal)}
            </span>
          </div>
        </div>
      </section>

      {/* Charges */}
      {charges.length > 0 && (
        <section className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900">Cargos adicionales</h2>
          </div>
          <div className="divide-y divide-gray-200">
            {charges.map((ch) => (
              <div key={ch.id} className="px-6 py-3 flex justify-between items-center">
                <span className="text-sm text-gray-900">{ch.description}</span>
                <span className="text-sm font-medium text-gray-900">
                  {formatCurrency(ch.amount)}
                </span>
              </div>
            ))}
            <div className="px-6 py-3 bg-gray-50 flex justify-between">
              <span className="text-sm font-medium text-gray-700">Total cargos</span>
              <span className="text-sm font-semibold text-gray-900">
                {formatCurrency(quotation.charges_total)}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* Totals summary */}
      <section className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Resumen</h2>
        <div className="space-y-2 max-w-xs ml-auto">
          <div className="flex justify-between text-sm">
            <span className="text-gray-500">Subtotal</span>
            <span className="text-gray-900">{formatCurrency(quotation.subtotal)}</span>
          </div>
          {quotation.discount_amount > 0 && (
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Descuento</span>
              <span className="text-red-600">-{formatCurrency(quotation.discount_amount)}</span>
            </div>
          )}
          {quotation.charges_total > 0 && (
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Cargos</span>
              <span className="text-gray-900">{formatCurrency(quotation.charges_total)}</span>
            </div>
          )}
          <div className="flex justify-between text-lg font-bold pt-3 border-t border-gray-200">
            <span className="text-gray-900">Total</span>
            <span className="text-gray-900">{formatCurrency(quotation.total)}</span>
          </div>
        </div>
      </section>

      {/* Validity and notes */}
      {(quotation.valid_until || quotation.notes) && (
        <section className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Vigencia y notas</h2>
          {quotation.valid_until && (
            <div className="mb-3">
              <p className="text-xs text-gray-500">Válida hasta</p>
              <p className="text-sm text-gray-900">{formatDate(quotation.valid_until)}</p>
            </div>
          )}
          {quotation.notes && (
            <div>
              <p className="text-xs text-gray-500">Notas</p>
              <p className="text-sm text-gray-900 whitespace-pre-wrap">{quotation.notes}</p>
            </div>
          )}
        </section>
      )}

      {/* Confirm dialogs */}
      <ConfirmDialog
        open={showAcceptDialog}
        onClose={() => setShowAcceptDialog(false)}
        onConfirm={() => updateStatus('aceptada')}
        title="Marcar como aceptada"
        message="¿Estás seguro de marcar esta cotización como aceptada por el cliente?"
        confirmLabel="Sí, aceptar"
        variant="primary"
        loading={actionLoading}
      />

      <ConfirmDialog
        open={showCancelDialog}
        onClose={() => setShowCancelDialog(false)}
        onConfirm={() => updateStatus('cancelada')}
        title="Cancelar cotización"
        message="¿Estás seguro de cancelar esta cotización? Esta acción no se puede deshacer."
        confirmLabel="Sí, cancelar"
        variant="danger"
        loading={actionLoading}
      />

      <ConfirmDialog
        open={showConfirmDialog}
        onClose={() => setShowConfirmDialog(false)}
        onConfirm={handleConfirmReservation}
        title="Confirmar reserva"
        message="Se creará una reserva a partir de esta cotización. Se verificará la disponibilidad de todos los productos. ¿Deseas continuar?"
        confirmLabel="Confirmar reserva"
        variant="primary"
        loading={actionLoading}
      />
    </div>
  )
}
