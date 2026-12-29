import { useMemo } from 'react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { inRange } from '../../utils/dateUtils'
import { fmt } from '../../utils/formatters'

const nextHour = h => (h + 1) % 24

const HourTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="bg-white border border-gray-200 rounded-lg shadow-lg px-3 py-2 text-xs space-y-1">
      <p className="font-semibold text-gray-700">Das {d.hour}h às {nextHour(d.hour)}h</p>
      <p className="text-gray-600"><strong className="text-gray-800">{d.vendas}</strong> {d.vendas === 1 ? 'venda' : 'vendas'}</p>
      <p className="text-gray-600">Comissão: <strong className="text-gray-800">{fmt.brl(d.comissao)}</strong></p>
    </div>
  )
}

// Vendas da oferta somadas por hora do dia (São Paulo), no período escolhido. Só conta venda que tem horário.
export default function SalesByHourChart({ productRows, range }) {
  const { hours, withTime, total } = useMemo(() => {
    const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, label: `${hour}h`, vendas: 0, comissao: 0 }))
    let withTime = 0, total = 0
    ;(productRows || []).forEach(r => {
      if (!inRange(r.date, range.start, range.end)) return
      total++
      if (!r.time) return
      const h = hours[parseInt(r.time, 10)]
      if (!h) return
      withTime++
      h.vendas++
      h.comissao += r.comissao || 0
    })
    return { hours, withTime, total }
  }, [productRows, range])

  const max  = Math.max(...hours.map(h => h.vendas))
  const best = hours.filter(h => h.vendas === max)

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
      <p className="text-sm font-semibold text-gray-700">Vendas por Hora</p>
      <p className="text-[11px] text-gray-400 mb-3">
        {withTime > 0
          ? <>
              {withTime} de {total} vendas do período têm horário
              {withTime >= 10 && best.length <= 3 && <> · Mais vendas: <strong className="text-gray-600">{best.map(b => `${b.hour}h às ${nextHour(b.hour)}h`).join(', ')}</strong></>}
            </>
          : 'Horário de São Paulo, todos os produtos da oferta'}
      </p>
      {withTime === 0 ? (
        <p className="py-10 text-center text-xs text-gray-400">
          Nenhuma venda com horário neste período. O horário é gravado nas vendas a partir de 29/12/2026.
        </p>
      ) : (
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={hours} margin={{ top: 8, right: 8, left: -20, bottom: 0 }} barCategoryGap="20%">
            <CartesianGrid vertical={false} stroke="#f0f0f0" />
            <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#6b7280' }} tickLine={false} axisLine={{ stroke: '#e5e7eb' }} interval="preserveStartEnd" />
            <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#6b7280' }} tickLine={false} axisLine={false} />
            <Tooltip content={<HourTooltip />} cursor={{ fill: '#f3f4f6' }} />
            <Bar dataKey="vendas" fill="#6366f1" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  )
}
