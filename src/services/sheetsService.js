import { parseDate, parseNum } from '../utils/dateUtils'
import { RESULTADO_GERAL_ID } from '../config/defaultConfig'
import { loadSheetCopies } from './dashDatabase'

const BASE = 'https://sheets.googleapis.com/v4/spreadsheets'
const cache = new Map()
const CACHE_TTL = 10 * 60 * 1000
// Erros transitórios (timeout, instabilidade de rede, rate limit, falha temporária do Google) — vale tentar de novo.
// Erros de configuração (planilha/range/permissão errados) não se resolvem com retry.
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504])

class NonRetryableError extends Error {}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function fetchWithTimeout(url, ms = 15000) {
  const ctrl = new AbortController()
  const id   = setTimeout(() => ctrl.abort(), ms)
  return fetch(url, { signal: ctrl.signal }).finally(() => clearTimeout(id))
}

// 1º lugar onde o dash procura: a cópia no Supabase, baixada inteira de uma vez.
// Se o banco falhar, ou não tiver aquela planilha, a leitura cai na planilha do Google.
let copiesLoad = null
function ensureCopies() {
  if (!copiesLoad || Date.now() - copiesLoad.ts >= CACHE_TTL) {
    const load = { ts: Date.now() }
    load.promise = loadSheetCopies()
      .then(copies => {
        if (copiesLoad !== load) return copiesLoad?.promise // recarregou no meio: vale a mais nova
        const ts = Date.now()
        copies.forEach((data, key) => cache.set(key, { data, ts }))
      })
      .catch(e => console.warn('[BANCO] falhou, lendo das planilhas:', e.message))
    copiesLoad = load
  }
  return copiesLoad.promise
}

export async function fetchRange(sheetId, range, apiKey, attempts = 3) {
  if (!sheetId) return [] // oferta sem essa planilha cadastrada
  const key = `${sheetId}||${range}`
  const fromCache = () => {
    const hit = cache.get(key)
    return hit && Date.now() - hit.ts < CACHE_TTL ? hit.data : null
  }
  if (!fromCache()) await ensureCopies()
  const cached = fromCache()
  if (cached) return cached

  // Only encode spaces — keep ' and ! literal (needed for Sheets range syntax)
  const encodedRange = range.replace(/ /g, '%20')
  const url = `${BASE}/${sheetId}/values/${encodedRange}?key=${apiKey}&valueRenderOption=FORMATTED_VALUE`

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const res = await fetchWithTimeout(url)
      if (!res.ok) {
        const msg = `Sheets API ${res.status}: ${res.statusText}`
        throw RETRYABLE_STATUS.has(res.status) ? new Error(msg) : new NonRetryableError(msg)
      }
      const json = await res.json()
      const data = json.values || []
      cache.set(key, { data, ts: Date.now() })
      return data
    } catch (e) {
      const isLastAttempt = attempt === attempts
      if (e instanceof NonRetryableError || isLastAttempt) throw e
      console.warn(`[SHEETS] tentativa ${attempt} falhou (${e.message}), tentando de novo...`, sheetId, range)
      await sleep(700 * attempt)
    }
  }
}

export function invalidateCache() { cache.clear(); copiesLoad = null }

export async function listSheetNames(sheetId, apiKey) {
  const url = `${BASE}/${sheetId}?key=${apiKey}&fields=sheets.properties.title`
  const res = await fetch(url)
  const json = await res.json()
  return (json.sheets || []).map(s => s.properties.title)
}

