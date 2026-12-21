import { useState } from 'react'
import { Lock, Mail, Eye, EyeOff, Loader2 } from 'lucide-react'

export default function Login({ onLogin, onSignUp }) {
  const [mode, setMode]         = useState('login') // 'login' | 'signup'
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [error, setError]       = useState('')
  const [info, setInfo]         = useState('')
  const [busy, setBusy]         = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    if (!email || !password) { setError('Preencha e-mail e senha.'); return }
    setBusy(true); setError(''); setInfo('')
    if (mode === 'login') {
      const err = await onLogin(email, password)
      if (err) setError(err)
    } else {
      const res = await onSignUp(email, password)
      if (res.error) setError(res.error)
      else if (res.needsConfirm) {
        setInfo('Conta criada! Abra o e-mail de confirmação que enviamos e depois volte aqui para entrar.')
        setMode('login')
      }
    }
    setBusy(false)
  }

  function switchMode() {
    setMode(m => (m === 'login' ? 'signup' : 'login'))
    setError(''); setInfo('')
  }

  const inputCls = 'w-full bg-gray-700 border border-gray-600 rounded-lg pl-9 py-2.5 text-base sm:text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500'

  return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-blue-600 rounded-2xl mb-4">
            <Lock className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white">Dashboard Infoprodutos</h1>
          <p className="text-gray-400 text-sm mt-1">Mercado Hispânico</p>
        </div>

        <div className="bg-gray-800 rounded-2xl p-6 shadow-xl border border-gray-700">
          <h2 className="text-sm font-semibold text-gray-300 mb-5">
            {mode === 'login' ? 'Entrar na sua conta' : 'Criar conta'}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="text-xs text-gray-400 block mb-1">E-mail</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="seu@email.com"
                  value={email}
                  onChange={e => { setEmail(e.target.value); setError('') }}
                  className={inputCls + ' pr-3'}
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-gray-400 block mb-1">Senha</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                <input
                  type={showPass ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={e => { setPassword(e.target.value); setError('') }}
                  className={inputCls + ' pr-10'}
                />
                <button
                  type="button"
                  onClick={() => setShowPass(p => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p className="text-red-400 text-xs bg-red-900/30 border border-red-800 rounded-lg px-3 py-2">{error}</p>
            )}
            {info && (
              <p className="text-green-300 text-xs bg-green-900/30 border border-green-800 rounded-lg px-3 py-2">{info}</p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold py-2.5 rounded-lg text-sm transition-colors inline-flex items-center justify-center gap-2"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'login' ? 'Entrar' : 'Criar conta'}
            </button>
          </form>

          <button onClick={switchMode} className="w-full text-center text-xs text-blue-400 hover:text-blue-300 mt-4">
            {mode === 'login' ? 'Não tem conta? Criar conta' : 'Já tem conta? Entrar'}
          </button>
        </div>

        <p className="text-center text-xs text-gray-600 mt-4">
          Seus dados ficam salvos na nuvem e abrem em qualquer aparelho
        </p>
      </div>
    </div>
  )
}
