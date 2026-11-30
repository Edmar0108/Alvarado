import { useState } from 'react'
import { Link, useLocation, Outlet } from 'react-router-dom'
import {
  LayoutDashboard, Package, Users, FileText, CalendarCheck,
  Calendar, DollarSign, Menu, X, LogOut, Settings
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'

const navigation = [
  { name: 'Panel', href: '/', icon: LayoutDashboard },
  { name: 'Inventario', href: '/inventario', icon: Package },
  { name: 'Clientes', href: '/clientes', icon: Users },
  { name: 'Cotizaciones', href: '/cotizaciones', icon: FileText },
  { name: 'Reservas', href: '/reservas', icon: CalendarCheck },
  { name: 'Agenda', href: '/agenda', icon: Calendar },
  { name: 'Finanzas', href: '/finanzas', icon: DollarSign, adminOnly: true },
  { name: 'Mi cuenta', href: '/cuenta', icon: Settings },
]

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { profile, signOut, isAdmin } = useAuth()
  const location = useLocation()

  const filteredNav = navigation.filter(item => !item.adminOnly || isAdmin)

  const isActive = (href: string) => {
    if (href === '/') return location.pathname === '/'
    return location.pathname.startsWith(href)
  }

  const NavLinks = () => (
    <nav className="flex-1 px-3 py-4 space-y-1">
      {filteredNav.map((item) => {
        const Icon = item.icon
        const active = isActive(item.href)
        return (
          <Link
            key={item.name}
            to={item.href}
            onClick={() => setSidebarOpen(false)}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
              active
                ? 'bg-blue-600 text-white'
                : 'text-gray-700 hover:bg-gray-100'
            }`}
          >
            <Icon className="h-5 w-5 flex-shrink-0" />
            {item.name}
          </Link>
        )
      })}
    </nav>
  )

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} />
          <div className="fixed inset-y-0 left-0 w-64 bg-white shadow-xl z-50 flex flex-col">
            <div className="flex items-center justify-between h-16 px-4 border-b">
              <span className="text-lg font-bold text-blue-600">Alvarado Proveedora</span>
              <button onClick={() => setSidebarOpen(false)} className="p-1 rounded-md hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <NavLinks />
          </div>
        </div>
      )}

      {/* Desktop sidebar */}
      <div className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col">
        <div className="flex flex-col flex-1 bg-white border-r border-gray-200">
          <div className="flex items-center h-16 px-6 border-b">
            <span className="text-lg font-bold text-blue-600">Alvarado Proveedora</span>
          </div>
          <NavLinks />
          <div className="p-4 border-t">
            <div className="text-sm font-medium text-gray-900 truncate">{profile?.full_name}</div>
            <div className="text-xs text-gray-500 capitalize">{profile?.role}</div>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 bg-white border-b border-gray-200">
          <div className="flex items-center justify-between h-16 px-4 sm:px-6">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-md hover:bg-gray-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex-1" />
            <div className="flex items-center gap-4">
              <span className="hidden sm:block text-sm text-gray-700">{profile?.full_name}</span>
              <button
                onClick={signOut}
                className="flex items-center gap-2 px-3 py-1.5 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Salir</span>
              </button>
            </div>
          </div>
        </header>
        <main className="p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
