-- =============================================================================
-- 00002_rls.sql
-- Row Level Security para todas las tablas
-- PostgreSQL / Supabase
-- =============================================================================

-- =============================================================================
-- Función auxiliar: verificar si el usuario actual es administrador
-- =============================================================================
CREATE OR REPLACE FUNCTION is_admin()
RETURNS boolean AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1
        FROM profiles
        WHERE id = auth.uid()
          AND role = 'admin'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

COMMENT ON FUNCTION is_admin() IS 'Devuelve true si el usuario autenticado tiene rol admin';

-- =============================================================================
-- Habilitar RLS en TODAS las tablas
-- =============================================================================
ALTER TABLE profiles            ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories          ENABLE ROW LEVEL SECURITY;
ALTER TABLE products            ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_units       ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE clients             ENABLE ROW LEVEL SECURITY;
ALTER TABLE quotations          ENABLE ROW LEVEL SECURITY;
ALTER TABLE quotation_items     ENABLE ROW LEVEL SECURITY;
ALTER TABLE quotation_charges   ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservations        ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservation_items   ENABLE ROW LEVEL SECURITY;
ALTER TABLE deliveries          ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_items      ENABLE ROW LEVEL SECURITY;
ALTER TABLE returns             ENABLE ROW LEVEL SECURITY;
ALTER TABLE return_items        ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments            ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_categories  ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses            ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log           ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- PROFILES
-- Usuarios leen su propio perfil; admins leen todos
-- =============================================================================
CREATE POLICY profiles_select_own ON profiles
    FOR SELECT
    USING (id = auth.uid());

CREATE POLICY profiles_select_admin ON profiles
    FOR SELECT
    USING (is_admin());

CREATE POLICY profiles_update_own ON profiles
    FOR UPDATE
    USING (id = auth.uid())
    WITH CHECK (id = auth.uid());

CREATE POLICY profiles_update_admin ON profiles
    FOR UPDATE
    USING (is_admin());

-- =============================================================================
-- CATEGORIES
-- Autenticados leen; admin inserta/actualiza/elimina
-- =============================================================================
CREATE POLICY categories_select ON categories
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY categories_insert ON categories
    FOR INSERT
    TO authenticated
    WITH CHECK (is_admin());

CREATE POLICY categories_update ON categories
    FOR UPDATE
    TO authenticated
    USING (is_admin())
    WITH CHECK (is_admin());

CREATE POLICY categories_delete ON categories
    FOR DELETE
    TO authenticated
    USING (is_admin());

-- =============================================================================
-- PRODUCTS
-- Autenticados leen; admin inserta/actualiza/elimina
-- =============================================================================
CREATE POLICY products_select ON products
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY products_insert ON products
    FOR INSERT
    TO authenticated
    WITH CHECK (is_admin());

CREATE POLICY products_update ON products
    FOR UPDATE
    TO authenticated
    USING (is_admin())
    WITH CHECK (is_admin());

CREATE POLICY products_delete ON products
    FOR DELETE
    TO authenticated
    USING (is_admin());

-- =============================================================================
-- PRODUCT_UNITS
-- Autenticados leen; admin inserta/actualiza/elimina
-- =============================================================================
CREATE POLICY product_units_select ON product_units
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY product_units_insert ON product_units
    FOR INSERT
    TO authenticated
    WITH CHECK (is_admin());

CREATE POLICY product_units_update ON product_units
    FOR UPDATE
    TO authenticated
    USING (is_admin())
    WITH CHECK (is_admin());

CREATE POLICY product_units_delete ON product_units
    FOR DELETE
    TO authenticated
    USING (is_admin());

-- =============================================================================
-- INVENTORY_MOVEMENTS
-- Autenticados leen; admin inserta
-- =============================================================================
CREATE POLICY inv_movements_select ON inventory_movements
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY inv_movements_insert ON inventory_movements
    FOR INSERT
    TO authenticated
    WITH CHECK (is_admin());

-- =============================================================================
-- CLIENTS
-- Autenticados leen; admin inserta/actualiza
-- =============================================================================
CREATE POLICY clients_select ON clients
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY clients_insert ON clients
    FOR INSERT
    TO authenticated
    WITH CHECK (is_admin());

CREATE POLICY clients_update ON clients
    FOR UPDATE
    TO authenticated
    USING (is_admin())
    WITH CHECK (is_admin());

-- =============================================================================
-- QUOTATIONS
-- Autenticados leen; admin inserta/actualiza/elimina
-- =============================================================================
CREATE POLICY quotations_select ON quotations
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY quotations_insert ON quotations
    FOR INSERT
    TO authenticated
    WITH CHECK (is_admin());

CREATE POLICY quotations_update ON quotations
    FOR UPDATE
    TO authenticated
    USING (is_admin())
    WITH CHECK (is_admin());

CREATE POLICY quotations_delete ON quotations
    FOR DELETE
    TO authenticated
    USING (is_admin());

-- =============================================================================
-- QUOTATION_ITEMS
-- Autenticados leen; admin inserta/actualiza/elimina
-- =============================================================================
CREATE POLICY quot_items_select ON quotation_items
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY quot_items_insert ON quotation_items
    FOR INSERT
    TO authenticated
    WITH CHECK (is_admin());

