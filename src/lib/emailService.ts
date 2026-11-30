import { supabase } from '@/lib/supabase'
import { formatCurrency, formatDate, formatShortDate } from '@/lib/constants'
import type { QuotationWithClient, QuotationItemWithProduct, QuotationCharge } from '@/types/database'
import { getQuotationPDFBlob } from '@/lib/pdfGenerator'

interface SendQuotationOptions {
  quotation: QuotationWithClient
  items: QuotationItemWithProduct[]
  charges: QuotationCharge[]
  recipientEmail: string
  companyName?: string
}

/**
 * Convierte un Blob a base64 string
 */
function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      const result = reader.result as string
      // Quitar el prefijo "data:application/pdf;base64,"
      const base64 = result.split(',')[1]
      resolve(base64)
    }
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

/**
 * Genera el HTML del correo de cotización
 */
function buildEmailHTML(options: SendQuotationOptions): string {
  const { quotation, items, charges, companyName = 'Alvarado Proveedora' } = options

  const itemsRows = items.map(item => `
    <tr>
      <td style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; font-size: 14px; color: #111827;">
        ${item.products?.name || '—'}
      </td>
      <td style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; font-size: 14px; color: #111827; text-align: center;">
        ${item.quantity}
      </td>
      <td style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; font-size: 14px; color: #111827; text-align: right;">
        ${formatCurrency(item.unit_price)}
      </td>
      <td style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; font-size: 14px; color: #111827; text-align: right; font-weight: 600;">
        ${formatCurrency(item.line_total)}
      </td>
    </tr>
  `).join('')

  const chargesRows = charges.length > 0 ? charges.map(ch => `
    <tr>
      <td style="padding: 8px 12px; border-bottom: 1px solid #e5e7eb; font-size: 13px; color: #6b7280;" colspan="3">
        ${ch.description}
      </td>
      <td style="padding: 8px 12px; border-bottom: 1px solid #e5e7eb; font-size: 13px; color: #111827; text-align: right;">
        ${formatCurrency(ch.amount)}
      </td>
    </tr>
  `).join('') : ''

  return `
<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8"></head>
<body style="margin: 0; padding: 0; background-color: #f3f4f6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <div style="max-width: 600px; margin: 0 auto; padding: 20px;">

    <!-- Header -->
    <div style="background-color: #2563eb; border-radius: 12px 12px 0 0; padding: 28px 24px; text-align: center;">
      <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 700;">${companyName}</h1>
      <p style="color: #bfdbfe; margin: 8px 0 0; font-size: 14px;">Cotización ${quotation.folio}</p>
    </div>

    <!-- Body -->
    <div style="background-color: #ffffff; padding: 32px 24px; border-left: 1px solid #e5e7eb; border-right: 1px solid #e5e7eb;">

      <!-- Saludo -->
      <p style="font-size: 16px; color: #111827; margin: 0 0 8px;">
        Hola <strong>${quotation.clients?.name || 'estimado cliente'}</strong>,
      </p>
      <p style="font-size: 14px; color: #6b7280; margin: 0 0 24px; line-height: 1.5;">
        Le enviamos la cotización solicitada. Adjuntamos el PDF con el detalle completo.
      </p>

      <!-- Info boxes -->
      <div style="display: flex; gap: 12px; margin-bottom: 24px;">
        <div style="flex: 1; background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 14px;">
          <p style="font-size: 11px; color: #6b7280; margin: 0 0 4px; text-transform: uppercase; letter-spacing: 0.5px;">Folio</p>
          <p style="font-size: 16px; color: #111827; margin: 0; font-weight: 700;">${quotation.folio}</p>
        </div>
        <div style="flex: 1; background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 14px;">
          <p style="font-size: 11px; color: #6b7280; margin: 0 0 4px; text-transform: uppercase; letter-spacing: 0.5px;">Fecha del evento</p>
          <p style="font-size: 16px; color: #111827; margin: 0; font-weight: 700;">${quotation.event_date ? formatDate(quotation.event_date) : '—'}</p>
        </div>
      </div>

      ${quotation.event_address ? `
      <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 14px; margin-bottom: 24px;">
        <p style="font-size: 11px; color: #6b7280; margin: 0 0 4px; text-transform: uppercase; letter-spacing: 0.5px;">Dirección del evento</p>
        <p style="font-size: 14px; color: #111827; margin: 0;">${quotation.event_address}</p>
      </div>
      ` : ''}

      <!-- Tabla de productos -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px;">
        <thead>
          <tr style="background-color: #2563eb;">
            <th style="padding: 10px 12px; text-align: left; font-size: 12px; color: #ffffff; font-weight: 600;">Producto</th>
            <th style="padding: 10px 12px; text-align: center; font-size: 12px; color: #ffffff; font-weight: 600;">Cant.</th>
            <th style="padding: 10px 12px; text-align: right; font-size: 12px; color: #ffffff; font-weight: 600;">P. Unit.</th>
            <th style="padding: 10px 12px; text-align: right; font-size: 12px; color: #ffffff; font-weight: 600;">Total</th>
          </tr>
        </thead>
        <tbody>
          ${itemsRows}
          ${chargesRows ? `
          <tr>
            <td colspan="4" style="padding: 12px; font-size: 12px; color: #6b7280; font-weight: 600; text-transform: uppercase;">Cargos adicionales</td>
          </tr>
          ${chargesRows}
          ` : ''}
        </tbody>
      </table>

      <!-- Totales -->
      <div style="border-top: 2px solid #e5e7eb; padding-top: 16px; margin-top: 8px;">
        <table style="width: 100%; max-width: 260px; margin-left: auto;">
          <tr>
            <td style="padding: 4px 0; font-size: 14px; color: #6b7280;">Subtotal</td>
            <td style="padding: 4px 0; font-size: 14px; color: #111827; text-align: right;">${formatCurrency(quotation.subtotal)}</td>
          </tr>
          ${quotation.discount_amount > 0 ? `
          <tr>
            <td style="padding: 4px 0; font-size: 14px; color: #6b7280;">Descuento</td>
            <td style="padding: 4px 0; font-size: 14px; color: #dc2626; text-align: right;">-${formatCurrency(quotation.discount_amount)}</td>
          </tr>
          ` : ''}
          ${quotation.charges_total > 0 ? `
          <tr>
            <td style="padding: 4px 0; font-size: 14px; color: #6b7280;">Cargos</td>
            <td style="padding: 4px 0; font-size: 14px; color: #111827; text-align: right;">${formatCurrency(quotation.charges_total)}</td>
          </tr>
          ` : ''}
          <tr>
            <td colspan="2" style="padding: 8px 0 0;"><div style="border-top: 2px solid #2563eb;"></div></td>
          </tr>
          <tr>
            <td style="padding: 8px 0; font-size: 20px; color: #2563eb; font-weight: 700;">TOTAL</td>
            <td style="padding: 8px 0; font-size: 20px; color: #2563eb; font-weight: 700; text-align: right;">${formatCurrency(quotation.total)}</td>
          </tr>
        </table>
      </div>

      ${quotation.valid_until ? `
      <div style="background-color: #fef3c7; border: 1px solid #fcd34d; border-radius: 8px; padding: 12px 16px; margin-top: 24px;">
        <p style="font-size: 13px; color: #92400e; margin: 0;">
          ⏰ <strong>Vigencia:</strong> Esta cotización es válida hasta el ${formatDate(quotation.valid_until)}.
        </p>
      </div>
      ` : ''}

      ${quotation.notes ? `
      <div style="margin-top: 20px; padding: 12px 16px; background-color: #f9fafb; border-radius: 8px;">
        <p style="font-size: 12px; color: #6b7280; margin: 0 0 4px; text-transform: uppercase;">Notas</p>
        <p style="font-size: 14px; color: #374151; margin: 0; line-height: 1.5;">${quotation.notes}</p>
      </div>
      ` : ''}

      <p style="font-size: 14px; color: #6b7280; margin: 24px 0 0; line-height: 1.5;">
        El PDF con el detalle completo está adjunto a este correo.<br>
        Quedamos a sus órdenes para cualquier duda.
      </p>
    </div>

    <!-- Footer -->
    <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 0 0 12px 12px; padding: 20px 24px; text-align: center;">
      <p style="font-size: 13px; color: #6b7280; margin: 0;">
        <strong>${companyName}</strong>
      </p>
      <p style="font-size: 11px; color: #9ca3af; margin: 8px 0 0;">
        Este correo fue enviado automáticamente. Cotización ${quotation.folio} · ${formatShortDate(new Date().toISOString())}
      </p>
    </div>

  </div>
</body>
</html>`
}

/**
 * Envía la cotización por correo electrónico vía Resend (a través de pg_net)
 */
export async function sendQuotationEmail(options: SendQuotationOptions): Promise<{ success: boolean; error?: string }> {
  const { quotation, items, charges, recipientEmail, companyName } = options

  try {
    // 1. Generar PDF como base64
    const pdfBlob = getQuotationPDFBlob({ quotation, items, charges, companyName })
    const pdfBase64 = await blobToBase64(pdfBlob)

    // 2. Generar HTML del correo
    const html = buildEmailHTML(options)

    // 3. Llamar la función de base de datos
    const { data, error } = await supabase.rpc('send_quotation_email' as any, {
      p_to: recipientEmail,
      p_subject: `Cotización ${quotation.folio} — ${companyName || 'Alvarado Proveedora'}`,
      p_html: html,
      p_pdf_base64: pdfBase64,
      p_pdf_filename: `cotizacion-${quotation.folio}.pdf`,
    } as any)

    if (error) {
      console.error('Error enviando correo:', error)
      return { success: false, error: error.message }
    }

    return { success: true }
  } catch (err: any) {
    console.error('Error:', err)
    return { success: false, error: err.message || 'Error al enviar el correo' }
  }
}