// ---------------------------------------------------------------------------
// META ADS — cabeçalho confirmado pelo usuário:
// Campaign Name | Ad Set Name | Ad Name | CPC (Cost per Link Click) | Link Clicks |
// Landing Page Views | Cost per Landing Page View | Checkouts Initiated |
// Cost per Checkout Initiated | Purchases | Cost per Purchase | Amount Spent | Day
//
// Regras:
// 1. Lê cabeçalho da LINHA 1 para achar os índices das colunas
// 2. Agrupa por Day, somando Amount Spent, Link Clicks, Checkouts Initiated
// 3. Todos os valores estão em USD
// 4. CPC e CPI serão calculados APÓS conversão para BRL
// ---------------------------------------------------------------------------
export function parseMetaRows(rawRows, campaignFilter = null) {
  if (!rawRows || rawRows.length < 2) return []

  // Linha 1 = cabeçalho (índice 0)
  const header = rawRows[0].map(h => String(h || '').trim())
  console.log('[META] cabeçalhos:', header)

  // Busca pelo nome exato (case-insensitive)
  const col = (name) => header.findIndex(h => h.toLowerCase() === name.toLowerCase())

  const iDay       = col('Day')
  const iSpent     = col('Amount Spent')
  const iClicks    = col('Link Clicks')
  const iCheckouts = col('Checkouts Initiated')
  const iLPViews   = col('Landing Page Views')
  const iPurchases = col('Purchases')
  const iCampaign  = col('Campaign name')

  console.log(`[META] Day:${iDay} AmountSpent:${iSpent} Clicks:${iClicks} Checkouts:${iCheckouts} LPViews:${iLPViews} Purchases:${iPurchases} Campaign:${iCampaign}`)
  if (campaignFilter) console.log('[META] Filtro de campanha:', campaignFilter)

  if (iDay < 0 || iSpent < 0) {
    console.error('[META] ❌ Colunas "Day" ou "Amount Spent" não encontradas no cabeçalho:', header)
    return []
  }

  const byDay = {}

  for (let i = 1; i < rawRows.length; i++) {
    const row = rawRows[i]
    if (!row || !row[iDay]) continue

    // Filtro por nome de campanha (substring, case-insensitive)
    if (campaignFilter && campaignFilter.length > 0 && iCampaign >= 0) {
      const name = String(row[iCampaign] || '').toLowerCase()
      if (!campaignFilter.some(f => name.includes(f))) continue
    }

    const date = parseDate(row[iDay])
    if (!date || isNaN(date.getTime())) continue

    const key = date.toISOString().split('T')[0]
    if (!byDay[key]) {
      byDay[key] = { date, spent_usd: 0, clicks: 0, lp_views: 0, checkouts: 0 }
    }

    byDay[key].spent_usd += parseNum(row[iSpent] ?? 0)
    byDay[key].clicks    += parseNum(iClicks    >= 0 ? row[iClicks]    : 0)
    byDay[key].lp_views  += parseNum(iLPViews   >= 0 ? row[iLPViews]  : 0)
    byDay[key].checkouts += parseNum(iCheckouts >= 0 ? row[iCheckouts] : 0)
  }

  const result = Object.values(byDay).sort((a, b) => a.date - b.date)
  console.log(`[META] ✅ ${result.length} dias | USD total: $${result.reduce((s,r) => s + r.spent_usd, 0).toFixed(2)}`)
  return result
}

// ---------------------------------------------------------------------------
// ABA DA OFERTA — fallback para gasto e faturamento histórico
// Colunas: Dia | Valor Gasto | CPC | CPV | LP->IC | CPI | Conv% | Vendas | Faturamento | ...
// Gasto em BRL. CPC/CPI em USD (IGNORADOS — recalculamos do Meta convertido).
// ---------------------------------------------------------------------------
export function parseOfferResultRows(rawRows) {
  if (!rawRows || rawRows.length < 2) return []
  const results = []
  const skipWords = ['dia', 'day', 'data', 'fecha', 'total', 'mes', 'mês', 'semana', 'subtotal']

  for (const row of rawRows) {
    const col0 = String(row[0] || '').trim().toLowerCase()
    if (!col0) continue
    if (skipWords.some(w => col0 === w || col0.startsWith(w + ' ') || col0.startsWith(w + '/'))) continue

    const date = parseDate(row[0])
    if (!date || isNaN(date.getTime())) continue

    results.push({
      date,
      gasto_brl:   parseNum(row[1] ?? 0),  // Valor Gasto em BRL
      vendas:      parseNum(row[7] ?? 0),  // Qtd vendas
      fat_brl:     parseNum(row[8] ?? 0),  // Faturamento em BRL (fallback)
      // Colunas [2..6] = CPC, CPV, LP->IC, CPI, Conv% — em USD/decimal, NÃO usadas
    })
  }
  console.log(`[OFERTA] ✅ ${results.length} linhas | Ex: ${results[0] ? JSON.stringify(results[0]) : 'vazio'}`)
  return results
}

