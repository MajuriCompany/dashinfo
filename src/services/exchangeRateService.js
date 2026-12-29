// ---------------------------------------------------------------------------
// Cotação diária USD/BRL — dólar do Banco Central (PTAX), guardado no Supabase pelo robô, igual pra todos os aparelhos.
// Reserva, se o banco falhar: AwesomeAPI (sem chave de API)
// Cache em localStorage: { "2026-04-01": 5.20, ... }
// Regra: gasto Meta do dia D usa o fechamento do dia D
//        (para hoje sem fechamento, usa D-1 — closest anterior)
// ---------------------------------------------------------------------------

import { supabase } from './supabaseClient'

const LS_KEY   = 'dash_usd_rates'
const LS_FETCH = 'dash_usd_rates_fetched' // data da última busca (YYYY-MM-DD)
const API_URL  = 'https://economia.awesomeapi.com.br/json/daily/USD-BRL/90'

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function loadCached() {
  try { return JSON.parse(localStorage.getItem(LS_KEY)) || {} } catch { return {} }
}

function saveCached(rates) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(rates)) } catch {}
}

// Histórico do banco. Substitui o guardado no aparelho, pra todos usarem a mesma cotação.
async function fetchFromDatabase() {
  const { data, error } = await supabase.from('dash_usd_rates').select('day, rate')
    .order('day', { ascending: false }).abortSignal(AbortSignal.timeout(8000))
  if (error) throw new Error(error.message)
  if (!data.length) throw new Error('sem cotações no banco')
  const rates = Object.fromEntries(data.map(r => [r.day, Number(r.rate)]))
  saveCached(rates)
  return rates
}

export async function fetchAndCacheRates() {
  try {
    return await fetchFromDatabase()
  } catch (e) {
    console.warn('[USD] banco falhou, buscando na AwesomeAPI:', e.message)
    return fetchFromApi()
  }
}

// Busca da API e mescla com cache. Só busca 1x por dia.
async function fetchFromApi() {
  const lastFetch = localStorage.getItem(LS_FETCH)
  const todayStr  = today()

  if (lastFetch === todayStr) {
    return loadCached()
  }

  try {
    const ctrl = new AbortController()
    const id   = setTimeout(() => ctrl.abort(), 8000)
    const res  = await fetch(API_URL, { signal: ctrl.signal }).finally(() => clearTimeout(id))
    if (!res.ok) throw new Error(`AwesomeAPI ${res.status}`)
    const json = await res.json()

    const existing = loadCached()

    for (const entry of json.reverse()) { // da mais antiga pra mais nova: vale a última do dia
      // Só o 1º item vem com create_date; a data de todos sai do timestamp (fuso de São Paulo)
      const ts = Number(entry.timestamp)
      if (!ts) continue
      const dateKey = new Date(ts * 1000).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
      const rate = parseFloat(entry.bid)
      if (!isNaN(rate) && rate > 0) existing[dateKey] = rate
    }

    saveCached(existing)
    localStorage.setItem(LS_FETCH, todayStr)
    console.log(`[USD] ✅ Cotações carregadas: ${Object.keys(existing).length} dias. Hoje: ${existing[todayStr] || 'sem fechamento'}`)
    return existing
  } catch (e) {
    console.warn('[USD] Falha ao buscar cotações:', e.message)
    return loadCached()
  }
}

// Retorna a cotação para uma data (YYYY-MM-DD).
// Se não há taxa exata, usa o dia anterior mais próximo.
// Fallback final: valor manual do settings.
export function makeGetRate(ratesMap, fallbackRate) {
  const sortedDates = Object.keys(ratesMap).sort()

  return function getRateForDate(dateKey) {
    if (ratesMap[dateKey]) return ratesMap[dateKey]

    // Busca o dia anterior mais próximo
    let closest = null
    for (const d of sortedDates) {
      if (d <= dateKey) closest = d
      else break
    }
    if (closest) return ratesMap[closest]

    return fallbackRate
  }
}
