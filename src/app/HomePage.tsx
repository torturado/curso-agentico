import { CircleCheck } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { courseModules } from '@/course/modules'
import { isModuleComplete, useProgress } from '@/course/progress'
import { HeroTrace } from './HeroTrace'

export function HomePage() {
  const progress = useProgress()
  const completed = courseModules.filter((module) => isModuleComplete(progress, module.slug, module.exercises)).length
  const next =
    courseModules.find((module) => !isModuleComplete(progress, module.slug, module.exercises)) ?? courseModules[0]

  return (
    <div className="mx-auto max-w-page px-4 sm:px-6">
      <section className="grid gap-10 pt-12 pb-16 sm:pt-16 lg:grid-cols-[1.15fr_minmax(0,1fr)] lg:items-end lg:gap-14">
        <div>
          <h1 className="type-display text-display text-balance">El modelo no ejecuta nada.</h1>
          <p className="mt-6 max-w-lesson text-lg leading-relaxed text-ink">
            Un modelo de lenguaje solo escribe texto. Cuando «usa una herramienta», escribe la intención de usarla, y es
            tu código el que la valida, la ejecuta y le devuelve el resultado. Ese código es el <em>harness</em>, y casi
            todos los fallos de un agente viven en él.
          </p>
          <p className="mt-4 max-w-lesson text-lg leading-relaxed text-ink-muted">
            En este curso lo construyes, lo rompes a propósito y lo mides: tokens, llamadas a herramientas, el bucle,
            memoria, MCP, varios agentes, evaluación y seguridad.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link to={`/modulo/${next.slug}`}>
                {completed === 0 ? 'Empezar el curso' : `Seguir con el módulo ${next.number}`}
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to="/modulo/el-harness">Ir al simulador del bucle</Link>
            </Button>
          </div>
        </div>
        <div className="rounded-lg border border-rule-strong bg-surface p-4 sm:p-5">
          <HeroTrace />
        </div>
      </section>

      <section aria-labelledby="temario" className="border-t-2 border-ink pt-6 pb-12">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="temario" className="type-heading text-h2">
            Temario
          </h2>
          <p className="text-sm text-ink-muted tabular-nums">
            {completed} de {courseModules.length} módulos completados
          </p>
        </div>
        <ol className="mt-4">
          {courseModules.map((module) => {
            const done = isModuleComplete(progress, module.slug, module.exercises)
            return (
              <li key={module.slug} className="border-b border-rule">
                <Link
                  to={`/modulo/${module.slug}`}
                  className="group grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 py-4 sm:grid-cols-[3.5rem_minmax(0,1fr)_auto] sm:items-baseline"
                >
                  <span className="type-display text-3xl leading-none text-ink-muted tabular-nums group-hover:text-ink">
                    {module.number}
                  </span>
                  <span className="min-w-0">
                    <span className="type-heading block text-h3 group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
                      {module.title}
                    </span>
                    <span className="mt-1 block text-ui text-ink-muted">{module.outcome}</span>
                  </span>
                  <span className="col-start-2 mt-2 flex items-center gap-2 text-sm text-ink-muted tabular-nums sm:col-start-3 sm:mt-0">
                    {done ? (
                      <>
                        <CircleCheck aria-hidden className="size-4 text-ok" />
                        Completado
                      </>
                    ) : (
                      `${module.minutes} min`
                    )}
                  </span>
                </Link>
              </li>
            )
          })}
        </ol>
      </section>

      <section aria-labelledby="fuentes" className="border-t border-rule pt-6 pb-20">
        <h2 id="fuentes" className="type-heading text-h3">
          Fuentes
        </h2>
        <p className="mt-3 max-w-lesson text-ui leading-relaxed text-ink-muted">
          Cada módulo termina con sus fuentes: los artículos originales, las especificaciones y la documentación de cada
          proveedor, para que puedas comprobar cualquier dato. La selección de temas y varios criterios del curso siguen{' '}
          <a
            href="https://www.oreilly.com/library/view/an-illustrated-guide/9798341662681/"
            target="_blank"
            rel="noreferrer"
            className="underline decoration-rule-strong underline-offset-4 hover:decoration-current"
          >
            <cite>An Illustrated Guide to AI Agents</cite>
          </a>
          , de Maarten Grootendorst y Jay Alammar (O’Reilly, 2026). Cuando una recomendación es suya, el módulo lo dice
          y los cita.
        </p>
      </section>
    </div>
  )
}
