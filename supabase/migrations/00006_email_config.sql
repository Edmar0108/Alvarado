-- =============================================================================
-- 00006_email_config.sql
-- Tabla de configuración para almacenar la API key de Resend
-- =============================================================================

-- Tabla de configuración (solo admin puede leer/escribir)
CREATE TABLE IF NOT EXISTS app_config (
    key   text PRIMARY KEY,
    value text NOT NULL
);

ALTER TABLE app_config ENABLE ROW LEVEL SECURITY;

-- Solo admin puede ver y modificar la configuración
CREATE POLICY "admin_read_config" ON app_config
    FOR SELECT USING (
        EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
    );

CREATE POLICY "admin_write_config" ON app_config
    FOR ALL USING (
        EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
    );

-- Reemplazar la función de envío para leer la key desde la tabla
CREATE OR REPLACE FUNCTION send_quotation_email(
    p_to           text,
    p_subject      text,
    p_html         text,
    p_pdf_base64   text DEFAULT NULL,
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
    -- Leer API key desde app_config
    SELECT value INTO v_api_key FROM app_config WHERE key = 'resend_api_key';
    SELECT value INTO v_from    FROM app_config WHERE key = 'resend_from';

    v_from := coalesce(v_from, 'Renta de Equipo <onboarding@resend.dev>');

    IF v_api_key IS NULL OR v_api_key = '' THEN
        RAISE EXCEPTION 'No se ha configurado la API key de Resend. Inserta un registro en app_config con key=resend_api_key.';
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

GRANT EXECUTE ON FUNCTION send_quotation_email TO authenticated;
