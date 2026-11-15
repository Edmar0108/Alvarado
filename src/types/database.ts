// Tipos de la base de datos para Supabase
export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile
        Insert: Omit<Profile, 'created_at' | 'updated_at'>
        Update: Partial<Omit<Profile, 'id'>>
      }
      categories: {
        Row: Category
        Insert: Omit<Category, 'id' | 'created_at'>
        Update: Partial<Omit<Category, 'id'>>
      }
      products: {
        Row: Product
        Insert: Omit<Product, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<Product, 'id'>>
      }
      product_units: {
        Row: ProductUnit
        Insert: Omit<ProductUnit, 'id' | 'created_at'>
        Update: Partial<Omit<ProductUnit, 'id'>>
      }
      inventory_movements: {
        Row: InventoryMovement
        Insert: Omit<InventoryMovement, 'id' | 'created_at'>
        Update: never
      }
      clients: {
        Row: Client
        Insert: Omit<Client, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<Client, 'id'>>
      }
      quotations: {
        Row: Quotation
        Insert: Omit<Quotation, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<Quotation, 'id'>>
      }
      quotation_items: {
        Row: QuotationItem
        Insert: Omit<QuotationItem, 'id' | 'created_at'>
        Update: Partial<Omit<QuotationItem, 'id'>>
      }
      quotation_charges: {
        Row: QuotationCharge
        Insert: Omit<QuotationCharge, 'id' | 'created_at'>
        Update: Partial<Omit<QuotationCharge, 'id'>>
      }
      reservations: {
        Row: Reservation
        Insert: Omit<Reservation, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<Reservation, 'id'>>
      }
      reservation_items: {
        Row: ReservationItem
        Insert: Omit<ReservationItem, 'id'>
        Update: Partial<Omit<ReservationItem, 'id'>>
      }
      deliveries: {
        Row: Delivery
        Insert: Omit<Delivery, 'id' | 'created_at'>
        Update: Partial<Omit<Delivery, 'id'>>
      }
      delivery_items: {
        Row: DeliveryItem
        Insert: Omit<DeliveryItem, 'id'>
        Update: Partial<Omit<DeliveryItem, 'id'>>
      }
      returns: {
        Row: Return
        Insert: Omit<Return, 'id' | 'created_at'>
        Update: Partial<Omit<Return, 'id'>>
      }
      return_items: {
        Row: ReturnItem
        Insert: Omit<ReturnItem, 'id'>
        Update: Partial<Omit<ReturnItem, 'id'>>
      }
      payments: {
        Row: Payment
        Insert: Omit<Payment, 'id' | 'created_at'>
        Update: Partial<Omit<Payment, 'id'>>
      }
      expense_categories: {
        Row: ExpenseCategory
        Insert: Omit<ExpenseCategory, 'id' | 'created_at'>
        Update: Partial<Omit<ExpenseCategory, 'id'>>
      }
      expenses: {
        Row: Expense
        Insert: Omit<Expense, 'id' | 'created_at'>
        Update: Partial<Omit<Expense, 'id'>>
      }
      audit_log: {
        Row: AuditLog
        Insert: Omit<AuditLog, 'id' | 'created_at'>
        Update: never
      }
    }
    Functions: {
      check_availability: {
        Args: {
          p_product_id: string
          p_start: string
          p_end: string
          p_exclude_reservation_id?: string
        }
        Returns: number
      }
      confirm_reservation: {
        Args: { p_quotation_id: string }
        Returns: string
      }
      cancel_reservation: {
        Args: { p_reservation_id: string }
        Returns: void
      }
      generate_folio: {
        Args: Record<string, never>
        Returns: string
      }
      get_event_financials: {
        Args: { p_reservation_id: string }
        Returns: EventFinancials[]
      }
    }
  }
}

// --- Tipos de fila ---

export interface Profile {
  id: string
  email: string
  full_name: string
  role: 'admin' | 'operador'
  created_at: string
  updated_at: string
}

export interface Category {
  id: string
  name: string
  description: string | null
  created_at: string
}

