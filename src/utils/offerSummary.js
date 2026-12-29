import { calcMetrics } from './calculations'

// ---------------------------------------------------------------------------
// Resumo da oferta, sempre olhando dia por dia:
//  - hoje contra ontem e hoje contra anteontem, um de cada vez (sem juntar dias)
//  - hoje contra a média da semana (os 7 dias antes de hoje). Só aqui existe média.
// Se hoje ainda não teve clique, o dia analisado é ontem.
// ---------------------------------------------------------------------------

// base/min: volume mínimo nos dois lados pra comparação valer. Abaixo disso, qualquer venda muda tudo.
export const METRICS = {
  gasto:         { name: 'Verba',                 fmt: 'brl', neutral: true, up: 'a mais', down: 'a menos' },
  vendas_front:  { name: 'Vendas',                fmt: 'num', up: 'a mais', down: 'a menos' },
  cpa:           { name: 'Custo por venda (CPA)', fmt: 'brl', lowerBetter: true, base: 'vendas_front', min: 3,  up: 'mais caro', down: 'mais barato' },
  roi:           { name: 'ROI',                   fmt: 'roi', base: 'vendas_front', min: 3,  up: 'maior', down: 'menor' },
  cpc:           { name: 'CPC',                   fmt: 'brl', lowerBetter: true, base: 'clicks',    min: 30, up: 'mais caro', down: 'mais barato' },
  cpc_ic:        { name: 'IC',                    fmt: 'pct', base: 'clicks',    min: 50, up: 'maior', down: 'menor' },
  cpi:           { name: 'CPI',                   fmt: 'brl', lowerBetter: true, base: 'checkouts', min: 10, up: 'mais caro', down: 'mais barato' },
  conv_checkout: { name: 'Conversão do checkout', fmt: 'pct', base: 'checkouts', min: 10, up: 'maior', down: 'menor' },
}

const SAME  = 5  // até 5% de diferença conta como igual

const dayStart = (ref, back = 0) => new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - back)
const side     = (delta, limit) => (delta >= limit ? 'up' : delta <= -limit ? 'down' : 'same')
const change   = (value, before) => ((value - before) / before) * 100

// Soma de `size` dias, terminando `from` dias atrás (0 = hoje)
function windowOf(rows, from, size, aliquota, now) {
  const start = dayStart(now, from + size - 1), end = dayStart(now, from - 1)
  const slice = rows.filter(r => r.date >= start && r.date < end)
  return {
    ...calcMetrics(slice, aliquota),
    days: slice.filter(r => r.gasto > 0 || r.vendas > 0).length,
    start, last: dayStart(now, from),
  }
}

function compareOne(key, a, b) {
  const metric = METRICS[key]
  const item = { key, metric, value: a[key], before: b[key], state: 'ok' }
  if (b.days === 0 || !b[key]) return { ...item, state: 'nobase' }
  if (a[key] == null || (metric.base && (a[metric.base] < metric.min || b[metric.base] < metric.min))) return { ...item, state: 'few' }
  const delta = change(a[key], b[key])
  if (Math.abs(delta) < SAME) return { ...item, delta, tone: 'same', word: 'igual' }
  const up = delta > 0
  return { ...item, delta, tone: metric.neutral ? 'neutral' : up === !metric.lowerBetter ? 'good' : 'bad', word: up ? metric.up : metric.down }
}

// partial: o dia ainda não fechou, então verba e vendas não se comparam com um dia inteiro
function compareAll(a, b, partial) {
  const items = Object.fromEntries(Object.keys(METRICS).map(k => [k, compareOne(k, a, b)]))
  if (partial) for (const k of ['gasto', 'vendas_front']) items[k] = { ...items[k], state: 'partial' }
  return items
}

const NAMES = ['Hoje', 'Ontem', 'Anteontem', '3 dias atrás']

// CPA = CPC ÷ (IC × conversão). O log separa quanto cada etapa empurrou o CPA.
function mainCause(a, b) {
  const up = a.cpa > b.cpa ? 1 : -1
  const push = [
    { key: 'cpc',           v: Math.log(a.cpc / b.cpc) },
    { key: 'cpc_ic',        v: -Math.log(a.cpc_ic / b.cpc_ic) },
    { key: 'conv_checkout', v: -Math.log(a.conv_checkout / b.conv_checkout) },
  ].filter(p => Number.isFinite(p.v))
  const top = push.sort((x, y) => (y.v - x.v) * up)[0]
  return top && top.v * up > 0 ? top.key : null
}

export function buildSummary(rows, aliquota, now = new Date()) {
  const at    = Array.from({ length: 9 }, (_, back) => windowOf(rows, back, 1, aliquota, now))
  const ref   = at[0].clicks > 0 ? 0 : 1
  const today = ref === 0
  const day   = at[ref]

  // O dia analisado contra cada um dos 2 dias antes dele
  const causeOf = (items, base) => (items.cpa.state === 'ok' && items.cpa.tone !== 'same' ? items[mainCause(day, base)] || null : null)
  const versus = [1, 2].map(i => {
    const items = compareAll(day, at[ref + i], today)
    return { name: NAMES[ref + i].toLowerCase(), day: at[ref + i], items, cause: causeOf(items, at[ref + i]) }
  })

  // A semana: 7 dias antes do dia analisado
  const week = windowOf(rows, ref + 1, 7, aliquota, now)
  const mean = { ...week, gasto: week.days ? week.gasto / week.days : null, vendas_front: week.days ? week.vendas_front / week.days : null }
  const items = compareAll(day, week, today)
  for (const k of ['gasto', 'vendas_front']) {
    items[k] = { ...compareOne(k, day, mean), ...(today && { state: 'partial' }) }
  }

  // Dia a dia: o que a verba fez e o que aconteceu com o custo por venda
  const days = at.slice(0, 8).map((d, i) => {
    const prev = at[i + 1]
    if (i === 0 || !(d.gasto > 0 && prev.gasto > 0)) return { ...d, isToday: i === 0, verba: null }
    const delta  = change(d.gasto, prev.gasto)
    const result = d.cpa == null ? 'none' : prev.cpa == null ? 'back' : side(change(d.cpa, prev.cpa), SAME)
    return { ...d, delta, verba: side(delta, SAME), result }
  }).filter(d => !d.isToday || d.days > 0)

  return {
    name: NAMES[ref], today, day, versus, week, items, cause: causeOf(items, week),
    days, days3: days.filter(d => d.start >= at[ref + 2].start),
  }
}

// Nos dias em que a verba subiu, o que aconteceu com a venda
export function countRaised(days) {
  const raised = days.filter(d => d.verba === 'up')
  const count  = (...r) => raised.filter(d => r.includes(d.result)).length
  return { total: raised.length, worse: count('up', 'none'), better: count('down', 'back'), same: count('same') }
}
