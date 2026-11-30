import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'
import Layout from '@/components/layout/Layout'
import LoginPage from '@/components/auth/LoginPage'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import DashboardPage from '@/pages/DashboardPage'
import InventoryPage from '@/pages/InventoryPage'
import ClientsPage from '@/pages/ClientsPage'
import QuotationsPage from '@/pages/QuotationsPage'
import QuotationFormPage from '@/pages/QuotationFormPage'
import QuotationDetailPage from '@/pages/QuotationDetailPage'
import ReservationsPage from '@/pages/ReservationsPage'
import ReservationDetailPage from '@/pages/ReservationDetailPage'
import AgendaPage from '@/pages/AgendaPage'
import FinancesPage from '@/pages/FinancesPage'
import SettingsPage from '@/pages/SettingsPage'

function AppRoutes() {
  const { user, loading, isAdmin } = useAuth()

  if (loading) return <LoadingSpinner />
  if (!user) return <LoginPage />

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/inventario" element={<InventoryPage />} />
        <Route path="/clientes" element={<ClientsPage />} />
        <Route path="/cotizaciones" element={<QuotationsPage />} />
        <Route path="/cotizaciones/nueva" element={<QuotationFormPage />} />
        <Route path="/cotizaciones/:id" element={<QuotationDetailPage />} />
        <Route path="/cotizaciones/:id/editar" element={<QuotationFormPage />} />
        <Route path="/reservas" element={<ReservationsPage />} />
        <Route path="/reservas/:id" element={<ReservationDetailPage />} />
        <Route path="/agenda" element={<AgendaPage />} />
        <Route path="/finanzas" element={isAdmin ? <FinancesPage /> : <Navigate to="/" />} />
        <Route path="/cuenta" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  )
}
