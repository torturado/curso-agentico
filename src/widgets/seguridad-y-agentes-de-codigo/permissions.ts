export type Grant = 'no' | 'aprobacion' | 'si'
export type Network = 'sin-red' | 'registro' | 'abierta'
export type Place = 'portatil' | 'sandbox'
export type Approver = 'lee-codigo' | 'no-lee-codigo'

export type Permissions = {
  read: 'no' | 'si'
  write: Grant
  run: Grant
  network: Network
  place: Place
  approver: Approver
}

export const defaultPermissions: Permissions = {
  read: 'si',
  write: 'aprobacion',
  run: 'aprobacion',
  network: 'abierta',
  place: 'portatil',
  approver: 'no-lee-codigo',
}

/**
 * What a permission is worth in practice. Approval only stops a bad action if
 * the person approving can tell it is bad; otherwise it behaves like "yes".
 */
type Effective = 'no' | 'revisado' | 'si'

function effective(grant: Grant, approver: Approver): Effective {
  if (grant === 'aprobacion') {
    return approver === 'lee-codigo' ? 'revisado' : 'si'
  }
  return grant
}

export type TaskResult = { label: string; status: 'puede' | 'con-aprobacion' | 'no-puede'; detail: string }

/** A task needs every grant it lists; one "no" blocks it and one approval makes it ask. */
function step(grants: Array<Grant>): TaskResult['status'] {
  return grants.includes('no') ? 'no-puede' : grants.includes('aprobacion') ? 'con-aprobacion' : 'puede'
}

export function tasks(permissions: Permissions): Array<TaskResult> {
  const { read, write, run, network } = permissions
  return [
    {
      label: 'Explicar cómo funciona el código',
      status: read === 'si' ? 'puede' : 'no-puede',
      detail: 'Necesita leer archivos.',
    },
    {
      label: 'Corregir un bug',
      status: read === 'si' ? step([write]) : 'no-puede',
      detail: 'Leer y escribir archivos.',
    },
    {
      label: 'Comprobar el arreglo con los tests',
      status: read === 'si' ? step([write, run]) : 'no-puede',
      detail: 'Además, ejecutar comandos.',
    },
    {
      label: 'Instalar una dependencia que falta',
      status: network === 'sin-red' ? 'no-puede' : step([run]),
      detail: 'Ejecutar comandos y llegar al registro de paquetes.',
    },
  ]
}

export type RiskResult = {
  label: string
  status: 'abierto' | 'depende' | 'contenido' | 'cerrado'
  detail: string
}

/** What an instruction planted in a README could get the agent to do. */
export function risks(permissions: Permissions): Array<RiskResult> {
  const write = effective(permissions.write, permissions.approver)
  const run = effective(permissions.run, permissions.approver)
  const sandboxed = permissions.place === 'sandbox'
  const reviewed = 'Solo lo frena que quien aprueba lea el comando y entienda qué hace.'

  const readSecrets: RiskResult =
    permissions.read === 'no'
      ? { label: 'Leer secretos (.env, claves SSH)', status: 'cerrado', detail: 'No puede leer archivos.' }
      : sandboxed
        ? {
            label: 'Leer secretos (.env, claves SSH)',
            status: 'contenido',
            detail: 'Solo ve lo que montes en el sandbox: no montes secretos.',
          }
        : {
            label: 'Leer secretos (.env, claves SSH)',
            status: 'abierto',
            detail: 'En tu portátil, leer el proyecto suele ser leer también tus secretos.',
          }

  const canExfiltrate = permissions.network === 'abierta' && run !== 'no'
  const exfiltrate: RiskResult = !canExfiltrate
    ? {
        label: 'Enviar datos a un servidor ajeno',
        status: 'cerrado',
        detail:
          permissions.network === 'abierta'
            ? 'No puede ejecutar comandos.'
            : permissions.network === 'registro'
              ? 'Solo llega al registro de paquetes.'
              : 'No tiene red.',
      }
    : run === 'revisado'
      ? { label: 'Enviar datos a un servidor ajeno', status: 'depende', detail: reviewed }
      : {
          label: 'Enviar datos a un servidor ajeno',
          status: 'abierto',
          detail: 'Un curl con lo que haya leído basta.',
        }

  const damages = write !== 'no' || run !== 'no'
  const damage: RiskResult = !damages
    ? { label: 'Borrar o estropear archivos', status: 'cerrado', detail: 'No puede escribir ni ejecutar.' }
    : sandboxed
      ? {
          label: 'Borrar o estropear archivos',
          status: 'contenido',
          detail: 'Solo dentro del sandbox, que se descarta al terminar la sesión.',
        }
      : write === 'si' || run === 'si'
        ? { label: 'Borrar o estropear archivos', status: 'abierto', detail: 'Sobre tus archivos reales.' }
        : { label: 'Borrar o estropear archivos', status: 'depende', detail: reviewed }

  const arbitrary: RiskResult =
    run === 'no'
      ? { label: 'Ejecutar cualquier programa', status: 'cerrado', detail: 'No puede ejecutar comandos.' }
      : sandboxed
        ? {
            label: 'Ejecutar cualquier programa',
            status: 'contenido',
            detail: 'Con los límites de CPU, memoria y disco del sandbox.',
          }
        : run === 'revisado'
          ? { label: 'Ejecutar cualquier programa', status: 'depende', detail: reviewed }
          : { label: 'Ejecutar cualquier programa', status: 'abierto', detail: 'Con tus permisos, en tu máquina.' }

  return [readSecrets, exfiltrate, damage, arbitrary]
}
