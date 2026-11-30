-- =============================================================================
-- 00005_email.sql
-- Función para enviar cotizaciones por correo vía Resend + pg_net
-- =============================================================================

-- Habilitar la extensión pg_net (permite hacer HTTP desde PostgreSQL)
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- =============================================================================
-- Función para enviar correo con PDF adjunto
-- Usa la API de Resend (https://resend.com)
-- La API key se configura con:
--   ALTER DATABASE postgres SET app.resend_api_key = 're_tu_api_key';
--   ALTER DATABASE postgres SET app.resend_from = 'Renta de Equipo <tu@tudominio.com>';
-- =============================================================================
CREATE OR REPLACE FUNCTION send_quotation_email(
    p_to          text,
    p_subject     text,
    p_html        text,
    p_pdf_base64  text DEFAULT NULL,
    p_pdf_filename text DEFAULT 'cotizacion.pdf'
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_api_key    text;
    v_from       text;
    v_body       jsonb;
    v_request_id bigint;
BEGIN
    -- Leer configuración
    v_api_key := current_setting('app.resend_api_key', true);
    v_from    := coalesce(current_setting('app.resend_from', true), 'Renta de Equipo <onboarding@resend.dev>');

    IF v_api_key IS NULL OR v_api_key = '' THEN
        RAISE EXCEPTION 'No se ha configurado la API key de Resend. Ejecuta: ALTER DATABASE postgres SET app.resend_api_key = ''re_tu_key'';';
    END IF;

    -- Construir el cuerpo del request
    v_body := jsonb_build_object(
        'from',    v_from,
        'to',      jsonb_build_array(p_to),
        'subject', p_subject,
        'html',    p_html
    );

    -- Agregar PDF adjunto si se proporcionó
    IF p_pdf_base64 IS NOT NULL AND p_pdf_base64 != '' THEN
        v_body := v_body || jsonb_build_object(
            'attachments', jsonb_build_array(
                jsonb_build_object(
                    'filename', p_pdf_filename,
                    'content',  p_pdf_base64
                )
            )
        );
    END IF;

    -- Enviar vía pg_net
    SELECT net.http_post(
        url     := 'https://api.resend.com/emails',
        headers := jsonb_build_object(
            'Authorization', 'Bearer ' || v_api_key,
            'Content-Type',  'application/json'
        ),
        body    := v_body
    ) INTO v_request_id;

    RETURN v_request_id;
END;
$$;

-- Permitir que usuarios autenticados llamen la función
GRANT EXECUTE ON FUNCTION send_quotation_email TO authenticated;