// ---------------------------------------------------------------------------
// TODOS OS COMPRADORES — faturamento por oferta por dia
//
// Colunas confirmadas: [0] Dia | [1] Nome | [2] Telefone | [3] produto |
//                      [4] Id compra | [5] Valor comissão | [6] Valor Bruto Total
//
// Só considera vendas a partir de 31/03/2026 (dados anteriores ignorados).
// Valores em BRL com vírgula decimal (ex: "75,98" ou "1.500,00")
// ---------------------------------------------------------------------------
const BUYERS_CUTOFF = new Date(2026, 2, 31) // 31/03/2026 horário local

// Oferta travada (lockedUntil) só recebe vendas até a data da trava, inclusive.
// Depois disso a venda vai pra uma oferta não travada com o mesmo produto.
// Várias travas em sequência: vai pra que trava primeiro (a mais antiga que ainda cobre a data).
function resolveOffer(candidates, dateKey) {
  if (!candidates?.length) return null
  const locked = candidates
    .filter(c => c.lockedUntil && dateKey <= c.lockedUntil)
    .sort((a, b) => a.lockedUntil.localeCompare(b.lockedUntil))
  if (locked.length) return locked[0]
  const open = candidates.filter(c => !c.lockedUntil)
  return open[open.length - 1] || null  // mesma regra de antes: a última cadastrada vence
}

export async function fetchBuyersDataByOffer(buyersApiKey, offers) {
  const rows = await fetchRange(RESULTADO_GERAL_ID, "'todos compradores'!A:Z", buyersApiKey)
  if (!rows || rows.length < 2) {
    console.warn('[COMPRADORES] Aba vazia ou sem dados')
    return { byOffer: {}, rawRows: {} }
  }

  const header = rows[0].map(h => String(h || '').trim())
  console.log('[COMPRADORES] cabeçalhos:', header)

  // Índices fixos conforme estrutura confirmada pelo usuário
  const iDate     = 0  // Dia
  const iProd     = 3  // produto
  const iComissao = 5  // Valor comissão
  const iVal      = 6  // Valor Bruto Total
  const iTime     = 7  // Horário (só vendas novas)

  // Mapa: nome_produto_normalizado → [{ offerId, isFront, lockedUntil }]
  // Um produto pode estar em mais de uma oferta (reaproveitado) — resolveOffer decide por data
  const productMap = {}
  const addProduct = (name, entry) => {
    const k = name.trim().toLowerCase()
    ;(productMap[k] ||= []).push(entry)
  }
  offers.forEach(offer => {
    const frontProducts = Array.isArray(offer.frontProduct)
      ? offer.frontProduct
      : (offer.frontProduct ? offer.frontProduct.split(',').map(s => s.trim()).filter(Boolean) : [])
    const lockedUntil = offer.lockedUntil || null
    frontProducts.forEach(p => {
      if (p) addProduct(p, { offerId: offer.id, isFront: true, lockedUntil })
    })
    ;(offer.otherProducts || []).forEach(p => {
      if (p) addProduct(p, { offerId: offer.id, isFront: false, lockedUntil })
    })
  })
  console.log('[COMPRADORES] produtos mapeados:', Object.keys(productMap))

  const byOffer  = {}
  const rawRows  = {}   // { [offerId]: [{ date, product, comissao, faturamento, isFront, time }] }
  const notFound = new Set()

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i]
    if (!row || !row[iDate]) continue

    const date = parseDate(row[iDate])
    if (!date || isNaN(date.getTime())) continue

    if (date < BUYERS_CUTOFF) continue

    const prodName = String(row[iProd] || '').trim()
    const dateKey  = date.toISOString().split('T')[0]
    const match    = resolveOffer(productMap[prodName.toLowerCase()], dateKey)
    if (!match) { notFound.add(prodName); continue }

    const { offerId, isFront } = match
    const valor         = parseNum(String(row[iVal]      || '0'))
    const comissaoValor = parseNum(String(row[iComissao] || '0'))

    // Agregação por data (existente)
    if (!byOffer[offerId]) byOffer[offerId] = {}
    if (!byOffer[offerId][dateKey]) {
      byOffer[offerId][dateKey] = { faturamento: 0, faturamento_front: 0, comissao: 0, comissao_front: 0, vendas: 0, vendas_front: 0 }
    }
    byOffer[offerId][dateKey].faturamento  += valor
    byOffer[offerId][dateKey].comissao     += comissaoValor
    byOffer[offerId][dateKey].vendas       += 1
    if (isFront) {
      byOffer[offerId][dateKey].vendas_front      += 1
      byOffer[offerId][dateKey].faturamento_front += valor
      byOffer[offerId][dateKey].comissao_front    += comissaoValor
    }

    // Linha bruta por produto (nova)
    if (!rawRows[offerId]) rawRows[offerId] = []
    rawRows[offerId].push({ date, product: prodName, comissao: comissaoValor, faturamento: valor, isFront, time: String(row[iTime] || '').match(/\d{1,2}:\d{2}/)?.[0] || '' })
  }

  if (notFound.size) console.warn('[COMPRADORES] ⚠️ Produtos sem vínculo:', [...notFound])
  console.log('[COMPRADORES] ✅ Ofertas com dados:', Object.keys(byOffer))
  return { byOffer, rawRows }
}

