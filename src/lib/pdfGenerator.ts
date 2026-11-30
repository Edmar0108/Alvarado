import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { QuotationWithClient, QuotationItemWithProduct, QuotationCharge } from '@/types/database'
import { formatCurrency, formatDate, formatDateTime, formatShortDate } from '@/lib/constants'
import { drawLogo } from '@/lib/logoBase64'

// Paleta formal
const NAVY: [number, number, number] = [30, 58, 95]
const BLUE: [number, number, number] = [37, 99, 235]
const DARK: [number, number, number] = [17, 24, 39]
const TEXT: [number, number, number] = [55, 65, 81]
const GRAY: [number, number, number] = [107, 114, 128]
const LIGHT: [number, number, number] = [249, 250, 251]
const WHITE: [number, number, number] = [255, 255, 255]
const BORDER: [number, number, number] = [229, 231, 235]
const ACCENT: [number, number, number] = [200, 221, 245]

export interface GeneratePDFOptions {
  quotation: QuotationWithClient
  items: QuotationItemWithProduct[]
  charges: QuotationCharge[]
  companyName?: string
  companyPhone?: string
  companyEmail?: string
  companyAddress?: string
}

export function generateQuotationPDF(options: GeneratePDFOptions): jsPDF {
  const {
    quotation,
    items,
    charges,
    companyName = 'Alvarado Proveedora',
    companyPhone = '',
    companyEmail = '',
    companyAddress = '',
  } = options

  const doc = new jsPDF()
  const pw = doc.internal.pageSize.getWidth()   // 210
  const ph = doc.internal.pageSize.getHeight()   // 297
  const m = 16  // margen
  const cw = pw - m * 2  // ancho de contenido

  // ───────────────────────────────────────────────
  // HEADER
  // ───────────────────────────────────────────────

  // Franja superior navy
  doc.setFillColor(...NAVY)
  doc.rect(0, 0, pw, 3, 'F')

  // Logo
  drawLogo(doc, m, 10, 22)

  // Nombre de empresa
  doc.setTextColor(...NAVY)
  doc.setFont('times', 'bold')
  doc.setFontSize(18)
  doc.text(companyName, m + 28, 20)

  // Datos de empresa
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  doc.setTextColor(...GRAY)
  const companyInfo: string[] = []
  if (companyPhone) companyInfo.push(companyPhone)
  if (companyEmail) companyInfo.push(companyEmail)
  if (companyAddress) companyInfo.push(companyAddress)
  if (companyInfo.length > 0) {
    doc.text(companyInfo.join('  ·  '), m + 28, 26)
  }

  // COTIZACIÓN badge a la derecha
  doc.setFillColor(...NAVY)
  doc.roundedRect(pw - m - 60, 10, 60, 22, 2, 2, 'F')
  doc.setTextColor(...WHITE)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.text('COTIZACIÓN', pw - m - 30, 18, { align: 'center' })
  doc.setFontSize(10)
  doc.text(quotation.folio, pw - m - 30, 26, { align: 'center' })

  // Línea separadora
  const headerEnd = 38
  doc.setDrawColor(...BORDER)
  doc.setLineWidth(0.4)
  doc.line(m, headerEnd, pw - m, headerEnd)

  // ───────────────────────────────────────────────
  // METADATOS — Fecha y vigencia
  // ───────────────────────────────────────────────
  let y = headerEnd + 6

  doc.setFontSize(7.5)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...GRAY)
  doc.text(`Fecha de emisión: ${formatShortDate(quotation.created_at)}`, m, y)
  if (quotation.valid_until) {
    doc.text(`Vigente hasta: ${formatShortDate(quotation.valid_until)}`, pw - m, y, { align: 'right' })
  }

  // ───────────────────────────────────────────────
  // CLIENTE Y EVENTO — dos columnas
  // ───────────────────────────────────────────────
  y += 8
  const colW = (cw - 8) / 2
  const boxTop = y
  const labelH = 7  // altura de la barra azul
  const pad = 5     // padding interno
  const fieldGap = 5.5
  const valueX = 28 // offset de valores en evento

  // --- Calcular altura del CLIENTE ---
  let clientH = labelH + 8 // barra + nombre
  if (quotation.clients?.phone) clientH += 5
  if (quotation.clients?.email) clientH += 5
  if (quotation.clients?.address) {
    doc.setFontSize(8)
    const addrLinesC = doc.splitTextToSize(quotation.clients.address, colW - 10)
    clientH += addrLinesC.length * 4
  }
  clientH += 6 // padding inferior

  // --- Calcular altura del EVENTO ---
  let eventH = labelH + 6
  if (quotation.event_date) eventH += fieldGap
  if (quotation.event_address) {
    doc.setFontSize(7.5)
    const addrLinesE = doc.splitTextToSize(quotation.event_address, colW - valueX - 10)
    eventH += addrLinesE.length * 4 + 2
  }
  if (quotation.event_start && quotation.event_end) eventH += fieldGap
  if (quotation.pickup_time) eventH += fieldGap
  eventH += 4 // padding inferior

  // Usar la mayor de las dos alturas
  const boxH = Math.max(clientH, eventH)

  // --- Dibujar box CLIENTE ---
  doc.setFillColor(...LIGHT)
  doc.setDrawColor(...BORDER)
  doc.setLineWidth(0.3)
  doc.roundedRect(m, boxTop, colW, boxH, 2, 2, 'FD')

  doc.setFillColor(...BLUE)
  doc.roundedRect(m, boxTop, colW, labelH, 2, 2, 'F')
  doc.rect(m, boxTop + 4, colW, 3, 'F')

  doc.setTextColor(...WHITE)
  doc.setFontSize(7)
  doc.setFont('helvetica', 'bold')
  doc.text('CLIENTE', m + pad, boxTop + 5)

  doc.setTextColor(...DARK)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.text(quotation.clients?.name || '—', m + pad, boxTop + labelH + 7, { maxWidth: colW - pad * 2 })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(...TEXT)
  let cy = boxTop + labelH + 13
  if (quotation.clients?.phone) {
    doc.text(`Tel: ${quotation.clients.phone}`, m + pad, cy)
    cy += 5
  }
  if (quotation.clients?.email) {
    doc.text(quotation.clients.email, m + pad, cy)
    cy += 5
  }
  if (quotation.clients?.address) {
    const addr = doc.splitTextToSize(quotation.clients.address, colW - pad * 2)
    doc.text(addr, m + pad, cy)
  }

  // --- Dibujar box EVENTO ---
  const evX = m + colW + 8
  doc.setFillColor(...LIGHT)
  doc.setDrawColor(...BORDER)
  doc.roundedRect(evX, boxTop, colW, boxH, 2, 2, 'FD')

  doc.setFillColor(...BLUE)
  doc.roundedRect(evX, boxTop, colW, labelH, 2, 2, 'F')
  doc.rect(evX, boxTop + 4, colW, 3, 'F')

  doc.setTextColor(...WHITE)
  doc.setFontSize(7)
  doc.setFont('helvetica', 'bold')
  doc.text('DATOS DEL EVENTO', evX + pad, boxTop + 5)

  let ey = boxTop + labelH + 7

  const eventField = (label: string, value: string) => {
    doc.setTextColor(...GRAY)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.text(label, evX + pad, ey)
    doc.setTextColor(...DARK)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    const valLines = doc.splitTextToSize(value, colW - valueX - pad - 2)
    doc.text(valLines, evX + valueX, ey)
    ey += valLines.length > 1 ? valLines.length * 4 + 2 : fieldGap
  }

  if (quotation.event_date) eventField('Fecha:', formatDate(quotation.event_date))
  if (quotation.event_address) eventField('Dirección:', quotation.event_address)
  if (quotation.event_start && quotation.event_end) {
    eventField('Horario:', `${formatDateTime(quotation.event_start)} — ${formatDateTime(quotation.event_end)}`)
  }
  if (quotation.pickup_time) eventField('Recogida:', formatDateTime(quotation.pickup_time))

  // ───────────────────────────────────────────────
  // TABLA DE PRODUCTOS
  // ───────────────────────────────────────────────
  y = boxTop + boxH + 8

  autoTable(doc, {
    startY: y,
    head: [['#', 'Descripción', 'Cant.', 'P. Unitario', 'Desc.', 'Importe']],
    body: items.map((item, i) => [
      (i + 1).toString(),
      item.products?.name || '—',
      item.quantity.toString(),
      formatCurrency(item.unit_price),
      item.discount_percent > 0 ? `${item.discount_percent}%` : '—',
      formatCurrency(item.line_total),
    ]),
    theme: 'plain',
    styles: {
      fontSize: 8,
      cellPadding: { top: 3.5, bottom: 3.5, left: 4, right: 4 },
      lineColor: BORDER,
      lineWidth: 0.3,
      textColor: TEXT,
    },
    headStyles: {
      fillColor: NAVY,
      textColor: WHITE,
      fontStyle: 'bold',
      fontSize: 7.5,
      cellPadding: { top: 4, bottom: 4, left: 4, right: 4 },
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10, textColor: GRAY },
      1: { cellWidth: 'auto', textColor: DARK, fontStyle: 'normal' },
      2: { halign: 'center', cellWidth: 16 },
      3: { halign: 'right', cellWidth: 28 },
      4: { halign: 'center', cellWidth: 16 },
      5: { halign: 'right', cellWidth: 28, textColor: DARK, fontStyle: 'bold' },
    },
    alternateRowStyles: {
      fillColor: [252, 252, 253],
    },
    margin: { left: m, right: m },
    didDrawPage: () => {
      // Re-dibujar header en páginas extras si la tabla se desborda
    },
  })

  y = (doc as any).lastAutoTable?.finalY ?? y + 40

  // ───────────────────────────────────────────────
  // CARGOS ADICIONALES
  // ───────────────────────────────────────────────
  if (charges.length > 0) {
    y += 4
    autoTable(doc, {
      startY: y,
      head: [['Concepto adicional', 'Importe']],
      body: charges.map(ch => [ch.description, formatCurrency(ch.amount)]),
      theme: 'plain',
      styles: {
        fontSize: 8,
        cellPadding: { top: 3, bottom: 3, left: 4, right: 4 },
        lineColor: BORDER,
        lineWidth: 0.3,
        textColor: TEXT,
      },
      headStyles: {
        fillColor: [75, 85, 99],
        textColor: WHITE,
        fontStyle: 'bold',
        fontSize: 7.5,
      },
      columnStyles: {
        0: { cellWidth: 'auto' },
        1: { halign: 'right', cellWidth: 30, textColor: DARK, fontStyle: 'bold' },
      },
      margin: { left: m, right: m },
    })
    y = (doc as any).lastAutoTable?.finalY ?? y + 20
  }

  // ───────────────────────────────────────────────
  // RESUMEN DE TOTALES — alineado a la derecha
  // ───────────────────────────────────────────────
  y += 6
  const totW = 85
  const totX = pw - m - totW

  // Líneas de subtotal
  const drawTotalLine = (label: string, value: string, opts?: { bold?: boolean; color?: [number, number, number]; large?: boolean }) => {
    const { bold, color, large } = opts || {}
    doc.setFontSize(large ? 11 : 8.5)
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setTextColor(...(color || GRAY))
    doc.text(label, totX + 4, y)
    doc.setTextColor(...(color || DARK))
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.text(value, totX + totW - 4, y, { align: 'right' })
    y += large ? 7 : 5.5
  }

  drawTotalLine('Subtotal', formatCurrency(quotation.subtotal))
  if (quotation.discount_amount > 0) {
    doc.setTextColor(220, 38, 38)
    drawTotalLine('Descuento', `-${formatCurrency(quotation.discount_amount)}`, { color: [220, 38, 38] as [number, number, number] })
  }
  if (quotation.charges_total > 0) {
    drawTotalLine('Cargos adicionales', formatCurrency(quotation.charges_total))
  }

  // Línea separadora
  doc.setDrawColor(...NAVY)
  doc.setLineWidth(0.8)
  doc.line(totX + 2, y - 1, totX + totW - 2, y - 1)
  y += 4

  // Total
  doc.setFillColor(...NAVY)
  doc.roundedRect(totX, y - 5, totW, 14, 2, 2, 'F')
  doc.setTextColor(...WHITE)
  doc.setFontSize(9)
  doc.setFont('helvetica', 'bold')
  doc.text('TOTAL', totX + 6, y + 3)
  doc.setFontSize(13)
  doc.text(formatCurrency(quotation.total), totX + totW - 6, y + 3, { align: 'right' })

  y += 16

  // ───────────────────────────────────────────────
  // NOTAS
  // ───────────────────────────────────────────────
  if (y > 250) { doc.addPage(); y = 20 }

  if (quotation.notes) {
    doc.setFillColor(...LIGHT)
    doc.setDrawColor(...BORDER)
    const noteLines = doc.splitTextToSize(quotation.notes, cw - 16)
    const noteH = Math.max(16, noteLines.length * 4 + 12)
    doc.roundedRect(m, y, cw, noteH, 2, 2, 'FD')

    doc.setTextColor(...NAVY)
    doc.setFontSize(7)
    doc.setFont('helvetica', 'bold')
    doc.text('NOTAS', m + 6, y + 6)

    doc.setTextColor(...TEXT)
    doc.setFontSize(8)
    doc.setFont('helvetica', 'normal')
    doc.text(noteLines, m + 6, y + 12)

    y += noteH + 4
  }

  // ───────────────────────────────────────────────
  // CONDICIONES
  // ───────────────────────────────────────────────
  if (y > 250) { doc.addPage(); y = 20 }

  y += 2
  doc.setDrawColor(...BORDER)
  doc.setLineWidth(0.3)
  doc.line(m, y, pw - m, y)
  y += 6

  doc.setTextColor(...NAVY)
  doc.setFontSize(7)
  doc.setFont('helvetica', 'bold')
  doc.text('TÉRMINOS Y CONDICIONES', m, y)
  y += 4

  doc.setTextColor(...GRAY)
  doc.setFontSize(6.5)
  doc.setFont('helvetica', 'normal')
  const terms = [
    '1. Se requiere un anticipo mínimo del 30% del total para confirmar la reservación del equipo.',
    '2. El saldo restante deberá liquidarse al momento de la entrega del equipo o según lo acordado.',
    '3. El cliente es responsable del equipo desde la entrega hasta la devolución. Cualquier daño o pérdida será cobrado al costo de reposición.',
    '4. La cancelación con menos de 48 horas de anticipación no genera reembolso del anticipo.',
    '5. Los precios incluyen el equipo descrito. Flete, montaje y desmontaje se cotizan por separado salvo que se indique.',
  ]
  terms.forEach(t => {
    const lines = doc.splitTextToSize(t, cw)
    doc.text(lines, m, y)
    y += lines.length * 3.2 + 1
  })

  // ───────────────────────────────────────────────
  // FOOTER — en todas las páginas
  // ───────────────────────────────────────────────
  const totalPages = doc.getNumberOfPages()
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p)

    // Franja inferior
    doc.setFillColor(...NAVY)
    doc.rect(0, ph - 14, pw, 14, 'F')

    doc.setTextColor(...ACCENT)
    doc.setFontSize(7)
    doc.setFont('helvetica', 'normal')
    doc.text(companyName, m, ph - 5)
    doc.text(`${quotation.folio}  ·  ${formatShortDate(new Date().toISOString())}`, pw / 2, ph - 5, { align: 'center' })
    doc.text(`Página ${p} de ${totalPages}`, pw - m, ph - 5, { align: 'right' })
  }

  return doc
}

