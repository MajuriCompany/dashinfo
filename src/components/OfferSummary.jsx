import { useMemo } from 'react'
import { buildSummary } from '../utils/offerSummary'
import { fmt } from '../utils/formatters'

const TONE = { good: 'text-green-600', bad: 'text-red-600', same: 'text-gray-400' }
const DOT  = { good: 'bg-green-500', bad: 'bg-red-500', same: 'bg-gray-300' }

const WORST_HINT = {
  cpc:           'o clique ficou mais caro. Comece pelo anúncio e pelo público.',
  cpc_ic:        'menos gente que clica está chegando no checkout. Comece pela página e pelo vídeo.',
  conv_checkout: 'menos gente que abre o checkout está comprando. Comece pelo checkout e pelo preço.',
}

const pct = d => `${Math.abs(d).toFixed(0)}%`

function Delta({ cmp }) {
  if (!cmp) return null
  return (
    <span className={`block text-[10px] font-semibold ${TONE[cmp.tone]}`}>
      {cmp.tone === 'same' ? '≈ igual' : `${cmp.delta > 0 ? '▲' : '▼'} ${pct(cmp.delta)}`}
    </span>
  )
}

function Sentence({ item, dayName, prevName }) {
  const { metric, enough, vs7, vsPrev } = item
  const f = fmt[metric.fmt]
  const vsPrevText = vsPrev && (vsPrev.tone === 'same'
    ? `Igual a ${prevName}.`
    : `Contra ${prevName}, ${vsPrev.delta > 0 ? 'subiu' : 'caiu'} ${pct(vsPrev.delta)}.`)
  return (
    <li className="flex items-start gap-2 text-xs text-gray-600">
      <span className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${DOT[enough && vs7 ? vs7.tone : 'same']}`} />
      <span>
        <strong className="text-gray-800">{metric.name}</strong>{' '}
        {!enough ? <>ainda com pouco dado {dayName.toLowerCase()} pra comparar.</>
          : !vs7 ? <>em {f(item.day)}, sem média de 7 dias pra comparar.</>
          : <>
              {vs7.tone === 'same' ? 'está na média' : <>está <strong className={TONE[vs7.tone]}>{vs7.word}</strong> que a média</>} dos 7 dias:{' '}
              {f(item.day)} contra {f(item.d7)}{vs7.tone !== 'same' && ` (${pct(vs7.delta)})`}. {vsPrevText}
            </>}
      </span>
    </li>
  )
}

// Tendência: últimos 3 dias contra a média de 7
function TrendLine({ items }) {
  const changed = items.filter(i => i.trend && i.trend.tone !== 'same')
  if (!items.some(i => i.trend)) return null
  return (
    <p className="text-xs text-gray-600">
      <strong className="text-gray-800">Últimos 3 dias contra a média de 7:</strong>{' '}
      {changed.length === 0 ? 'tudo na média.' : changed.map((i, n) => (
        <span key={i.metric.key}>
          {n > 0 && ', '}{i.metric.name} <span className={`font-semibold ${TONE[i.trend.tone]}`}>{pct(i.trend.delta)} {i.trend.word}</span>
        </span>
      ))}{changed.length > 0 && (changed.length < items.length ? '. O resto está na média.' : '.')}
    </p>
  )
}

// Não depende do período escolhido na tela: é sempre o dia de hoje contra os dias anteriores
export default function OfferSummary({ rows, aliquota }) {
  const s = useMemo(() => buildSummary(rows, aliquota), [rows, aliquota])

  if (!s) {
    return (
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
        <p className="text-sm font-semibold text-gray-700">Resumo de Hoje</p>
        <p className="text-xs text-gray-400 mt-1">Esta oferta não teve cliques hoje nem ontem.</p>
      </div>
    )
  }

  const dayName  = s.isToday ? 'Hoje' : 'Ontem'
  const prevName = s.isToday ? 'ontem' : 'anteontem'
  const funnel   = s.items.filter(i => ['cpc', 'cpc_ic', 'cpi', 'conv_checkout'].includes(i.metric.key))

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 space-y-4">
      <div>
        <p className="text-sm font-semibold text-gray-700">Resumo de {dayName}</p>
        <p className="text-[11px] text-gray-400">
          {!s.isToday && 'O gasto de hoje ainda não chegou, então a análise é de ontem. '}
          Comparado com os dias anteriores. Não muda com o filtro de período.
        </p>
      </div>

      <ul className="space-y-1.5">
        {funnel.map(i => <Sentence key={i.metric.key} item={i} dayName={dayName} prevName={prevName} />)}
      </ul>

      <TrendLine items={funnel} />

      {s.stepsCompared > 0 && (
        <p className={`text-xs rounded-lg px-3 py-2 border ${s.worst ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-green-50 border-green-200 text-green-900'}`}>
          <strong>Onde olhar:</strong>{' '}
          {s.worst ? WORST_HINT[s.worst.metric.key] : 'nada piorou contra a média dos 7 dias nas etapas que já têm dado suficiente.'}
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-[11px] sm:text-xs">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="text-left px-1.5 sm:px-3 py-2 text-gray-500">Métrica</th>
              {[dayName, prevName[0].toUpperCase() + prevName.slice(1), 'Média 3 dias', 'Média 7 dias'].map(h => (
                <th key={h} className="text-right px-1.5 sm:px-3 py-2 text-gray-500 sm:whitespace-nowrap align-bottom">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.items.map(i => {
              const f = fmt[i.metric.fmt]
              return (
                <tr key={i.metric.key} className="border-b align-top">
                  <td className="px-1.5 sm:px-3 py-2 font-medium text-gray-700">{i.metric.name}</td>
                  <td className="px-1.5 sm:px-3 py-2 text-right font-semibold text-gray-800">
                    {f(i.day)}
                    {i.enough ? <Delta cmp={i.vs7} /> : <span className="block text-[10px] text-gray-400">pouco dado</span>}
                  </td>
                  <td className="px-1.5 sm:px-3 py-2 text-right text-gray-600">{f(i.prev)}</td>
                  <td className="px-1.5 sm:px-3 py-2 text-right text-gray-600">{f(i.d3)}<Delta cmp={i.trend} /></td>
                  <td className="px-1.5 sm:px-3 py-2 text-right text-gray-600">{f(i.d7)}</td>
                </tr>
              )
            })}
            {[
              { name: 'Gasto por dia',          key: 'gasto',        f: fmt.brl },
              { name: 'Vendas (front) por dia', key: 'vendas_front', f: v => fmt.num(v, Number.isInteger(v) ? 0 : 1) },
            ].map(r => (
              <tr key={r.key} className="border-b last:border-0">
                <td className="px-1.5 sm:px-3 py-2 font-medium text-gray-700">{r.name}</td>
                <td className="px-1.5 sm:px-3 py-2 text-right font-semibold text-gray-800">{r.f(s.day[r.key])}</td>
                <td className="px-1.5 sm:px-3 py-2 text-right text-gray-600">{r.f(s.prev[r.key])}</td>
                <td className="px-1.5 sm:px-3 py-2 text-right text-gray-600">{r.f(s.d3.days ? s.d3[r.key] / s.d3.days : null)}</td>
                <td className="px-1.5 sm:px-3 py-2 text-right text-gray-600">{r.f(s.d7.days ? s.d7[r.key] / s.d7.days : null)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-[11px] text-gray-400">
        As setas comparam com a média de 7 dias; verde é melhor, vermelho é pior.
        {s.isToday && ' O dia ainda está em andamento: a venda entra na hora, mas cliques e checkouts chegam com atraso, então a conversão, o CPA e o ROI de hoje podem parecer melhores do que são.'}
      </p>
    </div>
  )
}
