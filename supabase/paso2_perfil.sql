-- PASO 2: Crear perfil de administrador para el usuario existente

INSERT INTO profiles (id, email, full_name, role)
SELECT id, email, 'Eddie Cahuich', 'admin'
FROM auth.users
WHERE email = 'ing.eddiecahuich@gmail.com'
ON CONFLICT (id) DO NOTHING;