export interface Product {
  id: string
  code: string
  name: string
  category_id: string | null
  photo_url: string | null
  track_units: boolean
  total_quantity: number
  base_rate: number
  rate_unit: 'hora' | 'dia' | 'evento'
  prep_time_minutes: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface ProductUnit {
  id: string
  product_id: string
  serial_number: string
  status: 'disponible' | 'reservado' | 'fuera' | 'mantenimiento' | 'baja'
  notes: string | null
  created_at: string
}

export type MovementType = 'alta' | 'baja' | 'ajuste' | 'salida' | 'devolucion' | 'dano' | 'perdida' | 'mantenimiento' | 'fin_mantenimiento'

export interface InventoryMovement {
  id: string
  product_id: string
  product_unit_id: string | null
  movement_type: MovementType
  quantity: number
  previous_quantity: number | null
  new_quantity: number | null
  reason: string | null
  reference_id: string | null
  performed_by: string | null
  created_at: string
}

export interface Client {
  id: string
  name: string
  phone: string | null
  email: string | null
  address: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

export type QuotationStatus = 'borrador' | 'enviada' | 'aceptada' | 'confirmada' | 'cancelada'

export interface Quotation {
  id: string
  folio: string
  client_id: string
  status: QuotationStatus
  event_address: string | null
  event_date: string | null
  departure_time: string | null
  setup_time: string | null
  event_start: string | null
  event_end: string | null
  pickup_time: string | null
  logistics_start: string | null
  logistics_end: string | null
  subtotal: number
  discount_amount: number
  charges_total: number
  total: number
  notes: string | null
  valid_until: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface QuotationItem {
  id: string
  quotation_id: string
  product_id: string
  quantity: number
  unit_price: number
  discount_percent: number
  line_total: number
  created_at: string
}

export interface QuotationCharge {
  id: string
  quotation_id: string
  description: string
  amount: number
  created_at: string
}

export type ReservationStatus = 'confirmada' | 'entregada' | 'devolucion_parcial' | 'devuelta' | 'cerrada' | 'cancelada'

export type PaymentStatusType = 'pendiente' | 'parcial' | 'pagado' | 'reembolsado'

export interface Reservation {
  id: string
  quotation_id: string
  status: ReservationStatus
  payment_status: PaymentStatusType
  logistics_start: string
  logistics_end: string
  confirmed_by: string | null
  created_at: string
  updated_at: string
}

export interface ReservationItem {
  id: string
  reservation_id: string
  product_id: string
  quantity: number
  delivered_quantity: number
  returned_quantity: number
  damaged_quantity: number
  lost_quantity: number
}

export interface Delivery {
  id: string
  reservation_id: string
  delivered_at: string
  delivered_by: string | null
  notes: string | null
  created_at: string
}

export interface DeliveryItem {
  id: string
  delivery_id: string
  product_id: string
  quantity: number
  product_unit_ids: string[] | null
}

export interface Return {
  id: string
  reservation_id: string
  returned_at: string
  received_by: string | null
  notes: string | null
  created_at: string
}

export interface ReturnItem {
  id: string
  return_id: string
  product_id: string
  quantity_ok: number
  quantity_damaged: number
  quantity_lost: number
  product_unit_ids_ok: string[] | null
  product_unit_ids_damaged: string[] | null
}

export type PaymentType = 'anticipo' | 'abono' | 'liquidacion' | 'reembolso' | 'garantia_recibida' | 'garantia_devuelta' | 'cargo_garantia'

export interface Payment {
  id: string
  reservation_id: string | null
  payment_type: PaymentType
  amount: number
  payment_method: 'efectivo' | 'transferencia' | 'tarjeta' | 'otro' | null
  reference: string | null
  notes: string | null
  performed_by: string | null
  created_at: string
}

export interface ExpenseCategory {
  id: string
  name: string
  is_direct: boolean
  created_at: string
}

export interface Expense {
  id: string
  reservation_id: string | null
  category_id: string | null
  description: string
  amount: number
  expense_date: string
  performed_by: string | null
  created_at: string
}

export interface AuditLog {
  id: string
  user_id: string | null
  action: string
  table_name: string | null
  record_id: string | null
  old_data: Record<string, unknown> | null
  new_data: Record<string, unknown> | null
  created_at: string
}

// --- Tipos compuestos para la UI ---

export interface EventFinancials {
  total_event: number
  additional_charges: number
  total_payments: number
  guarantee_received: number
  guarantee_returned: number
  guarantee_balance: number
  pending_balance: number
  direct_expenses: number
  operative_profit: number
  net_cash_flow: number
}

export interface ProductWithCategory extends Product {
  categories: Category | null
}

export interface QuotationWithClient extends Quotation {
  clients: Client
}

export interface QuotationItemWithProduct extends QuotationItem {
  products: Product
}

export interface ReservationWithDetails extends Reservation {
  quotations: QuotationWithClient
}

export interface ReservationItemWithProduct extends ReservationItem {
  products: Product
}

export interface PaymentWithUser extends Payment {
  profiles: Profile | null
}

export interface ExpenseWithCategory extends Expense {
  expense_categories: ExpenseCategory | null
  profiles: Profile | null
}

export interface DeliveryWithItems extends Delivery {
  delivery_items: DeliveryItem[]
  profiles: Profile | null
}

export interface ReturnWithItems extends Return {
  return_items: ReturnItem[]
  profiles: Profile | null
}

// Tipo para disponibilidad de producto
export interface ProductAvailability {
  product_id: string
  product_name: string
  total: number
  available: number
  reserved: number
  out: number
  maintenance: number
}
