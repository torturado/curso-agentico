/**
 * A small retrieval engine that runs in the browser: TF-IDF vectors, cosine
 * similarity, and three ways of choosing what reaches the model (fixed top-k,
 * a similarity threshold, and a threshold followed by MMR). TF-IDF stands in
 * for a neural embedding model; the selection logic is the same for both.
 */

export type PolicyDocument = { id: string; title: string; text: string }

/** The shop's policies. D2 and D6 are near-duplicates of D1 and D5; most of the rest answer none of the queries. */
export const policyDocuments: Array<PolicyDocument> = [
  {
    id: 'D1',
    title: 'Devoluciones',
    text: 'Tienes 30 días desde la entrega para devolver un producto sin abrir. Te devolvemos el importe por el mismo medio de pago en 5 días laborables desde que recibimos la devolución.',
  },
  {
    id: 'D2',
    title: 'Devoluciones (texto de 2025)',
    text: 'Dispones de 30 días desde la entrega para devolver cualquier producto sin abrir. Devolvemos el importe por el mismo medio de pago en 5 días laborables desde que recibimos la devolución.',
  },
  {
    id: 'D3',
    title: 'Alimentos abiertos o en mal estado',
    text: 'Por seguridad alimentaria no aceptamos la devolución de alimentos abiertos, salvo que lleguen en mal estado. En ese caso, envíanos una foto en 48 horas y te devolvemos el importe.',
  },
  {
    id: 'D4',
    title: 'Envíos a la Península',
    text: 'Los pedidos salen del almacén de Zaragoza y llegan en 2 o 3 días laborables. El precio del envío depende del peso y de la ciudad de destino.',
  },
  {
    id: 'D5',
    title: 'Envíos a Canarias, Ceuta y Melilla',
    text: 'Enviamos a Canarias, Ceuta y Melilla con un recargo de 12 € por los trámites de aduana (DUA). El envío tarda de 5 a 8 días laborables.',
  },
  {
    id: 'D6',
    title: 'Preguntas frecuentes: envíos a las islas',
    text: '¿Enviáis a Canarias? Sí. Los envíos a Canarias, Ceuta y Melilla pagan un recargo de 12 € por la aduana (DUA) y tardan entre 5 y 8 días laborables.',
  },
  {
    id: 'D7',
    title: 'Tarjetas regalo',
    text: 'Las tarjetas regalo valen un año desde la compra. Para canjearla, escribe su código en el último paso del pago; si el pedido cuesta más, pagas la diferencia.',
  },
  {
    id: 'D8',
    title: 'Alérgenos',
    text: 'Cada ficha de producto indica sus alérgenos y si puede contener trazas. Los productos marcados «sin frutos secos» se elaboran en una línea separada.',
  },
  {
    id: 'D9',
    title: 'Envoltorio',
    text: 'Envolvemos cualquier pedido para regalo por 2,50 € y añadimos tu mensaje escrito a mano. No se puede envolver un pedido que ya ha salido.',
  },
  {
    id: 'D10',
    title: 'Facturas de empresa',
    text: 'Si necesitas factura a nombre de una empresa, guarda la razón social y el NIF en tu cuenta antes de pagar. La factura llega por correo cuando sale el pedido.',
  },
  {
    id: 'D11',
    title: 'Productos refrigerados',
    text: 'No enviamos productos refrigerados a Canarias, Ceuta ni Melilla, porque el trayecto supera las 48 horas. El resto del catálogo sí se envía.',
  },
  {
    id: 'D12',
    title: 'Pedidos de Navidad',
    text: 'Para recibir un pedido antes del 24 de diciembre, hazlo antes del 18 de diciembre si va a la Península y antes del 12 si va a Canarias, Ceuta o Melilla.',
  },
]

export type RetrievalQuery = { id: string; text: string }

export const retrievalQueries: Array<RetrievalQuery> = [
  { id: 'devolver', text: '¿Puedo devolver un turrón que ya he abierto?' },
  { id: 'canarias', text: '¿Qué recargo tiene enviar a Canarias y hasta cuándo puedo pedir para Navidad?' },
  { id: 'tarjeta', text: '¿Cómo canjeo una tarjeta regalo?' },
]

// Spanish function words, written without accents because the tokenizer strips them first.
const STOPWORDS = new Set(
  (
    'a al algo algun alguna algunas alguno algunos ante antes aun como con cual cuales cuando de del desde donde ' +
    'durante e el ella ellas ellos en entre era es esa esas ese eso esos esta estas este esto estos fue ha han hasta ' +
    'hay he la las le les lo los mas me mi mis muy nada ni no nos o os otra otro para pero poco por porque puede ' +
    'puedo que quien se sea ser si sin sobre su sus tambien te tu tus u un una uno unos unas va y ya yo cuanto ' +
    'cuanta cada cualquier tiene tienes'
  ).split(' '),
)

/** Words are cut to this many letters, a crude stemmer so that «devolver» and «devolución» count as one term. */
const STEM_LENGTH = 5

export function terms(text: string): Array<string> {
  return text
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 2 && !STOPWORDS.has(word) && !/^\d+$/.test(word))
    .map((word) => word.slice(0, STEM_LENGTH))
}

type Vector = Map<string, number>

function norm(vector: Vector): number {
  let sum = 0
  for (const value of vector.values()) {
    sum += value * value
  }
  return Math.sqrt(sum)
}

