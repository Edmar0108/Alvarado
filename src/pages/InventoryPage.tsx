import { useState, useEffect, useCallback, FormEvent } from 'react'
import {
  Package,
  Tags,
  ArrowDownUp,
  CalendarSearch,
  Plus,
  Search,
  Trash2,
  Edit,
  CheckCircle,
  XCircle,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useProducts } from '@/hooks/useProducts'
import { useCategories } from '@/hooks/useCategories'
import {
  formatCurrency,
  formatDateTime,
  RATE_UNIT_LABELS,
  MOVEMENT_TYPE_LABELS,
} from '@/lib/constants'
import type {
  Product,
  ProductWithCategory,
  Category,
  InventoryMovement,
  MovementType,
} from '@/types/database'
import Modal from '@/components/ui/Modal'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import EmptyState from '@/components/ui/EmptyState'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type Tab = 'productos' | 'categorias' | 'movimientos' | 'disponibilidad'

interface ProductFormData {
  code: string
  name: string
  category_id: string
  total_quantity: number
  base_rate: number
  rate_unit: 'hora' | 'dia' | 'evento'
  prep_time_minutes: number
  track_units: boolean
  is_active: boolean
  photo_url: string
}

interface MovementFormData {
  product_id: string
  movement_type: MovementType
  quantity: number
  reason: string
}

interface MovementWithProduct extends InventoryMovement {
  products: Product | null
  profiles: { full_name: string } | null
}

interface AvailabilityRow {
  product_id: string
  product_name: string
  total: number
  available: number
  reserved: number
  out: number
  maintenance: number
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const EMPTY_PRODUCT_FORM: ProductFormData = {
  code: '',
  name: '',
  category_id: '',
  total_quantity: 0,
  base_rate: 0,
  rate_unit: 'evento',
  prep_time_minutes: 0,
  track_units: false,
  is_active: true,
  photo_url: '',
}

const EMPTY_MOVEMENT_FORM: MovementFormData = {
  product_id: '',
  movement_type: 'alta',
  quantity: 1,
  reason: '',
}

const MANUAL_MOVEMENT_TYPES: MovementType[] = [
  'alta',
  'baja',
  'ajuste',
  'mantenimiento',
  'fin_mantenimiento',
  'dano',
  'perdida',
]

// ---------------------------------------------------------------------------
// Page Component
// ---------------------------------------------------------------------------

export default function InventoryPage() {
  const { isAdmin, profile } = useAuth()
  const [activeTab, setActiveTab] = useState<Tab>('productos')

  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: 'productos', label: 'Productos', icon: <Package className="h-4 w-4" /> },
    { key: 'categorias', label: 'Categorías', icon: <Tags className="h-4 w-4" /> },
    { key: 'movimientos', label: 'Movimientos', icon: <ArrowDownUp className="h-4 w-4" /> },
    { key: 'disponibilidad', label: 'Disponibilidad', icon: <CalendarSearch className="h-4 w-4" /> },
  ]

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Inventario</h1>

      {/* Tabs */}
      <div className="border-b border-gray-200 overflow-x-auto">
        <nav className="-mb-px flex gap-4" aria-label="Pestañas de inventario">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-1 pb-3 text-sm font-medium transition-colors ${
                activeTab === t.key
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab content */}
      {activeTab === 'productos' && <ProductosTab isAdmin={isAdmin} profileId={profile?.id ?? null} />}
      {activeTab === 'categorias' && <CategoriasTab isAdmin={isAdmin} />}
      {activeTab === 'movimientos' && <MovimientosTab isAdmin={isAdmin} profileId={profile?.id ?? null} />}
      {activeTab === 'disponibilidad' && <DisponibilidadTab />}
    </div>
  )
}

// ===========================================================================
// Tab 1 – Productos
// ===========================================================================

