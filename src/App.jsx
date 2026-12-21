import { useEffect } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAuth } from './hooks/useAuth'
import { pullRemoteChanges, flushPending } from './services/cloudSync'
import Layout from './components/Layout'
import Login from './pages/Login'
import Overview from './pages/Overview'
import OffersOverview from './pages/OffersOverview'
import OfferDetail from './pages/OfferDetail'
import Settings from './pages/Settings'
import Debug from './pages/Debug'
import Tarefas from './pages/Tarefas'

export default function App() {
  const { status, error, login, signUp, logout, retry } = useAuth()

  // Ao sair da tela: salva na hora. Ao voltar: traz o que mudou em outro aparelho.
  useEffect(() => {
    if (status !== 'ready') return
    async function onVisibility() {
      if (document.visibilityState === 'hidden') { flushPending(); return }
      if (await pullRemoteChanges()) window.location.reload()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [status])

  if (status === 'loading' || status === 'syncing') {
    return (
      <div className="min-h-screen bg-gray-900 flex flex-col items-center justify-center gap-3 text-gray-300">
        <Loader2 className="w-7 h-7 animate-spin text-blue-500" />
        <p className="text-sm">{status === 'syncing' ? 'Carregando seus dados...' : 'Carregando...'}</p>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
        <div className="max-w-sm w-full bg-gray-800 border border-gray-700 rounded-2xl p-6 text-center space-y-4">
          <p className="text-sm text-red-300">{error}</p>
          <div className="flex gap-2 justify-center">
            <button onClick={retry} className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2 rounded-lg">Tentar de novo</button>
            <button onClick={logout} className="bg-gray-700 hover:bg-gray-600 text-gray-200 text-sm px-4 py-2 rounded-lg">Sair</button>
          </div>
        </div>
      </div>
    )
  }

  if (status !== 'ready') {
    return <Login onLogin={login} onSignUp={signUp} />
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout onLogout={logout} />}>
          {/* key diferente: sem isso o React reaproveita a tela e mistura filtros/dados entre as duas abas */}
          <Route path="/" element={<Overview key="main" />} />
          <Route path="/em-teste" element={<Overview key="testing" testing />} />
          <Route path="/ofertas" element={<OffersOverview />} />
          <Route path="/oferta" element={<OfferDetail />} />
          <Route path="/config" element={<Settings />} />
          <Route path="/debug"    element={<Debug />} />
          <Route path="/tarefas" element={<Tarefas />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
