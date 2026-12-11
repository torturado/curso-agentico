export type AutonomyLevel = 'prompt' | 'flujo' | 'agente' | 'varios'

export const autonomyLevels: Array<{ id: AutonomyLevel; label: string }> = [
  { id: 'prompt', label: 'Prompt único' },
  { id: 'flujo', label: 'Flujo fijo' },
  { id: 'agente', label: 'Agente' },
  { id: 'varios', label: 'Varios agentes' },
]

export type AutonomyTask = {
  id: string
  task: string
  /** The level the course recommends. */
  best: AutonomyLevel
  /** Why `best` fits, shown after any choice. */
  why: string
  /** A level a careful engineer could also defend, and under which condition. */
  alternative?: { level: AutonomyLevel; why: string }
  /** Feedback for a tempting wrong choice, keyed by that choice. */
  pitfalls?: Partial<Record<AutonomyLevel, string>>
}

export const autonomyTasks: Array<AutonomyTask> = [
  {
    id: 'correos',
    task: 'Clasificar cada correo que llega a atención al cliente en una de cinco categorías fijas.',
    best: 'prompt',
    why: 'Una llamada por correo, con las cinco categorías en el prompt y una respuesta en un formato fijo, resuelve la tarea. No hay pasos que decidir.',
    alternative: {
      level: 'flujo',
      why: 'Si después tu código envía cada correo a un equipo según la categoría, el conjunto es un flujo fijo. La llamada al modelo sigue siendo un solo prompt.',
    },
    pitfalls: {
      agente:
        'El modelo solo asigna una etiqueta, sin elegir acciones ni decidir cuándo parar. El bucle del agente añadiría coste y formas de fallar.',
    },
  },
  {
    id: 'fichas',
    task: 'Traducir al inglés 200 fichas de producto respetando un glosario de marca.',
    best: 'prompt',
    why: 'Cada ficha es una generación independiente con el glosario en el prompt. El bucle que recorre las 200 fichas lo escribes tú, y el modelo no decide nada fuera de cada traducción.',
    alternative: {
      level: 'flujo',
      why: 'Si añades un paso fijo en el que tu código comprueba los términos del glosario y repite la traducción cuando falta alguno, tienes un flujo fijo. Sigue sin hacer falta un agente.',
    },
    pitfalls: {
      agente: 'El volumen no pide autonomía si el camino de cada ficha es siempre el mismo.',
      varios:
        'Puedes traducir en paralelo con llamadas independientes. Paralelizar llamadas no es lo mismo que coordinar agentes.',
    },
  },
  {
    id: 'tickets',
    task: 'Cada noche, leer los tickets nuevos del día, resumirlos y publicar el resumen en el canal del equipo.',
    best: 'flujo',
    why: 'Los pasos se conocen de antemano y siempre son los mismos. Tu código descarga los tickets, el modelo los resume y tu código publica el resumen.',
    pitfalls: {
      agente:
        'Nada en la tarea es incierto. Dejar que el modelo decida cuándo leer o publicar solo añade maneras de equivocarse.',
    },
  },
  {
    id: 'manual',
    task: 'Responder preguntas de los empleados sobre un manual interno de 300 páginas.',
    best: 'flujo',
    why: 'Tu código busca los fragmentos del manual que más se parecen a la pregunta y hace una sola llamada al modelo que responde con ellos. Los pasos son siempre los mismos.',
    alternative: {
      level: 'agente',
      why: 'Si muchas preguntas necesitan encadenar búsquedas («¿qué dice la política que cita el anexo 3?»), responde mejor un agente con la búsqueda como herramienta, lo que se llama RAG agéntico.',
    },
  },
  {
    id: 'envios',
    task: 'Atender en el chat de la tienda preguntas sobre envíos: precio, plazo, cambio de destino y estado del pedido.',
    best: 'agente',
    why: 'El objetivo de cada pregunta está claro, pero el camino cambia. Unas veces hay que buscar el pedido, otras cotizar dos destinos o preguntar al cliente. Es el asistente de envíos que construyes en el curso.',
    alternative: {
      level: 'flujo',
      why: 'Si solo existiera una pregunta posible («¿cuánto cuesta enviar mi pedido?»), bastaría un flujo fijo que busca el pedido y cotiza.',
    },
  },
  {
    id: 'test',
    task: 'Arreglar un test que falla en un repositorio que no conoces.',
    best: 'agente',
    why: 'El objetivo está claro y el camino no. Hay que leer código, reproducir el fallo y probar. El resultado se comprueba automáticamente ejecutando los tests, y eso hace que la programación encaje bien con agentes.',
    alternative: {
      level: 'flujo',
      why: 'Agentless (Xia y otros, 2024) resuelve incidencias con un flujo fijo de tres fases (localizar, generar varios parches, elegir con tests). En 2024 competía con los agentes de código abierto. Para fallos de un tipo que se repite, un flujo así es más barato y predecible.',
    },
  },
  {
    id: 'pagos',
    task: 'Comparar tres proveedores de pagos (comisiones, países, plazos de liquidación) y citar las fuentes.',
    best: 'agente',
    why: 'Sabes qué quieres obtener, pero no qué páginas leer ni cuántas búsquedas harán falta. Es investigación, y el agente decide qué buscar a continuación según lo que va encontrando.',
    alternative: {
      level: 'flujo',
      why: 'Si ya sabes qué tres páginas de precios hay que leer, un flujo fijo que las descarga y las resume es suficiente.',
    },
    pitfalls: {
      varios:
        'Con tres proveedores, un solo agente con una herramienta de búsqueda basta. Varios agentes multiplican el coste y la dificultad de evaluar.',
    },
  },
  {
    id: 'auditoria',
    task: 'Revisar la seguridad de un monorepo de 40 servicios, cada uno con su código, sus dependencias y su configuración, y entregar un informe.',
    best: 'varios',
    why: 'La tarea se parte en subtareas independientes que pueden ir en paralelo y que no caben juntas en un contexto. Un orquestador reparte servicios entre subagentes y une sus informes.',
    alternative: {
      level: 'agente',
      why: 'Un solo agente que revise los servicios uno a uno también termina la tarea, más despacio, y es más fácil de seguir y evaluar. Si el coste importa más que el tiempo, es razonable.',
    },
  },
]