// ---------------------------------------------------------------------------
// MERGE final por dia para uma oferta
// ---------------------------------------------------------------------------
export function mergeOfferData(offerRows, metaRows, getRateForDate, buyersData, metaCurrency = 'USD') {
  const byDate = {}

  // 1. Seed: dados históricos da aba da oferta (gasto BRL + faturamento BRL como fallback)
  for (const row of offerRows) {
    const key = row.date.toISOString().split('T')[0]
    byDate[key] = {
      date:              row.date,
      gasto:             row.gasto_brl,  // BRL — será sobrescrito pelo Meta
      faturamento:       0,              // apenas buyers sheet (31/03+) preenche
      faturamento_front: 0,
      comissao:          0,
      comissao_front:    0,
      vendas:       row.vendas,
      vendas_front: row.vendas,
      cpc: null, cpc_ic: null, cpi: null, conv_checkout: null,
      clicks: 0, checkouts: 0, lp_views: 0,
    }
  }

  // 2. Faturamento, comissão e vendas dos compradores (fonte primária — BRL)
  if (buyersData) {
    for (const [dk, b] of Object.entries(buyersData)) {
      if (!byDate[dk]) byDate[dk] = { date: new Date(dk + 'T12:00:00Z'), gasto: 0, comissao: 0, cpc: null, cpc_ic: null, cpi: null, conv_checkout: null, clicks: 0, checkouts: 0, lp_views: 0 }
      byDate[dk].faturamento       = b.faturamento
      byDate[dk].faturamento_front = b.faturamento_front
      byDate[dk].comissao          = b.comissao
      byDate[dk].comissao_front    = b.comissao_front || 0
      byDate[dk].vendas            = b.vendas
      byDate[dk].vendas_front      = b.vendas_front
    }
  }

  // 3. Gasto e tráfego do Meta (fonte primária — USD → BRL)
  for (const meta of metaRows) {
    const key   = meta.date.toISOString().split('T')[0]
    // Converte USD → BRL usando a cotação do próprio dia (ou mais próxima anterior)
    const rate  = typeof getRateForDate === 'function' ? getRateForDate(key) : getRateForDate
    const gasto = metaCurrency === 'BRL' ? meta.spent_usd : meta.spent_usd * rate

    if (!byDate[key]) byDate[key] = { date: meta.date, faturamento: 0, faturamento_front: 0, comissao: 0, vendas: 0, vendas_front: 0, cpc: null, cpc_ic: null, cpi: null, conv_checkout: null }

    if (gasto > 0) byDate[key].gasto = gasto

    byDate[key].clicks    = meta.clicks
    byDate[key].checkouts = meta.checkouts
    byDate[key].lp_views  = meta.lp_views

    const g = byDate[key].gasto || gasto
    // CPC = gasto_BRL / clicks (calculado após conversão)
    if (meta.clicks > 0)    byDate[key].cpc    = g / meta.clicks
    // CPC→IC% = checkouts / clicks × 100
    if (meta.clicks > 0)    byDate[key].cpc_ic = (meta.checkouts / meta.clicks) * 100
    // CPI = gasto_BRL / checkouts (calculado após conversão)
    if (meta.checkouts > 0) byDate[key].cpi    = g / meta.checkouts
    // Conv% = vendas_front (compradores) / checkouts (Meta) × 100
    const vf = byDate[key].vendas_front || 0
    if (meta.checkouts > 0 && vf > 0) byDate[key].conv_checkout = (vf / meta.checkouts) * 100
  }

  return Object.values(byDate).sort((a, b) => a.date - b.date)
}

