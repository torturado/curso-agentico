import { Link } from 'react-router'
import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-page px-4 py-20 sm:px-6">
      <h1 className="type-display text-h1">Esta página no existe</h1>
      <p className="mt-4 max-w-lesson text-ink-muted">
        La dirección no corresponde a ningún módulo del curso. Vuelve al temario y elige uno.
      </p>
      <Button asChild className="mt-8">
        <Link to="/">Ir al temario</Link>
      </Button>
    </div>
  )
}
