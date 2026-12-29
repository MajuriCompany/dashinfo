import { useEffect, useMemo, useState } from 'react'
import { inRange } from '../utils/dateUtils'
import { fmt } from '../utils/formatters'

const PAGE = 20

// Vendas da oferta no período, uma por linha, da mais recente pra mais antiga
export default function SalesList({ productRows, range }) {
  const [limit, setLimit] = useState(PAGE)
  const [open, setOpen]   = useState(false)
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
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} className="w-full px-4 py-3 flex items-center justify-between text-left">
        <span className="text-sm font-semibold text-gray-700">Lista de vendas do período ({fmt.num(sales.length)})</span>
        <span className="text-xs font-medium text-blue-600">{open ? 'Fechar' : 'Ver lista'}</span>
      </button>
      {open && <div className="overflow-x-auto">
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
      </div>}
      {open && sales.length > limit && (
        <button onClick={() => setLimit(l => l + 50)} className="w-full py-2.5 text-xs font-medium text-blue-600 hover:bg-gray-50">
          Ver mais ({fmt.num(sales.length - limit)})
        </button>
      )}
    </div>
  )
}
