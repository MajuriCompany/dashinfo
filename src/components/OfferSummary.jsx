import { useMemo, useState } from 'react'
import { VIEWS, buildSummary, buildDays } from '../utils/offerSummary'
import { fmt } from '../utils/formatters'

const show = { ...fmt, num1: v => (v == null ? '—' : fmt.num(v, Number.isInteger(v) ? 0 : 1)) }

const CHIP = {
  good:    'bg-green-50 text-green-700',
  bad:     'bg-red-50 text-red-700',
  neutral: 'bg-blue-50 text-blue-700',
  same:    'bg-gray-100 text-gray-500',
}
const BANNER = {
  good: 'bg-green-50 border-green-200 text-green-900',
  bad:  'bg-red-50 border-red-200 text-red-900',
  same: 'bg-gray-50 border-gray-200 text-gray-800',
}

// verba_CPA → título
const TITLES = {
  zero:      'Gastou e não teve nenhuma venda',
  up_up:     'Aumentou a verba e a venda ficou mais cara',
  up_same:   'Aumentou a verba e o custo por venda segurou',
  up_down:   'Aumentou a verba e a venda ficou mais barata',
  down_up:   'Diminuiu a verba e mesmo assim a venda ficou mais cara',
  down_same: 'Diminuiu a verba e o custo por venda ficou igual',
  down_down: 'Diminuiu a verba e a venda ficou mais barata',
  same_up:   'Verba parecida, mas a venda ficou mais cara',
  same_same: 'Verba e custo por venda estáveis',
  same_down: 'Verba parecida e a venda ficou mais barata',
}

const pct   = d => `${Math.abs(d).toFixed(0)}%`
const short = d => fmt.date(d).slice(0, 5)
const span  = w => (short(w.start) === short(w.last) ? short(w.last) : `${short(w.start)} a ${short(w.last)}`)

function moved(item) {
  const f = show[item.metric.fmt]
  const verb = item.tone === 'same' ? 'ficou igual' : `${item.delta > 0 ? 'subiu' : 'caiu'} ${pct(item.delta)}`
  return `${verb} (${f(item.before)} → ${f(item.value)})`
}

function Verdict({ v }) {
  return (
    <div className={`rounded-lg border px-4 py-3 ${BANNER[v.tone]}`}>
      <p className="text-sm font-bold">{TITLES[v.kind]}</p>
      <p className="text-xs mt-1 leading-relaxed">
        Verba por dia: {moved(v.gasto)}.
        {v.vendas.state === 'ok' && <> Vendas por dia: {moved(v.vendas)}.</>}
        {v.cpa && <> CPA: {moved(v.cpa)}.</>}
      </p>
      {v.cause && (
        <p className="text-xs mt-1 leading-relaxed">
          <strong>O que mais pesou:</strong> {v.cause.metric.name} {moved(v.cause)}.
        </p>
      )}
      {v.few && <p className="text-[11px] mt-1 opacity-75">Teve pouca venda nesse período, então pode ser só oscilação.</p>}
    </div>
  )
}

