import { useEffect, useId, useMemo, useState } from 'react'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { formatCount } from '@/lib/tokens'
import { cn } from '@/lib/utils'

type Tokenizer = {
  encode: (text: string) => Array<number>
  decode: (ids: Iterable<number>) => string
}

let loading: Promise<Tokenizer> | null = null

/** Loads o200k_base on first use. Special-token strings typed by the learner are encoded as plain text. */
function loadTokenizer(): Promise<Tokenizer> {
  loading ??= import('gpt-tokenizer/encoding/o200k_base').then((module) => ({
    encode: (text: string) => module.encode(text, { disallowedSpecial: new Set() }),
    decode: module.decode,
  }))
  return loading
}

function useTokenizer(): Tokenizer | null {
  const [tokenizer, setTokenizer] = useState<Tokenizer | null>(null)
  useEffect(() => {
    let active = true
    void loadTokenizer().then((loaded) => {
      if (active) {
        setTokenizer(loaded)
      }
    })
    return () => {
      active = false
    }
  }, [])
  return tokenizer
}

type Chip = { text: string; tokens: number; start: number }

const REPLACEMENT = '�'
/** UTF-8 encodes a character in at most four bytes, so four tokens always complete it. */
const MAX_GROUP = 4

/**
 * One chip per token. A character split across several byte-level tokens (an
 * emoji, for instance) decodes to U+FFFD on its own, so those tokens share a chip.
 */
function toChips(ids: Array<number>, decode: Tokenizer['decode']): Array<Chip> {
  const chips: Array<Chip> = []
  let index = 0
  while (index < ids.length) {
    let size = 1
    let text = decode(ids.slice(index, index + size))
    while (text.includes(REPLACEMENT) && size < MAX_GROUP && index + size < ids.length) {
      size += 1
      text = decode(ids.slice(index, index + size))
    }
    chips.push({ text, tokens: size, start: index })
    index += size
  }
  return chips
}

function visible(text: string): string {
  return text.replaceAll(' ', '·').replaceAll('\n', '↵').replaceAll('\t', '⇥')
}

const MAX_CHIPS = 1500

const graphemes = new Intl.Segmenter('es', { granularity: 'grapheme' })

/** Characters as a reader counts them: an emoji with a skin tone is one, not four UTF-16 units. */
function characterCount(text: string): number {
  let count = 0
  for (const _segment of graphemes.segment(text)) {
    count += 1
  }
  return count
}

function TokenStrip({ text, tokenizer }: { text: string; tokenizer: Tokenizer }) {
  const chips = useMemo(() => toChips(tokenizer.encode(text), tokenizer.decode), [text, tokenizer])
  const shown = chips.slice(0, MAX_CHIPS)
  return (
    <>
      <p className="font-mono text-code leading-loose">
        {shown.map((chip, index) => (
          <span
            key={chip.start}
            title={chip.tokens > 1 ? `${chip.tokens} tokens para un solo carácter` : undefined}
            className={cn(
              'mr-px inline-block max-w-full rounded-sm px-0.5 leading-normal break-all whitespace-pre-wrap',
              index % 2 === 0 ? 'bg-sunken' : 'bg-rule',
              chip.tokens > 1 && 'underline decoration-dotted underline-offset-4',
            )}
          >
            {visible(chip.text)}
          </span>
        ))}
      </p>
      {chips.length > shown.length ? (
        <p className="mt-1 text-sm text-ink-muted">
          Se muestran los primeros {formatCount(MAX_CHIPS)} tokens de {formatCount(chips.length)}.
        </p>
      ) : null}
    </>
  )
}

type Sample = { label: string; text: string }
type SampleSet = { id: string; label: string; samples: Array<Sample> }

const sampleSets: Array<SampleSet> = [
  {
    id: 'idiomas',
    label: 'Español e inglés',
    samples: [
      {
        label: 'Español',
        text: 'Tu último pedido sale del almacén de Zaragoza. Enviarlo a Valencia cuesta 6,90 € y tarda dos días laborables. El servicio de tarifas no responde. Vuelve a intentarlo dentro de unos minutos.',
      },
      {
        label: 'Inglés',
        text: 'Your latest order ships from the Zaragoza warehouse. Sending it to Valencia costs €6.90 and takes two business days. The rates service is not responding. Try again in a few minutes.',
      },
    ],
  },
  {
    id: 'json',
    label: 'Prosa y JSON',
    samples: [
      {
        label: 'Prosa',
        text: 'El pedido P-88213 pesa 2,4 kg, sale del almacén de Zaragoza y está pendiente de envío.',
      },
      {
        label: 'JSON compacto, como lo devuelve la herramienta',
        text: '{"pedido_id":"P-88213","peso_kg":2.4,"almacen":"Zaragoza","estado":"pendiente de envío"}',
      },
      {
        label: 'JSON con espacios, como escribe la plantilla de Qwen las definiciones de herramientas',
        text: '{"pedido_id": "P-88213", "peso_kg": 2.4, "almacen": "Zaragoza", "estado": "pendiente de envío"}',
      },
      {
        label: 'JSON con sangría',
        text: '{\n  "pedido_id": "P-88213",\n  "peso_kg": 2.4,\n  "almacen": "Zaragoza",\n  "estado": "pendiente de envío"\n}',
      },
    ],
  },
  {
    id: 'numeros',
    label: 'Números y fechas',
    samples: [
      { label: 'Precio', text: '6,90 €' },
      { label: 'Cifra grande', text: '1.234.567,89' },
      { label: 'Decimal largo', text: '3.141592653589793' },
      { label: 'Fecha en texto', text: '10 de diciembre de 2026' },
      { label: 'Fecha ISO 8601', text: '2026-12-10' },
      { label: 'Fecha y hora ISO 8601', text: '2026-12-10T17:30:00+01:00' },
    ],
  },
  {
    id: 'identificadores',
    label: 'Identificadores',
    samples: [
      { label: 'Cliente', text: 'C-1042' },
      { label: 'Pedido', text: 'P-88213' },
      { label: 'UUID', text: '3f2a9c1e-7b4d-4e8a-9c2f-1a2b3c4d5e6f' },
    ],
  },
  {
    id: 'control',
    label: 'Tokens especiales y emoji',
    samples: [
      { label: 'Cabecera de turno de Qwen escrita como texto', text: '<|im_start|>system' },
      { label: 'Etiqueta de llamada de Qwen escrita como texto', text: '<tool_call>' },
      { label: 'Un emoji', text: 'Gracias 👍🏽' },
    ],
  },
]

