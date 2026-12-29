import { useMemo } from 'react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { inRange } from '../../utils/dateUtils'
import { fmt } from '../../utils/formatters'

const BLOCKS = [
  { name: 'Madrugada', from: 0,  label: '0h às 6h' },
  { name: 'Manhã',     from: 6,  label: '6h às 12h' },
  { name: 'Tarde',     from: 12, label: '12h às 18h' },
  { name: 'Noite',     from: 18, label: '18h à 0h' },
]

const hourLabel = h => (h === 23 ? '23h à 0h' : `${h}h às ${h + 1}h`)
const plural    = n => `${fmt.num(n)} ${n === 1 ? 'venda' : 'vendas'}`

const HourTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="bg-white border border-gray-200 rounded-lg shadow-lg px-3 py-2 text-xs space-y-1">
      <p className="font-semibold text-gray-700">{hourLabel(d.hour)}</p>
      <p className="text-gray-600"><strong className="text-gray-800">{plural(d.vendas)}</strong> ({fmt.pct(d.pct, 0)})</p>
      <p className="text-gray-600">Comissão: <strong className="text-gray-800">{fmt.brl(d.comissao)}</strong></p>
    </div>
  )
}

// Vendas da oferta somadas por hora do dia (São Paulo), no período do filtro. Só conta venda que tem horário.
export default function SalesByHourChart({ productRows, range }) {
  const { hours, blocks, withTime, total } = useMemo(() => {
    const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, label: `${hour}h`, vendas: 0, comissao: 0 }))
    let withTime = 0, total = 0
    ;(productRows || []).forEach(r => {
      if (!inRange(r.date, range.start, range.end)) return
      total++
      const h = r.time ? hours[parseInt(r.time, 10)] : null
      if (!h) return
      withTime++
      h.vendas++
      h.comissao += r.comissao || 0
    })
    const pct = n => (withTime > 0 ? (n / withTime) * 100 : 0)
    hours.forEach(h => { h.pct = pct(h.vendas) })
    const blocks = BLOCKS.map(b => {
      const vendas = hours.slice(b.from, b.from + 6).reduce((s, h) => s + h.vendas, 0)
      return { ...b, vendas, pct: pct(vendas) }
    })
    return { hours, blocks, withTime, total }
  }, [productRows, range])

  const max      = Math.max(...hours.map(h => h.vendas))
  const topBlock = Math.max(...blocks.map(b => b.vendas))

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
      <p className="text-sm font-semibold text-gray-700">Vendas por Hora</p>
      <p className="text-[11px] text-gray-400 mb-3">
        {withTime === 0 ? 'Segue o período escolhido no filtro. Horário de São Paulo.'
          : withTime === total ? `${plural(total)} no período escolhido`
          : `${fmt.num(withTime)} de ${plural(total)} do período têm horário. O horário começou a ser gravado em 29/12/2026, às 11h.`}
      </p>
      {withTime === 0 ? (
        <p className="py-10 text-center text-xs text-gray-400">
          Nenhuma venda com horário neste período. O horário começou a ser gravado em 29/12/2026, às 11h.
        </p>
      ) : (
        <>
          {/* Blocos de 6 horas */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mb-4">
            {blocks.map(b => (
              <div key={b.name} className={`rounded-lg border px-3 py-2.5 ${b.vendas === topBlock ? 'border-indigo-200 bg-indigo-50' : 'border-gray-100'}`}>
                <p className="text-[11px] text-gray-500"><strong className="text-gray-700">{b.name}</strong> · {b.label}</p>
                <p className="mt-0.5 text-lg font-bold text-gray-800">{fmt.pct(b.pct, 0)}</p>
                <p className="text-[11px] text-gray-500">{plural(b.vendas)}</p>
              </div>
            ))}
          </div>

          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={hours} margin={{ top: 8, right: 8, left: -20, bottom: 0 }} barCategoryGap="20%">
              <CartesianGrid vertical={false} stroke="#f0f0f0" />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#6b7280' }} tickLine={false} axisLine={{ stroke: '#e5e7eb' }} interval="preserveStartEnd" />
              <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#6b7280' }} tickLine={false} axisLine={false} />
              <Tooltip content={<HourTooltip />} cursor={{ fill: '#f3f4f6' }} />
              <Bar dataKey="vendas" fill="#6366f1" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>

          {/* Hora por hora: uma coluna por bloco no computador. Hora sem venda fica apagada */}
          <div className="mt-3 pt-3 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-x-6 gap-y-3">
            {blocks.map(b => (
              <div key={b.name} className={b.vendas === 0 ? 'hidden sm:block' : ''}>
                <p className="text-[11px] font-semibold text-gray-500 mb-1">{b.name}</p>
                {hours.slice(b.from, b.from + 6).map(h => (
                  <div key={h.hour} className={`flex items-center gap-2 py-0.5 text-xs ${h.vendas ? 'text-gray-700' : 'text-gray-300'}`}>
                    <span className="w-[4.5rem] shrink-0">{hourLabel(h.hour)}</span>
                    <div className="flex-1 h-1.5 rounded-full bg-gray-100">
                      <div className="h-full rounded-full bg-indigo-500" style={{ width: `${(h.vendas / max) * 100}%` }} />
                    </div>
                    <span className={`w-16 shrink-0 text-right ${h.vendas ? 'font-semibold' : ''}`}>{plural(h.vendas)}</span>
                    <span className="w-8 shrink-0 text-right">{fmt.pct(h.pct, 0)}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
