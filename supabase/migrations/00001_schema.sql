-- =============================================================================
-- 00001_schema.sql
-- Esquema principal del sistema de renta de equipo
-- PostgreSQL / Supabase · Zona horaria: America/Mexico_City
-- =============================================================================

-- Establecer zona horaria por defecto para la sesión
SET timezone = 'America/Mexico_City';

-- =============================================================================
-- 1. PERFILES DE USUARIO
-- Vinculado a auth.users de Supabase
-- =============================================================================
CREATE TABLE profiles (
    id          uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email       text        NOT NULL,
    full_name   text        NOT NULL,
    role        text        NOT NULL DEFAULT 'operador'
                            CHECK (role IN ('admin', 'operador')),
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE  profiles          IS 'Perfil del usuario vinculado a auth.users';
COMMENT ON COLUMN profiles.role     IS 'Rol: admin u operador';

-- =============================================================================
-- 2. CATEGORÍAS DE PRODUCTO
-- =============================================================================
CREATE TABLE categories (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    name        text        NOT NULL UNIQUE,
    description text,
    created_at  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE categories IS 'Categorías del catálogo de productos';

-- =============================================================================
-- 3. PRODUCTOS (catálogo)
-- =============================================================================
CREATE TABLE products (
    id                  uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    code                text            NOT NULL UNIQUE,
    name                text            NOT NULL,
    category_id         uuid            REFERENCES categories(id),
    photo_url           text,
    track_units         boolean         NOT NULL DEFAULT false,
    total_quantity      integer         NOT NULL DEFAULT 0
                                        CHECK (total_quantity >= 0),
    base_rate           numeric(12,2)   NOT NULL DEFAULT 0,
    rate_unit           text            NOT NULL DEFAULT 'evento'
                                        CHECK (rate_unit IN ('hora', 'dia', 'evento')),
    prep_time_minutes   integer         NOT NULL DEFAULT 0,
    is_active           boolean         NOT NULL DEFAULT true,
    created_at          timestamptz     NOT NULL DEFAULT now(),
    updated_at          timestamptz     NOT NULL DEFAULT now()
);

COMMENT ON TABLE  products                  IS 'Catálogo de productos disponibles para renta';
COMMENT ON COLUMN products.track_units      IS 'true = artículo serializado (consola, bocina, etc.)';
COMMENT ON COLUMN products.prep_time_minutes IS 'Minutos de preparación entre rentas consecutivas';

CREATE INDEX idx_products_category  ON products(category_id);
CREATE INDEX idx_products_code      ON products(code);

-- =============================================================================
-- 4. UNIDADES DE PRODUCTO (artículos serializados)
-- =============================================================================
CREATE TABLE product_units (
    id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id      uuid        NOT NULL REFERENCES products(id),
    serial_number   text        NOT NULL,
    status          text        NOT NULL DEFAULT 'disponible'
                                CHECK (status IN ('disponible', 'reservado', 'fuera', 'mantenimiento', 'baja')),
    notes           text,
    created_at      timestamptz NOT NULL DEFAULT now(),

    UNIQUE (product_id, serial_number)
);

COMMENT ON TABLE  product_units         IS 'Unidades individuales con número de serie';
COMMENT ON COLUMN product_units.status  IS 'Estado: disponible, reservado, fuera, mantenimiento, baja';

CREATE INDEX idx_product_units_product  ON product_units(product_id);
CREATE INDEX idx_product_units_status   ON product_units(status);

-- =============================================================================
-- 5. MOVIMIENTOS DE INVENTARIO
-- =============================================================================
CREATE TABLE inventory_movements (
    id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id          uuid        NOT NULL REFERENCES products(id),
    product_unit_id     uuid        REFERENCES product_units(id),
    movement_type       text        NOT NULL
                                    CHECK (movement_type IN (
                                        'alta', 'baja', 'ajuste',
                                        'salida', 'devolucion',
                                        'dano', 'perdida',
                                        'mantenimiento', 'fin_mantenimiento'
                                    )),
    quantity            integer     NOT NULL,
    previous_quantity   integer,
    new_quantity        integer,
    reason              text,
    reference_id        uuid,       -- referencia a evento/reserva
    performed_by        uuid        REFERENCES profiles(id),
    created_at          timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE  inventory_movements               IS 'Historial de movimientos de inventario';
COMMENT ON COLUMN inventory_movements.reference_id   IS 'UUID del evento o reserva relacionada';

CREATE INDEX idx_inv_mov_product    ON inventory_movements(product_id);
CREATE INDEX idx_inv_mov_created    ON inventory_movements(created_at);
CREATE INDEX idx_inv_mov_prod_date  ON inventory_movements(product_id, created_at);

-- =============================================================================
-- 6. CLIENTES
-- =============================================================================
CREATE TABLE clients (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    name        text        NOT NULL,
    phone       text,
    email       text,
    address     text,
    notes       text,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE clients IS 'Clientes del negocio de renta';

CREATE INDEX idx_clients_name ON clients(name);

-- =============================================================================
-- 7. COTIZACIONES
-- =============================================================================
CREATE TABLE quotations (
    id                  uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    folio               text            NOT NULL UNIQUE,
    client_id           uuid            NOT NULL REFERENCES clients(id),
    status              text            NOT NULL DEFAULT 'borrador'
                                        CHECK (status IN (
                                            'borrador', 'enviada', 'aceptada',
                                            'confirmada', 'cancelada'
                                        )),
    event_address       text,
    event_date          date,
    departure_time      timestamptz,    -- hora de salida de bodega
    setup_time          timestamptz,    -- hora de montaje
    event_start         timestamptz,
    event_end           timestamptz,
    pickup_time         timestamptz,    -- hora de recogida
    logistics_start     timestamptz,    -- calculado: departure_time
    logistics_end       timestamptz,    -- calculado: pickup_time + buffer de retorno
    subtotal            numeric(12,2)   NOT NULL DEFAULT 0,
    discount_amount     numeric(12,2)   NOT NULL DEFAULT 0,
    charges_total       numeric(12,2)   NOT NULL DEFAULT 0,
    total               numeric(12,2)   NOT NULL DEFAULT 0,
    notes               text,
    valid_until         date,
    created_by          uuid            REFERENCES profiles(id),
    created_at          timestamptz     NOT NULL DEFAULT now(),
    updated_at          timestamptz     NOT NULL DEFAULT now()
);

COMMENT ON TABLE  quotations                    IS 'Cotizaciones de renta de equipo';
COMMENT ON COLUMN quotations.departure_time     IS 'Hora de salida de bodega';
COMMENT ON COLUMN quotations.setup_time         IS 'Hora de montaje en el lugar';
COMMENT ON COLUMN quotations.pickup_time        IS 'Hora de recogida del equipo';
COMMENT ON COLUMN quotations.logistics_start    IS 'Inicio del intervalo logístico (departure_time)';
COMMENT ON COLUMN quotations.logistics_end      IS 'Fin del intervalo logístico (pickup_time + buffer)';

CREATE INDEX idx_quotations_client      ON quotations(client_id);
CREATE INDEX idx_quotations_status      ON quotations(status);
CREATE INDEX idx_quotations_event_date  ON quotations(event_date);

-- =============================================================================
-- 8. PARTIDAS DE COTIZACIÓN
-- =============================================================================
CREATE TABLE quotation_items (
    id                  uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    quotation_id        uuid            NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
    product_id          uuid            NOT NULL REFERENCES products(id),
    quantity            integer         NOT NULL CHECK (quantity > 0),
    unit_price          numeric(12,2)   NOT NULL,
    discount_percent    numeric(5,2)    NOT NULL DEFAULT 0,
    line_total          numeric(12,2)   NOT NULL,
    created_at          timestamptz     NOT NULL DEFAULT now()
);

COMMENT ON TABLE quotation_items IS 'Líneas de detalle de cada cotización';

CREATE INDEX idx_quot_items_quotation ON quotation_items(quotation_id);
CREATE INDEX idx_quot_items_product   ON quotation_items(product_id);

-- =============================================================================
-- 9. CARGOS ADICIONALES DE COTIZACIÓN (flete, montaje, etc.)
-- =============================================================================
CREATE TABLE quotation_charges (
    id              uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    quotation_id    uuid            NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
    description     text            NOT NULL,
    amount          numeric(12,2)   NOT NULL,
    created_at      timestamptz     NOT NULL DEFAULT now()
);

COMMENT ON TABLE quotation_charges IS 'Cargos adicionales: flete, montaje, personal, etc.';

CREATE INDEX idx_quot_charges_quotation ON quotation_charges(quotation_id);

-- =============================================================================
-- 10. RESERVAS
-- =============================================================================
CREATE TABLE reservations (
    id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    quotation_id        uuid        NOT NULL UNIQUE REFERENCES quotations(id),
    status              text        NOT NULL DEFAULT 'confirmada'
                                    CHECK (status IN (
                                        'confirmada', 'entregada', 'devolucion_parcial',
                                        'devuelta', 'cerrada', 'cancelada'
                                    )),
    payment_status      text        NOT NULL DEFAULT 'pendiente'
                                    CHECK (payment_status IN (
                                        'pendiente', 'parcial', 'pagado', 'reembolsado'
                                    )),
    logistics_start     timestamptz NOT NULL,
    logistics_end       timestamptz NOT NULL,
    confirmed_by        uuid        REFERENCES profiles(id),
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE  reservations                  IS 'Reservas confirmadas de equipo';
COMMENT ON COLUMN reservations.payment_status   IS 'Estado de cobro independiente del estado de entrega';

CREATE INDEX idx_reservations_status    ON reservations(status);
CREATE INDEX idx_reservations_logistics ON reservations(logistics_start, logistics_end);

-- =============================================================================
-- 11. PARTIDAS DE RESERVA
-- =============================================================================
CREATE TABLE reservation_items (
    id                  uuid    PRIMARY KEY DEFAULT gen_random_uuid(),
    reservation_id      uuid    NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
    product_id          uuid    NOT NULL REFERENCES products(id),
    quantity            integer NOT NULL CHECK (quantity > 0),
    delivered_quantity  integer NOT NULL DEFAULT 0,
    returned_quantity   integer NOT NULL DEFAULT 0,
    damaged_quantity    integer NOT NULL DEFAULT 0,
    lost_quantity       integer NOT NULL DEFAULT 0,

    UNIQUE (reservation_id, product_id)
);

COMMENT ON TABLE reservation_items IS 'Detalle de productos por reserva con seguimiento de entrega/devolución';

CREATE INDEX idx_res_items_reservation ON reservation_items(reservation_id);
CREATE INDEX idx_res_items_product     ON reservation_items(product_id);

-- =============================================================================
-- 12. ENTREGAS
-- =============================================================================
CREATE TABLE deliveries (
    id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    reservation_id  uuid        NOT NULL REFERENCES reservations(id),
    delivered_at    timestamptz NOT NULL DEFAULT now(),
    delivered_by    uuid        REFERENCES profiles(id),
    notes           text,
    created_at      timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE deliveries IS 'Registro de entregas de equipo por reserva';

CREATE INDEX idx_deliveries_reservation ON deliveries(reservation_id);

-- =============================================================================
-- 13. PARTIDAS DE ENTREGA
-- =============================================================================
CREATE TABLE delivery_items (
    id              uuid    PRIMARY KEY DEFAULT gen_random_uuid(),
    delivery_id     uuid    NOT NULL REFERENCES deliveries(id) ON DELETE CASCADE,
    product_id      uuid    NOT NULL REFERENCES products(id),
    quantity        integer NOT NULL CHECK (quantity > 0),
    product_unit_ids uuid[]          -- IDs de unidades serializadas entregadas
);

COMMENT ON TABLE  delivery_items                    IS 'Detalle de productos entregados';
COMMENT ON COLUMN delivery_items.product_unit_ids   IS 'Arreglo de IDs de product_units para artículos serializados';

CREATE INDEX idx_del_items_delivery ON delivery_items(delivery_id);

-- =============================================================================
-- 14. DEVOLUCIONES
-- =============================================================================
CREATE TABLE returns (
    id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    reservation_id  uuid        NOT NULL REFERENCES reservations(id),
    returned_at     timestamptz NOT NULL DEFAULT now(),
    received_by     uuid        REFERENCES profiles(id),
    notes           text,
    created_at      timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE returns IS 'Registro de devoluciones de equipo por reserva';

CREATE INDEX idx_returns_reservation ON returns(reservation_id);

-- =============================================================================
-- 15. PARTIDAS DE DEVOLUCIÓN
-- =============================================================================
CREATE TABLE return_items (
    id                      uuid    PRIMARY KEY DEFAULT gen_random_uuid(),
    return_id               uuid    NOT NULL REFERENCES returns(id) ON DELETE CASCADE,
    product_id              uuid    NOT NULL REFERENCES products(id),
    quantity_ok             integer NOT NULL DEFAULT 0,
    quantity_damaged        integer NOT NULL DEFAULT 0,
    quantity_lost           integer NOT NULL DEFAULT 0,
    product_unit_ids_ok     uuid[],         -- Unidades devueltas en buen estado
    product_unit_ids_damaged uuid[]          -- Unidades devueltas con daño
);

COMMENT ON TABLE return_items IS 'Detalle de devolución: buen estado, dañado y perdido';

CREATE INDEX idx_ret_items_return ON return_items(return_id);

-- =============================================================================
-- 16. PAGOS / COBROS
-- =============================================================================
CREATE TABLE payments (
    id              uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    reservation_id  uuid            REFERENCES reservations(id),
    payment_type    text            NOT NULL
                                    CHECK (payment_type IN (
                                        'anticipo', 'abono', 'liquidacion', 'reembolso',
                                        'garantia_recibida', 'garantia_devuelta', 'cargo_garantia'
                                    )),
    amount          numeric(12,2)   NOT NULL,
    payment_method  text            CHECK (payment_method IN (
                                        'efectivo', 'transferencia', 'tarjeta', 'otro'
                                    )),
    reference       text,
    notes           text,
    performed_by    uuid            REFERENCES profiles(id),
    created_at      timestamptz     NOT NULL DEFAULT now()
);

COMMENT ON TABLE  payments              IS 'Registro de cobros, anticipos, garantías y reembolsos';
COMMENT ON COLUMN payments.payment_type IS 'Tipo: anticipo, abono, liquidacion, reembolso, garantia_*';

CREATE INDEX idx_payments_reservation   ON payments(reservation_id);
CREATE INDEX idx_payments_type          ON payments(payment_type);
CREATE INDEX idx_payments_res_type      ON payments(reservation_id, payment_type);

-- =============================================================================
-- 17. CATEGORÍAS DE GASTOS
-- =============================================================================
CREATE TABLE expense_categories (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    name        text        NOT NULL UNIQUE,
    is_direct   boolean     NOT NULL DEFAULT true,
    created_at  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE  expense_categories            IS 'Categorías de gastos del negocio';
COMMENT ON COLUMN expense_categories.is_direct  IS 'true = gasto directo de evento, false = gasto general';

-- =============================================================================
-- 18. GASTOS
-- =============================================================================
CREATE TABLE expenses (
    id              uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    reservation_id  uuid            REFERENCES reservations(id),   -- NULL para gastos generales
    category_id     uuid            REFERENCES expense_categories(id),
    description     text            NOT NULL,
    amount          numeric(12,2)   NOT NULL,
    expense_date    date            NOT NULL DEFAULT current_date,
    performed_by    uuid            REFERENCES profiles(id),
    created_at      timestamptz     NOT NULL DEFAULT now()
);

COMMENT ON TABLE  expenses                  IS 'Gastos directos de evento y gastos generales';
COMMENT ON COLUMN expenses.reservation_id   IS 'NULL para gastos generales; UUID para gastos del evento';

CREATE INDEX idx_expenses_reservation   ON expenses(reservation_id);
CREATE INDEX idx_expenses_date          ON expenses(expense_date);
CREATE INDEX idx_expenses_res_date      ON expenses(reservation_id, expense_date);

-- =============================================================================
-- 19. BITÁCORA DE AUDITORÍA
-- =============================================================================
CREATE TABLE audit_log (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid        REFERENCES profiles(id),
    action      text        NOT NULL,
    table_name  text,
    record_id   uuid,
    old_data    jsonb,
    new_data    jsonb,
    created_at  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE audit_log IS 'Registro de auditoría de operaciones del sistema';

CREATE INDEX idx_audit_table    ON audit_log(table_name);
CREATE INDEX idx_audit_created  ON audit_log(created_at);
CREATE INDEX idx_audit_tbl_date ON audit_log(table_name, created_at);

-- =============================================================================
-- TRIGGER: actualización automática de updated_at
-- =============================================================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS trigger AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION update_updated_at() IS 'Actualiza automáticamente la columna updated_at';

-- Aplicar trigger a todas las tablas con updated_at
CREATE TRIGGER trg_profiles_updated_at
    BEFORE UPDATE ON profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_products_updated_at
    BEFORE UPDATE ON products
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_clients_updated_at
    BEFORE UPDATE ON clients
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_quotations_updated_at
    BEFORE UPDATE ON quotations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_reservations_updated_at
    BEFORE UPDATE ON reservations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();
