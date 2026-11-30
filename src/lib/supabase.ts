import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || ''

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('⚠️ Variables de Supabase no configuradas:', { supabaseUrl: !!supabaseUrl, supabaseAnonKey: !!supabaseAnonKey })
  document.getElementById('root')!.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:center;min-height:100vh;font-family:sans-serif;background:#f3f4f6">
      <div style="text-align:center;padding:2rem">
        <h1 style="font-size:1.5rem;color:#1e3a5f;margin-bottom:0.5rem">Alvarado Proveedora</h1>
        <p style="color:#6b7280">Error de configuración. Contacta al administrador.</p>
      </div>
    </div>`
}

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey)
