import { useId, useState } from 'react'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { ProbabilityChart, formatPercent } from './ProbabilityChart'
import { CRASH_ONLY_SHARE, effectiveFalsePositive, noVerifier, selectBestOfN, verifiers } from './verifier'
import type { Verifier, VerifierId } from './verifier'

const MAX_CANDIDATES = 20
const CANDIDATE_COUNTS = Array.from({ length: MAX_CANDIDATES }, (_, index) => index + 1)

function findVerifier(id: string): Verifier {
  return verifiers.find((verifier) => verifier.id === id) ?? noVerifier
}

function OutcomeBar({ correct, wrong, none }: { correct: number; wrong: number; none: number }) {
  const parts = [
    { key: 'correct', label: 'Devuelve uno correcto', value: correct, swatch: 'bg-ok' },
    {
      key: 'wrong',
      label: 'Devuelve uno incorrecto que el verificador dio por bueno',
      value: wrong,
      swatch: 'bg-fail',
    },
    { key: 'none', label: 'Ninguno pasa: no devuelve nada y lo dice', value: none, swatch: 'bg-rule-strong' },
  ]
  return (
    <div>
      <div className="flex h-4 overflow-hidden rounded-sm bg-sunken" aria-hidden>
        {parts.map((part) => (
          <span key={part.key} className={part.swatch} style={{ width: `${(part.value * 100).toFixed(2)}%` }} />
        ))}
      </div>
      <ul className="mt-3 flex flex-col gap-1.5" aria-live="polite">
        {parts.map((part) => (
          <li key={part.key} className="grid grid-cols-[0.75rem_minmax(0,1fr)_auto] items-baseline gap-x-2.5 text-ui">
            <span aria-hidden className={cn('size-2.5 rounded-sm', part.swatch)} />
            <span className="leading-snug">{part.label}</span>
            <span className="font-medium tabular-nums">{formatPercent(part.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function BestOfNVerifier() {
  const [candidates, setCandidates] = useState(8)
  const [pPercent, setPPercent] = useState(30)
  const [verifierId, setVerifierId] = useState<VerifierId>('compila')
  const [failClosed, setFailClosed] = useState(true)
  const baseId = useId()
  const p = pPercent / 100
  const verifier = findVerifier(verifierId)
  const falsePositive = effectiveFalsePositive(verifier, failClosed)
  const falseNegative = verifier.falseNegative

  const selection = selectBestOfN(p, candidates, falsePositive, falseNegative)
  const results = CANDIDATE_COUNTS.map((count) => ({
    count,
    selection: selectBestOfN(p, count, falsePositive, falseNegative),
  }))
  const returnedCurve = results.map(({ count, selection: result }) => ({ x: count, y: result.correct }))
  const passAtNCurve = results.map(({ count, selection: result }) => ({ x: count, y: result.passAtN }))

  const runsTests = verifierId === 'tests'

  return (
    <div>
      <div className="grid gap-x-8 gap-y-5 border-b border-rule px-4 py-4 sm:grid-cols-2 sm:px-5">
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-3 text-ui">
            Candidatos generados: <span className="font-medium whitespace-nowrap tabular-nums">N = {candidates}</span>
          </legend>
          <Slider
            aria-label="Candidatos generados, N"
            min={1}
            max={MAX_CANDIDATES}
            step={1}
            value={[candidates]}
            onValueChange={(values) => setCandidates(values[0] ?? 8)}
          />
        </fieldset>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-3 text-ui">
            Cada candidato es correcto con probabilidad{' '}
            <span className="font-medium whitespace-nowrap tabular-nums">p = {formatPercent(p)}</span>
          </legend>
          <Slider
            aria-label="Probabilidad de que cada candidato sea correcto"
            aria-valuetext={formatPercent(p)}
            min={5}
            max={90}
            step={5}
            value={[pPercent]}
            onValueChange={(values) => setPPercent(values[0] ?? 30)}
          />
        </fieldset>
        <fieldset className="sm:col-span-2">
          <legend className="mb-2 text-ui">Verificador</legend>
          <RadioGroup
            value={verifierId}
            onValueChange={(value) => setVerifierId(findVerifier(value).id)}
            className="gap-x-6 gap-y-3 sm:grid-cols-2"
          >
            {verifiers.map((option) => {
              const id = `${baseId}-${option.id}`
              return (
                <div key={option.id} className="flex items-start gap-2.5">
                  <RadioGroupItem id={id} value={option.id} className="mt-1" />
                  <label htmlFor={id} className="min-w-0 cursor-pointer text-ui leading-snug">
                    {option.label}
                    <span className="block text-sm text-ink-muted">{option.detail}</span>
                    <span className="block text-sm text-ink-muted tabular-nums">
                      Aprueba el {formatPercent(effectiveFalsePositive(option, failClosed), 0)} de los incorrectos.
                    </span>
                    <span className="block text-sm text-ink-muted tabular-nums">
                      Suspende el {formatPercent(option.falseNegative, 0)} de los correctos.
                    </span>
                  </label>
                </div>
              )
            })}
          </RadioGroup>
        </fieldset>
        <div className="flex items-start gap-3 sm:col-span-2 sm:border-t sm:border-rule sm:pt-4">
          <Switch
            id={`${baseId}-fail-closed`}
            checked={failClosed}
            onCheckedChange={setFailClosed}
            disabled={!runsTests}
            className="mt-0.5"
          />
          <label
            htmlFor={`${baseId}-fail-closed`}
            className={cn('text-ui leading-snug', runsTests ? 'cursor-pointer' : 'text-ink-muted')}
          >
            Si el código lanza una excepción en un test, el candidato puntúa 0 (falla cerrado)
            <span className="block text-sm text-ink-muted">
              {runsTests
                ? `Apagado, el verificador se salta los tests en los que el código lanza una excepción y puntúa con los demás. El ${formatPercent(CRASH_ONLY_SHARE, 0)} de los candidatos incorrectos solo falla así, con entradas no válidas.`
                : 'Solo afecta a los tests, el único verificador que ejecuta el código.'}
            </span>
          </label>
        </div>
      </div>

      <div className="grid gap-x-8 gap-y-6 px-4 py-4 sm:px-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="flex flex-col gap-4">
          <p className="type-label text-sm text-ink-muted">Lo que devuelve best-of-N con {candidates} candidatos</p>
          <OutcomeBar correct={selection.correct} wrong={selection.wrong} none={selection.none} />
          <dl className="grid gap-y-2 border-t border-rule pt-3 text-ui">
            <div>
              <dt className="text-sm text-ink-muted">Hay al menos un candidato correcto entre los {candidates}</dt>
              <dd className="font-medium tabular-nums">{formatPercent(selection.passAtN)}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">De los candidatos que el verificador aprueba, son correctos</dt>
              <dd className="font-medium tabular-nums">
                {formatPercent(selection.precision)}{' '}
                <span className="text-sm font-normal text-ink-muted">(no depende de N)</span>
              </dd>
            </div>
          </dl>
        </div>
        <div>
          <p className="type-label mb-3 text-sm text-ink-muted">Probabilidad de devolver uno correcto</p>
          <ProbabilityChart
            series={[
              {
                id: 'devuelve',
                label: `Best-of-N con «${verifier.label}»`,
                points: returnedCurve,
                tone: 'strong',
              },
              { id: 'pass', label: 'Hay al menos uno correcto', points: passAtNCurve, tone: 'reference' },
            ]}
            xMin={1}
            xMax={MAX_CANDIDATES}
            xTicks={[1, 5, 10, 15, 20]}
            xLabel="Candidatos (N)"
            marker={{ x: candidates, y: selection.correct }}
            description={`Probabilidad de devolver un candidato correcto con el verificador ${verifier.label}, de N = 1 a N = ${MAX_CANDIDATES}, frente a la probabilidad de que haya al menos uno correcto.`}
          />
        </div>
      </div>

      <p className="border-t border-rule px-4 py-3 text-sm text-ink-muted sm:px-5">
        Cálculo exacto: los candidatos son independientes y, entre los aprobados, se elige uno al azar. Las tasas de
        acierto de cada verificador son supuestos de este ejemplo. Las de tu verificador se miden con candidatos cuya
        corrección ya conoces.
      </p>
    </div>
  )
}
