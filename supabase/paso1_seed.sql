-- PASO 1: Datos semilla (categorías y productos)

INSERT INTO expense_categories (name, is_direct) VALUES
    ('Gasolina', true), ('Flete', true), ('Montaje', true),
    ('Personal', true), ('Subarriendo', true),
    ('Compra de equipo', false), ('Gastos generales', false)
ON CONFLICT (name) DO NOTHING;

INSERT INTO categories (name, description) VALUES
    ('Sillas', 'Sillas plegables, de resina, infantiles, etc.'),
    ('Mesas', 'Mesas rectangulares, redondas, cocteleras, etc.'),
    ('Carpas', 'Carpas y toldos de diferentes medidas'),
    ('Lonas', 'Lonas de protección y decorativas'),
    ('Templetes', 'Templetes y tarimas modulares'),
    ('Iluminación', 'Lámparas LED, reflectores, guías de luz'),
    ('Audio', 'Consolas, bocinas, micrófonos y accesorios de audio')
ON CONFLICT (name) DO NOTHING;

DO $$
DECLARE
    v_cat uuid;
    v_prod uuid;
BEGIN
    SELECT id INTO v_cat FROM categories WHERE name = 'Sillas';
    INSERT INTO products (code,name,category_id,track_units,total_quantity,base_rate,rate_unit) VALUES ('SIL-001','Silla plegable blanca',v_cat,false,100,25.00,'evento') ON CONFLICT(code) DO NOTHING;

    SELECT id INTO v_cat FROM categories WHERE name = 'Mesas';
    INSERT INTO products (code,name,category_id,track_units,total_quantity,base_rate,rate_unit) VALUES ('MES-001','Mesa rectangular 2.4m',v_cat,false,30,80.00,'evento') ON CONFLICT(code) DO NOTHING;

    SELECT id INTO v_cat FROM categories WHERE name = 'Carpas';
    INSERT INTO products (code,name,category_id,track_units,total_quantity,base_rate,rate_unit) VALUES ('CAR-001','Carpa 6x12m',v_cat,false,5,1500.00,'evento') ON CONFLICT(code) DO NOTHING;

    SELECT id INTO v_cat FROM categories WHERE name = 'Lonas';
    INSERT INTO products (code,name,category_id,track_units,total_quantity,base_rate,rate_unit) VALUES ('LON-001','Lona 3x3m',v_cat,false,10,200.00,'evento') ON CONFLICT(code) DO NOTHING;

    SELECT id INTO v_cat FROM categories WHERE name = 'Templetes';
    INSERT INTO products (code,name,category_id,track_units,total_quantity,base_rate,rate_unit) VALUES ('TEM-001','Templete 4x4m',v_cat,false,3,800.00,'evento') ON CONFLICT(code) DO NOTHING;

    SELECT id INTO v_cat FROM categories WHERE name = 'Iluminación';
    INSERT INTO products (code,name,category_id,track_units,total_quantity,base_rate,rate_unit) VALUES ('ILU-001','Lámpara LED',v_cat,false,20,150.00,'evento') ON CONFLICT(code) DO NOTHING;

    SELECT id INTO v_cat FROM categories WHERE name = 'Audio';
    INSERT INTO products (code,name,category_id,track_units,total_quantity,base_rate,rate_unit) VALUES ('AUD-001','Consola de audio',v_cat,true,1,2000.00,'evento') ON CONFLICT(code) DO NOTHING;
    INSERT INTO products (code,name,category_id,track_units,total_quantity,base_rate,rate_unit) VALUES ('AUD-002','Bocina amplificada',v_cat,true,2,500.00,'evento') ON CONFLICT(code) DO NOTHING;

    SELECT id INTO v_prod FROM products WHERE code = 'AUD-001';
    INSERT INTO product_units (product_id,serial_number,status) VALUES (v_prod,'CONSOLA-001','disponible') ON CONFLICT(product_id,serial_number) DO NOTHING;

    SELECT id INTO v_prod FROM products WHERE code = 'AUD-002';
    INSERT INTO product_units (product_id,serial_number,status) VALUES (v_prod,'BOC-001','disponible') ON CONFLICT(product_id,serial_number) DO NOTHING;
    INSERT INTO product_units (product_id,serial_number,status) VALUES (v_prod,'BOC-002','disponible') ON CONFLICT(product_id,serial_number) DO NOTHING;
END $$;
