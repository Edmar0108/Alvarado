import { useState, useEffect, useMemo } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Plus,
  Trash2,
  Search,
  UserPlus,
  Save,
  Send,
  Package,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import type {
  Client,
  Product,
  QuotationWithClient,
  QuotationItemWithProduct,
  QuotationCharge,
} from '@/types/database'
import { formatCurrency } from '@/lib/constants'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import Modal from '@/components/ui/Modal'

// ---------- Types local to this form ----------

interface ItemLine {
  key: string
  product_id: string
  product_name: string
  quantity: number
  unit_price: number
  discount_percent: number
}

interface ChargeLine {
  key: string
  description: string
  amount: number
}

function lineTotal(item: ItemLine): number {
  return item.quantity * item.unit_price * (1 - item.discount_percent / 100)
}

let nextKey = 0
function genKey() {
  return `k_${++nextKey}_${Date.now()}`
}

// ---------- Component ----------

export default function QuotationFormPage() {
  const { id } = useParams<{ id: string }>()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const { profile } = useAuth()

  // Loading / saving state
  const [pageLoading, setPageLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Data sources
  const [clients, setClients] = useState<Client[]>([])
  const [products, setProducts] = useState<Product[]>([])

  // Form fields
  const [folio, setFolio] = useState('')
  const [clientId, setClientId] = useState('')
  const [clientSearch, setClientSearch] = useState('')
  const [clientDropdownOpen, setClientDropdownOpen] = useState(false)

  // Quick create client modal
  const [showNewClient, setShowNewClient] = useState(false)
  const [newClientName, setNewClientName] = useState('')
  const [newClientPhone, setNewClientPhone] = useState('')
  const [newClientEmail, setNewClientEmail] = useState('')
  const [creatingClient, setCreatingClient] = useState(false)

  // Event data
  const [eventAddress, setEventAddress] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [departureTime, setDepartureTime] = useState('')
  const [setupTime, setSetupTime] = useState('')
  const [eventStart, setEventStart] = useState('')
  const [eventEnd, setEventEnd] = useState('')
  const [pickupTime, setPickupTime] = useState('')

  // Items & charges
  const [items, setItems] = useState<ItemLine[]>([])
  const [charges, setCharges] = useState<ChargeLine[]>([])

  // Totals
  const [discountAmount, setDiscountAmount] = useState(0)
  const [validUntil, setValidUntil] = useState('')
  const [notes, setNotes] = useState('')

  // Product picker
  const [showProductPicker, setShowProductPicker] = useState(false)
  const [productSearch, setProductSearch] = useState('')

  // Computed
  const subtotal = useMemo(() => items.reduce((s, i) => s + lineTotal(i), 0), [items])
  const chargesTotal = useMemo(() => charges.reduce((s, c) => s + c.amount, 0), [charges])
  const total = subtotal - discountAmount + chargesTotal

  // ---------- Initial data load ----------

  useEffect(() => {
    const load = async () => {
      setPageLoading(true)
      try {
        // Fetch clients & products in parallel
        const [clientsRes, productsRes] = await Promise.all([
          supabase.from('clients').select('*').order('name'),
          supabase.from('products').select('*').eq('is_active', true).order('name'),
        ])
        if (clientsRes.data) setClients(clientsRes.data)
        if (productsRes.data) setProducts(productsRes.data)

        if (isEdit && id) {
          // Load existing quotation
          const { data: q } = await supabase
            .from('quotations')
            .select('*, clients(*)')
            .eq('id', id)
            .single()

          if (q) {
            const quotation = q as QuotationWithClient
            setFolio(quotation.folio)
            setClientId(quotation.client_id)
            setClientSearch(quotation.clients?.name || '')
            setEventAddress(quotation.event_address || '')
            setEventDate(quotation.event_date || '')
            setDepartureTime(quotation.departure_time || '')
            setSetupTime(quotation.setup_time || '')
            setEventStart(quotation.event_start || '')
            setEventEnd(quotation.event_end || '')
            setPickupTime(quotation.pickup_time || '')
            setDiscountAmount(quotation.discount_amount)
            setValidUntil(quotation.valid_until || '')
            setNotes(quotation.notes || '')

            // Load items
            const { data: itemsData } = await supabase
              .from('quotation_items')
              .select('*, products(*)')
              .eq('quotation_id', id)

            if (itemsData) {
              setItems(
                (itemsData as QuotationItemWithProduct[]).map((it) => ({
                  key: genKey(),
                  product_id: it.product_id,
                  product_name: it.products?.name || '',
                  quantity: it.quantity,
                  unit_price: it.unit_price,
                  discount_percent: it.discount_percent,
                }))
              )
            }

            // Load charges
            const { data: chargesData } = await supabase
              .from('quotation_charges')
              .select('*')
              .eq('quotation_id', id)

            if (chargesData) {
              setCharges(
                chargesData.map((ch: QuotationCharge) => ({
                  key: genKey(),
                  description: ch.description,
                  amount: ch.amount,
                }))
              )
            }
          }
        } else {
          // Generate folio for new quotation
          const { data: folioData } = await supabase.rpc('generate_folio')
          if (folioData) setFolio(folioData as string)
        }
      } catch (err) {
        console.error(err)
        setError('Error cargando datos.')
      }
      setPageLoading(false)
    }
    load()
  }, [id, isEdit])

  // ---------- Client helpers ----------

  const filteredClients = clients.filter(
    (c) =>
      c.name.toLowerCase().includes(clientSearch.toLowerCase()) ||
      (c.phone && c.phone.includes(clientSearch)) ||
      (c.email && c.email.toLowerCase().includes(clientSearch.toLowerCase()))
  )

  const selectClient = (c: Client) => {
    setClientId(c.id)
    setClientSearch(c.name)
    setClientDropdownOpen(false)
  }

  const handleCreateClient = async () => {
    if (!newClientName.trim()) return
    setCreatingClient(true)
    const { data, error: err } = await supabase
      .from('clients')
      .insert({
        name: newClientName.trim(),
        phone: newClientPhone.trim() || null,
        email: newClientEmail.trim() || null,
      } as any)
      .select()
      .single()
    setCreatingClient(false)

    if (!err && data) {
      const created = data as Client
      setClients((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)))
      selectClient(created)
      setShowNewClient(false)
      setNewClientName('')
      setNewClientPhone('')
      setNewClientEmail('')
    }
  }

  // ---------- Product picker ----------

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(productSearch.toLowerCase()) ||
      p.code.toLowerCase().includes(productSearch.toLowerCase())
  )

  const addProduct = (p: Product) => {
    setItems((prev) => [
      ...prev,
      {
        key: genKey(),
        product_id: p.id,
        product_name: p.name,
        quantity: 1,
        unit_price: p.base_rate,
        discount_percent: 0,
      },
    ])
    setShowProductPicker(false)
    setProductSearch('')
  }

  const updateItem = (key: string, field: keyof ItemLine, value: string | number) => {
    setItems((prev) =>
      prev.map((i) => (i.key === key ? { ...i, [field]: value } : i))
    )
  }

  const removeItem = (key: string) => {
    setItems((prev) => prev.filter((i) => i.key !== key))
  }

  // ---------- Charges ----------

  const addCharge = () => {
    setCharges((prev) => [...prev, { key: genKey(), description: '', amount: 0 }])
  }

  const updateCharge = (key: string, field: keyof ChargeLine, value: string | number) => {
    setCharges((prev) =>
      prev.map((c) => (c.key === key ? { ...c, [field]: value } : c))
    )
  }

  const removeCharge = (key: string) => {
    setCharges((prev) => prev.filter((c) => c.key !== key))
  }

  // ---------- Save ----------

  const handleSave = async (sendStatus: 'borrador' | 'enviada') => {
    if (!clientId) {
      setError('Selecciona un cliente.')
      return
    }
    if (items.length === 0) {
      setError('Agrega al menos un producto.')
      return
    }

    setSaving(true)
    setError(null)

    try {
      const quotationData = {
        folio,
        client_id: clientId,
        status: sendStatus,
        event_address: eventAddress || null,
        event_date: eventDate || null,
        departure_time: departureTime || null,
        setup_time: setupTime || null,
        event_start: eventStart || null,
        event_end: eventEnd || null,
        pickup_time: pickupTime || null,
        logistics_start: departureTime || null,
        logistics_end: pickupTime || null,
        subtotal,
        discount_amount: discountAmount,
        charges_total: chargesTotal,
        total,
        valid_until: validUntil || null,
        notes: notes || null,
        ...(isEdit ? {} : { created_by: profile?.id || null }),
      }

      let quotationId = id

      if (isEdit && id) {
        const { error: updErr } = await (supabase
          .from('quotations') as any)
          .update(quotationData)
          .eq('id', id)
        if (updErr) throw updErr
      } else {
        const { data: inserted, error: insErr } = await (supabase
          .from('quotations') as any)
          .insert(quotationData)
          .select('id')
          .single()
        if (insErr) throw insErr
        quotationId = (inserted as { id: string }).id
      }

      if (!quotationId) throw new Error('No se pudo obtener el ID de la cotización.')

      // Delete old items & charges then re-insert
      await Promise.all([
        supabase.from('quotation_items').delete().eq('quotation_id', quotationId),
        supabase.from('quotation_charges').delete().eq('quotation_id', quotationId),
      ])

      // Insert items
      if (items.length > 0) {
        const { error: itemsErr } = await supabase.from('quotation_items').insert(
          items.map((i) => ({
            quotation_id: quotationId as string,
            product_id: i.product_id,
            quantity: i.quantity,
            unit_price: i.unit_price,
            discount_percent: i.discount_percent,
            line_total: lineTotal(i),
          })) as any
        )
        if (itemsErr) throw itemsErr
      }

      // Insert charges
      if (charges.length > 0) {
        const validCharges = charges.filter((c) => c.description.trim())
        if (validCharges.length > 0) {
          const { error: chErr } = await supabase.from('quotation_charges').insert(
            validCharges.map((c) => ({
              quotation_id: quotationId as string,
              description: c.description,
              amount: c.amount,
            })) as any
          )
          if (chErr) throw chErr
        }
      }

      navigate(`/cotizaciones/${quotationId}`)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error al guardar la cotización.'
      setError(message)
    }
    setSaving(false)
  }

  // ---------- Render ----------

  if (pageLoading) return <LoadingSpinner />

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-4">
        <button
          onClick={() => navigate(isEdit && id ? `/cotizaciones/${id}` : '/cotizaciones')}
          className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
          aria-label="Volver"
        >
          <ArrowLeft className="h-5 w-5 text-gray-600" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {isEdit ? 'Editar cotización' : 'Nueva cotización'}
          </h1>
          {folio && <p className="text-sm text-gray-500">Folio: {folio}</p>}
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-4 text-sm">
          {error}
        </div>
      )}

      {/* Cliente */}
      <section className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Cliente</h2>
        <div className="relative">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Buscar cliente por nombre, teléfono o email..."
                value={clientSearch}
                onChange={(e) => {
                  setClientSearch(e.target.value)
                  setClientDropdownOpen(true)
                  if (!e.target.value) setClientId('')
                }}
                onFocus={() => setClientDropdownOpen(true)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
              {clientDropdownOpen && clientSearch && (
                <div className="absolute z-20 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                  {filteredClients.length === 0 ? (
                    <p className="p-3 text-sm text-gray-500">Sin resultados</p>
                  ) : (
                    filteredClients.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => selectClient(c)}
                        className="w-full text-left px-4 py-2 text-sm hover:bg-gray-50 transition-colors"
                      >
                        <span className="font-medium text-gray-900">{c.name}</span>
                        {c.phone && (
                          <span className="text-gray-500 ml-2">{c.phone}</span>
                        )}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowNewClient(true)}
              className="inline-flex items-center gap-1 px-3 py-2 text-sm font-medium text-blue-600 border border-blue-300 rounded-lg hover:bg-blue-50 transition-colors whitespace-nowrap"
            >
              <UserPlus className="h-4 w-4" />
              <span className="hidden sm:inline">Crear cliente</span>
            </button>
          </div>
          {clientId && (
            <p className="text-xs text-green-600 mt-1">
              Cliente seleccionado: {clients.find((c) => c.id === clientId)?.name}
            </p>
          )}
        </div>
      </section>

      {/* Datos del evento */}
      <section className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Datos del evento</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Dirección del evento
            </label>
            <input
              type="text"
              value={eventAddress}
              onChange={(e) => setEventAddress(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              placeholder="Dirección completa"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Fecha del evento
            </label>
            <input
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Hora de salida
            </label>
            <input
              type="datetime-local"
              value={departureTime}
              onChange={(e) => setDepartureTime(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Hora de montaje
            </label>
            <input
              type="datetime-local"
              value={setupTime}
              onChange={(e) => setSetupTime(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Inicio del evento
            </label>
            <input
              type="datetime-local"
              value={eventStart}
              onChange={(e) => setEventStart(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Fin del evento
            </label>
            <input
              type="datetime-local"
              value={eventEnd}
              onChange={(e) => setEventEnd(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Hora de recogida
            </label>
            <input
              type="datetime-local"
              value={pickupTime}
              onChange={(e) => setPickupTime(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
        </div>
      </section>

      {/* Líneas de productos */}
      <section className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">Productos</h2>
          <button
            type="button"
            onClick={() => {
              setProductSearch('')
              setShowProductPicker(true)
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium text-blue-600 border border-blue-300 rounded-lg hover:bg-blue-50 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Agregar producto
          </button>
        </div>

        {items.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-6">
            Aún no hay productos. Haz clic en "Agregar producto" para comenzar.
          </p>
        ) : (
          <div className="space-y-3">
            {/* Desktop header */}
            <div className="hidden sm:grid grid-cols-12 gap-2 text-xs font-medium text-gray-500 uppercase px-1">
              <div className="col-span-4">Producto</div>
              <div className="col-span-2">Cantidad</div>
              <div className="col-span-2">Precio unit.</div>
              <div className="col-span-1">Desc. %</div>
              <div className="col-span-2 text-right">Total</div>
              <div className="col-span-1" />
            </div>

            {items.map((item) => (
              <div
                key={item.key}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-gray-50 rounded-lg p-3"
              >
                <div className="sm:col-span-4">
                  <span className="text-sm font-medium text-gray-900">{item.product_name}</span>
                </div>
                <div className="sm:col-span-2">
                  <label className="sm:hidden text-xs text-gray-500">Cantidad</label>
                  <input
                    type="number"
                    min={1}
                    value={item.quantity}
                    onChange={(e) =>
                      updateItem(item.key, 'quantity', Math.max(1, parseInt(e.target.value) || 1))
                    }
                    className="w-full px-2 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="sm:hidden text-xs text-gray-500">Precio unit.</label>
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={item.unit_price}
                    onChange={(e) =>
                      updateItem(item.key, 'unit_price', Math.max(0, parseFloat(e.target.value) || 0))
                    }
                    className="w-full px-2 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="sm:hidden text-xs text-gray-500">Desc. %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={item.discount_percent}
                    onChange={(e) =>
                      updateItem(
                        item.key,
                        'discount_percent',
                        Math.min(100, Math.max(0, parseFloat(e.target.value) || 0))
                      )
                    }
                    className="w-full px-2 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  />
                </div>
                <div className="sm:col-span-2 text-right">
                  <span className="text-sm font-medium text-gray-900">
                    {formatCurrency(lineTotal(item))}
                  </span>
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => removeItem(item.key)}
                    className="p-1.5 text-red-500 hover:bg-red-50 rounded-md transition-colors"
                    aria-label="Eliminar producto"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}

            <div className="flex justify-end pt-2 border-t border-gray-200">
              <div className="text-sm">
                <span className="text-gray-500">Subtotal:</span>{' '}
                <span className="font-semibold text-gray-900">{formatCurrency(subtotal)}</span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Cargos adicionales */}
      <section className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">Cargos adicionales</h2>
          <button
            type="button"
            onClick={addCharge}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium text-blue-600 border border-blue-300 rounded-lg hover:bg-blue-50 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Agregar cargo
          </button>
        </div>

        {charges.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-4">Sin cargos adicionales.</p>
        ) : (
          <div className="space-y-3">
            {charges.map((ch) => (
              <div
                key={ch.key}
                className="flex flex-col sm:flex-row gap-2 items-start sm:items-center bg-gray-50 rounded-lg p-3"
              >
                <div className="flex-1">
                  <label className="sm:hidden text-xs text-gray-500">Descripción</label>
                  <input
                    type="text"
                    placeholder="Descripción del cargo"
                    value={ch.description}
                    onChange={(e) => updateCharge(ch.key, 'description', e.target.value)}
                    className="w-full px-2 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  />
                </div>
                <div className="w-full sm:w-32">
                  <label className="sm:hidden text-xs text-gray-500">Monto</label>
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    placeholder="0.00"
                    value={ch.amount || ''}
                    onChange={(e) =>
                      updateCharge(ch.key, 'amount', Math.max(0, parseFloat(e.target.value) || 0))
                    }
                    className="w-full px-2 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => removeCharge(ch.key)}
                  className="p-1.5 text-red-500 hover:bg-red-50 rounded-md transition-colors"
                  aria-label="Eliminar cargo"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            <div className="flex justify-end pt-2 border-t border-gray-200">
              <div className="text-sm">
                <span className="text-gray-500">Total cargos:</span>{' '}
                <span className="font-semibold text-gray-900">{formatCurrency(chargesTotal)}</span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Totales */}
      <section className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Totales</h2>
        <div className="space-y-3 max-w-sm ml-auto">
          <div className="flex justify-between text-sm">
            <span className="text-gray-500">Subtotal</span>
            <span className="text-gray-900">{formatCurrency(subtotal)}</span>
          </div>
          <div className="flex justify-between items-center text-sm">
            <label className="text-gray-500">Descuento global</label>
            <div className="w-32">
              <input
                type="number"
                min={0}
                step={0.01}
                value={discountAmount || ''}
                onChange={(e) =>
                  setDiscountAmount(Math.max(0, parseFloat(e.target.value) || 0))
                }
                className="w-full px-2 py-1.5 border border-gray-300 rounded-md text-sm text-right focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                placeholder="0.00"
              />
            </div>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-500">Cargos adicionales</span>
            <span className="text-gray-900">{formatCurrency(chargesTotal)}</span>
          </div>
          <div className="flex justify-between text-base font-bold pt-3 border-t border-gray-200">
            <span className="text-gray-900">Total</span>
            <span className="text-gray-900">{formatCurrency(total)}</span>
          </div>
        </div>
      </section>

      {/* Vigencia y notas */}
      <section className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Vigencia y notas</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Válida hasta
            </label>
            <input
              type="date"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Notas</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notas adicionales para la cotización..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none"
            />
          </div>
        </div>
      </section>

      {/* Action buttons */}
      <div className="flex flex-col sm:flex-row gap-3 justify-end pb-8">
        <button
          type="button"
          onClick={() => navigate(isEdit && id ? `/cotizaciones/${id}` : '/cotizaciones')}
          className="px-4 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={() => handleSave('borrador')}
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Guardando...' : 'Guardar borrador'}
        </button>
        <button
          type="button"
          onClick={() => handleSave('enviada')}
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          {saving ? 'Guardando...' : 'Guardar y enviar'}
        </button>
      </div>

      {/* Product picker modal */}
      <Modal
        open={showProductPicker}
        onClose={() => setShowProductPicker(false)}
        title="Seleccionar producto"
        maxWidth="max-w-md"
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Buscar por nombre o código..."
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              autoFocus
            />
          </div>
          <div className="max-h-64 overflow-y-auto">
            {filteredProducts.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-4">Sin productos encontrados.</p>
            ) : (
              filteredProducts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addProduct(p)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-gray-50 rounded-lg transition-colors"
                >
                  <div className="flex-shrink-0 w-8 h-8 bg-gray-100 rounded-md flex items-center justify-center">
                    <Package className="h-4 w-4 text-gray-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">{p.name}</p>
                    <p className="text-xs text-gray-500">{p.code} · {formatCurrency(p.base_rate)}</p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </Modal>

      {/* Quick create client modal */}
      <Modal
        open={showNewClient}
        onClose={() => setShowNewClient(false)}
        title="Crear cliente"
        maxWidth="max-w-sm"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Nombre <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={newClientName}
              onChange={(e) => setNewClientName(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              placeholder="Nombre completo"
              autoFocus
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Teléfono</label>
            <input
              type="text"
              value={newClientPhone}
              onChange={(e) => setNewClientPhone(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              placeholder="Número de teléfono"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input
              type="email"
              value={newClientEmail}
              onChange={(e) => setNewClientEmail(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              placeholder="correo@ejemplo.com"
            />
          </div>
          <div className="flex gap-3 justify-end pt-2">
            <button
              type="button"
              onClick={() => setShowNewClient(false)}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleCreateClient}
              disabled={creatingClient || !newClientName.trim()}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {creatingClient ? 'Creando...' : 'Crear'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