CREATE POLICY quot_items_update ON quotation_items
    FOR UPDATE
    TO authenticated
    USING (is_admin())
    WITH CHECK (is_admin());

CREATE POLICY quot_items_delete ON quotation_items
    FOR DELETE
    TO authenticated
    USING (is_admin());

-- =============================================================================
-- QUOTATION_CHARGES
-- Autenticados leen; admin inserta/actualiza/elimina
-- =============================================================================
CREATE POLICY quot_charges_select ON quotation_charges
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY quot_charges_insert ON quotation_charges
    FOR INSERT
    TO authenticated
    WITH CHECK (is_admin());

CREATE POLICY quot_charges_update ON quotation_charges
    FOR UPDATE
    TO authenticated
    USING (is_admin())
    WITH CHECK (is_admin());

CREATE POLICY quot_charges_delete ON quotation_charges
    FOR DELETE
    TO authenticated
    USING (is_admin());

-- =============================================================================
-- RESERVATIONS
-- Autenticados leen; admin inserta/actualiza
-- =============================================================================
CREATE POLICY reservations_select ON reservations
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY reservations_insert ON reservations
    FOR INSERT
    TO authenticated
    WITH CHECK (is_admin());

CREATE POLICY reservations_update ON reservations
    FOR UPDATE
    TO authenticated
    USING (is_admin())
    WITH CHECK (is_admin());

-- =============================================================================
-- RESERVATION_ITEMS
-- Autenticados leen; admin inserta/actualiza
-- =============================================================================
CREATE POLICY res_items_select ON reservation_items
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY res_items_insert ON reservation_items
    FOR INSERT
    TO authenticated
    WITH CHECK (is_admin());

CREATE POLICY res_items_update ON reservation_items
    FOR UPDATE
    TO authenticated
    USING (is_admin())
    WITH CHECK (is_admin());

-- =============================================================================
-- DELIVERIES
-- Autenticados leen; autenticados insertan (operadores también)
-- =============================================================================
CREATE POLICY deliveries_select ON deliveries
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY deliveries_insert ON deliveries
    FOR INSERT
    TO authenticated
    WITH CHECK (true);

CREATE POLICY deliveries_update ON deliveries
    FOR UPDATE
    TO authenticated
    USING (is_admin())
    WITH CHECK (is_admin());

-- =============================================================================
-- DELIVERY_ITEMS
-- Autenticados leen; autenticados insertan (operadores también)
-- =============================================================================
CREATE POLICY del_items_select ON delivery_items
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY del_items_insert ON delivery_items
    FOR INSERT
    TO authenticated
    WITH CHECK (true);

-- =============================================================================
-- RETURNS
-- Autenticados leen; autenticados insertan (operadores también)
-- =============================================================================
CREATE POLICY returns_select ON returns
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY returns_insert ON returns
    FOR INSERT
    TO authenticated
    WITH CHECK (true);

CREATE POLICY returns_update ON returns
    FOR UPDATE
    TO authenticated
    USING (is_admin())
    WITH CHECK (is_admin());

-- =============================================================================
-- RETURN_ITEMS
-- Autenticados leen; autenticados insertan (operadores también)
-- =============================================================================
CREATE POLICY ret_items_select ON return_items
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY ret_items_insert ON return_items
    FOR INSERT
    TO authenticated
    WITH CHECK (true);

-- =============================================================================
-- PAYMENTS
-- Autenticados leen; admin inserta
-- =============================================================================
CREATE POLICY payments_select ON payments
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY payments_insert ON payments
    FOR INSERT
    TO authenticated
    WITH CHECK (is_admin());

-- =============================================================================
-- EXPENSE_CATEGORIES
-- Autenticados leen; admin inserta/actualiza
-- =============================================================================
CREATE POLICY exp_categories_select ON expense_categories
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY exp_categories_insert ON expense_categories
    FOR INSERT
    TO authenticated
    WITH CHECK (is_admin());

CREATE POLICY exp_categories_update ON expense_categories
    FOR UPDATE
    TO authenticated
    USING (is_admin())
    WITH CHECK (is_admin());

-- =============================================================================
-- EXPENSES
-- Autenticados leen; admin inserta/actualiza
-- =============================================================================
CREATE POLICY expenses_select ON expenses
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY expenses_insert ON expenses
    FOR INSERT
    TO authenticated
    WITH CHECK (is_admin());

CREATE POLICY expenses_update ON expenses
    FOR UPDATE
    TO authenticated
    USING (is_admin())
    WITH CHECK (is_admin());

-- =============================================================================
-- AUDIT_LOG
-- Solo admin lee; inserción vía función con SECURITY DEFINER (service role)
-- =============================================================================
CREATE POLICY audit_log_select ON audit_log
    FOR SELECT
    TO authenticated
    USING (is_admin());

-- No se crean políticas de INSERT para audit_log.
-- Las inserciones se hacen desde funciones SECURITY DEFINER que
-- ejecutan con permisos de service_role, saltando RLS.
