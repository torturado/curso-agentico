import { RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { ChoiceList } from '@/components/lesson/ChoiceList'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type Choice = 0 | 1

type Scenario = {
  id: string
  task: string
  answer: Choice
  why: string
}

const CHOICES = ['Un agente', 'Varios agentes']
const VERDICTS = ['No: aquí basta un agente. ', 'No: aquí compensan varios agentes. ']

const scenarios: Array<Scenario> = [
  {
    id: 'envio',
    task: 'Responder a un cliente cuánto cuesta enviar su último pedido: buscar el pedido, cotizar el envío y contestar.',
    answer: 0,
    why: 'Son dos herramientas con los pasos encadenados (sin el pedido no hay peso que cotizar), y el contexto es pequeño. Partirlo añade llamadas, traspasos y trayectorias que revisar, y no hay nada que hacer en paralelo.',
  },
  {
    id: 'transportistas',
    task: 'Comparar las condiciones de doce empresas de transporte leyendo la web de cada una.',
    answer: 1,
    why: 'Son doce investigaciones independientes que pueden ir en paralelo. Cada subagente solo necesita su empresa, y el orquestador recibe doce resultados cortos en lugar de doce webs enteras.',
  },
  {
    id: 'herramientas',
    task: 'Un asistente interno con 120 herramientas de facturación, almacén, atención al cliente y personal.',
    answer: 1,
    why: 'Para Grootendorst y Alammar (2026) es el principal argumento práctico a favor de los subagentes. Con decenas de herramientas, el modelo elige mal. Con cuatro especialistas, uno por área y cada uno con solo sus herramientas, el orquestador elige entre cuatro opciones y cada especialista entre unas treinta de media.',
  },
  {
    id: 'refactor',
    task: 'Cambiar la firma de una función que se usa en 30 archivos, donde cada cambio depende de los anteriores.',
    answer: 0,
    why: 'Los pasos están acoplados y todos necesitan el mismo contexto. Ningún subagente puede trabajar sin saber qué cambiaron los demás. Anthropic señala que la mayoría de las tareas de código tienen menos partes paralelizables que la investigación.',
  },
  {
    id: 'sin-evals',
    task: 'Tu agente de soporte funciona, pero no tienes evals que midan si acierta ni guardas sus trayectorias. Quieres partirlo en cinco agentes para que «escale mejor».',
    answer: 0,
    why: 'Si no puedes medir ni revisar lo que hace un agente, con cinco tampoco podrás. Grootendorst y Alammar (2026) cuentan la evaluación entre los costes de un sistema multiagente. Monta primero las evals, guarda las trayectorias y decide después si repartir.',
  },
  {
    id: 'proveedor',
    task: 'Tu agente de compras tiene que acordar plazos de entrega con el agente de ventas de un proveedor, que funciona en la infraestructura de otra empresa.',
    answer: 1,
    why: 'Son dos agentes de organizaciones distintas que no comparten código ni datos. Para eso existen protocolos entre agentes como A2A. Con A2A, cada uno publica qué sabe hacer y los dos se comunican sin conocer el interior del otro.',
  },
]

export function SingleOrMultiDrill() {
  const [answers, setAnswers] = useState<ReadonlyMap<string, number>>(new Map())
  const answered = scenarios.filter((scenario) => answers.has(scenario.id))
  const right = answered.filter((scenario) => answers.get(scenario.id) === scenario.answer).length

  return (
    <div>
      <ol className="flex flex-col divide-y divide-rule">
        {scenarios.map((scenario, index) => {
          const chosen = answers.get(scenario.id)
          return (
            <li key={scenario.id} className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2 px-4 py-4 sm:px-5">
              <span className="type-label pt-0.5 text-sm text-ink-muted tabular-nums">{index + 1}.</span>
              <div className="min-w-0">
                <p className="text-ui leading-snug font-medium">{scenario.task}</p>
                <div className="mt-2.5 max-w-sm">
                  <ChoiceList
                    name={`un-agente-o-varios-${scenario.id}`}
                    options={CHOICES}
                    chosen={chosen}
                    correct={scenario.answer}
                    reveal={chosen !== undefined}
                    disabled={chosen !== undefined}
                    onChoose={(option) => setAnswers((previous) => new Map(previous).set(scenario.id, option))}
                  />
                </div>
                {chosen === undefined ? null : (
                  <p aria-live="polite" className="mt-2.5 text-ui leading-relaxed">
                    <span className={cn('font-semibold', chosen === scenario.answer ? 'text-ok' : 'text-fail')}>
                      {chosen === scenario.answer ? 'Bien. ' : VERDICTS[scenario.answer]}
                    </span>
                    {scenario.why}
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-3 border-t border-rule px-4 py-3 sm:px-5">
        <p className="text-sm text-ink-muted tabular-nums" aria-live="polite">
          {answered.length === 0
            ? `${scenarios.length} casos. Elige en cada uno.`
            : `${right} de ${answered.length} ${answered.length === 1 ? 'acertado' : 'acertados'}, ${scenarios.length - answered.length} sin responder.`}
        </p>
        <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setAnswers(new Map())}>
          <RotateCcw data-icon="inline-start" />
          Empezar de nuevo
        </Button>
      </div>
    </div>
  )
}
