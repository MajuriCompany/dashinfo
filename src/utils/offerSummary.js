import { calcMetrics } from './calculations'

// ---------------------------------------------------------------------------
// Resumo da oferta: o dia de hoje contra ontem e contra as médias de 3 e 7 dias.
// As médias são dos dias ANTERIORES ao dia analisado (ele não entra na própria média)
// e saem do total do período: ex. CPC = gasto dos 7 dias ÷ cliques dos 7 dias.
// ---------------------------------------------------------------------------

// base/min: volume mínimo no dia pra comparação valer. Abaixo disso, qualquer venda muda tudo.
export const SUMMARY_METRICS = [
  { key: 'cpc',           name: 'CPC',                    fmt: 'brl', lowerBetter: true,  base: 'clicks',       min: 30, up: 'mais caro', down: 'mais barato' },
  { key: 'cpc_ic',        name: 'Clique → checkout (IC)', fmt: 'pct', lowerBetter: false, base: 'clicks',       min: 50, up: 'melhor',    down: 'pior' },
  { key: 'cpi',           name: 'CPI',                    fmt: 'brl', lowerBetter: true,  base: 'checkouts',    min: 10, up: 'mais caro', down: 'mais barato' },
  { key: 'conv_checkout', name: 'Conversão do checkout',  fmt: 'pct', lowerBetter: false, base: 'checkouts',    min: 10, up: 'melhor',    down: 'pior' },
  { key: 'cpa',           name: 'CPA',                    fmt: 'brl', lowerBetter: true,  base: 'vendas_front', min: 3,  up: 'mais caro', down: 'mais barato' },
  { key: 'roi',           name: 'ROI',                    fmt: 'roi', lowerBetter: false, base: 'vendas_front', min: 3,  up: 'melhor',    down: 'pior' },
]

const SAME = 5 // até 5% de diferença conta como igual

const dayStart = (ref, back = 0) => new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - back)
const between  = (rows, from, to) => rows.filter(r => r.date >= from && r.date < to)

export function compare(metric, value, reference) {
  if (value == null || reference == null || reference === 0) return null
  const delta = ((value - reference) / Math.abs(reference)) * 100
  if (Math.abs(delta) < SAME) return { delta, tone: 'same', word: 'na média' }
  const up = delta > 0
  return { delta, tone: up === !metric.lowerBetter ? 'good' : 'bad', word: up ? metric.up : metric.down }
}

export function buildSummary(rows, aliquota, now = new Date()) {
  const metricsOf = (from, to) => {
    const slice = between(rows, from, to)
    return { ...calcMetrics(slice, aliquota), days: slice.filter(r => r.gasto > 0).length }
  }
  // Se o gasto de hoje ainda não chegou, analisa ontem
  const hasTraffic = back => metricsOf(dayStart(now, back), dayStart(now, back - 1)).clicks > 0
  const back = [0, 1].find(hasTraffic)
  if (back == null) return null

  const day  = metricsOf(dayStart(now, back),     dayStart(now, back - 1))
  const prev = metricsOf(dayStart(now, back + 1), dayStart(now, back))
  const d3   = metricsOf(dayStart(now, back + 3), dayStart(now, back))
  const d7   = metricsOf(dayStart(now, back + 7), dayStart(now, back))

  const items = SUMMARY_METRICS.map(metric => {
    const enough = (day[metric.base] || 0) >= metric.min
    return {
      metric, enough,
      day: day[metric.key], prev: prev[metric.key], d3: d3[metric.key], d7: d7[metric.key],
      vsPrev: compare(metric, day[metric.key], prev[metric.key]),
      vs7:    compare(metric, day[metric.key], d7[metric.key]),
      trend:  compare(metric, d3[metric.key], d7[metric.key]),
    }
  })

  // Onde olhar: das três etapas do funil, a que mais piorou contra a média de 7 dias
  const steps = items.filter(i => ['cpc', 'cpc_ic', 'conv_checkout'].includes(i.metric.key) && i.enough && i.vs7)
  const worst = steps.filter(i => i.vs7.tone === 'bad').sort((a, b) => Math.abs(b.vs7.delta) - Math.abs(a.vs7.delta))[0] || null

  return { isToday: back === 0, day, prev, d3, d7, items, worst, stepsCompared: steps.length }
}
