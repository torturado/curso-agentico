import { useEffect, useState } from 'react'
import { JsonView } from '@/components/trace/JsonView'
import { ToolCallView, Wire } from '@/components/trace/Trace'
import { cn } from '@/lib/utils'

type Row = { role: 'user' | 'assistant' | 'tool' | 'harness'; label?: string; body: React.ReactNode }

const rows: Array<Row> = [
  { role: 'user', body: '¿Cuánto me costaría enviar mi último pedido a Valencia?' },
  {
    role: 'assistant',
    body: (
      <ToolCallView
        call={{
          id: 'call_8f2k1',
          type: 'function',
          function: { name: 'cotizar_envio', arguments: '{"origen":"Zaragoza","destino":"Valencia","peso_kg":2.4}' },
        }}
      />
    ),
  },
  {
    role: 'harness',
    label: 'tu código',
    body: 'Valida los argumentos, ejecuta cotizar_envio() y guarda el resultado.',
  },
  { role: 'tool', body: <JsonView compact value={{ precio_eur: 6.9, plazo_dias: 2 }} /> },
  { role: 'assistant', body: 'Enviarlo a Valencia cuesta 6,90 € y tarda 2 días laborables.' },
]

/**
 * One pass of the agent loop, revealed row by row on first load. With reduced
 * motion every row is visible at once.
 */
export function HeroTrace() {
  const [visible, setVisible] = useState(() =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ? rows.length : 1,
  )
  useEffect(() => {
    if (visible >= rows.length) {
      return
    }
    const timer = window.setTimeout(() => setVisible((count) => count + 1), 700)
    return () => window.clearTimeout(timer)
  }, [visible])

  return (
    <ol aria-label="Una vuelta del bucle de un agente" className="flex flex-col gap-3">
      {rows.map((row, index) => (
        <li
          key={row.role + String(index)}
          className={cn(
            'transition-[opacity,translate] duration-500 ease-out',
            index < visible ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0',
          )}
        >
          <Wire speaker={row.role} label={row.label}>
            {typeof row.body === 'string' ? <p className="text-ui leading-snug">{row.body}</p> : row.body}
          </Wire>
        </li>
      ))}
    </ol>
  )
}
