-- =============================================================================
-- 00003_functions.sql
-- Funciones de negocio: disponibilidad, reservas, folios y finanzas
-- PostgreSQL / Supabase · Zona horaria: America/Mexico_City
-- =============================================================================

-- =============================================================================
-- 1. check_availability
--    Devuelve la cantidad de unidades disponibles de un producto
--    durante el intervalo [p_start, p_end) considerando:
--    - Reservas activas con intervalos logísticos superpuestos
--    - Unidades en mantenimiento
--    - Equipo con devolución vencida que sigue fuera
--    - Tiempo de preparación (prep_time_minutes) del producto
-- =============================================================================
CREATE OR REPLACE FUNCTION check_availability(
    p_product_id            uuid,
    p_start                 timestamptz,
    p_end                   timestamptz,
    p_exclude_reservation_id uuid DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_total_quantity    integer;
    v_prep_minutes      integer;
    v_in_maintenance    integer;
    v_max_committed     integer;
    v_overdue_out       integer;
    v_available         integer;
    v_adj_start         timestamptz;
    v_adj_end           timestamptz;
BEGIN
    -- Obtener datos del producto
    SELECT total_quantity, prep_time_minutes
    INTO v_total_quantity, v_prep_minutes
    FROM products
    WHERE id = p_product_id AND is_active = true;

    IF NOT FOUND THEN
        RETURN 0;
    END IF;

    -- Ajustar intervalo con tiempo de preparación
    v_adj_start := p_start - (v_prep_minutes || ' minutes')::interval;
    v_adj_end   := p_end   + (v_prep_minutes || ' minutes')::interval;

    -- Contar unidades en mantenimiento
    -- Para productos serializados: contar product_units con status='mantenimiento'
    -- Para productos a granel: contar movimientos de mantenimiento sin fin_mantenimiento
    SELECT COALESCE(
        (SELECT count(*)::integer
         FROM product_units pu
         WHERE pu.product_id = p_product_id
           AND pu.status = 'mantenimiento'),
        0
    ) INTO v_in_maintenance;

    -- Si el producto no es serializado, usar movimientos de inventario
    IF NOT EXISTS (SELECT 1 FROM products WHERE id = p_product_id AND track_units = true) THEN
        SELECT COALESCE(
            (SELECT sum(im.quantity)::integer
             FROM inventory_movements im
             WHERE im.product_id = p_product_id
               AND im.movement_type = 'mantenimiento'
               AND NOT EXISTS (
                   SELECT 1
                   FROM inventory_movements im2
                   WHERE im2.product_id = im.product_id
                     AND im2.movement_type = 'fin_mantenimiento'
                     AND im2.created_at > im.created_at
                     AND (im2.product_unit_id = im.product_unit_id OR im.product_unit_id IS NULL)
               )
            ), 0
        ) INTO v_in_maintenance;
    END IF;

    -- Calcular el máximo de unidades comprometidas en reservas activas
    -- que se superponen con el intervalo solicitado.
    -- Intervalo de reserva expandido con prep_time para evitar colisiones.
    SELECT COALESCE(max(committed), 0)
    INTO v_max_committed
    FROM (
        -- Para cada punto de inicio/fin de reserva que se superpone,
        -- calcular la suma acumulada de unidades comprometidas
        SELECT sum(ri.quantity) OVER (ORDER BY r.logistics_start) AS committed
        FROM reservation_items ri
        JOIN reservations r ON r.id = ri.reservation_id
        WHERE ri.product_id = p_product_id
          AND r.status IN ('confirmada', 'entregada', 'devolucion_parcial')
          AND (p_exclude_reservation_id IS NULL OR r.id != p_exclude_reservation_id)
          -- Superposición: [logistics_start - prep, logistics_end + prep) ∩ [adj_start, adj_end)
          AND (r.logistics_start - (v_prep_minutes || ' minutes')::interval) < v_adj_end
          AND (r.logistics_end   + (v_prep_minutes || ' minutes')::interval) > v_adj_start
    ) sub;

    -- Más preciso: calcular el máximo simultáneo usando sweep line
    -- Usamos los puntos de inicio y fin de cada reserva como eventos
    SELECT COALESCE(max(running_total), 0)
    INTO v_max_committed
    FROM (
        SELECT sum(delta) OVER (ORDER BY ts, delta DESC) AS running_total
        FROM (
            -- Evento de inicio: +quantity
            SELECT
                GREATEST(
                    r.logistics_start - (v_prep_minutes || ' minutes')::interval,
                    v_adj_start
                ) AS ts,
                ri.quantity AS delta
            FROM reservation_items ri
            JOIN reservations r ON r.id = ri.reservation_id
            WHERE ri.product_id = p_product_id
              AND r.status IN ('confirmada', 'entregada', 'devolucion_parcial')
              AND (p_exclude_reservation_id IS NULL OR r.id != p_exclude_reservation_id)
              AND (r.logistics_start - (v_prep_minutes || ' minutes')::interval) < v_adj_end
              AND (r.logistics_end   + (v_prep_minutes || ' minutes')::interval) > v_adj_start

            UNION ALL

            -- Evento de fin: -quantity
            SELECT
                LEAST(
                    r.logistics_end + (v_prep_minutes || ' minutes')::interval,
                    v_adj_end
                ) AS ts,
                -ri.quantity AS delta
            FROM reservation_items ri
            JOIN reservations r ON r.id = ri.reservation_id
            WHERE ri.product_id = p_product_id
              AND r.status IN ('confirmada', 'entregada', 'devolucion_parcial')
              AND (p_exclude_reservation_id IS NULL OR r.id != p_exclude_reservation_id)
              AND (r.logistics_start - (v_prep_minutes || ' minutes')::interval) < v_adj_end
              AND (r.logistics_end   + (v_prep_minutes || ' minutes')::interval) > v_adj_start
        ) events
    ) sweep;

    -- Equipo con devolución vencida (logistics_end pasado, aún no devuelto completamente)
    SELECT COALESCE(sum(ri.quantity - ri.returned_quantity - ri.lost_quantity), 0)::integer
    INTO v_overdue_out
    FROM reservation_items ri
    JOIN reservations r ON r.id = ri.reservation_id
    WHERE ri.product_id = p_product_id
      AND r.status IN ('entregada', 'devolucion_parcial')
      AND r.logistics_end < now()
      AND (ri.quantity - ri.returned_quantity - ri.lost_quantity) > 0
      AND (p_exclude_reservation_id IS NULL OR r.id != p_exclude_reservation_id)
      -- Solo si el intervalo vencido cae dentro del rango solicitado
      AND r.logistics_end < v_adj_start;
    -- Nota: si la reserva vencida ya fue contada en max_committed (porque se superpone),
    -- no la contamos doble. Solo sumamos las que ya terminaron antes de nuestro intervalo.

    -- Resultado final
    v_available := v_total_quantity - v_max_committed - v_in_maintenance - v_overdue_out;

    -- No devolver valores negativos
    IF v_available < 0 THEN
        v_available := 0;
    END IF;

    RETURN v_available;
END;
$$;

COMMENT ON FUNCTION check_availability(uuid, timestamptz, timestamptz, uuid)
    IS 'Devuelve unidades disponibles de un producto en el intervalo dado, '
       'considerando reservas activas, mantenimiento y devoluciones vencidas';

-- =============================================================================
-- 2. confirm_reservation
--    Convierte una cotización aceptada en reserva confirmada.
--    Ejecuta en una sola transacción para evitar doble reserva.
-- =============================================================================
CREATE OR REPLACE FUNCTION confirm_reservation(p_quotation_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_quotation         record;
    v_item              record;
    v_available         integer;
    v_reservation_id    uuid;
BEGIN
    -- Verificar que la cotización existe y está aceptada
    SELECT *
    INTO v_quotation
    FROM quotations
    WHERE id = p_quotation_id
    FOR UPDATE;  -- Bloqueo para evitar concurrencia

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Cotización no encontrada: %', p_quotation_id;
    END IF;

    IF v_quotation.status != 'aceptada' THEN
        RAISE EXCEPTION 'La cotización debe estar en estado "aceptada" para confirmar. Estado actual: %',
            v_quotation.status;
    END IF;

    -- Verificar que tiene fechas logísticas
    IF v_quotation.logistics_start IS NULL OR v_quotation.logistics_end IS NULL THEN
        RAISE EXCEPTION 'La cotización debe tener fechas logísticas definidas (logistics_start y logistics_end)';
    END IF;

    -- Verificar disponibilidad de cada partida
    FOR v_item IN
        SELECT qi.product_id, qi.quantity, p.name AS product_name
        FROM quotation_items qi
        JOIN products p ON p.id = qi.product_id
        WHERE qi.quotation_id = p_quotation_id
    LOOP
        v_available := check_availability(
            v_item.product_id,
            v_quotation.logistics_start,
            v_quotation.logistics_end
        );

        IF v_available < v_item.quantity THEN
            RAISE EXCEPTION 'Disponibilidad insuficiente para "%": solicitado=%, disponible=%',
                v_item.product_name,
                v_item.quantity,
                v_available;
        END IF;
    END LOOP;

    -- Crear la reserva
    INSERT INTO reservations (
        quotation_id,
        status,
        payment_status,
        logistics_start,
        logistics_end,
        confirmed_by
    ) VALUES (
        p_quotation_id,
        'confirmada',
        'pendiente',
        v_quotation.logistics_start,
        v_quotation.logistics_end,
        auth.uid()
    )
    RETURNING id INTO v_reservation_id;

    -- Copiar partidas de cotización a partidas de reserva
    INSERT INTO reservation_items (reservation_id, product_id, quantity)
    SELECT v_reservation_id, qi.product_id, qi.quantity
    FROM quotation_items qi
    WHERE qi.quotation_id = p_quotation_id;

    -- Actualizar estado de la cotización
    UPDATE quotations
    SET status = 'confirmada'
    WHERE id = p_quotation_id;

    -- Registrar en auditoría
    INSERT INTO audit_log (user_id, action, table_name, record_id, new_data)
    VALUES (
        auth.uid(),
        'confirm_reservation',
        'reservations',
        v_reservation_id,
        jsonb_build_object(
            'quotation_id', p_quotation_id,
            'logistics_start', v_quotation.logistics_start,
            'logistics_end', v_quotation.logistics_end
        )
    );

    RETURN v_reservation_id;
END;
$$;

COMMENT ON FUNCTION confirm_reservation(uuid)
    IS 'Confirma una cotización aceptada creando la reserva en una sola transacción atómica';

-- =============================================================================
-- 3. cancel_reservation
--    Cancela una reserva y su cotización asociada.
-- =============================================================================
CREATE OR REPLACE FUNCTION cancel_reservation(p_reservation_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_reservation   record;
BEGIN
    -- Obtener la reserva con bloqueo
    SELECT *
    INTO v_reservation
    FROM reservations
    WHERE id = p_reservation_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Reserva no encontrada: %', p_reservation_id;
    END IF;

    IF v_reservation.status = 'cancelada' THEN
        RAISE EXCEPTION 'La reserva ya está cancelada';
    END IF;

    IF v_reservation.status IN ('entregada', 'devolucion_parcial') THEN
        RAISE EXCEPTION 'No se puede cancelar una reserva con equipo entregado. Estado actual: %',
            v_reservation.status;
    END IF;

    -- Cancelar la reserva
    UPDATE reservations
    SET status = 'cancelada'
    WHERE id = p_reservation_id;

    -- Cancelar la cotización asociada
    UPDATE quotations
    SET status = 'cancelada'
    WHERE id = v_reservation.quotation_id;

    -- Registrar en auditoría
    INSERT INTO audit_log (user_id, action, table_name, record_id, old_data)
    VALUES (
        auth.uid(),
        'cancel_reservation',
        'reservations',
        p_reservation_id,
        jsonb_build_object(
            'previous_status', v_reservation.status,
            'quotation_id', v_reservation.quotation_id
        )
    );
END;
$$;

COMMENT ON FUNCTION cancel_reservation(uuid)
    IS 'Cancela una reserva y la cotización asociada, liberando el equipo comprometido';

-- =============================================================================
-- 4. generate_folio
--    Genera un folio único con formato COT-YYYYMMDD-NNN
--    basado en la fecha actual (zona America/Mexico_City)
-- =============================================================================
CREATE OR REPLACE FUNCTION generate_folio()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_today     date;
    v_count     integer;
    v_folio     text;
BEGIN
    -- Fecha actual en zona horaria de México
    v_today := (now() AT TIME ZONE 'America/Mexico_City')::date;

    -- Contar cotizaciones del día para generar secuencia
    SELECT count(*) + 1
    INTO v_count
    FROM quotations
    WHERE folio LIKE 'COT-' || to_char(v_today, 'YYYYMMDD') || '-%';

    -- Formato: COT-20261115-001
    v_folio := 'COT-' || to_char(v_today, 'YYYYMMDD') || '-' || lpad(v_count::text, 3, '0');

    -- Verificar unicidad (por si hay concurrencia)
    WHILE EXISTS (SELECT 1 FROM quotations WHERE folio = v_folio) LOOP
        v_count := v_count + 1;
        v_folio := 'COT-' || to_char(v_today, 'YYYYMMDD') || '-' || lpad(v_count::text, 3, '0');
    END LOOP;

    RETURN v_folio;
END;
$$;

COMMENT ON FUNCTION generate_folio()
    IS 'Genera folio secuencial por día: COT-YYYYMMDD-NNN';

-- =============================================================================
-- 5. get_event_financials
--    Devuelve el resumen financiero completo de un evento/reserva.
--    Cálculos según sección 4 de requerimientos.
-- =============================================================================
CREATE OR REPLACE FUNCTION get_event_financials(p_reservation_id uuid)
RETURNS TABLE (
    total_event         numeric(12,2),
    additional_charges  numeric(12,2),
    total_payments      numeric(12,2),
    guarantee_balance   numeric(12,2),
    pending_balance     numeric(12,2),
    direct_expenses     numeric(12,2),
    operative_profit    numeric(12,2),
    net_cash_flow       numeric(12,2)
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_total_event           numeric(12,2);
    v_additional_charges    numeric(12,2);
    v_total_payments        numeric(12,2);
    v_guarantee_received    numeric(12,2);
    v_guarantee_returned    numeric(12,2);
    v_guarantee_charged     numeric(12,2);
    v_guarantee_balance     numeric(12,2);
    v_refunds               numeric(12,2);
    v_pending_balance       numeric(12,2);
    v_direct_expenses       numeric(12,2);
    v_operative_profit      numeric(12,2);
    v_net_cash_flow         numeric(12,2);
    v_quotation_id          uuid;
BEGIN
    -- Obtener la cotización asociada
    SELECT r.quotation_id
    INTO v_quotation_id
    FROM reservations r
    WHERE r.id = p_reservation_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Reserva no encontrada: %', p_reservation_id;
    END IF;

    -- Total del evento (de la cotización: subtotal - descuento + cargos)
    SELECT COALESCE(q.total, 0)
    INTO v_total_event
    FROM quotations q
    WHERE q.id = v_quotation_id;

    -- Cargos adicionales (de quotation_charges)
    SELECT COALESCE(sum(qc.amount), 0)
    INTO v_additional_charges
    FROM quotation_charges qc
    WHERE qc.quotation_id = v_quotation_id;

    -- Total de cobros (anticipos + abonos + liquidaciones, excluyendo garantías y reembolsos)
    SELECT COALESCE(sum(p.amount), 0)
    INTO v_total_payments
    FROM payments p
    WHERE p.reservation_id = p_reservation_id
      AND p.payment_type IN ('anticipo', 'abono', 'liquidacion');

    -- Reembolsos
    SELECT COALESCE(sum(p.amount), 0)
    INTO v_refunds
    FROM payments p
    WHERE p.reservation_id = p_reservation_id
      AND p.payment_type = 'reembolso';

    -- Garantías recibidas
    SELECT COALESCE(sum(p.amount), 0)
    INTO v_guarantee_received
    FROM payments p
    WHERE p.reservation_id = p_reservation_id
      AND p.payment_type = 'garantia_recibida';

    -- Garantías devueltas
    SELECT COALESCE(sum(p.amount), 0)
    INTO v_guarantee_returned
    FROM payments p
    WHERE p.reservation_id = p_reservation_id
      AND p.payment_type = 'garantia_devuelta';

    -- Cargos a garantía (parte aplicada a cargos documentados)
    SELECT COALESCE(sum(p.amount), 0)
    INTO v_guarantee_charged
    FROM payments p
    WHERE p.reservation_id = p_reservation_id
      AND p.payment_type = 'cargo_garantia';

    -- Balance de garantía = recibida - devuelta - aplicada a cargos
    v_guarantee_balance := v_guarantee_received - v_guarantee_returned - v_guarantee_charged;

    -- Saldo pendiente = total evento - cobros netos (cobros - reembolsos)
    -- Los cargos a garantía se suman a cobros porque cubren parte del adeudo
    v_pending_balance := v_total_event - (v_total_payments - v_refunds + v_guarantee_charged);

    -- Gastos directos del evento
    SELECT COALESCE(sum(e.amount), 0)
    INTO v_direct_expenses
    FROM expenses e
    JOIN expense_categories ec ON ec.id = e.category_id
    WHERE e.reservation_id = p_reservation_id
      AND ec.is_direct = true;

    -- Ganancia operativa = total del evento - gastos directos
    v_operative_profit := v_total_event - v_direct_expenses;

    -- Flujo neto de efectivo = entradas reales - salidas reales
    -- Entradas: cobros + garantías recibidas
    -- Salidas: reembolsos + garantías devueltas + gastos directos
    v_net_cash_flow := (v_total_payments + v_guarantee_received)
                     - (v_refunds + v_guarantee_returned + v_direct_expenses);

    RETURN QUERY SELECT
        v_total_event,
        v_additional_charges,
        v_total_payments,
        v_guarantee_balance,
        v_pending_balance,
        v_direct_expenses,
        v_operative_profit,
        v_net_cash_flow;
END;
$$;

COMMENT ON FUNCTION get_event_financials(uuid)
    IS 'Resumen financiero del evento: total, cobros, garantías, saldo, gastos, ganancia y flujo neto';
