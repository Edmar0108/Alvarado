-- =============================================================================
-- SETUP COMPLETO - Ejecutar en SQL Editor de Supabase
-- Incluye: datos semilla + creación de usuario administrador
-- =============================================================================

-- =============================================================================
-- 1. DATOS SEMILLA
-- =============================================================================

-- Categorías de gastos
INSERT INTO expense_categories (name, is_direct) VALUES
    ('Gasolina',          true),
    ('Flete',             true),
    ('Montaje',           true),
    ('Personal',          true),
    ('Subarriendo',       true),
    ('Compra de equipo',  false),
    ('Gastos generales',  false)
ON CONFLICT (name) DO NOTHING;

-- Categorías de productos
INSERT INTO categories (name, description) VALUES
    ('Sillas',       'Sillas plegables, de resina, infantiles, etc.'),
    ('Mesas',        'Mesas rectangulares, redondas, cocteleras, etc.'),
    ('Carpas',       'Carpas y toldos de diferentes medidas'),
    ('Lonas',        'Lonas de protección y decorativas'),
    ('Templetes',    'Templetes y tarimas modulares'),
    ('Iluminación',  'Lámparas LED, reflectores, guías de luz'),
    ('Audio',        'Consolas, bocinas, micrófonos y accesorios de audio')
ON CONFLICT (name) DO NOTHING;

-- Productos de ejemplo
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
    SELECT id INTO v_cat_sillas      FROM categories WHERE name = 'Sillas';
    SELECT id INTO v_cat_mesas       FROM categories WHERE name = 'Mesas';
    SELECT id INTO v_cat_carpas      FROM categories WHERE name = 'Carpas';
    SELECT id INTO v_cat_lonas       FROM categories WHERE name = 'Lonas';
    SELECT id INTO v_cat_templetes   FROM categories WHERE name = 'Templetes';
    SELECT id INTO v_cat_iluminacion FROM categories WHERE name = 'Iluminación';
    SELECT id INTO v_cat_audio       FROM categories WHERE name = 'Audio';

    INSERT INTO products (code, name, category_id, track_units, total_quantity, base_rate, rate_unit)
    VALUES ('SIL-001', 'Silla plegable blanca', v_cat_sillas, false, 100, 25.00, 'evento')
    ON CONFLICT (code) DO NOTHING;

    INSERT INTO products (code, name, category_id, track_units, total_quantity, base_rate, rate_unit)
    VALUES ('MES-001', 'Mesa rectangular 2.4m', v_cat_mesas, false, 30, 80.00, 'evento')
    ON CONFLICT (code) DO NOTHING;

    INSERT INTO products (code, name, category_id, track_units, total_quantity, base_rate, rate_unit)
    VALUES ('CAR-001', 'Carpa 6x12m', v_cat_carpas, false, 5, 1500.00, 'evento')
    ON CONFLICT (code) DO NOTHING;

    INSERT INTO products (code, name, category_id, track_units, total_quantity, base_rate, rate_unit)
    VALUES ('LON-001', 'Lona 3x3m', v_cat_lonas, false, 10, 200.00, 'evento')
    ON CONFLICT (code) DO NOTHING;

    INSERT INTO products (code, name, category_id, track_units, total_quantity, base_rate, rate_unit)
    VALUES ('TEM-001', 'Templete 4x4m', v_cat_templetes, false, 3, 800.00, 'evento')
    ON CONFLICT (code) DO NOTHING;

    INSERT INTO products (code, name, category_id, track_units, total_quantity, base_rate, rate_unit)
    VALUES ('ILU-001', 'Lámpara LED', v_cat_iluminacion, false, 20, 150.00, 'evento')
    ON CONFLICT (code) DO NOTHING;

    INSERT INTO products (code, name, category_id, track_units, total_quantity, base_rate, rate_unit)
    VALUES ('AUD-001', 'Consola de audio', v_cat_audio, true, 1, 2000.00, 'evento')
    ON CONFLICT (code) DO NOTHING;

    INSERT INTO products (code, name, category_id, track_units, total_quantity, base_rate, rate_unit)
    VALUES ('AUD-002', 'Bocina amplificada', v_cat_audio, true, 2, 500.00, 'evento')
    ON CONFLICT (code) DO NOTHING;

    SELECT id INTO v_prod_consola FROM products WHERE code = 'AUD-001';
    SELECT id INTO v_prod_bocina  FROM products WHERE code = 'AUD-002';

    INSERT INTO product_units (product_id, serial_number, status)
    VALUES (v_prod_consola, 'CONSOLA-001', 'disponible')
    ON CONFLICT (product_id, serial_number) DO NOTHING;

    INSERT INTO product_units (product_id, serial_number, status)
    VALUES (v_prod_bocina, 'BOC-001', 'disponible')
    ON CONFLICT (product_id, serial_number) DO NOTHING;

    INSERT INTO product_units (product_id, serial_number, status)
    VALUES (v_prod_bocina, 'BOC-002', 'disponible')
    ON CONFLICT (product_id, serial_number) DO NOTHING;

    RAISE NOTICE 'Datos de ejemplo insertados correctamente';
END $$;

-- =============================================================================
-- 2. CREAR USUARIO ADMINISTRADOR
-- =============================================================================
-- Cambia el correo y contraseña antes de ejecutar

DO $$
DECLARE
    v_user_id uuid;
BEGIN
    -- Crear usuario en auth.users
    INSERT INTO auth.users (
        instance_id,
        id,
        aud,
        role,
        email,
        encrypted_password,
        email_confirmed_at,
        created_at,
        updated_at,
        confirmation_token,
        recovery_token
    ) VALUES (
        '00000000-0000-0000-0000-000000000000',
        gen_random_uuid(),
        'authenticated',
        'authenticated',
        'admin@alvarado.com',                          -- ← CAMBIA ESTE CORREO
        crypt('Admin123!', gen_salt('bf')),             -- ← CAMBIA ESTA CONTRASEÑA
        now(),
        now(),
        now(),
        '',
        ''
    )
    RETURNING id INTO v_user_id;

    -- Crear identidad para el usuario
    INSERT INTO auth.identities (
        id,
        user_id,
        provider_id,
        identity_data,
        provider,
        last_sign_in_at,
        created_at,
        updated_at
    ) VALUES (
        gen_random_uuid(),
        v_user_id,
        (SELECT email FROM auth.users WHERE id = v_user_id),
        jsonb_build_object('sub', v_user_id::text, 'email', 'admin@alvarado.com'),
        'email',
        now(),
        now(),
        now()
    );

    -- Crear perfil de administrador
    INSERT INTO profiles (id, email, full_name, role)
    VALUES (v_user_id, 'admin@alvarado.com', 'Administrador', 'admin');

    RAISE NOTICE 'Usuario administrador creado: admin@alvarado.com / Admin123!';
    RAISE NOTICE 'ID: %', v_user_id;
END $$;
