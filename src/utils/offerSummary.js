import { calcMetrics } from './calculations'

// ---------------------------------------------------------------------------
// Resumo da oferta: um período contra o período logo antes dele, sem dia repetido
// nos dois lados. As taxas saem do total do período (CPC = gasto ÷ cliques do período).
// ---------------------------------------------------------------------------

// from/size: dias pra trás a partir de hoje. Ex.: 3 dias = ontem, anteontem e o dia antes.
export const VIEWS = [
  { key: 'hoje',  label: 'Hoje',   now: [0, 1], before: [1, 7] },
  { key: 'ontem', label: 'Ontem',  now: [1, 1], before: [2, 7] },
  { key: 'd3',    label: '3 dias', now: [1, 3], before: [4, 3] },
  { key: 'd7',    label: '7 dias', now: [1, 7], before: [8, 7] },
]

// base/min: volume mínimo nos dois lados pra comparação valer. Abaixo disso, qualquer venda muda tudo.
const METRICS = {
  gasto_dia:     { name: 'Verba por dia',         fmt: 'brl',  neutral: true, up: 'a mais', down: 'a menos' },
  vendas_dia:    { name: 'Vendas por dia',        fmt: 'num1', up: 'a mais', down: 'a menos' },
  cpa:           { name: 'Custo por venda (CPA)', fmt: 'brl',  lowerBetter: true, base: 'vendas_front', min: 3,  up: 'mais caro', down: 'mais barato' },
  roi:           { name: 'ROI',                   fmt: 'roi',  base: 'vendas_front', min: 3,  up: 'maior', down: 'menor' },
  cpc:           { name: 'CPC',                   fmt: 'brl',  lowerBetter: true, base: 'clicks',    min: 30, up: 'mais caro', down: 'mais barato' },
  cpc_ic:        { name: 'IC',                    fmt: 'pct',  base: 'clicks',    min: 50, up: 'maior', down: 'menor' },
  cpi:           { name: 'CPI',                   fmt: 'brl',  lowerBetter: true, base: 'checkouts', min: 10, up: 'mais caro', down: 'mais barato' },
  conv_checkout: { name: 'Conversão do checkout', fmt: 'pct',  base: 'checkouts', min: 10, up: 'maior', down: 'menor' },
}

const SAME   = 5  // até 5% de diferença conta como igual
const MOVED  = 10 // verba e CPA só contam como "mudou" a partir de 10%
const FEW    = 10 // menos vendas que isso num dos lados: avisa que pode ser acaso

const dayStart = (ref, back = 0) => new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - back)

function windowOf(rows, [from, size], aliquota, now) {
  const start = dayStart(now, from + size - 1), end = dayStart(now, from - 1)
  const slice = rows.filter(r => r.date >= start && r.date < end)
  const m     = calcMetrics(slice, aliquota)
  const days  = slice.filter(r => r.gasto > 0 || r.vendas > 0).length
  return {
    ...m, days, start, last: dayStart(now, from),
    gasto_dia:  days ? m.gasto / days : null,
    vendas_dia: days ? m.vendas_front / days : null,
  }
}

function compareKey(key, a, b) {
  const metric = METRICS[key]
  const item = { key, metric, value: a[key], before: b[key], state: 'ok' }
  if (b.days === 0 || b[key] == null) return { ...item, state: 'nobase' }
  if (a[key] == null || (metric.base && (a[metric.base] < metric.min || b[metric.base] < metric.min))) return { ...item, state: 'few' }
  if (b[key] === 0) return { ...item, state: 'nobase' }
  const delta = ((a[key] - b[key]) / b[key]) * 100
  if (Math.abs(delta) < SAME) return { ...item, delta, tone: 'same', word: 'igual' }
  const up = delta > 0
  return { ...item, delta, tone: metric.neutral ? 'neutral' : up === !metric.lowerBetter ? 'good' : 'bad', word: up ? metric.up : metric.down }
}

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

// Cruza a mudança da verba com a mudança do custo por venda
function buildVerdict(a, b, items) {
  const { gasto_dia: g, vendas_dia: v, cpa } = items
  // Gastou e não vendeu nada, vindo de um período que vendia
  if (g.state === 'ok' && a.gasto > 0 && a.vendas_front === 0 && b.vendas_front >= 3) {
    return { kind: 'zero', gasto: g, vendas: v, tone: 'bad' }
  }
  if (g.state !== 'ok' || cpa.state !== 'ok') return null
  const side = d => (d >= MOVED ? 'up' : d <= -MOVED ? 'down' : 'same')
  const kind = `${side(g.delta)}_${side(cpa.delta)}`
  return {
    kind, gasto: g, vendas: v, cpa,
    tone: { up: 'bad', down: 'good', same: 'same' }[side(cpa.delta)],
    cause: side(cpa.delta) === 'same' ? null : items[mainCause(a, b)] || null,
    few: Math.min(a.vendas_front, b.vendas_front) < FEW,
  }
}

export function buildSummary(rows, viewKey, aliquota, now = new Date()) {
  const view = VIEWS.find(v => v.key === viewKey)
  const a = windowOf(rows, view.now, aliquota, now)
  const b = windowOf(rows, view.before, aliquota, now)
  const partial = view.key === 'hoje' // dia pela metade: verba e vendas não se comparam com dia inteiro
  const items = Object.fromEntries(Object.keys(METRICS).map(k => {
    const item = compareKey(k, a, b)
    return [k, partial && ['gasto_dia', 'vendas_dia'].includes(k) ? { ...item, state: 'partial' } : item]
  }))
  return { a, b, items, partial, verdict: partial ? null : buildVerdict(a, b, items) }
}

// Dia a dia, do mais recente pro mais antigo. change = verba contra o dia anterior.
export function buildDays(rows, aliquota, now = new Date(), count = 7) {
  const at = back => windowOf(rows, [back, 1], aliquota, now)
  const all = Array.from({ length: count + 1 }, (_, i) => at(i + 1))
  const days = all.slice(0, count).map((d, i) => {
    const prev = all[i + 1]
    return { ...d, change: d.gasto > 0 && prev.gasto > 0 ? ((d.gasto - prev.gasto) / prev.gasto) * 100 : null }
  })
  const today = at(0)
  return today.days ? [{ ...today, isToday: true, change: null }, ...days] : days
}
