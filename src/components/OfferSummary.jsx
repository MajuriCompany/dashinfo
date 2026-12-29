import { useMemo, useState } from 'react'
import { buildSummary, countRaised } from '../utils/offerSummary'
import { fmt } from '../utils/formatters'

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

const VERBA  = { up: 'Aumentou a verba', down: 'Diminuiu a verba', same: 'Manteve a verba' }
const RESULT = {
  up:   ['venda mais cara', 'text-red-600'],
  down: ['venda mais barata', 'text-green-700'],
  same: ['mesmo custo por venda', 'text-gray-500'],
  none: ['nenhuma venda', 'text-red-600'],
  back: ['voltou a vender', 'text-green-700'],
}

const pct    = d => `${Math.abs(d).toFixed(0)}%`
const short  = d => fmt.date(d).slice(0, 5)
const sales  = n => `${fmt.num(n)} ${n === 1 ? 'venda' : 'vendas'}`
const show   = (item, v) => (item.key === 'vendas_front' && v != null && !Number.isInteger(v) ? fmt.num(v, 1) : fmt[item.metric.fmt](v))
const value  = item => show(item, item.value)
const before = item => show(item, item.before)


function Chip({ item, words }) {
  if (item.state !== 'ok') return null
  return (
    <span className={`inline-block px-1.5 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap ${CHIP[item.tone]}`}>
      {item.tone === 'same' ? 'igual' : `${item.delta > 0 ? '▲' : '▼'} ${pct(item.delta)}${words ? ` ${item.word}` : ''}`}
    </span>
  )
}

const Note = ({ children }) => (
  <span className="inline-block px-1.5 py-0.5 rounded text-[11px] font-semibold bg-gray-100 text-gray-500">{children}</span>
)

// 7 dias: o número do dia contra a média da semana
function WeekTile({ item }) {
  const perDay = ['gasto', 'vendas_front'].includes(item.key)
  return (
    <div className="rounded-lg border border-gray-100 px-3 py-2.5">
      <p className="text-[11px] text-gray-500 leading-tight">{item.metric.name}</p>
      <p className="text-lg font-bold text-gray-800 mt-0.5 mb-1">{value(item)}</p>
      {item.state === 'ok' ? <Chip item={item} words /> : item.state !== 'nobase' && <Note>{item.state === 'partial' ? 'até agora' : 'pouco dado'}</Note>}
      {item.before != null && <p className="text-[11px] text-gray-400 mt-1">média da semana: {before(item)}{perDay && ' por dia'}</p>}
    </div>
  )
}

// 3 dias: o número do dia e, embaixo, cada um dos 2 dias antes dele (sem média)
function DaysTile({ metricKey, versus }) {
  const first = versus[0].items[metricKey]
  return (
    <div className="rounded-lg border border-gray-100 px-3 py-2.5">
      <p className="text-[11px] text-gray-500 leading-tight">{first.metric.name}</p>
      <p className="text-lg font-bold text-gray-800 mt-0.5 mb-1">{value(first)}</p>
      {first.state === 'partial' && <Note>até agora</Note>}
      {versus.map(v => {
        const item = v.items[metricKey]
        return (
          <div key={v.name} className="mt-1.5 sm:flex items-center gap-1 text-[11px]">
            <span className="text-gray-400">{v.name}:</span>
            <div className="flex flex-1 items-center justify-between gap-1 min-h-[1.4rem]">
              <span className="text-gray-600">{v.day.days === 0 ? '—' : before(item)}</span>
              {item.state === 'few' ? <Note>pouco dado</Note> : <Chip item={item} />}
            </div>
          </div>
        )
      })}
    </div>
  )
}

const feminine = word => word.replace('caro', 'cara').replace('barato', 'barata')
const against  = (cpa, name) => (cpa.tone === 'same' ? `custando o mesmo que ${name}` : `${feminine(cpa.word)} que ${name}`)

// lines: [{ name, cpa, cause }], só com o que dá pra comparar
function Banner({ dayName, today, lines, fallback }) {
  if (!lines.length) return <p className="text-xs text-gray-500">{fallback}</p>
  const tones  = new Set(lines.map(l => l.cpa.tone))
  const single = tones.size === 1
  const title  = single && lines.length > 1
    ? against(lines[0].cpa, lines.map(l => l.name).join(' e que '))
    : lines.map(l => against(l.cpa, l.name)).join(' e ')
  return (
    <div className={`rounded-lg border px-4 py-3 ${BANNER[single ? lines[0].cpa.tone : 'same']}`}>
      <p className="text-sm font-bold">{dayName} a venda {today ? 'está' : 'ficou'} {title}</p>
      <p className="text-xs mt-1 leading-relaxed">
        Custo por venda {dayName.toLowerCase()}: {value(lines[0].cpa)}.{' '}
        {lines.map(l => `${l.name.replace(/^a /, '').replace(/^./, x => x.toUpperCase())}: ${before(l.cpa)}${l.cpa.tone === 'same' ? '' : ` (${pct(l.cpa.delta)} de diferença)`}.`).join(' ')}
      </p>
      {lines.filter(l => l.cause).map(l => (
        <p key={l.name} className="text-xs mt-1 leading-relaxed">
          <strong>O que mais pesou{lines.length > 1 && ` contra ${l.name}`}:</strong> {l.cause.metric.name} em {value(l.cause)}, contra {before(l.cause)}.
        </p>
      ))}
    </div>
  )
}

