import { useEffect, useMemo, useState } from 'react'
import { inRange } from '../utils/dateUtils'
import { fmt } from '../utils/formatters'

const PAGE = 20

// Vendas da oferta no período, uma por linha, da mais recente pra mais antiga
export default function SalesList({ productRows, range }) {
  const [limit, setLimit] = useState(PAGE)
  useEffect(() => { setLimit(PAGE) }, [productRows, range])

  const sales = useMemo(() =>
    productRows
      .filter(r => inRange(r.date, range.start, range.end))
      .sort((a, b) => b.date - a.date || (b.time || '').localeCompare(a.time || '')),
    [productRows, range]
  )
  if (!sales.length) return null

  return (
    <div className="bg-white rounded-lg shadow-sm">
      <div className="px-4 pt-4 pb-2">
        <h3 className="text-sm font-semibold text-gray-700">Vendas do período ({fmt.num(sales.length)})</h3>
        <p className="text-xs text-gray-400">Horário de São Paulo. Vendas antigas não têm horário.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[11px] sm:text-xs">
          <thead className="bg-gray-50 border-b">
            <tr>
              {['Data', 'Horário', 'Produto'].map(h => <th key={h} className="text-left px-2 sm:px-3 py-2 text-gray-500">{h}</th>)}
              {['Comissão', 'Fat. Bruto'].map(h => <th key={h} className="text-right px-2 sm:px-3 py-2 text-gray-500 sm:whitespace-nowrap">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {sales.slice(0, limit).map((s, i) => (
              <tr key={i} className="border-b hover:bg-gray-50">
                <td className="px-2 sm:px-3 py-2 text-gray-600 whitespace-nowrap">{fmt.date(s.date).slice(0, 5)}<span className="hidden sm:inline">{fmt.date(s.date).slice(5)}</span></td>
                <td className={`px-2 sm:px-3 py-2 ${s.time ? 'font-semibold text-gray-800' : 'text-gray-300'}`}>{s.time || '—'}</td>
                <td className="px-2 sm:px-3 py-2 text-gray-700">{s.product}</td>
                <td className="px-2 sm:px-3 py-2 text-right text-gray-700 whitespace-nowrap">{fmt.brl(s.comissao)}</td>
                <td className="px-2 sm:px-3 py-2 text-right text-gray-700 whitespace-nowrap">{fmt.brl(s.faturamento)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sales.length > limit && (
        <button onClick={() => setLimit(l => l + 50)} className="w-full py-2.5 text-xs font-medium text-blue-600 hover:bg-gray-50">
          Ver mais ({fmt.num(sales.length - limit)})
        </button>
      )}
    </div>
  )
}
