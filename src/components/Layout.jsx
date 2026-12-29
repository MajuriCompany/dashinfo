import { Outlet, NavLink, useLocation } from 'react-router-dom'
import { LayoutDashboard, TrendingUp, BarChart2, Settings, RefreshCw, Bug, LogOut, ClipboardList, FlaskConical, Menu, X } from 'lucide-react'
import { createContext, useEffect, useState } from 'react'

export const RefreshContext = createContext(null)

const NAV = [
  { to: '/',        label: 'Visão Geral',   Icon: LayoutDashboard },
  { to: '/em-teste', label: 'Ofertas em teste', Icon: FlaskConical },
  { to: '/ofertas', label: 'Todas Ofertas', Icon: BarChart2 },
  { to: '/oferta',  label: 'Por Oferta',    Icon: TrendingUp },
  { to: '/tarefas', label: 'Tarefas',        Icon: ClipboardList },
  { to: '/config',  label: 'Configurações', Icon: Settings },
  { to: '/debug',   label: 'Debug',         Icon: Bug },
]

export default function Layout({ onLogout }) {
  const [refreshFn, setRefreshFn] = useState(null)
  const [loading, setLoading]     = useState(false)
  const [menuOpen, setMenuOpen]   = useState(false) // só no celular: no computador o menu é fixo
  const { pathname }              = useLocation()
  const current                   = NAV.find(n => n.to === pathname)

  // Trocou de tela: fecha o menu e volta pro topo
  useEffect(() => { setMenuOpen(false); window.scrollTo(0, 0) }, [pathname])

  // Menu aberto: Esc fecha e a página de trás não rola
  useEffect(() => {
    if (!menuOpen) return
    const onKey = e => { if (e.key === 'Escape') setMenuOpen(false) }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, [menuOpen])

  async function handleRefresh() {
    if (refreshFn) {
      setLoading(true)
      await refreshFn()
      setLoading(false)
    }
  }

  return (
    <RefreshContext.Provider value={{ setRefreshFn }}>
      <div className="min-h-screen md:flex">
        {/* Barra do topo (celular) */}
        <header className="md:hidden sticky top-0 z-40 flex items-center gap-1 bg-gray-900 text-white px-1 h-14">
          <button onClick={() => setMenuOpen(true)} aria-label="Abrir menu" aria-expanded={menuOpen} className="w-11 h-11 flex items-center justify-center rounded-lg active:bg-gray-800">
            <Menu className="w-5 h-5" />
          </button>
          <p className="flex-1 min-w-0 truncate text-sm font-semibold">{current?.label || 'Dashboard'}</p>
          <button onClick={handleRefresh} disabled={loading} aria-label="Atualizar dados" className="w-11 h-11 flex items-center justify-center rounded-lg text-gray-300 active:bg-gray-800 disabled:opacity-50">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </header>

        {menuOpen && <div className="md:hidden fixed inset-0 z-50 bg-black/50" onClick={() => setMenuOpen(false)} />}

        {/* Menu: gaveta no celular, coluna fixa no computador */}
        <aside className={`${menuOpen ? 'flex' : 'hidden'} md:flex fixed md:static inset-y-0 left-0 z-50 md:z-auto w-64 md:w-56 overflow-y-auto md:overflow-visible bg-gray-900 text-gray-100 flex-col shrink-0`}>
          <div className="p-4 border-b border-gray-700 flex items-start justify-between">
            <div>
              <h1 className="font-bold text-sm leading-tight">Dashboard<br />Infoprodutos</h1>
              <p className="text-gray-400 text-xs mt-1">Mercado Hispânico</p>
            </div>
            <button onClick={() => setMenuOpen(false)} aria-label="Fechar menu" className="md:hidden w-11 h-11 -mt-2 -mr-2 flex items-center justify-center rounded-lg text-gray-400 active:bg-gray-800">
              <X className="w-5 h-5" />
            </button>
          </div>
          <nav className="flex-1 p-3 space-y-1">
            {NAV.map(({ to, label, Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-2 px-3 py-3 md:py-2 rounded-lg text-sm transition-colors ${
                    isActive ? 'bg-blue-700 text-white' : 'text-gray-300 hover:bg-gray-800'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="p-3 border-t border-gray-700 space-y-1">
            <button
              onClick={handleRefresh}
              disabled={loading}
              className="flex items-center gap-2 w-full px-3 py-3 md:py-2 rounded-lg text-sm text-gray-300 hover:bg-gray-800 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Atualizar dados
            </button>
            <button
              onClick={onLogout}
              className="flex items-center gap-2 w-full px-3 py-3 md:py-2 rounded-lg text-sm text-gray-400 hover:bg-gray-800 hover:text-red-400"
            >
              <LogOut className="w-4 h-4" />
              Sair
            </button>
          </div>
        </aside>

        {/* Main */}
        <main className="flex-1 min-w-0 md:overflow-auto p-3 md:p-6">
          <Outlet />
        </main>
      </div>
    </RefreshContext.Provider>
  )
}
