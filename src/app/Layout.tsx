import { Monitor, Moon, Sun } from 'lucide-react'
import { useState } from 'react'
import { Link, Outlet, ScrollRestoration } from 'react-router'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { applyTheme, readThemeChoice } from './theme'
import type { ThemeChoice } from './theme'

const nextTheme: Record<ThemeChoice, ThemeChoice> = { system: 'light', light: 'dark', dark: 'system' }
const themeLabel: Record<ThemeChoice, string> = {
  system: 'Tema del sistema',
  light: 'Tema claro',
  dark: 'Tema oscuro',
}

function ThemeToggle() {
  const [choice, setChoice] = useState<ThemeChoice>(readThemeChoice)
  const Icon = choice === 'light' ? Sun : choice === 'dark' ? Moon : Monitor
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`${themeLabel[choice]}. Cambiar a ${themeLabel[nextTheme[choice]].toLowerCase()}`}
          onClick={() => {
            const next = nextTheme[choice]
            applyTheme(next)
            setChoice(next)
          }}
        >
          <Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{themeLabel[choice]}</TooltipContent>
    </Tooltip>
  )
}

export function Layout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2"
      >
        Saltar al contenido
      </a>
      <header className="border-b border-rule">
        <div className="mx-auto flex h-14 max-w-page items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="type-heading text-lg leading-none tracking-tight">
            Dentro del bucle
          </Link>
          <ThemeToggle />
        </div>
      </header>
      <main id="contenido" className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-rule">
        <div className="mx-auto max-w-page px-4 py-6 text-sm text-ink-muted sm:px-6">
          Curso interactivo sobre agentes LLM. Las simulaciones usan un modelo guionizado que se ejecuta en tu
          navegador: no se envía nada a ningún servidor. Datos de modelos y APIs comprobados en diciembre de 2026.
        </div>
      </footer>
      <ScrollRestoration />
    </div>
  )
}