function Tile({ item }) {
  const f = show[item.metric.fmt]
  const note = { few: 'pouco dado', nobase: 'sem período anterior', partial: 'até agora' }[item.state]
  return (
    <div className="rounded-lg border border-gray-100 px-3 py-2.5">
      <p className="text-[11px] text-gray-500 leading-tight">{item.metric.name}</p>
      <p className="text-lg font-bold text-gray-800 mt-0.5">{f(item.value)}</p>
      <span className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[11px] font-semibold ${CHIP[note ? 'same' : item.tone]}`}>
        {note || (item.tone === 'same' ? 'igual' : `${item.delta > 0 ? '▲' : '▼'} ${pct(item.delta)} ${item.word}`)}
      </span>
      {item.state !== 'nobase' && <p className="text-[11px] text-gray-400 mt-1">antes: {f(item.before)}</p>}
    </div>
  )
}

function Tiles({ title, items }) {
  return (
    <div>
      <p className="text-xs font-semibold text-gray-600 mb-2">{title}</p>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {items.map(i => <Tile key={i.key} item={i} />)}
      </div>
    </div>
  )
}

function Days({ days }) {
  const max = Math.max(...days.map(d => d.gasto), 1)
  const cols = 'grid grid-cols-[2.6rem_1fr_2.8rem_3.9rem_2.8rem] sm:grid-cols-[4rem_1fr_5rem_6rem_5rem] gap-2 items-center'
  return (
    <div>
      <p className="text-xs font-semibold text-gray-600">Dia a dia: verba e resultado</p>
      <p className="text-[11px] text-gray-400 mb-2">A porcentagem mostra quanto a verba mudou contra o dia anterior.</p>
      <div className={`${cols} text-[11px] text-gray-400 pb-1.5 border-b border-gray-100`}>
        <span>Dia</span><span>Verba</span>
        <span className="text-right">Vendas</span><span className="text-right">CPA</span><span className="text-right">ROI</span>
      </div>
      {days.map(d => (
        <div key={+d.start} className={`${cols} py-2 text-xs border-b border-gray-50 last:border-0`}>
          <span className="font-medium text-gray-600">{d.isToday ? 'Hoje' : short(d.start)}</span>
          <div className="min-w-0">
            <p className="flex flex-wrap items-baseline gap-x-1.5">
              <span className="font-semibold text-gray-800">{fmt.brl(d.gasto)}</span>
              {d.change != null && Math.abs(d.change) >= 5 && (
                <span className="text-[10px] font-semibold text-blue-600">{d.change > 0 ? '▲' : '▼'} {pct(d.change)}</span>
              )}
              {d.isToday && <span className="text-[10px] text-gray-400">até agora</span>}
            </p>
            <div className="h-1.5 mt-1 rounded-full bg-gray-100">
              <div className={`h-full rounded-full ${d.isToday ? 'bg-blue-300' : 'bg-blue-500'}`} style={{ width: `${(d.gasto / max) * 100}%` }} />
            </div>
          </div>
          <span className="text-right font-semibold text-gray-800">{fmt.num(d.vendas_front)}</span>
          <span className="text-right text-gray-700">{fmt.brl(d.cpa)}</span>
          <span className={`text-right font-semibold ${d.gasto > 0 ? (d.roi >= 1 ? 'text-green-700' : 'text-red-600') : 'text-gray-400'}`}>{fmt.roi(d.roi)}</span>
        </div>
      ))}
    </div>
  )
}

// Não segue o filtro de período da tela: tem os próprios botões
export default function OfferSummary({ rows, aliquota }) {
  const [view, setView] = useState('d3')
  const s    = useMemo(() => buildSummary(rows, view, aliquota), [rows, view, aliquota])
  const days = useMemo(() => buildDays(rows, aliquota), [rows, aliquota])
  const i    = s.items

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-gray-700">Resumo da Oferta</p>
          <p className="text-[11px] text-gray-400">
            {span(s.a)} comparado com {s.b.start < s.b.last && ['hoje', 'ontem'].includes(view) ? 'a média de ' : ''}{span(s.b)}
          </p>
        </div>
        <div className="flex rounded-lg bg-gray-100 p-0.5">
          {VIEWS.map(v => (
            <button key={v.key} onClick={() => setView(v.key)}
              className={`flex-1 sm:flex-none px-3 py-2 sm:py-1 rounded-md text-xs font-semibold transition-colors ${view === v.key ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500'}`}>
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {s.a.days === 0 ? (
        <p className="text-xs text-gray-400 py-4 text-center">Sem verba nem venda nesse período.</p>
      ) : (
        <>
          {s.verdict && <Verdict v={s.verdict} />}
          {s.partial && (
            <p className="text-xs rounded-lg border border-amber-200 bg-amber-50 text-amber-900 px-4 py-2.5">
              O dia ainda não fechou. A venda entra na hora, mas o gasto e os checkouts chegam com atraso, então CPA, ROI e conversão podem parecer melhores do que são.
            </p>
          )}
          <Tiles title="Verba e resultado" items={[i.gasto_dia, i.vendas_dia, i.cpa, i.roi]} />
          <Tiles title="Do clique até a venda" items={[i.cpc, i.cpc_ic, i.cpi, i.conv_checkout]} />
        </>
      )}

      {days.some(d => d.days > 0) && <Days days={days} />}
      <p className="text-[11px] text-gray-400">Vendas contam só o produto principal (front).</p>
    </div>
  )
}
