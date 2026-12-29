import { useState } from 'react'
import { Calendar } from 'lucide-react'
import { getPresetRange } from '../utils/dateUtils'

const PRESETS = [
  { key: 'today',      label: 'Hoje' },
  { key: 'yesterday',  label: 'Ontem' },
  { key: 'mes_atual',   label: 'Mês atual' },
  { key: 'mes_passado', label: 'Mês passado' },
  { key: 'this_week',   label: 'Esta semana' },
  { key: 'last_7',     label: 'Últimos 7 dias' },
  { key: 'last_14',    label: 'Últimos 14 dias' },
  { key: 'last_30',    label: 'Últimos 30 dias' },
  { key: 'custom',     label: 'Personalizado' },
]

export default function DateFilter({ onChange, initial = 'mes_atual' }) {
  const [active, setActive]   = useState(initial) // tem que ser o mesmo período que a tela abre
  const [custom, setCustom]   = useState({ start: '', end: '' })
  const [showCustom, setShowCustom] = useState(false)

  function selectPreset(key) {
    setActive(key)
    if (key === 'custom') {
      setShowCustom(true)
    } else {
      setShowCustom(false)
      onChange(getPresetRange(key))
    }
  }

  function applyCustom() {
    if (!custom.start || !custom.end) return
    onChange({
      start: new Date(custom.start + 'T00:00:00'),
      end:   new Date(custom.end   + 'T23:59:59'),
    })
    setShowCustom(false)
  }

  return (
    <div className="bg-white rounded-lg shadow-sm p-3">
      {/* No celular os períodos ficam numa linha só, que rola pro lado */}
      <div className="flex sm:flex-wrap items-center gap-2 overflow-x-auto sm:overflow-visible -mx-3 px-3 sm:mx-0 sm:px-0 no-scrollbar">
      <Calendar className="hidden sm:block w-4 h-4 text-gray-400 shrink-0" />
      {PRESETS.map(p => (
        <button
          key={p.key}
          onClick={() => selectPreset(p.key)}
          className={`shrink-0 px-3 py-2 sm:py-1 rounded-full text-xs font-medium transition-colors ${
            active === p.key
              ? 'bg-blue-600 text-white'
              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          {p.label}
        </button>
      ))}
      </div>
      {showCustom && (
        <div className="flex flex-wrap items-center gap-2 mt-3 sm:mt-2">
          <input
            type="date"
            className="border rounded px-2 py-1 text-xs"
            value={custom.start}
            onChange={e => setCustom(p => ({ ...p, start: e.target.value }))}
          />
          <span className="text-gray-400 text-xs">até</span>
          <input
            type="date"
            className="border rounded px-2 py-1 text-xs"
            value={custom.end}
            onChange={e => setCustom(p => ({ ...p, end: e.target.value }))}
          />
          <button
            onClick={applyCustom}
            className="px-3 py-1 bg-blue-600 text-white rounded text-xs font-medium"
          >
            Aplicar
          </button>
        </div>
      )}
    </div>
  )
}