// ---------------------------------------------------------------------------
// FETCH de uma oferta
// ---------------------------------------------------------------------------
export async function fetchOfferData(offer, apiKey, getRateForDate, buyersDataByOffer = {}) {
  const campaignFilter = offer.metaCampaignFilter
    ? offer.metaCampaignFilter.split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
    : null

  const [offerRows, metaRows, oldMetaRows] = await Promise.all([
    fetchRange(offer.resultSheetId, `${offer.resultTab}!A:N`, apiKey)
      .then(parseOfferResultRows)
      .catch(e => { console.error(`[OFERTA] ${offer.name}:`, e.message); return [] }),

    fetchRange(offer.metaSheetId, `${offer.metaTab}!A:Z`, apiKey)
      .then(rows => parseMetaRows(rows, campaignFilter))
      .catch(e => { console.error(`[META] ${offer.name}:`, e.message); return [] }),

    offer.oldMetaSheetId
      ? fetchRange(offer.oldMetaSheetId, `${offer.oldMetaTab || offer.metaTab}!A:Z`, apiKey)
          .then(rows => parseMetaRows(rows, campaignFilter))
          .catch(e => { console.warn(`[META-OLD] ${offer.name}:`, e.message); return [] })
      : Promise.resolve([]),
  ])

  // Se há data de corte: old sheet apenas até essa data, new sheet a partir do dia seguinte
  let filteredOld = oldMetaRows
  let filteredNew = metaRows
  if (offer.oldMetaUntil) {
    const cutoff = new Date(offer.oldMetaUntil + 'T23:59:59')
    const from   = new Date(offer.oldMetaUntil + 'T00:00:00')
    from.setDate(from.getDate() + 1) // dia seguinte
    filteredOld = oldMetaRows.filter(r => r.date <= cutoff)
    filteredNew = metaRows.filter(r => r.date >= from)
  }
  const allMetaRows = [...filteredOld, ...filteredNew]

  const buyers = buyersDataByOffer[offer.id] || null
  return mergeOfferData(offerRows, allMetaRows, getRateForDate, buyers, offer.metaCurrency || 'USD')
}

// ---------------------------------------------------------------------------
// FETCH de todas as ofertas
// ---------------------------------------------------------------------------
export async function fetchAllOffersData(offers, apiKey, getRateForDate, buyersApiKey = '') {
  let buyersDataByOffer = {}
  let productRows = {}
  if (buyersApiKey) {
    try {
      const result = await fetchBuyersDataByOffer(buyersApiKey, offers)
      buyersDataByOffer = result.byOffer
      productRows       = result.rawRows
    } catch (e) {
      console.warn('[COMPRADORES] Erro:', e.message)
    }
  }

  const results = await Promise.allSettled(
    offers.map(o => fetchOfferData(o, apiKey, getRateForDate, buyersDataByOffer))
  )

  const data = {}
  results.forEach((r, i) => {
    data[offers[i].id] = r.status === 'fulfilled' ? r.value : []
    if (r.status === 'rejected') console.error(`[FETCH] ${offers[i].name}:`, r.reason)
  })
  return { data, productRows }
}

// ---------------------------------------------------------------------------
// Detectar produtos em "todos os compradores" (diagnóstico)
// ---------------------------------------------------------------------------
export async function fetchAllBuyersProducts(buyersApiKey) {
  if (!buyersApiKey) return []
  try {
    const rows = await fetchRange(RESULTADO_GERAL_ID, "'todos compradores'!A:Z", buyersApiKey)
    if (!rows || rows.length < 2) return []
    const header = rows[0].map(h => String(h || '').trim())
    const iProd  = header.findIndex(h =>
      ['produto', 'product', 'nome do produto', 'oferta', 'item'].some(k => h.toLowerCase().includes(k))
    )
    if (iProd < 0) return []
    const products = new Set()
    for (let i = 1; i < rows.length; i++) {
      const p = String(rows[i]?.[iProd] || '').trim()
      if (p) products.add(p)
    }
    return Array.from(products)
  } catch (e) {
    console.warn('[fetchAllBuyersProducts]', e.message)
    return []
  }
}

// Diagnóstico: retorna primeiras 5 linhas de uma aba
export async function diagnosePlansSheet(sheetId, tabName, apiKey) {
  try {
    const rows = await fetchRange(sheetId, `${tabName}!A1:Z5`, apiKey)
    return { ok: true, rows, sheetId, tabName }
  } catch (e) {
    return { ok: false, error: e.message, sheetId, tabName }
  }
}