export function cosine(a: Vector, b: Vector): number {
  const denominator = norm(a) * norm(b)
  if (denominator === 0) {
    return 0
  }
  let dot = 0
  for (const [term, value] of a) {
    dot += value * (b.get(term) ?? 0)
  }
  return dot / denominator
}

export type TfIdfIndex = {
  /** Smoothed inverse document frequency, as in scikit-learn: ln((1 + N) / (1 + df)) + 1. */
  idf: Map<string, number>
  vectors: Map<string, Vector>
}

function weigh(words: Array<string>, idf: Map<string, number>): Vector {
  const vector: Vector = new Map()
  for (const word of words) {
    const weight = idf.get(word)
    // Query words that appear in no document carry no information about any of them.
    if (weight !== undefined) {
      vector.set(word, (vector.get(word) ?? 0) + weight)
    }
  }
  return vector
}

export function buildIndex(documents: Array<PolicyDocument>): TfIdfIndex {
  const tokenized = documents.map((document) => ({
    id: document.id,
    words: terms(`${document.title} ${document.text}`),
  }))
  const documentFrequency = new Map<string, number>()
  for (const { words } of tokenized) {
    for (const word of new Set(words)) {
      documentFrequency.set(word, (documentFrequency.get(word) ?? 0) + 1)
    }
  }
  const idf = new Map<string, number>()
  for (const [word, df] of documentFrequency) {
    idf.set(word, Math.log((1 + documents.length) / (1 + df)) + 1)
  }
  return { idf, vectors: new Map(tokenized.map(({ id, words }) => [id, weigh(words, idf)])) }
}

export function queryVector(index: TfIdfIndex, text: string): Vector {
  return weigh(terms(text), index.idf)
}

export type Method = 'top-k' | 'threshold' | 'mmr'

export type RetrievalSettings = { method: Method; k: number; threshold: number; lambda: number }

export type Verdict =
  | { kind: 'picked'; rank: number; mmrScore: number | null; closestPicked: { id: string; similarity: number } | null }
  | { kind: 'outside-top-k' }
  | { kind: 'below-threshold' }
  | { kind: 'not-reached'; closestPicked: { id: string; similarity: number } | null }

export type ScoredDocument = { document: PolicyDocument; relevance: number; verdict: Verdict }

function vectorOf(index: TfIdfIndex, id: string): Vector {
  return index.vectors.get(id) ?? new Map()
}

function closest(index: TfIdfIndex, id: string, picked: Array<string>): { id: string; similarity: number } | null {
  let best: { id: string; similarity: number } | null = null
  for (const other of picked) {
    const similarity = cosine(vectorOf(index, id), vectorOf(index, other))
    if (!best || similarity > best.similarity) {
      best = { id: other, similarity }
    }
  }
  return best
}

/**
 * Scores every document against the query and decides which ones reach the
 * model. Documents come back sorted by relevance; ties keep document order.
 */
export function retrieve(
  index: TfIdfIndex,
  documents: Array<PolicyDocument>,
  query: string,
  settings: RetrievalSettings,
): Array<ScoredDocument> {
  const q = queryVector(index, query)
  const ranked = documents
    .map((document, position) => ({ document, position, relevance: cosine(q, vectorOf(index, document.id)) }))
    .toSorted((a, b) => b.relevance - a.relevance || a.position - b.position)

  const verdicts = new Map<string, Verdict>()
  if (settings.method === 'top-k') {
    ranked.forEach((entry, rank) => {
      verdicts.set(
        entry.document.id,
        rank < settings.k
          ? { kind: 'picked', rank: rank + 1, mmrScore: null, closestPicked: null }
          : { kind: 'outside-top-k' },
      )
    })
  } else {
    const candidates = ranked.filter((entry) => entry.relevance >= settings.threshold)
    for (const entry of ranked) {
      if (entry.relevance < settings.threshold) {
        verdicts.set(entry.document.id, { kind: 'below-threshold' })
      }
    }
    if (settings.method === 'threshold') {
      // A threshold replaces k: everything similar enough goes in, however many that is.
      candidates.forEach((entry, rank) => {
        verdicts.set(entry.document.id, { kind: 'picked', rank: rank + 1, mmrScore: null, closestPicked: null })
      })
    } else {
      // Maximal Marginal Relevance (Carbonell and Goldstein, 1998): λ weighs relevance,
      // 1 − λ penalises similarity to what is already picked.
      const picked: Array<string> = []
      const remaining = [...candidates]
      while (picked.length < settings.k && remaining.length > 0) {
        let bestIndex = 0
        let bestScore = Number.NEGATIVE_INFINITY
        remaining.forEach((entry, position) => {
          const redundancy = closest(index, entry.document.id, picked)?.similarity ?? 0
          const score = settings.lambda * entry.relevance - (1 - settings.lambda) * redundancy
          if (score > bestScore) {
            bestScore = score
            bestIndex = position
          }
        })
        const [chosen] = remaining.splice(bestIndex, 1)
        if (!chosen) {
          break
        }
        verdicts.set(chosen.document.id, {
          kind: 'picked',
          rank: picked.length + 1,
          mmrScore: bestScore,
          closestPicked: closest(index, chosen.document.id, picked),
        })
        picked.push(chosen.document.id)
      }
      for (const entry of remaining) {
        verdicts.set(entry.document.id, {
          kind: 'not-reached',
          closestPicked: closest(index, entry.document.id, picked),
        })
      }
    }
  }

  return ranked.map(({ document, relevance }) => ({
    document,
    relevance,
    verdict: verdicts.get(document.id) ?? { kind: 'outside-top-k' },
  }))
}
