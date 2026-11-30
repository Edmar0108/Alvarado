/**
 * Dibuja el logo AP directamente en el documento jsPDF.
 * Se usa dibujo vectorial para máxima calidad en cualquier tamaño.
 */
import jsPDF from 'jspdf'

export function drawLogo(doc: jsPDF, x: number, y: number, size: number) {
  const r = size * 0.16 // radio de esquinas

  // Fondo con degradado simulado (dos rectángulos)
  doc.setFillColor(30, 58, 95)  // #1e3a5f oscuro
  doc.roundedRect(x, y, size, size, r, r, 'F')
  // Overlay con transparencia simulada
  doc.setFillColor(37, 99, 235)  // #2563eb
  doc.roundedRect(x + size * 0.3, y, size * 0.7, size, 0, r, 'F')
  // Volver a dibujar esquinas izquierdas
  doc.setFillColor(30, 58, 95)
  doc.roundedRect(x, y, size * 0.5, size, r, 0, 'F')
  // Mezcla central
  doc.setFillColor(33, 78, 160)
  doc.rect(x + size * 0.3, y, size * 0.2, size, 'F')

  // Redondear todo el borde
  doc.setDrawColor(30, 58, 95)
  doc.setLineWidth(0.5)
  doc.roundedRect(x, y, size, size, r, r, 'S')

  // Letras
  doc.setTextColor(255, 255, 255)
  doc.setFont('times', 'bold')

  const fontSize = size * 0.55
  doc.setFontSize(fontSize)
  doc.text('A', x + size * 0.14, y + size * 0.68)

  doc.setTextColor(200, 221, 245)  // #c8ddf5
  doc.text('P', x + size * 0.52, y + size * 0.68)

  // Línea decorativa
  doc.setDrawColor(200, 221, 245)
  doc.setLineWidth(size * 0.015)
  doc.line(x + size * 0.2, y + size * 0.78, x + size * 0.8, y + size * 0.78)
}
