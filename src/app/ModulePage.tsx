import { MDXProvider } from '@mdx-js/react'
import { CircleCheck, Menu } from 'lucide-react'
import { Suspense, lazy } from 'react'
import type { ComponentProps, LazyExoticComponent } from 'react'
import type { MDXContent } from 'mdx/types'
import { Link, NavLink, useParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { courseModules, findModule } from '@/course/modules'
import type { CourseModule } from '@/course/modules'
import { isModuleComplete, useProgress } from '@/course/progress'
import { cn } from '@/lib/utils'
import { NotFoundPage } from './NotFoundPage'

const mdxComponents = {
  a: ({ href, children, ...props }: ComponentProps<'a'>) =>
    href?.startsWith('http') ? (
      <a href={href} target="_blank" rel="noreferrer" {...props}>
        {children}
      </a>
    ) : (
      <a href={href} {...props}>
        {children}
      </a>
    ),
}

// One lazy component per module, created once so React keeps each between renders.
const moduleContent = new Map<string, LazyExoticComponent<MDXContent>>(
  courseModules.map((module) => [module.slug, lazy(module.load)]),
)

function ModuleNav({ current, onNavigate }: { current: string; onNavigate?: () => void }) {
  const progress = useProgress()
  return (
    <ol className="flex flex-col">
      {courseModules.map((module) => {
        const done = isModuleComplete(progress, module.slug, module.exercises)
        return (
          <li key={module.slug}>
            <NavLink
              to={`/modulo/${module.slug}`}
              onClick={onNavigate}
              aria-current={module.slug === current ? 'page' : undefined}
              className={cn(
                'grid grid-cols-[1.5rem_minmax(0,1fr)_1rem] gap-x-2 rounded-md px-2 py-1.5 text-sm leading-snug',
                module.slug === current ? 'bg-sunken text-ink' : 'text-ink-muted hover:text-ink',
              )}
            >
              <span className="tabular-nums">{module.number}</span>
              <span>{module.title}</span>
              {done ? <CircleCheck aria-label="Completado" className="mt-0.5 size-3.5 text-ok" /> : <span />}
            </NavLink>
          </li>
        )
      })}
    </ol>
  )
}

function Pager({ module }: { module: CourseModule }) {
  const previous = courseModules.find((candidate) => candidate.number === module.number - 1)
  const next = courseModules.find((candidate) => candidate.number === module.number + 1)
  return (
    <nav
      aria-label="Módulos anterior y siguiente"
      className="mt-16 grid gap-3 border-t border-rule pt-6 sm:grid-cols-2"
    >
      {previous ? (
        <Link
          to={`/modulo/${previous.slug}`}
          className="group rounded-lg border border-rule px-4 py-3 hover:border-rule-strong"
        >
          <span className="block text-sm text-ink-muted">Anterior</span>
          <span className="type-heading block text-lg group-hover:underline">{previous.title}</span>
        </Link>
      ) : (
        <span />
      )}
      {next ? (
        <Link
          to={`/modulo/${next.slug}`}
          className="group rounded-lg border border-rule px-4 py-3 text-right hover:border-rule-strong sm:col-start-2"
        >
          <span className="block text-sm text-ink-muted">Siguiente</span>
          <span className="type-heading block text-lg group-hover:underline">{next.title}</span>
        </Link>
      ) : null}
    </nav>
  )
}

export function ModulePage() {
  const { slug } = useParams()
  const module = findModule(slug)
  const Content = module ? moduleContent.get(module.slug) : undefined
  if (!module || !Content) {
    return <NotFoundPage />
  }

  return (
    <div className="mx-auto max-w-page px-4 sm:px-6 lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-12">
      <aside className="hidden lg:block">
        <div className="sticky top-0 max-h-dvh overflow-y-auto py-8">
          <p className="type-label px-2 pb-2 text-sm text-ink-muted">Módulos</p>
          <ModuleNav current={module.slug} />
        </div>
      </aside>
      <article className="min-w-0 py-8 sm:py-10">
        <div className="mb-6 flex items-center justify-between gap-3 lg:hidden">
          <p className="text-sm text-ink-muted tabular-nums">
            Módulo {module.number} de {courseModules.length}
          </p>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm">
                <Menu data-icon="inline-start" />
                Módulos
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-80 max-w-[85vw]">
              <SheetHeader>
                <SheetTitle>Módulos</SheetTitle>
              </SheetHeader>
              <div className="px-2 pb-6">
                <ModuleNav current={module.slug} />
              </div>
            </SheetContent>
          </Sheet>
        </div>
        <p className="hidden text-sm text-ink-muted tabular-nums lg:block">Módulo {module.number}</p>
        <h1 className="type-display mt-1 text-h1 text-balance">{module.title}</h1>
        <Suspense fallback={<p className="mt-10 text-ink-muted">Cargando el módulo…</p>}>
          <MDXProvider components={mdxComponents}>
            <div className="prose-lesson">
              {/* Content comes from the module-level moduleContent map, so it is stable across renders. */}
              {/* oxlint-disable-next-line react/static-components */}
              <Content />
            </div>
          </MDXProvider>
        </Suspense>
        <Pager module={module} />
      </article>
    </div>
  )
}
