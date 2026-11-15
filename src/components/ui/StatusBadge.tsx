interface Props {
  status: string
  labels: Record<string, string>
}

const colorMap: Record<string, string> = {
  borrador: 'bg-gray-100 text-gray-700',
  enviada: 'bg-blue-100 text-blue-700',
  aceptada: 'bg-yellow-100 text-yellow-700',
  confirmada: 'bg-green-100 text-green-700',
  cancelada: 'bg-red-100 text-red-700',
  entregada: 'bg-purple-100 text-purple-700',
  devolucion_parcial: 'bg-orange-100 text-orange-700',
  devuelta: 'bg-teal-100 text-teal-700',
  cerrada: 'bg-gray-100 text-gray-700',
  pendiente: 'bg-yellow-100 text-yellow-700',
  parcial: 'bg-orange-100 text-orange-700',
  pagado: 'bg-green-100 text-green-700',
  reembolsado: 'bg-red-100 text-red-700',
}

export default function StatusBadge({ status, labels }: Props) {
  const label = labels[status] || status
  const colors = colorMap[status] || 'bg-gray-100 text-gray-700'

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${colors}`}>
      {label}
    </span>
  )
}
