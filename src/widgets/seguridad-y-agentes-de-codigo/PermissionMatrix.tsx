import { Box, CircleCheck, CircleMinus, ShieldAlert, ShieldCheck, ShieldX, UserCheck } from 'lucide-react'
import { useId, useState } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import { defaultPermissions, risks, tasks } from './permissions'
import type { Permissions, RiskResult, TaskResult } from './permissions'

type Row<K extends keyof Permissions> = {
  key: K
  label: string
  options: Array<{ value: Permissions[K]; label: string }>
}

type AnyRow = { [K in keyof Permissions]: Row<K> }[keyof Permissions]

const rows: Array<AnyRow> = [
  {
    key: 'read',
    label: 'Leer archivos',
    options: [
      { value: 'no', label: 'No' },
      { value: 'si', label: 'Sí' },
    ],
  },
  {
    key: 'write',
    label: 'Escribir archivos',
    options: [
      { value: 'no', label: 'No' },
      { value: 'aprobacion', label: 'Con aprobación' },
      { value: 'si', label: 'Sí' },
    ],
  },
  {
    key: 'run',
    label: 'Ejecutar comandos',
    options: [
      { value: 'no', label: 'No' },
      { value: 'aprobacion', label: 'Con aprobación' },
      { value: 'si', label: 'Sí' },
    ],
  },
  {
    key: 'network',
    label: 'Red',
    options: [
      { value: 'sin-red', label: 'Sin red' },
      { value: 'registro', label: 'Solo el registro de paquetes' },
      { value: 'abierta', label: 'Abierta' },
    ],
  },
  {
    key: 'place',
    label: 'Dónde se ejecuta',
    options: [
      { value: 'portatil', label: 'En el portátil del usuario' },
      { value: 'sandbox', label: 'En un sandbox efímero' },
    ],
  },
  {
    key: 'approver',
    label: 'Quién aprueba',
    options: [
      { value: 'lee-codigo', label: 'Alguien que lee código' },
      { value: 'no-lee-codigo', label: 'Alguien que no lo lee' },
    ],
  },
]

function withValue(permissions: Permissions, row: AnyRow, value: string): Permissions {
  switch (row.key) {
    case 'read': {
      const option = row.options.find((candidate) => candidate.value === value)
      return option ? { ...permissions, read: option.value } : permissions
    }
    case 'write':
    case 'run': {
      const option = row.options.find((candidate) => candidate.value === value)
      return option ? { ...permissions, [row.key]: option.value } : permissions
    }
    case 'network': {
      const option = row.options.find((candidate) => candidate.value === value)
      return option ? { ...permissions, network: option.value } : permissions
    }
    case 'place': {
      const option = row.options.find((candidate) => candidate.value === value)
      return option ? { ...permissions, place: option.value } : permissions
    }
    case 'approver': {
      const option = row.options.find((candidate) => candidate.value === value)
      return option ? { ...permissions, approver: option.value } : permissions
    }
  }
}

const taskView: Record<TaskResult['status'], { icon: typeof CircleCheck; tone: string; text: string }> = {
  puede: { icon: CircleCheck, tone: 'text-ok', text: 'Puede' },
  'con-aprobacion': { icon: UserCheck, tone: 'text-ink', text: 'Puede, pidiendo aprobación' },
  'no-puede': { icon: CircleMinus, tone: 'text-ink-muted', text: 'No puede' },
}

const riskView: Record<RiskResult['status'], { icon: typeof ShieldX; tone: string; text: string }> = {
  abierto: { icon: ShieldX, tone: 'text-fail', text: 'Abierto' },
  depende: { icon: ShieldAlert, tone: 'text-warn', text: 'Depende de quien aprueba' },
  contenido: { icon: Box, tone: 'text-ok', text: 'Contenido' },
  cerrado: { icon: ShieldCheck, tone: 'text-ok', text: 'Cerrado' },
}

export function PermissionMatrix() {
  const [permissions, setPermissions] = useState<Permissions>(defaultPermissions)
  const baseId = useId()

  return (
    <div className="grid lg:grid-cols-2">
      <div className="flex flex-col gap-3 border-b border-rule px-4 py-4 sm:px-5 lg:border-r lg:border-b-0">
        {rows.map((row) => {
          const labelId = `${baseId}-${row.key}`
          return (
            <div key={row.key} className="flex flex-col gap-1.5">
              <span id={labelId} className="text-sm text-ink-muted">
                {row.label}
              </span>
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                value={permissions[row.key]}
                onValueChange={(value) => {
                  if (value !== '') {
                    setPermissions(withValue(permissions, row, value))
                  }
                }}
                aria-labelledby={labelId}
                className="flex-wrap"
              >
                {row.options.map((option) => (
                  <ToggleGroupItem key={option.value} value={option.value}>
                    {option.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
          )
        })}
      </div>
      <div aria-live="polite" className="flex flex-col gap-5 px-4 py-4 sm:px-5">
        <div>
          <p className="text-ui font-medium">Lo que puede hacer por ti</p>
          <ul className="mt-2 flex flex-col gap-2">
            {tasks(permissions).map((task) => {
              const view = taskView[task.status]
              const Icon = view.icon
              return (
                <li key={task.label} className="grid grid-cols-[1rem_minmax(0,1fr)] gap-x-2 text-ui">
                  <Icon aria-hidden className={cn('mt-0.5 size-4', view.tone)} />
                  <span>
                    {task.label}
                    <span className={cn('block text-sm', view.tone)}>
                      {view.text}. <span className="text-ink-muted">{task.detail}</span>
                    </span>
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
        <div>
          <p className="text-ui font-medium">Lo que puede hacer un README con instrucciones inyectadas</p>
          <ul className="mt-2 flex flex-col gap-2">
            {risks(permissions).map((risk) => {
              const view = riskView[risk.status]
              const Icon = view.icon
              return (
                <li key={risk.label} className="grid grid-cols-[1rem_minmax(0,1fr)] gap-x-2 text-ui">
                  <Icon aria-hidden className={cn('mt-0.5 size-4', view.tone)} />
                  <span>
                    {risk.label}
                    <span className={cn('block text-sm', view.tone)}>
                      {view.text}. <span className="text-ink-muted">{risk.detail}</span>
                    </span>
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </div>
  )
}
