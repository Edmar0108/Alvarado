-- =============================================================================
-- 00004_seed.sql
-- Datos iniciales: categorías de gasto, categorías de producto y productos
-- PostgreSQL / Supabase
-- =============================================================================

-- =============================================================================
-- Categorías de gastos
-- is_direct = true  → gasto directo de evento
-- is_direct = false → gasto general del negocio
-- =============================================================================
INSERT INTO expense_categories (name, is_direct) VALUES
    ('Gasolina',          true),
    ('Flete',             true),
    ('Montaje',           true),
    ('Personal',          true),
    ('Subarriendo',       true),
    ('Compra de equipo',  false),
    ('Gastos generales',  false);

-- =============================================================================
-- Categorías de productos
-- =============================================================================
INSERT INTO categories (name, description) VALUES
    ('Sillas',       'Sillas plegables, de resina, infantiles, etc.'),
    ('Mesas',        'Mesas rectangulares, redondas, cocteleras, etc.'),
    ('Carpas',       'Carpas y toldos de diferentes medidas'),
    ('Lonas',        'Lonas de protección y decorativas'),
    ('Templetes',    'Templetes y tarimas modulares'),
    ('Iluminación',  'Lámparas LED, reflectores, guías de luz'),
    ('Audio',        'Consolas, bocinas, micrófonos y accesorios de audio');

-- =============================================================================
-- Productos de ejemplo
-- =============================================================================

-- Variables temporales para IDs de categoría
DO $$
DECLARE
    v_cat_sillas        uuid;
    v_cat_mesas         uuid;
    v_cat_carpas        uuid;
    v_cat_lonas         uuid;
    v_cat_templetes     uuid;
    v_cat_iluminacion   uuid;
    v_cat_audio         uuid;
    v_prod_consola      uuid;
    v_prod_bocina       uuid;
BEGIN
    -- Obtener IDs de categorías
    SELECT id INTO v_cat_sillas      FROM categories WHERE name = 'Sillas';
    SELECT id INTO v_cat_mesas       FROM categories WHERE name = 'Mesas';
    SELECT id INTO v_cat_carpas      FROM categories WHERE name = 'Carpas';
    SELECT id INTO v_cat_lonas       FROM categories WHERE name = 'Lonas';
    SELECT id INTO v_cat_templetes   FROM categories WHERE name = 'Templetes';
    SELECT id INTO v_cat_iluminacion FROM categories WHERE name = 'Iluminación';
    SELECT id INTO v_cat_audio       FROM categories WHERE name = 'Audio';

    -- Silla plegable blanca: 100 unidades, $25/evento
    INSERT INTO products (code, name, category_id, track_units, total_quantity, base_rate, rate_unit)
    VALUES ('SIL-001', 'Silla plegable blanca', v_cat_sillas, false, 100, 25.00, 'evento');

    -- Mesa rectangular 2.4m: 30 unidades, $80/evento
    INSERT INTO products (code, name, category_id, track_units, total_quantity, base_rate, rate_unit)
    VALUES ('MES-001', 'Mesa rectangular 2.4m', v_cat_mesas, false, 30, 80.00, 'evento');

    -- Carpa 6x12m: 5 unidades, $1500/evento
    INSERT INTO products (code, name, category_id, track_units, total_quantity, base_rate, rate_unit)
    VALUES ('CAR-001', 'Carpa 6x12m', v_cat_carpas, false, 5, 1500.00, 'evento');

    -- Lona 3x3m: 10 unidades, $200/evento
    INSERT INTO products (code, name, category_id, track_units, total_quantity, base_rate, rate_unit)
    VALUES ('LON-001', 'Lona 3x3m', v_cat_lonas, false, 10, 200.00, 'evento');

    -- Templete 4x4m: 3 unidades, $800/evento
    INSERT INTO products (code, name, category_id, track_units, total_quantity, base_rate, rate_unit)
    VALUES ('TEM-001', 'Templete 4x4m', v_cat_templetes, false, 3, 800.00, 'evento');

    -- Lámpara LED: 20 unidades, $150/evento
    INSERT INTO products (code, name, category_id, track_units, total_quantity, base_rate, rate_unit)
    VALUES ('ILU-001', 'Lámpara LED', v_cat_iluminacion, false, 20, 150.00, 'evento');

    -- Consola de audio: 1 unidad, $2000/evento, serializada
    INSERT INTO products (code, name, category_id, track_units, total_quantity, base_rate, rate_unit)
    VALUES ('AUD-001', 'Consola de audio', v_cat_audio, true, 1, 2000.00, 'evento')
    RETURNING id INTO v_prod_consola;

    -- Unidad serializada: CONSOLA-001
    INSERT INTO product_units (product_id, serial_number, status)
    VALUES (v_prod_consola, 'CONSOLA-001', 'disponible');

    -- Bocina amplificada: 2 unidades, $500/evento, serializada
    INSERT INTO products (code, name, category_id, track_units, total_quantity, base_rate, rate_unit)
    VALUES ('AUD-002', 'Bocina amplificada', v_cat_audio, true, 2, 500.00, 'evento')
    RETURNING id INTO v_prod_bocina;

    -- Unidades serializadas: BOC-001 y BOC-002
    INSERT INTO product_units (product_id, serial_number, status)
    VALUES
        (v_prod_bocina, 'BOC-001', 'disponible'),
        (v_prod_bocina, 'BOC-002', 'disponible');

    RAISE NOTICE 'Datos de ejemplo insertados correctamente';
END $$;
