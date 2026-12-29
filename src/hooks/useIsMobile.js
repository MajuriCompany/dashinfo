import { useEffect, useState } from 'react'

const QUERY = '(max-width: 639px)' // mesmo corte do "sm:" do Tailwind

// true na tela de celular; só pra gráfico, que não obedece classe de CSS
export function useIsMobile() {
  const [mobile, setMobile] = useState(() => window.matchMedia(QUERY).matches)
  useEffect(() => {
    const mq = window.matchMedia(QUERY)
    const onChange = e => setMobile(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return mobile
}