function ProductosTab({ isAdmin, profileId }: { isAdmin: boolean; profileId: string | null }) {
  const { products, loading, refetch } = useProducts()
  const { categories } = useCategories()

  const [search, setSearch] = useState('')
  const [filterCategory, setFilterCategory] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<ProductWithCategory | null>(null)
  const [form, setForm] = useState<ProductFormData>(EMPTY_PRODUCT_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // Derived category list from actual product data + hook
  const categoryOptions = categories

  const filtered = products.filter((p) => {
    const matchesSearch =
      !search ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.code.toLowerCase().includes(search.toLowerCase())
    const matchesCategory = !filterCategory || p.category_id === filterCategory
    return matchesSearch && matchesCategory
  })

  // Open create
  const openCreate = () => {
    setEditingProduct(null)
    setForm(EMPTY_PRODUCT_FORM)
    setError('')
    setModalOpen(true)
  }

  // Open edit
  const openEdit = (p: ProductWithCategory) => {
    setEditingProduct(p)
    setForm({
      code: p.code,
      name: p.name,
      category_id: p.category_id ?? '',
      total_quantity: p.total_quantity,
      base_rate: p.base_rate,
      rate_unit: p.rate_unit,
      prep_time_minutes: p.prep_time_minutes,
      track_units: p.track_units,
      is_active: p.is_active,
      photo_url: p.photo_url ?? '',
    })
    setError('')
    setModalOpen(true)
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    if (!form.code.trim() || !form.name.trim()) {
      setError('Código y nombre son obligatorios.')
      return
    }
    setSaving(true)
    setError('')

    const payload = {
      code: form.code.trim(),
      name: form.name.trim(),
      category_id: form.category_id || null,
      total_quantity: Number(form.total_quantity),
      base_rate: Number(form.base_rate),
      rate_unit: form.rate_unit,
      prep_time_minutes: Number(form.prep_time_minutes),
      track_units: form.track_units,
      is_active: form.is_active,
      photo_url: form.photo_url.trim() || null,
    }

    if (editingProduct) {
      const { error: err } = await (supabase
        .from('products') as any)
        .update(payload)
        .eq('id', editingProduct.id)
      if (err) {
        setError(err.message)
        setSaving(false)
        return
      }
    } else {
      const { error: err } = await (supabase.from('products') as any).insert(payload)
      if (err) {
        setError(err.message)
        setSaving(false)
        return
      }
    }

    setSaving(false)
    setModalOpen(false)
    refetch()
  }

  if (loading) return <LoadingSpinner />

  return (
    <>
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Buscar por nombre o código…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-full sm:w-64"
            />
          </div>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="border border-gray-300 rounded-lg text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Todas las categorías</option>
            {categoryOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {isAdmin && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Nuevo producto
          </button>
        )}
      </div>

      {/* Products list */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Package className="h-6 w-6" />}
          title="Sin productos"
          description={search || filterCategory ? 'No se encontraron productos con esos filtros.' : 'Agrega tu primer producto para comenzar.'}
          action={
            isAdmin && !search && !filterCategory ? (
              <button
                onClick={openCreate}
                className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
              >
                <Plus className="h-4 w-4" />
                Nuevo producto
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Código</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Nombre</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Categoría</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Cantidad</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Tarifa</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Unidad</th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Estado</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filtered.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => openEdit(p)}
                    className="hover:bg-gray-50 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3 text-sm font-mono text-gray-700">{p.code}</td>
                    <td className="px-4 py-3 text-sm font-medium text-gray-900">{p.name}</td>
                    <td className="px-4 py-3 text-sm text-gray-500">{p.categories?.name ?? '—'}</td>
                    <td className="px-4 py-3 text-sm text-right text-gray-700">{p.total_quantity}</td>
                    <td className="px-4 py-3 text-sm text-right text-gray-700">{formatCurrency(p.base_rate)}</td>
                    <td className="px-4 py-3 text-sm text-gray-500">{RATE_UNIT_LABELS[p.rate_unit] ?? p.rate_unit}</td>
                    <td className="px-4 py-3 text-center">
                      {p.is_active ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700 bg-green-100 px-2 py-0.5 rounded-full">
                          <CheckCircle className="h-3 w-3" /> Activo
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 bg-red-100 px-2 py-0.5 rounded-full">
                          <XCircle className="h-3 w-3" /> Inactivo
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {filtered.map((p) => (
              <div
                key={p.id}
                onClick={() => openEdit(p)}
                className="bg-white border border-gray-200 rounded-lg p-4 cursor-pointer hover:shadow-sm transition-shadow"
              >
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <p className="text-sm font-medium text-gray-900">{p.name}</p>
                    <p className="text-xs font-mono text-gray-500">{p.code}</p>
                  </div>
                  {p.is_active ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700 bg-green-100 px-2 py-0.5 rounded-full">
                      Activo
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 bg-red-100 px-2 py-0.5 rounded-full">
                      Inactivo
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs text-gray-500">
                  <div>
                    <span className="font-medium text-gray-700">Categoría:</span>{' '}
                    {p.categories?.name ?? '—'}
                  </div>
                  <div>
                    <span className="font-medium text-gray-700">Cantidad:</span> {p.total_quantity}
                  </div>
                  <div>
                    <span className="font-medium text-gray-700">Tarifa:</span>{' '}
                    {formatCurrency(p.base_rate)}
                  </div>
                  <div>
                    <span className="font-medium text-gray-700">Unidad:</span>{' '}
                    {RATE_UNIT_LABELS[p.rate_unit] ?? p.rate_unit}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Product Form Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingProduct ? 'Editar producto' : 'Nuevo producto'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && (
            <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg">{error}</div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Code */}
            <div>
              <label htmlFor="prod-code" className="block text-sm font-medium text-gray-700 mb-1">
                Código *
              </label>
              <input
                id="prod-code"
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            {/* Name */}
            <div>
              <label htmlFor="prod-name" className="block text-sm font-medium text-gray-700 mb-1">
                Nombre *
              </label>
              <input
                id="prod-name"
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            {/* Category */}
            <div>
              <label htmlFor="prod-cat" className="block text-sm font-medium text-gray-700 mb-1">
                Categoría
              </label>
              <select
                id="prod-cat"
                value={form.category_id}
                onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Sin categoría</option>
                {categoryOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Quantity */}
            <div>
              <label htmlFor="prod-qty" className="block text-sm font-medium text-gray-700 mb-1">
                Cantidad total
              </label>
              <input
                id="prod-qty"
                type="number"
                min={0}
                value={form.total_quantity}
                onChange={(e) => setForm({ ...form, total_quantity: Number(e.target.value) })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Base rate */}
            <div>
              <label htmlFor="prod-rate" className="block text-sm font-medium text-gray-700 mb-1">
                Tarifa base
              </label>
              <input
                id="prod-rate"
                type="number"
                min={0}
                step="0.01"
                value={form.base_rate}
                onChange={(e) => setForm({ ...form, base_rate: Number(e.target.value) })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Rate unit */}
            <div>
              <label htmlFor="prod-unit" className="block text-sm font-medium text-gray-700 mb-1">
                Unidad de tarifa
              </label>
              <select
                id="prod-unit"
                value={form.rate_unit}
                onChange={(e) =>
                  setForm({ ...form, rate_unit: e.target.value as 'hora' | 'dia' | 'evento' })
                }
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="hora">Por hora</option>
                <option value="dia">Por día</option>
                <option value="evento">Por evento</option>
              </select>
            </div>

            {/* Prep time */}
            <div>
              <label htmlFor="prod-prep" className="block text-sm font-medium text-gray-700 mb-1">
                Tiempo de preparación (min)
              </label>
              <input
                id="prod-prep"
                type="number"
                min={0}
                value={form.prep_time_minutes}
                onChange={(e) => setForm({ ...form, prep_time_minutes: Number(e.target.value) })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Photo URL */}
            <div>
              <label htmlFor="prod-photo" className="block text-sm font-medium text-gray-700 mb-1">
                URL de foto
              </label>
              <input
                id="prod-photo"
                type="text"
                value={form.photo_url}
                onChange={(e) => setForm({ ...form, photo_url: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="https://…"
              />
            </div>
          </div>

          {/* Checkboxes */}
          <div className="flex flex-wrap gap-6">
            <label className="inline-flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={form.track_units}
                onChange={(e) => setForm({ ...form, track_units: e.target.checked })}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              Rastrear unidades individuales
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              Producto activo
            </label>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {saving ? 'Guardando…' : editingProduct ? 'Actualizar' : 'Crear'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  )
}

// ===========================================================================
// Tab 2 – Categorías
// ===========================================================================

function CategoriasTab({ isAdmin }: { isAdmin: boolean }) {
  const { categories, loading, createCategory, deleteCategory } = useCategories()
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; name: string } | null>(null)
  const [deleting, setDeleting] = useState(false)

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault()
    if (!newName.trim()) return
    setSaving(true)
    setError('')
    try {
      await createCategory(newName.trim(), newDesc.trim() || undefined)
      setNewName('')
      setNewDesc('')
    } catch (err: any) {
      setError(err.message ?? 'Error al crear la categoría.')
    }
    setSaving(false)
  }

  const handleDelete = async () => {
    if (!confirmDelete) return
    setDeleting(true)
    try {
      await deleteCategory(confirmDelete.id)
    } catch (err: any) {
      setError(err.message ?? 'Error al eliminar. Puede que tenga productos asociados.')
    }
    setDeleting(false)
    setConfirmDelete(null)
  }

  if (loading) return <LoadingSpinner />

  return (
    <>
      {error && (
        <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg">{error}</div>
      )}

      {/* Inline add form (admin only) */}
      {isAdmin && (
        <form onSubmit={handleAdd} className="flex flex-col sm:flex-row gap-3 mb-6">
          <input
            type="text"
            placeholder="Nombre de categoría"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 flex-1"
            required
          />
          <input
            type="text"
            placeholder="Descripción (opcional)"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 flex-1"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            {saving ? 'Guardando…' : 'Agregar'}
          </button>
        </form>
      )}

      {categories.length === 0 ? (
        <EmptyState
          icon={<Tags className="h-6 w-6" />}
          title="Sin categorías"
          description="Crea tu primera categoría para organizar los productos."
        />
      ) : (
        <div className="bg-white border border-gray-200 rounded-lg divide-y divide-gray-200">
          {categories.map((c) => (
            <div key={c.id} className="flex items-center justify-between px-4 py-3">
              <div>
                <p className="text-sm font-medium text-gray-900">{c.name}</p>
                {c.description && (
                  <p className="text-xs text-gray-500">{c.description}</p>
                )}
              </div>
              {isAdmin && (
                <button
                  onClick={() => setConfirmDelete({ id: c.id, name: c.name })}
                  className="p-1.5 text-gray-400 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors"
                  aria-label={`Eliminar categoría ${c.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={handleDelete}
        title="Eliminar categoría"
        message={`¿Estás seguro de eliminar la categoría "${confirmDelete?.name ?? ''}"? Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar"
        variant="danger"
        loading={deleting}
      />
    </>
  )
}

// ===========================================================================
// Tab 3 – Movimientos
// ===========================================================================

function MovimientosTab({ isAdmin, profileId }: { isAdmin: boolean; profileId: string | null }) {
  const { products } = useProducts()
  const [movements, setMovements] = useState<MovementWithProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [filterProduct, setFilterProduct] = useState('')
  const [filterType, setFilterType] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState<MovementFormData>(EMPTY_MOVEMENT_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const fetchMovements = useCallback(async () => {
    setLoading(true)
    let query = supabase
      .from('inventory_movements')
      .select('*, products(*), profiles:performed_by(full_name)')
      .order('created_at', { ascending: false })
      .limit(200)

    if (filterProduct) {
      query = query.eq('product_id', filterProduct)
    }
    if (filterType) {
      query = query.eq('movement_type', filterType)
    }

    const { data, error: err } = await query
    if (err) {
      console.error('Error al cargar movimientos:', err)
    } else {
      setMovements((data as unknown as MovementWithProduct[]) ?? [])
    }
    setLoading(false)
  }, [filterProduct, filterType])

  useEffect(() => {
    fetchMovements()
  }, [fetchMovements])

  const openCreate = () => {
    setForm(EMPTY_MOVEMENT_FORM)
    setError('')
    setModalOpen(true)
  }

  const handleSaveMovement = async (e: FormEvent) => {
    e.preventDefault()
    if (!form.product_id) {
      setError('Selecciona un producto.')
      return
    }
    if (form.quantity <= 0) {
      setError('La cantidad debe ser mayor a 0.')
      return
    }

    setSaving(true)
    setError('')

    // Fetch the current product to compute new quantity
    const { data: currentProduct, error: fetchErr } = await supabase
      .from('products')
      .select('total_quantity')
      .eq('id', form.product_id)
      .single()

    if (fetchErr || !currentProduct) {
      setError('No se pudo obtener el producto actual.')
      setSaving(false)
      return
    }

    const prev = (currentProduct as any).total_quantity as number
    let newQty: number

    switch (form.movement_type) {
      case 'alta':
      case 'devolucion':
      case 'fin_mantenimiento':
        newQty = prev + form.quantity
        break
      case 'baja':
      case 'salida':
      case 'dano':
      case 'perdida':
      case 'mantenimiento':
        newQty = Math.max(0, prev - form.quantity)
        break
      case 'ajuste':
        newQty = form.quantity
        break
      default:
        newQty = prev
    }

    // Insert movement
    const { error: insertErr } = await (supabase.from('inventory_movements') as any).insert({
      product_id: form.product_id,
      product_unit_id: null,
      movement_type: form.movement_type,
      quantity: form.quantity,
      previous_quantity: prev,
      new_quantity: newQty,
      reason: form.reason.trim() || null,
      reference_id: null,
      performed_by: profileId,
    })

    if (insertErr) {
      setError(insertErr.message)
      setSaving(false)
      return
    }

    // Update product quantity
    const { error: updateErr } = await (supabase
      .from('products') as any)
      .update({ total_quantity: newQty })
      .eq('id', form.product_id)

    if (updateErr) {
      setError('Movimiento registrado pero no se pudo actualizar la cantidad: ' + updateErr.message)
      setSaving(false)
      return
    }

    setSaving(false)
    setModalOpen(false)
    fetchMovements()
  }

  return (
    <>
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
          <select
            value={filterProduct}
            onChange={(e) => setFilterProduct(e.target.value)}
            className="border border-gray-300 rounded-lg text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Todos los productos</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="border border-gray-300 rounded-lg text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Todos los tipos</option>
            {Object.entries(MOVEMENT_TYPE_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {isAdmin && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Registrar movimiento
          </button>
        )}
      </div>

      {/* Movements list */}
      {loading ? (
        <LoadingSpinner />
      ) : movements.length === 0 ? (
        <EmptyState
          icon={<ArrowDownUp className="h-6 w-6" />}
          title="Sin movimientos"
          description="No se encontraron movimientos de inventario."
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Fecha</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Producto</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Tipo</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Cantidad</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Anterior</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Nueva</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Motivo</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Usuario</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {movements.map((m) => (
                  <tr key={m.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-sm text-gray-500 whitespace-nowrap">
                      {formatDateTime(m.created_at)}
                    </td>
                    <td className="px-4 py-3 text-sm font-medium text-gray-900">
                      {m.products?.name ?? '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                        {MOVEMENT_TYPE_LABELS[m.movement_type] ?? m.movement_type}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-right text-gray-700">{m.quantity}</td>
                    <td className="px-4 py-3 text-sm text-right text-gray-500">
                      {m.previous_quantity ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-sm text-right text-gray-700">
                      {m.new_quantity ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500 max-w-xs truncate">
                      {m.reason || '—'}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500">
                      {m.profiles?.full_name ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {movements.map((m) => (
              <div key={m.id} className="bg-white border border-gray-200 rounded-lg p-4">
                <div className="flex items-start justify-between mb-2">
                  <p className="text-sm font-medium text-gray-900">{m.products?.name ?? '—'}</p>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                    {MOVEMENT_TYPE_LABELS[m.movement_type] ?? m.movement_type}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1 text-xs text-gray-500">
                  <div>
                    <span className="font-medium text-gray-700">Cantidad:</span> {m.quantity}
                  </div>
                  <div>
                    <span className="font-medium text-gray-700">Anterior → Nueva:</span>{' '}
                    {m.previous_quantity ?? '—'} → {m.new_quantity ?? '—'}
                  </div>
                  <div className="col-span-2">
                    <span className="font-medium text-gray-700">Motivo:</span> {m.reason || '—'}
                  </div>
                  <div>
                    <span className="font-medium text-gray-700">Usuario:</span>{' '}
                    {m.profiles?.full_name ?? '—'}
                  </div>
                  <div>
                    <span className="font-medium text-gray-700">Fecha:</span>{' '}
                    {formatDateTime(m.created_at)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Movement Form Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Registrar movimiento de inventario"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveMovement} className="space-y-4">
          {error && (
            <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg">{error}</div>
          )}

          <div>
            <label htmlFor="mov-product" className="block text-sm font-medium text-gray-700 mb-1">
              Producto *
            </label>
            <select
              id="mov-product"
              value={form.product_id}
              onChange={(e) => setForm({ ...form, product_id: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            >
              <option value="">Seleccionar producto…</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="mov-type" className="block text-sm font-medium text-gray-700 mb-1">
              Tipo de movimiento *
            </label>
            <select
              id="mov-type"
              value={form.movement_type}
              onChange={(e) => setForm({ ...form, movement_type: e.target.value as MovementType })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            >
              {MANUAL_MOVEMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {MOVEMENT_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
            <p className="text-xs text-gray-500 mt-1">
              {form.movement_type === 'alta' && 'Incrementa la cantidad total.'}
              {form.movement_type === 'baja' && 'Reduce la cantidad total.'}
              {form.movement_type === 'ajuste' && 'Establece la cantidad al valor indicado.'}
              {form.movement_type === 'mantenimiento' && 'Reduce la cantidad disponible (enviar a mantenimiento).'}
              {form.movement_type === 'fin_mantenimiento' && 'Reintegra unidades de mantenimiento.'}
              {form.movement_type === 'dano' && 'Registra daño y reduce la cantidad.'}
              {form.movement_type === 'perdida' && 'Registra pérdida y reduce la cantidad.'}
            </p>
          </div>

          <div>
            <label htmlFor="mov-qty" className="block text-sm font-medium text-gray-700 mb-1">
              {form.movement_type === 'ajuste' ? 'Nueva cantidad *' : 'Cantidad *'}
            </label>
            <input
              id="mov-qty"
              type="number"
              min={form.movement_type === 'ajuste' ? 0 : 1}
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>

          <div>
            <label htmlFor="mov-reason" className="block text-sm font-medium text-gray-700 mb-1">
              Motivo
            </label>
            <textarea
              id="mov-reason"
              rows={2}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Descripción opcional…"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {saving ? 'Registrando…' : 'Registrar'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  )
}

// ===========================================================================
// Tab 4 – Disponibilidad
// ===========================================================================

function DisponibilidadTab() {
  const { products, loading: productsLoading } = useProducts()

  // Default range: today 8:00 to tomorrow 22:00
  const today = new Date()
  const tomorrow = new Date(today)
  tomorrow.setDate(tomorrow.getDate() + 1)

  const toLocalISO = (d: Date, time: string) => {
    const yyyy = d.getFullYear()
    const mm = String(d.getMonth() + 1).padStart(2, '0')
    const dd = String(d.getDate()).padStart(2, '0')
    return `${yyyy}-${mm}-${dd}T${time}`
  }

  const [startDate, setStartDate] = useState(toLocalISO(today, '08:00'))
  const [endDate, setEndDate] = useState(toLocalISO(tomorrow, '22:00'))
  const [rows, setRows] = useState<AvailabilityRow[]>([])
  const [checking, setChecking] = useState(false)
  const [checked, setChecked] = useState(false)

  const activeProducts = products.filter((p) => p.is_active)

  const checkAvailability = async () => {
    if (!startDate || !endDate) return
    setChecking(true)
    setChecked(false)

    const results: AvailabilityRow[] = []

    for (const p of activeProducts) {
      // Get available quantity from RPC
      const { data: available, error: rpcErr } = await supabase.rpc('check_availability', {
        p_product_id: p.id,
        p_start: new Date(startDate).toISOString(),
        p_end: new Date(endDate).toISOString(),
      } as any)

      // Count units by status
      let outCount = 0
      let maintenanceCount = 0

      if (p.track_units) {
        const { data: units } = await supabase
          .from('product_units')
          .select('status')
          .eq('product_id', p.id)

        if (units) {
          outCount = (units as any[]).filter((u) => u.status === 'fuera').length
          maintenanceCount = (units as any[]).filter((u) => u.status === 'mantenimiento').length
        }
      }

      const avail = rpcErr ? p.total_quantity : (available as number)
      const reserved = p.total_quantity - avail - outCount - maintenanceCount

      results.push({
        product_id: p.id,
        product_name: p.name,
        total: p.total_quantity,
        available: Math.max(0, avail),
        reserved: Math.max(0, reserved),
        out: outCount,
        maintenance: maintenanceCount,
      })
    }

    setRows(results)
    setChecking(false)
    setChecked(true)
  }

  if (productsLoading) return <LoadingSpinner />

  return (
    <>
      {/* Date range picker */}
      <div className="flex flex-col sm:flex-row gap-3 items-end">
        <div>
          <label htmlFor="avail-start" className="block text-sm font-medium text-gray-700 mb-1">
            Inicio
          </label>
          <input
            id="avail-start"
            type="datetime-local"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label htmlFor="avail-end" className="block text-sm font-medium text-gray-700 mb-1">
            Fin
          </label>
          <input
            id="avail-end"
            type="datetime-local"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <button
          onClick={checkAvailability}
          disabled={checking || !startDate || !endDate}
          className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors disabled:opacity-50"
        >
          <CalendarSearch className="h-4 w-4" />
          {checking ? 'Consultando…' : 'Consultar'}
        </button>
      </div>

      {/* Results */}
      {checking && <LoadingSpinner />}

      {!checking && checked && rows.length === 0 && (
        <EmptyState
          icon={<CalendarSearch className="h-6 w-6" />}
          title="Sin productos activos"
          description="No hay productos activos para consultar disponibilidad."
        />
      )}

      {!checking && checked && rows.length > 0 && (
        <>
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Producto</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Total</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Disponible</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Reservado</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Fuera</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Mantenimiento</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {rows.map((r) => (
                  <tr key={r.product_id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-sm font-medium text-gray-900">{r.product_name}</td>
                    <td className="px-4 py-3 text-sm text-right text-gray-700">{r.total}</td>
                    <td className="px-4 py-3 text-sm text-right">
                      <span
                        className={`font-medium ${
                          r.available === 0
                            ? 'text-red-600'
                            : r.available <= 2
                            ? 'text-yellow-600'
                            : 'text-green-600'
                        }`}
                      >
                        {r.available}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-right text-gray-700">{r.reserved}</td>
                    <td className="px-4 py-3 text-sm text-right text-gray-700">{r.out}</td>
                    <td className="px-4 py-3 text-sm text-right text-gray-700">{r.maintenance}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {rows.map((r) => (
              <div key={r.product_id} className="bg-white border border-gray-200 rounded-lg p-4">
                <p className="text-sm font-medium text-gray-900 mb-2">{r.product_name}</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Total</span>
                    <span className="font-medium text-gray-700">{r.total}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Disponible</span>
                    <span
                      className={`font-medium ${
                        r.available === 0
                          ? 'text-red-600'
                          : r.available <= 2
                          ? 'text-yellow-600'
                          : 'text-green-600'
                      }`}
                    >
                      {r.available}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Reservado</span>
                    <span className="font-medium text-gray-700">{r.reserved}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Fuera</span>
                    <span className="font-medium text-gray-700">{r.out}</span>
                  </div>
                  <div className="flex justify-between col-span-2">
                    <span className="text-gray-500">Mantenimiento</span>
                    <span className="font-medium text-gray-700">{r.maintenance}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  )
}
