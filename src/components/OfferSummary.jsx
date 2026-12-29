import { useMemo } from 'react'
import { buildSummary } from '../utils/offerSummary'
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

function DayCard({ name, day, items }) {
  const today = name === 'Hoje'
  return (
    <div className={`rounded-lg border p-3 ${today ? 'border-blue-200 bg-blue-50/40' : 'border-gray-100'}`}>
      <p className="text-xs text-gray-400">
        <strong className="text-sm text-gray-800">{name}</strong> {short(day.start)}{today && ' · até agora'}
      </p>
      {day.days === 0 ? (
        <p className="py-6 text-center text-xs text-gray-400">{today ? 'Ainda sem verba nem venda.' : 'Sem verba nem venda.'}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 mt-2 pb-2.5 border-b border-gray-100">
            {['vendas_front', 'gasto'].map(k => (
              <div key={k}>
                <p className="text-[11px] text-gray-500">{items[k].metric.name}</p>
                <p className="text-lg font-bold text-gray-800">{value(items[k])}</p>
                <Chip item={items[k]} />
              </div>
            ))}
          </div>
          <div className="pt-1.5">
            {['cpa', 'roi', 'cpc', 'cpc_ic', 'cpi', 'conv_checkout'].map(k => (
              <div key={k} className="flex items-center gap-2 py-1 text-xs min-h-[1.75rem]">
                <span className="flex-1 min-w-0 text-gray-500">{k === 'cpa' ? 'CPA' : items[k].metric.name}</span>
                <span className="font-semibold text-gray-800 whitespace-nowrap">{value(items[k])}</span>
                <span className="w-[3.4rem] shrink-0 text-right"><Chip item={items[k]} /></span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

// "79% mais barato", "igual"
const Word = ({ item }) => (
  <strong className={{ good: 'text-green-700', bad: 'text-red-600', same: 'text-gray-600' }[item.tone]}>
    {item.tone === 'same' ? 'igual' : `${pct(item.delta)} ${item.word}`}
  </strong>
)

// Uma linha por dia comparado: verba, vendas e custo por venda
function VersusLine({ name, ref_, today, v }) {
  if (v.day.days === 0) return <li><strong>{name} contra {ref_}:</strong> não teve verba nem venda {ref_} pra comparar.</li>
  const { gasto, vendas_front: vendas, cpa } = v.items
  return (
    <li>
      <strong>{name} contra {ref_}:</strong>{' '}
      {today
        ? <>gastou {value(gasto)} e fez {sales(vendas.value)} até agora; {ref_} foram {before(gasto)} e {sales(vendas.before)} no dia todo. </>
        : <>verba {before(gasto)} → {value(gasto)}, vendas {vendas.before} → {vendas.value}. </>}
      {cpa.state === 'ok'
        ? <>Custo por venda <Word item={cpa} /> ({before(cpa)} → {value(cpa)}).</>
        : cpa.value == null ? <>Nenhuma venda {today ? 'ainda' : 'no dia'}.</>
        : <>Pouca venda pra comparar o custo por venda.</>}
    </li>
  )
}

function WeekTile({ item }) {
  const perDay = ['gasto', 'vendas_front'].includes(item.key)
  return (
    <div className="rounded-lg border border-gray-100 px-3 py-2.5">
      <p className="text-[11px] text-gray-500 leading-tight">{item.metric.name}</p>
      <p className="text-lg font-bold text-gray-800 mt-0.5">{value(item)}</p>
      {item.state === 'ok' ? <Chip item={item} words /> : item.state !== 'nobase' && (
        <span className="inline-block px-1.5 py-0.5 rounded text-[11px] font-semibold bg-gray-100 text-gray-500">{item.state === 'partial' ? 'até agora' : 'pouco dado'}</span>
      )}
      {item.before != null && <p className="text-[11px] text-gray-400 mt-1">média da semana: {before(item)}{perDay && ' por dia'}</p>}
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

// Não segue o filtro de período da tela: é sempre hoje contra os dias de antes
export default function OfferSummary({ rows, aliquota }) {
  const s = useMemo(() => buildSummary(rows, aliquota), [rows, aliquota])
  const { name, today, day, week, items, cause, raised } = s
  const { cpa } = items

  if (day.days === 0 && week.days === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
        <p className="text-sm font-semibold text-gray-700">Resumo da Oferta</p>
        <p className="text-xs text-gray-400 mt-1">Sem verba nem venda na última semana.</p>
      </div>
    )
  }

  const parts = [
    raised.worse  && `em ${raised.worse} a venda piorou`,
    raised.better && `em ${raised.better} a venda melhorou`,
    raised.same   && `em ${raised.same} ficou igual`,
  ].filter(Boolean)

  return (
    <>
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 space-y-3">
        <div>
          <p className="text-sm font-semibold text-gray-700">Hoje e os últimos 2 dias</p>
          <p className="text-[11px] text-gray-400">Números de cada dia, sem média. As setas comparam com o dia anterior.</p>
        </div>
        {!today && <p className="text-xs text-gray-500">O gasto de hoje ainda não chegou, então a comparação é de ontem.</p>}
        {day.days > 0 && (
          <ul className="space-y-1.5 text-xs text-gray-700 leading-relaxed">
            {s.versus.map(v => <VersusLine key={v.name} name={name} ref_={v.name.toLowerCase()} today={today} v={v} />)}
          </ul>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {s.cards.map(c => <DayCard key={c.name} {...c} />)}
        </div>
        {today && (
          <p className="text-[11px] text-gray-400">
            O gasto e os checkouts de hoje chegam com atraso, então CPA, ROI e conversão de hoje podem parecer melhores do que são.
          </p>
        )}
      </div>

      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 space-y-4">
        <div>
          <p className="text-sm font-semibold text-gray-700">{name} contra a média da semana</p>
          <p className="text-[11px] text-gray-400">
            Semana: {short(week.start)} a {short(week.last)}.
            {week.days > 0 && ` Foram ${fmt.brl(week.gasto)} e ${sales(week.vendas_front)} em ${week.days} ${week.days === 1 ? 'dia' : 'dias'}.`}
          </p>
        </div>

        {week.days > 0 && day.days > 0 && (
          <>
            {cpa.state === 'ok' ? (
              <div className={`rounded-lg border px-4 py-3 ${BANNER[cpa.tone]}`}>
                <p className="text-sm font-bold">
                  {name} a venda {today ? 'está' : 'ficou'} {cpa.tone === 'same' ? 'custando o mesmo que' : `${cpa.word.replace('caro', 'cara').replace('barato', 'barata')} que`} a média da semana
                </p>
                <p className="text-xs mt-1 leading-relaxed">
                  Custo por venda: {value(cpa)}. Média da semana: {before(cpa)}{cpa.tone !== 'same' && ` (${pct(cpa.delta)} de diferença)`}.
                </p>
                {cause && <p className="text-xs mt-1 leading-relaxed"><strong>O que mais pesou:</strong> {cause.metric.name} em {value(cause)}, contra {before(cause)} na semana.</p>}
              </div>
            ) : (
              <p className="text-xs text-gray-500">{day.vendas_front === 0 ? `${name} ${today ? 'ainda ' : ''}não teve venda.` : `${name} teve pouca venda pra comparar o custo com a semana.`}</p>
            )}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
              {Object.values(items).map(i => <WeekTile key={i.key} item={i} />)}
            </div>
          </>
        )}

        <div>
          <p className="text-xs font-semibold text-gray-600">O que aconteceu em cada dia</p>
          <p className="text-[11px] text-gray-400 mb-2">
            Cada dia comparado com o dia anterior.{' '}
            {raised.total > 0 && `Aumentou a verba em ${raised.total} ${raised.total === 1 ? 'dia' : 'dias'}: ${parts.join(', ')}.`}
          </p>
          <WeekDays days={s.days} />
        </div>
        <p className="text-[11px] text-gray-400">Vendas contam só o produto principal (front).</p>
      </div>
    </>
  )
}