function WeekDays({ days }) {
  const max  = Math.max(...days.map(d => d.gasto), 1)
  const cols = 'grid grid-cols-[2.6rem_1fr_2.8rem_3.9rem_2.8rem] sm:grid-cols-[4rem_1fr_5rem_6rem_5rem] gap-2 items-center'
  return (
    <div>
      <div className={`${cols} text-[11px] text-gray-400 pb-1.5 border-b border-gray-100`}>
        <span>Dia</span><span>Verba</span>
        <span className="text-right">Vendas</span><span className="text-right">CPA</span><span className="text-right">ROI</span>
      </div>
      {days.map(d => (
        <div key={+d.start} className="py-2 border-b border-gray-50 last:border-0">
          <div className={`${cols} text-xs`}>
            <span className="font-medium text-gray-600">{d.isToday ? 'Hoje' : short(d.start)}</span>
            <div className="min-w-0">
              <p className="flex flex-wrap items-baseline gap-x-1.5">
                <span className="font-semibold text-gray-800">{fmt.brl(d.gasto)}</span>
                {d.verba && d.verba !== 'same' && (
                  <span className="text-[10px] font-semibold text-blue-600">{d.delta > 0 ? '▲' : '▼'} {pct(d.delta)}</span>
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
          {d.verba && (
            <p className="mt-1 ml-[3.1rem] sm:ml-[4.5rem] text-[11px] text-gray-500">
              {VERBA[d.verba]}: <span className={`font-semibold ${RESULT[d.result][1]}`}>{RESULT[d.result][0]}</span>
            </p>
          )}
        </div>
      ))}
    </div>
  )
}

// Não segue o filtro de período da tela: tem os próprios botões
export default function OfferSummary({ rows, aliquota }) {
  const [view, setView] = useState('7')
  const s = useMemo(() => buildSummary(rows, aliquota), [rows, aliquota])
  const { name, today, day, week, versus, items } = s

  if (day.days === 0 && week.days === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
        <p className="text-sm font-semibold text-gray-700">Resumo da Oferta</p>
        <p className="text-xs text-gray-400 mt-1">Sem verba nem venda na última semana.</p>
      </div>
    )
  }

  const is3   = view === '3'
  const days  = is3 ? s.days3 : s.days
  const lines = (is3
    ? versus.map(v => ({ name: v.name, cpa: v.items.cpa, cause: v.cause }))
    : [{ name: 'a média da semana', cpa: items.cpa, cause: s.cause }]
  ).filter(l => l.cpa.state === 'ok')
  const hasBase = is3 ? versus.some(v => v.day.days > 0) : week.days > 0

  const raised = countRaised(days)
  const parts  = [
    raised.worse  && `em ${raised.worse} a venda piorou`,
    raised.better && `em ${raised.better} a venda melhorou`,
    raised.same   && `em ${raised.same} ficou igual`,
  ].filter(Boolean)

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-gray-700">
            {name} contra {is3 ? versus.map(v => v.name).join(' e ') : 'a média da semana'}
          </p>
          <p className="text-[11px] text-gray-400">
            {is3
              ? 'Cada dia separado, sem média.'
              : <>Semana: {short(week.start)} a {short(week.last)}.{week.days > 0 && ` Foram ${fmt.brl(week.gasto)} e ${sales(week.vendas_front)} em ${week.days} ${week.days === 1 ? 'dia' : 'dias'}.`}</>}
            {!today && ' O gasto de hoje ainda não chegou, então a comparação é de ontem.'}
          </p>
        </div>
        <div className="flex shrink-0 rounded-lg bg-gray-100 p-0.5">
          {[['3', '3 dias'], ['7', '7 dias']].map(([key, label]) => (
            <button key={key} onClick={() => setView(key)} aria-pressed={view === key}
              className={`flex-1 sm:flex-none px-4 py-2 sm:py-1 rounded-md text-xs font-semibold transition-colors ${view === key ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {day.days > 0 && hasBase ? (
        <>
          <Banner dayName={name} today={today} lines={lines}
            fallback={day.vendas_front === 0 ? `${name} ${today ? 'ainda ' : ''}não teve venda.` : 'Teve pouca venda pra comparar o custo por venda.'} />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {is3
              ? Object.keys(items).map(k => <DaysTile key={k} metricKey={k} versus={versus} />)
              : Object.values(items).map(i => <WeekTile key={i.key} item={i} />)}
          </div>
          {today && (
            <p className="text-[11px] text-gray-400">
              O gasto e os checkouts de hoje chegam com atraso, então CPA, ROI e conversão de hoje podem parecer melhores do que são.
            </p>
          )}
        </>
      ) : (
        <p className="text-xs text-gray-400 py-2">{day.days === 0 ? `Sem verba nem venda ${name.toLowerCase()}.` : 'Sem dias anteriores pra comparar.'}</p>
      )}

      <div>
        <p className="text-xs font-semibold text-gray-600">O que aconteceu em cada dia</p>
        <p className="text-[11px] text-gray-400 mb-2">
          Cada dia comparado com o dia anterior.{' '}
          {raised.total > 0 && `Aumentou a verba em ${raised.total} ${raised.total === 1 ? 'dia' : 'dias'}: ${parts.join(', ')}.`}
        </p>
        <WeekDays days={days} />
      </div>
      <p className="text-[11px] text-gray-400">Vendas contam só o produto principal (front).</p>
    </div>
  )
}
