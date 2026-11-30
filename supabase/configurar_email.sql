-- =============================================================================
-- CONFIGURAR ENVÍO DE CORREO
-- Ejecutar en SQL Editor de Supabase después de obtener tu API key de Resend
-- =============================================================================

-- 1. Primero ejecuta la migración 00005_email.sql si no lo has hecho

-- 2. Configura tu API key de Resend (reemplaza re_tu_api_key con tu key real):
ALTER DATABASE postgres SET app.resend_api_key = 're_tu_api_key_aqui';

-- 3. Configura el remitente (opcional, por defecto usa onboarding@resend.dev):
-- Si tienes dominio propio verificado en Resend, cambia esto:
ALTER DATABASE postgres SET app.resend_from = 'Renta de Equipo <onboarding@resend.dev>';

-- 4. Recarga la configuración:
SELECT pg_reload_conf();

-- 5. Prueba enviando un correo (cambia el email):
-- SELECT send_quotation_email(
--     'tu_correo@gmail.com',
--     'Prueba de correo',
--     '<h1>Funciona</h1><p>El envío de correo está configurado correctamente.</p>'
-- );