// ─── Exportaciones ───────────────────────────────

export function downloadQuotationPDF(options: GeneratePDFOptions): void {
  const doc = generateQuotationPDF(options)
  doc.save(`cotizacion-${options.quotation.folio}.pdf`)
}

export function getQuotationPDFBlob(options: GeneratePDFOptions): Blob {
  const doc = generateQuotationPDF(options)
  return doc.output('blob')
}

function buildMessageBody(options: GeneratePDFOptions): string {
  const { quotation, companyName = 'Alvarado Proveedora' } = options
  return [
    `Hola ${quotation.clients?.name || ''},`,
    '',
    `Le comparto la cotización *${quotation.folio}* por un total de *${formatCurrency(quotation.total)}*.`,
    quotation.valid_until ? `Vigencia: hasta el ${formatDate(quotation.valid_until)}.` : '',
    quotation.event_date ? `Fecha del evento: ${formatDate(quotation.event_date)}.` : '',
    '',
    'Quedo a sus órdenes para cualquier duda.',
    '',
    companyName,
  ].filter(Boolean).join('\n')
}

export function sendByWhatsApp(options: GeneratePDFOptions, phone?: string): void {
  const { quotation } = options
  const body = buildMessageBody(options)

  // Descargar PDF
  downloadQuotationPDF(options)

  // Limpiar número
  let cleanPhone = (phone || quotation.clients?.phone || '').replace(/\D/g, '')
  if (cleanPhone.length === 10) cleanPhone = '52' + cleanPhone

  window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(body)}`, '_blank')
}