function percentMore(more: number, base: number): string {
  return `${Math.round(((more - base) / base) * 100).toLocaleString('es-ES')} %`
}

/** Shows how o200k_base splits text into tokens, with fixed comparisons and a free text box. */
export function TokenizerPlayground() {
  const tokenizer = useTokenizer()
  const [setId, setSetId] = useState('idiomas')
  const [ownText, setOwnText] = useState('¿Cuánto me costaría enviar mi último pedido a Valencia?')
  const baseId = useId()
  const sampleSet = sampleSets.find((candidate) => candidate.id === setId) ?? sampleSets[0]

  const counts = useMemo(
    () => (tokenizer ? (sampleSet?.samples ?? []).map((sample) => tokenizer.encode(sample.text).length) : []),
    [tokenizer, sampleSet],
  )
  const spanish = counts[0]
  const english = counts[1]

  return (
    <div>
      <div className="border-b border-rule px-4 py-4 sm:px-5">
        <p id={`${baseId}-sets`} className="type-label text-sm text-ink-muted">
          Comparación
        </p>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={1}
          value={setId}
          onValueChange={(value) => {
            if (value) {
              setSetId(value)
            }
          }}
          aria-labelledby={`${baseId}-sets`}
          className="mt-1.5 flex-wrap"
        >
          {sampleSets.map((set) => (
            <ToggleGroupItem key={set.id} value={set.id}>
              {set.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="mt-2 text-sm text-ink-muted">
          Cada fondo alterno es un token. Un punto medio marca un espacio y ↵ un salto de línea.
        </p>
      </div>

      {tokenizer ? (
        <>
          <ol className="flex flex-col" aria-live="polite">
            {sampleSet?.samples.map((sample, index) => (
              <li key={sample.label} className="border-b border-rule px-4 py-3 sm:px-5">
                <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-4">
                  <p className="text-ui font-medium">{sample.label}</p>
                  <p className="text-sm text-ink-muted tabular-nums">
                    {formatCount(counts[index] ?? 0)} tokens, {formatCount(characterCount(sample.text))} caracteres
                  </p>
                </div>
                <TokenStrip text={sample.text} tokenizer={tokenizer} />
              </li>
            ))}
          </ol>
          {setId === 'idiomas' && spanish !== undefined && english !== undefined ? (
            <p className="border-b border-rule px-4 py-3 text-ui sm:px-5">
              {spanish === english
                ? 'Las dos versiones ocupan los mismos tokens.'
                : spanish > english
                  ? `El español ocupa un ${percentMore(spanish, english)} más que el inglés.`
                  : `El inglés ocupa un ${percentMore(english, spanish)} más que el español.`}
            </p>
          ) : null}

          <div className="px-4 py-4 sm:px-5">
            <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-4">
              <label htmlFor={`${baseId}-own-text`} className="text-ui font-medium">
                Tu texto
              </label>
              <p className="text-sm text-ink-muted tabular-nums">
                {formatCount(tokenizer.encode(ownText).length)} tokens, {formatCount(characterCount(ownText))}{' '}
                caracteres
              </p>
            </div>
            <Textarea
              id={`${baseId}-own-text`}
              value={ownText}
              onChange={(event) => setOwnText(event.target.value)}
              placeholder="Escribe o pega aquí cualquier texto"
              spellCheck={false}
              className="bg-surface font-mono dark:bg-surface"
            />
            <div className="mt-2">
              {ownText === '' ? (
                <p className="text-sm text-ink-muted">Escribe algo para ver sus tokens.</p>
              ) : (
                <TokenStrip text={ownText} tokenizer={tokenizer} />
              )}
            </div>
          </div>
        </>
      ) : (
        <p className="px-4 py-6 text-ui text-ink-muted sm:px-5">Cargando el tokenizador o200k_base…</p>
      )}
    </div>
  )
}
