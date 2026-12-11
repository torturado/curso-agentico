import { formatCount, useTokenCounter } from '@/lib/tokens'
import { CodeLines } from '@/widgets/llamadas-a-herramientas/CodeLines'
import { SKILL_BODY, SKILL_FILES, SKILL_FOLDER, SKILL_FRONTMATTER } from './skill-example'

function tokens(count: number | null): string {
  return count === null ? 'contando tokens…' : `${formatCount(count)} tokens`
}

/** The example Skill, layer by layer, with what each layer costs and when it enters the context. */
export function SkillAnatomy() {
  const counter = useTokenCounter()
  const tree = [
    `${SKILL_FOLDER}/`,
    ...['SKILL.md', ...SKILL_FILES].map((file, index, all) => `${index === all.length - 1 ? '└──' : '├──'} ${file}`),
  ].join('\n')

  return (
    <div className="flex flex-col gap-4 px-4 py-4 sm:px-5">
      <section aria-label="Carpeta de la Skill">
        <h3 className="type-label text-sm text-ink-muted">La carpeta</h3>
        <CodeLines body={{ kind: 'text', text: tree }} className="mt-1" />
      </section>
      <section aria-label="Capa 1: metadatos">
        <h3 className="type-label text-sm">
          1. Metadatos de SKILL.md: siempre en el contexto{' '}
          <span className="font-normal text-ink-muted tabular-nums">
            ({tokens(counter?.(SKILL_FRONTMATTER) ?? null)})
          </span>
        </h3>
        <p className="mt-0.5 text-sm text-ink-muted">
          El modelo solo ve name y description de cada Skill instalada, y por la descripción decide si la activa.
        </p>
        <CodeLines
          body={{ kind: 'text', text: SKILL_FRONTMATTER }}
          highlight={{ kind: 'contains', text: 'description:' }}
          className="mt-1"
        />
      </section>
      <section aria-label="Capa 2: cuerpo">
        <h3 className="type-label text-sm">
          2. Cuerpo de SKILL.md: al activarla{' '}
          <span className="font-normal text-ink-muted tabular-nums">({tokens(counter?.(SKILL_BODY) ?? null)})</span>
        </h3>
        <p className="mt-0.5 text-sm text-ink-muted">
          El procedimiento: qué herramientas usar, en qué orden y con qué reglas de la casa.
        </p>
        <CodeLines body={{ kind: 'text', text: SKILL_BODY }} className="mt-1" />
      </section>
      <section aria-label="Capa 3: archivos">
        <h3 className="type-label text-sm">3. Archivos de la carpeta: solo cuando el cuerpo los pide</h3>
        <p className="mt-0.5 text-sm text-ink-muted">
          {SKILL_FILES.join(' y ')}. Una devolución desde Valencia nunca carga las reglas de las islas.
        </p>
      </section>
      <p className="text-sm text-ink-muted">
        Tokens contados con o200k_base, el tokenizador (el programa que parte el texto en tokens) de OpenAI para GPT-4o
        y GPT-5. Con el de otro modelo, la cifra cambia un poco.
      </p>
    </div>
  )
}
