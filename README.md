# Renta de Equipo — Sistema de Administración

Aplicación web para administrar un negocio de renta de mesas, sillas, carpas, lonas, templetes, iluminación y equipo de audio.

## Tecnologías

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4
- **Backend**: Supabase (PostgreSQL, Auth, Row Level Security)
- **PDF**: jsPDF + jsPDF-AutoTable
- **Iconos**: Lucide React

## Requisitos previos

- Node.js 18+
- Cuenta en [Supabase](https://supabase.com) (plan gratuito funciona)

## Instalación

### 1. Clonar e instalar dependencias

```bash
cd rental-app
npm install
```

### 2. Configurar Supabase

1. Crea un proyecto nuevo en [Supabase](https://app.supabase.com).

2. Ve a **SQL Editor** y ejecuta las migraciones en orden:
   - `supabase/migrations/00001_schema.sql` — Tablas y triggers
   - `supabase/migrations/00002_rls.sql` — Políticas de seguridad
   - `supabase/migrations/00003_functions.sql` — Funciones de negocio
   - `supabase/migrations/00004_seed.sql` — Datos iniciales (categorías y productos de ejemplo)

3. Copia las credenciales del proyecto (Settings → API):
   - **Project URL**
   - **anon public key**

### 3. Configurar variables de entorno

```bash
cp .env.example .env
```

Edita `.env` con tus credenciales:

```
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-anon-key
```

### 4. Crear el primer administrador

1. En Supabase, ve a **Authentication → Users** y crea un usuario con correo y contraseña.

2. Copia el `id` del usuario creado.

3. En **SQL Editor**, ejecuta:

```sql
INSERT INTO profiles (id, email, full_name, role)
VALUES (
  'ID-DEL-USUARIO',
  'correo@ejemplo.com',
  'Nombre del Admin',
  'admin'
);
```

4. Para crear un operador, repite el proceso con `role = 'operador'`.

### 5. Ejecutar la aplicación

```bash
npm run dev
```

Abre [http://localhost:5173](http://localhost:5173) en tu navegador.

## Estructura del proyecto

```
rental-app/
├── public/                     # Archivos estáticos
├── src/
│   ├── components/
│   │   ├── auth/               # Login
│   │   ├── layout/             # Sidebar y layout principal
│   │   └── ui/                 # Componentes reutilizables
│   ├── contexts/               # AuthContext
│   ├── hooks/                  # Hooks de datos
│   ├── lib/                    # Supabase client, constantes
│   ├── pages/                  # Páginas principales
│   └── types/                  # Tipos TypeScript
├── supabase/
│   └── migrations/             # SQL: schema, RLS, funciones, seed
├── .env.example
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## Módulos

| Módulo | Ruta | Descripción |
|--------|------|-------------|
| Panel | `/` | Indicadores, próximos eventos, devoluciones vencidas |
| Inventario | `/inventario` | Productos, categorías, movimientos, disponibilidad |
| Clientes | `/clientes` | Registro y consulta de clientes |
| Cotizaciones | `/cotizaciones` | Crear, editar, enviar, aceptar, generar PDF |
| Reservas | `/reservas` | Entregas, devoluciones, cobros, gastos, financiero |
| Agenda | `/agenda` | Vista semanal de eventos programados |
| Finanzas | `/finanzas` | Cobros, gastos, rentabilidad, flujo de caja (admin) |

## Roles

- **Administrador**: Acceso completo. Gestiona inventario, finanzas, usuarios y reportes.
- **Operador**: Consulta la agenda, registra entregas y devoluciones.

## Flujo operativo

```
Cotización (borrador)
  → Enviar al cliente (enviada)
    → Cliente acepta (aceptada)
      → Confirmar reserva (bloquea equipo)
        → Registrar entrega (equipo sale)
          → Registrar devolución(es) (equipo regresa)
            → Cerrar evento
```

Los cobros y gastos se registran en cualquier momento de la reserva.

## Criterios de disponibilidad

- El sistema calcula la **disponibilidad real** considerando el máximo de unidades comprometidas simultáneamente en el intervalo solicitado.
- Considera reservas activas, equipo en mantenimiento y devoluciones vencidas.
- La confirmación de reserva usa una **transacción atómica** para evitar sobre-reservas.
- Los intervalos usan fin exclusivo: `[inicio, fin)`.

## Formato

- Moneda: MXN (pesos mexicanos)
- Zona horaria: America/Mexico_City
- Idioma: Español
- Importes: Decimal exacto (numeric 12,2)

## Build para producción

```bash
npm run build
```

Los archivos se generan en `dist/`. Puedes desplegarlos en cualquier hosting estático (Netlify, Vercel, etc).
