export const TIMEZONE = 'America/Mexico_City'

export const CURRENCY = {
  locale: 'es-MX',
  currency: 'MXN',
}

export const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat(CURRENCY.locale, {
    style: 'currency',
    currency: CURRENCY.currency,
  }).format(amount)
}

export const formatDate = (date: string | Date): string => {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date(date))
}

export const formatDateTime = (date: string | Date): string => {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(date))
}

export const formatShortDate = (date: string | Date): string => {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(date))
}

export const QUOTATION_STATUS_LABELS: Record<string, string> = {
  borrador: 'Borrador',
  enviada: 'Enviada',
  aceptada: 'Aceptada',
  confirmada: 'Confirmada',
  cancelada: 'Cancelada',
}

export const RESERVATION_STATUS_LABELS: Record<string, string> = {
  confirmada: 'Confirmada',
  entregada: 'Entregada',
  devolucion_parcial: 'Devolución parcial',
  devuelta: 'Devuelta',
  cerrada: 'Cerrada',
  cancelada: 'Cancelada',
}

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pendiente: 'Pendiente',
  parcial: 'Parcial',
  pagado: 'Pagado',
  reembolsado: 'Reembolsado',
}

export const PAYMENT_TYPE_LABELS: Record<string, string> = {
  anticipo: 'Anticipo',
  abono: 'Abono',
  liquidacion: 'Liquidación',
  reembolso: 'Reembolso',
  garantia_recibida: 'Garantía recibida',
  garantia_devuelta: 'Garantía devuelta',
  cargo_garantia: 'Cargo a garantía',
}

export const MOVEMENT_TYPE_LABELS: Record<string, string> = {
  alta: 'Alta',
  baja: 'Baja',
  ajuste: 'Ajuste',
  salida: 'Salida',
  devolucion: 'Devolución',
  dano: 'Daño',
  perdida: 'Pérdida',
  mantenimiento: 'Mantenimiento',
  fin_mantenimiento: 'Fin de mantenimiento',
}

export const RATE_UNIT_LABELS: Record<string, string> = {
  hora: 'Por hora',
  dia: 'Por día',
  evento: 'Por evento',
}
