import { supabase } from './supabaseClient'
import { RESULTADO_GERAL_ID } from '../config/defaultConfig'

// ---------------------------------------------------------------------------
// Lê do Supabase a cópia das planilhas (vendas, gastos e abas de resultado).
//
// Devolve cada uma no MESMO formato que a planilha teria ("id||intervalo" → linhas),
// então os cálculos do sheetsService não mudam.
// Só entram cópias feitas nas últimas 3h: o que faltar ou estiver velho é lido da planilha.
// ---------------------------------------------------------------------------
const SALES_HEADER   = ['Dia', '', '', 'produto', '', 'Valor comissão', 'Valor Bruto Total', 'Horário']
const SPEND_HEADER   = ['Day', 'Campaign name', 'Amount Spent', 'Link Clicks', 'Landing Page Views', 'Checkouts Initiated']
const RESULTS_HEADER = ['Dia']

export async function loadSheetCopies() {
  const { data, error } = await supabase.rpc('dash_load').abortSignal(AbortSignal.timeout(15000))
  if (error) throw new Error(error.message)

  const copies = new Map()
  for (const source of data.fresh) {
    if (source === 'vendas') {
      copies.set(`${RESULTADO_GERAL_ID}||'todos compradores'!A:Z`, [
        SALES_HEADER,
        ...data.sales.map(([day, product, commission, gross, time]) => [day, '', '', product, '', commission, gross, time || '']),
      ])
    } else if (source.startsWith('resultado|')) {
      const key = source.slice('resultado|'.length)
      copies.set(`${key.replace('|', '||')}!A:N`, [
        RESULTS_HEADER,
        ...(data.results[key] || []).map(([day, spent, sales]) => [day, spent, '', '', '', '', '', sales]),
      ])
    } else if (source.includes('|')) {
      const rows = data.spend[source] || []
      // Planilha sem coluna de campanha: o filtro de campanha não se aplica (igual à leitura direta)
      const header = rows.length && rows.every(r => r[1] == null) ? SPEND_HEADER.map((h, i) => (i === 1 ? '' : h)) : SPEND_HEADER
      copies.set(`${source.replace('|', '||')}!A:Z`, [header, ...rows])
    }
  }
  return copies
}
