import { useState, useMemo } from 'react'
import { Search, Plus, Users, Phone, Mail, MapPin, StickyNote, Trash2, Pencil } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useClients } from '@/hooks/useClients'
import { formatShortDate } from '@/lib/constants'
import type { Client } from '@/types/database'
import Modal from '@/components/ui/Modal'
import EmptyState from '@/components/ui/EmptyState'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

// ── Tipos internos ──────────────────────────────────────────────

interface ClientFormData {
  name: string
  phone: string
  email: string
  address: string
  notes: string
}

const emptyForm: ClientFormData = {
  name: '',
  phone: '',
  email: '',
  address: '',
  notes: '',
}

// ── Componente principal ────────────────────────────────────────

export default function ClientsPage() {
  const { isAdmin } = useAuth()
  const { clients, loading, refetch } = useClients()

  // Búsqueda
  const [search, setSearch] = useState('')

  // Modal
  const [modalOpen, setModalOpen] = useState(false)
  const [editingClient, setEditingClient] = useState<Client | null>(null)
  const [form, setForm] = useState<ClientFormData>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  // Confirmación de eliminación
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null)
  const [deleting, setDeleting] = useState(false)

  // ── Filtrado ──────────────────────────────────────────────────

  const filtered = useMemo(() => {
    if (!search.trim()) return clients
    const q = search.toLowerCase()
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone && c.phone.toLowerCase().includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q)),
    )
  }, [clients, search])

  // ── Helpers del modal ─────────────────────────────────────────

  function openCreate() {
    setEditingClient(null)
    setForm(emptyForm)
    setFeedback(null)
    setModalOpen(true)
  }

  function openEdit(client: Client) {
    setEditingClient(client)
    setForm({
      name: client.name,
      phone: client.phone ?? '',
      email: client.email ?? '',
      address: client.address ?? '',
      notes: client.notes ?? '',
    })
    setFeedback(null)
    setModalOpen(true)
  }

  function closeModal() {
    setModalOpen(false)
    setEditingClient(null)
    setForm(emptyForm)
    setFeedback(null)
  }

  // ── Guardar (crear / editar) ──────────────────────────────────

  async function handleSave() {
    if (!form.name.trim()) {
      setFeedback({ type: 'error', message: 'El nombre es obligatorio.' })
      return
    }

    setSaving(true)
    setFeedback(null)

    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      address: form.address.trim() || null,
      notes: form.notes.trim() || null,
    }

    if (editingClient) {
      const { error } = await supabase
        .from('clients')
        .update(payload)
        .eq('id', editingClient.id)

      if (error) {
        setFeedback({ type: 'error', message: 'Error al actualizar el cliente.' })
        setSaving(false)
        return
      }
      setFeedback({ type: 'success', message: 'Cliente actualizado correctamente.' })
    } else {
      const { error } = await supabase.from('clients').insert(payload)

      if (error) {
        setFeedback({ type: 'error', message: 'Error al crear el cliente.' })
        setSaving(false)
        return
      }
      setFeedback({ type: 'success', message: 'Cliente creado correctamente.' })
    }

    setSaving(false)
    await refetch()
    // Cerramos tras un breve instante para que el usuario vea el feedback
    setTimeout(closeModal, 600)
  }

  // ── Eliminar ──────────────────────────────────────────────────

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleting(true)

    const { error } = await supabase.from('clients').delete().eq('id', deleteTarget.id)

    if (error) {
      setFeedback({ type: 'error', message: 'Error al eliminar el cliente. Puede que tenga cotizaciones asociadas.' })
      setDeleting(false)
      return
    }

    setDeleteTarget(null)
    setDeleting(false)
    await refetch()
  }

  // ── Render helpers ────────────────────────────────────────────

  function updateField(field: keyof ClientFormData, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  // ── Loading ───────────────────────────────────────────────────

  if (loading) return <LoadingSpinner />

  // ── Vista ─────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Clientes</h1>
          <p className="text-sm text-gray-500 mt-1">
            {clients.length} {clients.length === 1 ? 'cliente registrado' : 'clientes registrados'}
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-blue-700 transition-colors"
        >
          <Plus className="h-4 w-4" />
          Nuevo cliente
        </button>
      </div>

      {/* Barra de búsqueda */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
        <input
          type="text"
          placeholder="Buscar por nombre, teléfono o correo…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-lg border border-gray-300 bg-white py-2.5 pl-10 pr-4 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>

      {/* Lista de clientes */}
      {filtered.length === 0 ? (
        search.trim() ? (
          <EmptyState
            icon={<Search className="h-6 w-6" />}
            title="Sin resultados"
            description={`No se encontraron clientes para "${search}".`}
          />
        ) : (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="No hay clientes"
            description="Agrega tu primer cliente para comenzar."
            action={
              <button
                onClick={openCreate}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
              >
                <Plus className="h-4 w-4" />
                Nuevo cliente
              </button>
            }
          />
        )
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((client) => (
            <div
              key={client.id}
              role="button"
              tabIndex={0}
              onClick={() => openEdit(client)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') openEdit(client) }}
              className="group relative flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-5 shadow-sm hover:shadow-md hover:border-blue-200 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {/* Nombre y fecha */}
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-semibold text-gray-900 leading-snug line-clamp-1">
                  {client.name}
                </h3>
                <span className="shrink-0 text-xs text-gray-400">
                  {formatShortDate(client.created_at)}
                </span>
              </div>

              {/* Detalles */}
              <div className="space-y-1.5 text-sm text-gray-600">
                {client.phone && (
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                    <span className="truncate">{client.phone}</span>
                  </div>
                )}
                {client.email && (
                  <div className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                    <span className="truncate">{client.email}</span>
                  </div>
                )}
                {client.address && (
                  <div className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                    <span className="line-clamp-1">{client.address}</span>
                  </div>
                )}
              </div>

              {/* Indicador de notas + acciones */}
              <div className="flex items-center justify-between pt-1 border-t border-gray-100">
                {client.notes ? (
                  <div className="flex items-center gap-1.5 text-xs text-gray-400">
                    <StickyNote className="h-3.5 w-3.5" />
                    <span>Con notas</span>
                  </div>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-1">
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      openEdit(client)
                    }}
                    className="p-1.5 rounded-md text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                    title="Editar cliente"
                    aria-label={`Editar ${client.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  {isAdmin && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        setDeleteTarget(client)
                      }}
                      className="p-1.5 rounded-md text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                      title="Eliminar cliente"
                      aria-label={`Eliminar ${client.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Modal de formulario ─────────────────────────────────── */}
      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editingClient ? 'Editar cliente' : 'Nuevo cliente'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleSave()
          }}
          className="space-y-4"
        >
          {/* Nombre */}
          <div>
            <label htmlFor="client-name" className="block text-sm font-medium text-gray-700 mb-1">
              Nombre <span className="text-red-500">*</span>
            </label>
            <input
              id="client-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => updateField('name', e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              placeholder="Nombre completo del cliente"
            />
          </div>

          {/* Teléfono */}
          <div>
            <label htmlFor="client-phone" className="block text-sm font-medium text-gray-700 mb-1">
              Teléfono
            </label>
            <input
              id="client-phone"
              type="tel"
              value={form.phone}
              onChange={(e) => updateField('phone', e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              placeholder="Ej. 999 123 4567"
            />
          </div>

          {/* Correo */}
          <div>
            <label htmlFor="client-email" className="block text-sm font-medium text-gray-700 mb-1">
              Correo electrónico
            </label>
            <input
              id="client-email"
              type="email"
              value={form.email}
              onChange={(e) => updateField('email', e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              placeholder="correo@ejemplo.com"
            />
          </div>

          {/* Dirección */}
          <div>
            <label htmlFor="client-address" className="block text-sm font-medium text-gray-700 mb-1">
              Dirección
            </label>
            <input
              id="client-address"
              type="text"
              value={form.address}
              onChange={(e) => updateField('address', e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              placeholder="Calle, número, colonia, ciudad"
            />
          </div>

          {/* Notas */}
          <div>
            <label htmlFor="client-notes" className="block text-sm font-medium text-gray-700 mb-1">
              Notas
            </label>
            <textarea
              id="client-notes"
              rows={3}
              value={form.notes}
              onChange={(e) => updateField('notes', e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 resize-none"
              placeholder="Observaciones o datos adicionales…"
            />
          </div>

          {/* Feedback */}
          {feedback && (
            <div
              role="alert"
              className={`rounded-lg px-4 py-2.5 text-sm font-medium ${
                feedback.type === 'success'
                  ? 'bg-green-50 text-green-700'
                  : 'bg-red-50 text-red-700'
              }`}
            >
              {feedback.message}
            </div>
          )}

          {/* Botones */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={closeModal}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {saving ? 'Guardando…' : editingClient ? 'Guardar cambios' : 'Crear cliente'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Modal de confirmación de eliminación ─────────────────── */}
      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Eliminar cliente"
        maxWidth="max-w-sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            ¿Estás seguro de que deseas eliminar a{' '}
            <span className="font-semibold text-gray-900">{deleteTarget?.name}</span>?
            Esta acción no se puede deshacer.
          </p>

          {feedback && feedback.type === 'error' && (
            <div role="alert" className="rounded-lg bg-red-50 px-4 py-2.5 text-sm font-medium text-red-700">
              {feedback.message}
            </div>
          )}

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => { setDeleteTarget(null); setFeedback(null) }}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50 transition-colors"
            >
              {deleting ? 'Eliminando…' : 'Eliminar'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
