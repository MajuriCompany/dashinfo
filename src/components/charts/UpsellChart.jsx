import { useMemo } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, LabelList } from 'recharts'
import { inRange } from '../../utils/dateUtils'
import { fmt } from '../../utils/formatters'
import { useIsMobile } from '../../hooks/useIsMobile'

const COLORS = ['#6366f1','#10b981','#f59e0b','#ef4444','#8b5cf6','#06b6d4','#f97316','#84cc16']

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  const d = payload[0]?.payload
  return (
    <div className="bg-white border border-gray-200 rounded-lg shadow-lg px-3 py-2 text-xs space-y-1">
      <p className="font-semibold text-gray-700 max-w-[200px] truncate">{label}</p>
      {d?.isFront
        ? <p className="text-indigo-600">% das vendas: <strong>{d?.pctVendas?.toFixed(1)}%</strong></p>
        : <p className="text-indigo-600">Conv. de front: <strong>{d?.pctVendas?.toFixed(1)}%</strong> ({d?.vendas} de {d?.frontVendas})</p>
      }
      <p className="text-emerald-600">Faturamento: <strong>{fmt.brl(d?.faturamento)}</strong> ({d?.pctFat?.toFixed(1)}%)</p>
    </div>
  )
}

export default function UpsellChart({ productRows, range }) {
  const mobile = useIsMobile()
  const data = useMemo(() => {
    if (!productRows?.length) return []
    const filtered = productRows.filter(r => inRange(r.date, range.start, range.end))
    if (!filtered.length) return []

    const agg = {}
    filtered.forEach(r => {
      if (!agg[r.product]) agg[r.product] = { product: r.product, vendas: 0, faturamento: 0, isFront: r.isFront }
      agg[r.product].vendas++
      agg[r.product].faturamento += r.faturamento || 0
    })

    const items      = Object.values(agg)
    const totalVendas = items.reduce((s, p) => s + p.vendas, 0)
    const totalFat   = items.reduce((s, p) => s + p.faturamento, 0)
    // vendas front = base para calcular conversão dos upsells
    const frontVendas = items.filter(p => p.isFront).reduce((s, p) => s + p.vendas, 0)

    return items
      .map(p => ({
        ...p,
        name: p.product,
        // Front: % do total de vendas | Upsell: conversão de front (upsell/front × 100)
        pctVendas: p.isFront
          ? (totalVendas > 0 ? (p.vendas / totalVendas) * 100 : 0)
          : (frontVendas > 0 ? (p.vendas / frontVendas) * 100 : 0),
        pctFat:      totalFat > 0 ? (p.faturamento / totalFat) * 100 : 0,
        totalVendas,
        totalFat,
        frontVendas,
      }))
      .sort((a, b) => b.pctVendas - a.pctVendas)
  }, [productRows, range])

  if (!data.length) return null

  const totalVendas = data[0]?.totalVendas || 0
  const totalFat    = data[0]?.totalFat    || 0

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 mb-3">
        <div>
          <p className="text-sm font-semibold text-gray-700">Breakdown por Produto</p>
          <p className="text-[11px] text-gray-400">{totalVendas} vendas · {fmt.brl(totalFat)} faturado</p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-gray-500">
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-indigo-500 shrink-0" />% Vend. / Conv.</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 shrink-0" />% Faturamento</span>
        </div>
      </div>

      <ResponsiveContainer width="100%" height={Math.max(120, data.length * 52)}>
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 0, right: mobile ? 36 : 48, left: mobile ? 0 : 8, bottom: 0 }}
          barCategoryGap="30%"
          barGap={3}
        >
          <XAxis type="number" domain={[0, 100]} tickFormatter={v => `${v}%`} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
          <YAxis
            type="category"
            dataKey="name"
            width={mobile ? 104 : 160}
            tick={{ fontSize: 10, fill: '#6b7280' }}
            tickLine={false}
            axisLine={false}
            tickFormatter={v => (n => v.length > n ? v.slice(0, n - 1) + '…' : v)(mobile ? 17 : 22)}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: '#f9fafb' }} />
          <Bar dataKey="pctVendas" name="% Vend. / Conv." radius={[0, 3, 3, 0]}>
            {data.map((d, i) => <Cell key={i} fill={d.isFront ? '#6366f1' : '#a5b4fc'} />)}
            <LabelList dataKey="pctVendas" position="right" formatter={v => `${v.toFixed(0)}%`} style={{ fontSize: 10, fill: '#6b7280' }} />
          </Bar>
          <Bar dataKey="pctFat" name="% Faturamento" radius={[0, 3, 3, 0]}>
            {data.map((d, i) => <Cell key={i} fill={d.isFront ? '#10b981' : '#6ee7b7'} />)}
            <LabelList dataKey="pctFat" position="right" formatter={v => `${v.toFixed(0)}%`} style={{ fontSize: 10, fill: '#6b7280' }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>

      {/* Tabela resumo */}
      <div className="mt-3 border-t border-gray-100 pt-3 space-y-2">
        {data.map((p, i) => (
          <div key={p.product} className="flex flex-wrap sm:flex-nowrap items-center gap-x-2 gap-y-0.5 text-xs">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: p.isFront ? COLORS[0] : COLORS[(i % (COLORS.length - 1)) + 1] }}
            />
            <span className="flex-1 min-w-0 text-gray-700 truncate" title={p.product}>{p.product}</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${p.isFront ? 'bg-indigo-50 text-indigo-600' : 'bg-gray-100 text-gray-500'}`}>
              {p.isFront ? 'Front' : 'Up/Bump'}
            </span>
            {/* No celular os números vão pra linha de baixo do nome */}
            <span className="basis-full h-0 sm:hidden" />
            <span className="text-gray-500 ml-4 sm:ml-0 w-14 sm:w-16 text-right">{p.vendas} vend.</span>
            <span className="font-semibold text-indigo-600 flex-1 sm:flex-none sm:w-14 text-right whitespace-nowrap sm:whitespace-normal">
              {p.isFront ? `${p.pctVendas.toFixed(1)}%` : `conv. ${p.pctVendas.toFixed(1)}%`}
            </span>
            <span className="text-gray-500 w-20 text-right">{fmt.brl(p.faturamento)}</span>
            <span className="font-semibold text-emerald-600 w-10 text-right">{p.pctFat.toFixed(1)}%</span>
          </div>
        ))}
      </div>
    </div>
  )
}
