import { useState, FormEvent } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { LogIn, Lock, ArrowLeft, CheckCircle, AlertCircle } from 'lucide-react'

type View = 'login' | 'reset-request' | 'reset-confirm'

export default function LoginPage() {
  const { signIn } = useAuth()
  const [view, setView] = useState<View>('login')

  // Login
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  // Reset request
  const [resetEmail, setResetEmail] = useState('')
  const [resetLoading, setResetLoading] = useState(false)
  const [resetMessage, setResetMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Reset confirm (new password)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [confirmLoading, setConfirmLoading] = useState(false)
  const [confirmMessage, setConfirmMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Check if we arrived from a password reset link
  useState(() => {
    const hash = window.location.hash
    if (hash.includes('type=recovery')) {
      setView('reset-confirm')
    }
  })

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    const { error } = await signIn(email, password)
    if (error) {
      setError('Credenciales incorrectas. Verifica tu correo y contraseña.')
    }
    setLoading(false)
  }

  const handleResetRequest = async (e: FormEvent) => {
    e.preventDefault()
    setResetMessage(null)
    setResetLoading(true)

    const { error } = await supabase.auth.resetPasswordForEmail(resetEmail, {
      redirectTo: window.location.origin,
    })

    if (error) {
      setResetMessage({ type: 'error', text: error.message })
    } else {
      setResetMessage({
        type: 'success',
        text: 'Si el correo existe, recibirás un enlace para restablecer tu contraseña.',
      })
    }
    setResetLoading(false)
  }

  const handleResetConfirm = async (e: FormEvent) => {
    e.preventDefault()
    setConfirmMessage(null)

    if (newPassword.length < 6) {
      setConfirmMessage({ type: 'error', text: 'La contraseña debe tener al menos 6 caracteres.' })
      return
    }
    if (newPassword !== confirmPassword) {
      setConfirmMessage({ type: 'error', text: 'Las contraseñas no coinciden.' })
      return
    }

    setConfirmLoading(true)
    const { error } = await supabase.auth.updateUser({ password: newPassword })

    if (error) {
      setConfirmMessage({ type: 'error', text: error.message })
    } else {
      setConfirmMessage({ type: 'success', text: 'Contraseña actualizada. Ahora puedes iniciar sesión.' })
      setTimeout(() => {
        setView('login')
        setConfirmMessage(null)
        setNewPassword('')
        setConfirmPassword('')
        window.location.hash = ''
      }, 2000)
    }
    setConfirmLoading(false)
  }

  const MessageBox = ({ message }: { message: { type: 'success' | 'error'; text: string } }) => (
    <div className={`flex items-center gap-2 p-3 rounded-lg text-sm ${
      message.type === 'success'
        ? 'bg-green-50 border border-green-200 text-green-700'
        : 'bg-red-50 border border-red-200 text-red-700'
    }`}>
      {message.type === 'success'
        ? <CheckCircle className="h-4 w-4 flex-shrink-0" />
        : <AlertCircle className="h-4 w-4 flex-shrink-0" />}
      {message.text}
    </div>
  )

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-blue-600 text-white mb-4">
            {view === 'login' ? <LogIn className="h-8 w-8" /> : <Lock className="h-8 w-8" />}
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Alvarado Proveedora</h1>
          <p className="text-gray-500 mt-1">
            {view === 'login' && 'Inicia sesión para continuar'}
            {view === 'reset-request' && 'Recupera tu contraseña'}
            {view === 'reset-confirm' && 'Establece tu nueva contraseña'}
          </p>
        </div>

        {/* LOGIN */}
        {view === 'login' && (
          <form onSubmit={handleLogin} className="bg-white rounded-xl shadow-sm border p-6 space-y-4">
            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                {error}
              </div>
            )}
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                Correo electrónico
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-shadow"
                placeholder="correo@ejemplo.com"
              />
            </div>
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">
                Contraseña
              </label>
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-shadow"
                placeholder="••••••••"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? 'Ingresando...' : 'Iniciar sesión'}
            </button>
            <button
              type="button"
              onClick={() => { setView('reset-request'); setResetMessage(null); setResetEmail(email) }}
              className="w-full text-sm text-blue-600 hover:text-blue-700 hover:underline transition-colors"
            >
              ¿Olvidaste tu contraseña?
            </button>
          </form>
        )}

        {/* SOLICITAR RESET */}
        {view === 'reset-request' && (
          <form onSubmit={handleResetRequest} className="bg-white rounded-xl shadow-sm border p-6 space-y-4">
            <p className="text-sm text-gray-600">
              Ingresa tu correo y te enviaremos un enlace para restablecer tu contraseña.
            </p>
            {resetMessage && <MessageBox message={resetMessage} />}
            <div>
              <label htmlFor="resetEmail" className="block text-sm font-medium text-gray-700 mb-1">
                Correo electrónico
              </label>
              <input
                id="resetEmail"
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-shadow"
                placeholder="correo@ejemplo.com"
              />
            </div>
            <button
              type="submit"
              disabled={resetLoading}
              className="w-full py-2.5 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {resetLoading ? 'Enviando...' : 'Enviar enlace'}
            </button>
            <button
              type="button"
              onClick={() => setView('login')}
              className="w-full flex items-center justify-center gap-1 text-sm text-gray-600 hover:text-gray-900 transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              Volver al inicio de sesión
            </button>
          </form>
        )}

        {/* CONFIRMAR NUEVA CONTRASEÑA */}
        {view === 'reset-confirm' && (
          <form onSubmit={handleResetConfirm} className="bg-white rounded-xl shadow-sm border p-6 space-y-4">
            {confirmMessage && <MessageBox message={confirmMessage} />}
            <div>
              <label htmlFor="newPassword" className="block text-sm font-medium text-gray-700 mb-1">
                Nueva contraseña
              </label>
              <input
                id="newPassword"
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-shadow"
                placeholder="••••••••"
              />
            </div>
            <div>
              <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700 mb-1">
                Confirmar contraseña
              </label>
              <input
                id="confirmPassword"
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-shadow"
                placeholder="••••••••"
              />
            </div>
            <button
              type="submit"
              disabled={confirmLoading}
              className="w-full py-2.5 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {confirmLoading ? 'Actualizando...' : 'Cambiar contraseña'}
            </button>
            <button
              type="button"
              onClick={() => { setView('login'); window.location.hash = '' }}
              className="w-full flex items-center justify-center gap-1 text-sm text-gray-600 hover:text-gray-900 transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              Volver al inicio de sesión
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
