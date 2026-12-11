import type { MDXContent } from 'mdx/types'

export type CourseModule = {
  number: number
  slug: string
  title: string
  /** One line on what the learner will be able to do afterwards. */
  outcome: string
  minutes: number
  /** Exercise ids that must pass for the module to count as complete. */
  exercises: ReadonlyArray<string>
  load: () => Promise<{ default: MDXContent }>
}

/** The course in reading order. The quiz at the end of each module uses the module slug as its id. */
export const courseModules = [
  {
    number: 1,
    slug: 'que-es-un-agente',
    title: 'Qué es un agente y cuándo no hace falta',
    outcome: 'Decidir si una tarea pide un prompt, un flujo fijo, un agente o varios.',
    minutes: 30,
    exercises: [],
    load: () => import('@/content/01-que-es-un-agente.mdx'),
  },
  {
    number: 2,
    slug: 'lo-que-ve-el-modelo',
    title: 'Lo que ve el modelo: tokens y plantillas de chat',
    outcome: 'Leer el texto exacto que recibe un modelo, herramientas incluidas.',
    minutes: 45,
    exercises: [],
    load: () => import('@/content/02-lo-que-ve-el-modelo.mdx'),
  },
  {
    number: 3,
    slug: 'llamadas-a-herramientas',
    title: 'Llamadas a herramientas',
    outcome: 'Definir herramientas, validar sus llamadas y devolver errores que el modelo pueda corregir.',
    minutes: 50,
    exercises: ['validar-tool-call'],
    load: () => import('@/content/03-llamadas-a-herramientas.mdx'),
  },
  {
    number: 4,
    slug: 'el-harness',
    title: 'El harness: el bucle que escribes tú',
    outcome: 'Escribir un bucle de agente con límite de pasos que devuelva los errores de las herramientas.',
    minutes: 55,
    exercises: ['bucle-del-agente'],
    load: () => import('@/content/04-el-harness.mdx'),
  },
  {
    number: 5,
    slug: 'memoria-y-contexto',
    title: 'Memoria y contexto',
    outcome: 'Elegir qué entra en la ventana de contexto en cada llamada, y a qué coste.',
    minutes: 55,
    exercises: ['recortar-historial'],
    load: () => import('@/content/05-memoria-y-contexto.mdx'),
  },
  {
    number: 6,
    slug: 'razonar-planificar-corregir',
    title: 'Razonar, planificar y corregirse',
    outcome: 'Saber cuándo merece la pena gastar más cómputo y con qué verificador.',
    minutes: 50,
    exercises: [],
    load: () => import('@/content/06-razonar-planificar-corregir.mdx'),
  },
  {
    number: 7,
    slug: 'mcp-y-skills',
    title: 'MCP y Skills',
    outcome: 'Conectar herramientas de terceros por MCP y empaquetar procedimientos como Skills.',
    minutes: 50,
    exercises: [],
    load: () => import('@/content/07-mcp-y-skills.mdx'),
  },
  {
    number: 8,
    slug: 'varios-agentes',
    title: 'Varios agentes',
    outcome: 'Saber cuándo un orquestador con subagentes mejora a un solo agente y cuánto cuesta.',
    minutes: 40,
    exercises: [],
    load: () => import('@/content/08-varios-agentes.mdx'),
  },
  {
    number: 9,
    slug: 'evaluacion',
    title: 'Evaluar agentes',
    outcome: 'Medir resultado, trayectoria y fiabilidad, y no confundir pass@k con pass^k.',
    minutes: 55,
    exercises: ['pass-k'],
    load: () => import('@/content/09-evaluacion.mdx'),
  },
  {
    number: 10,
    slug: 'seguridad-y-agentes-de-codigo',
    title: 'Seguridad y agentes de código',
    outcome: 'Limitar lo que un agente puede romper cuando lee datos de terceros o ejecuta código.',
    minutes: 55,
    exercises: [],
    load: () => import('@/content/10-seguridad-y-agentes-de-codigo.mdx'),
  },
] as const satisfies ReadonlyArray<CourseModule>

export function findModule(slug: string | undefined): CourseModule | undefined {
  return courseModules.find((module) => module.slug === slug)
}
