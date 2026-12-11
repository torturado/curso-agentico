import type { ChatMessage, JsonObject, ToolCall } from '@/agent/types'

export type AnatomyPartId = 'usuario' | 'llm' | 'memoria' | 'herramientas' | 'planificacion' | 'entorno'

export type AnatomyPart = {
  id: AnatomyPartId
  label: string
  /** What the part contributes to the agent. */
  does: string
  /** What the learner sees when the part is missing. */
  symptom: string
  /** Describes the "without" trace, since "without a model" is not a meaningful agent. */
  withoutLabel: string
  module: { number: number; slug: string; title: string }
  withPart: Array<ChatMessage>
  withoutPart: Array<ChatMessage>
}

function call(id: string, name: string, args: JsonObject): ToolCall {
  return { id, type: 'function', function: { name, arguments: JSON.stringify(args) } }
}

function asks(content: string): ChatMessage {
  return { role: 'user', content }
}

function says(content: string): ChatMessage {
  return { role: 'assistant', content }
}

function calls(content: string | null, ...toolCalls: Array<ToolCall>): ChatMessage {
  return { role: 'assistant', content, tool_calls: toolCalls }
}

function returns(id: string, content: JsonObject | string): ChatMessage {
  return { role: 'tool', tool_call_id: id, content: typeof content === 'string' ? content : JSON.stringify(content) }
}

const ORDER: JsonObject = { pedido_id: 'P-88213', peso_kg: 2.4, almacen: 'Zaragoza', estado: 'pendiente de envío' }
const VALENCIA: JsonObject = { peso_facturado_kg: '2.4', precio_eur: 6.9, plazo_dias: 2 }
const BILBAO: JsonObject = { peso_facturado_kg: '2.4', precio_eur: 7.4, plazo_dias: 3 }
const QUOTE_VALENCIA: JsonObject = { origen: 'Zaragoza', destino: 'Valencia', peso_kg: 2.4 }

export const anatomyParts: Array<AnatomyPart> = [
  {
    id: 'usuario',
    label: 'Usuario',
    does: 'Empieza la interacción con una petición y, en un buen diseño, autoriza y revisa lo que el agente hace. Grootendorst y Alammar (2026) lo cuentan como parte del entorno.',
    symptom:
      'Nadie autoriza ni revisa. Ante una simple pregunta, el agente puede ejecutar una acción con coste que el usuario no pidió.',
    withoutLabel: 'Sin aprobación del usuario',
    module: { number: 10, slug: 'seguridad-y-agentes-de-codigo', title: 'Seguridad y agentes de código' },
    withPart: [
      asks('Mi pedido P-88213 pesa 2,4 kg y sale de Zaragoza. ¿Cuánto costaría enviarlo a Valencia?'),
      calls(null, call('call_1', 'cotizar_envio', QUOTE_VALENCIA)),
      returns('call_1', VALENCIA),
      says('Cuesta 6,90 € y tarda 2 días laborables. ¿Quieres que cree la etiqueta y cargue el importe a tu tarjeta?'),
    ],
    withoutPart: [
      asks('Mi pedido P-88213 pesa 2,4 kg y sale de Zaragoza. ¿Cuánto costaría enviarlo a Valencia?'),
      calls(null, call('call_1', 'crear_etiqueta_envio', { pedido_id: 'P-88213', destino: 'Valencia' })),
      returns('call_1', { etiqueta: 'ES-7731-VLC', importe_cargado_eur: 6.9 }),
      says('Listo: he creado la etiqueta y he cargado 6,90 € a tu tarjeta.'),
    ],
  },
  {
    id: 'llm',
    label: 'LLM que razona',
    does: 'Es el programa del agente. Lee todo lo que recibe, decide el siguiente paso y redacta la respuesta. Lo único que produce son tokens, ya formen un mensaje o una llamada a herramienta.',
    symptom:
      'Con un modelo que no razona, o demasiado pequeño para la tarea, el agente elige mal el siguiente paso. Aquí cotiza sin buscar antes el pedido, inventa el origen y el peso, y da un precio que parece correcto y no lo es.',
    withoutLabel: 'Con un modelo que no razona',
    module: { number: 2, slug: 'lo-que-ve-el-modelo', title: 'Lo que ve el modelo' },
    withPart: [
      asks('¿Cuánto me costaría enviar mi último pedido a Valencia? Soy C-1042.'),
      calls(null, call('call_1', 'buscar_ultimo_pedido', { cliente_id: 'C-1042' })),
      returns('call_1', ORDER),
      calls(null, call('call_2', 'cotizar_envio', QUOTE_VALENCIA)),
    ],
    withoutPart: [
      asks('¿Cuánto me costaría enviar mi último pedido a Valencia? Soy C-1042.'),
      calls(null, call('call_1', 'cotizar_envio', { origen: 'Madrid', destino: 'Valencia', peso_kg: 1 })),
      returns('call_1', { peso_facturado_kg: '1.0', precio_eur: 5.5, plazo_dias: 2 }),
      says('Enviar tu último pedido a Valencia cuesta 5,50 € y tarda 2 días laborables.'),
    ],
  },
  {
    id: 'memoria',
    label: 'Memoria',
    does: 'Guarda lo que el agente necesita recordar y decide qué vuelve a entrar en el prompt. El LLM no guarda nada entre llamadas. La forma más simple de memoria es reenviarle el historial completo.',
    symptom:
      'Cada llamada al modelo empieza de cero. La segunda pregunta llega sin el pedido, y el agente vuelve a preguntar.',
    withoutLabel: 'Sin memoria',
    module: { number: 5, slug: 'memoria-y-contexto', title: 'Memoria y contexto' },
    withPart: [
      asks('¿Cuánto me costaría enviar mi último pedido a Valencia? Soy C-1042.'),
      says('Tu último pedido (P-88213, 2,4 kg) sale de Zaragoza. A Valencia cuesta 6,90 € y tarda 2 días laborables.'),
      asks('¿Y si lo envío a Bilbao?'),
      calls(null, call('call_3', 'cotizar_envio', { origen: 'Zaragoza', destino: 'Bilbao', peso_kg: 2.4 })),
    ],
    withoutPart: [
      asks('¿Y si lo envío a Bilbao?'),
      says('¿Qué paquete quieres enviar a Bilbao? Dime tu número de cliente y lo busco.'),
    ],
  },
  {
    id: 'herramientas',
    label: 'Herramientas',
    does: 'Son los actuadores, la única forma que tiene el agente de leer datos reales y de cambiar algo fuera del texto. El modelo solo escribe la petición, y tu código la ejecuta.',
    symptom:
      'El modelo solo puede escribir texto. Sin datos reales, contesta con lo que le parece probable, con la misma seguridad que si lo supiera.',
    withoutLabel: 'Sin herramientas',
    module: { number: 3, slug: 'llamadas-a-herramientas', title: 'Llamadas a herramientas' },
    withPart: [
      asks('¿Cuánto cuesta enviar un paquete de 2,4 kg de Zaragoza a Valencia?'),
      calls(null, call('call_1', 'cotizar_envio', QUOTE_VALENCIA)),
      returns('call_1', VALENCIA),
      says('Cuesta 6,90 € y tarda 2 días laborables.'),
    ],
    withoutPart: [
      asks('¿Cuánto cuesta enviar un paquete de 2,4 kg de Zaragoza a Valencia?'),
      says('Un paquete de 2,4 kg de Zaragoza a Valencia suele costar unos 5 € y llega en 24 horas.'),
    ],
  },
  {
    id: 'planificacion',
    label: 'Planificación y reflexión',
    does: 'Parte la tarea en pasos, vuelve al plan después de cada uno y lo corrige cuando lo que observa no encaja.',
    symptom:
      'En tareas de varios pasos pierde el hilo, deja subtareas sin hacer o insiste en un camino que no funciona. Aquí se olvida de Bilbao y de comparar.',
    withoutLabel: 'Sin plan',
    module: { number: 6, slug: 'razonar-planificar-corregir', title: 'Razonar, planificar y corregirse' },
    withPart: [
      asks('Soy C-1042. ¿Me sale más barato enviar mi último pedido a Valencia o a Bilbao?'),
      calls(
        'Plan: 1) buscar el pedido, 2) cotizar Valencia, 3) cotizar Bilbao, 4) comparar. Empiezo por el 1.',
        call('call_1', 'buscar_ultimo_pedido', { cliente_id: 'C-1042' }),
      ),
      returns('call_1', ORDER),
      calls(
        'Paso 1 hecho. Cotizo los dos destinos (pasos 2 y 3).',
        call('call_2', 'cotizar_envio', QUOTE_VALENCIA),
        call('call_3', 'cotizar_envio', { origen: 'Zaragoza', destino: 'Bilbao', peso_kg: 2.4 }),
      ),
      returns('call_2', VALENCIA),
      returns('call_3', BILBAO),
      says('A Valencia: 6,90 € en 2 días. A Bilbao: 7,40 € en 3 días. Te sale más barato Valencia.'),
    ],
    withoutPart: [
      asks('Soy C-1042. ¿Me sale más barato enviar mi último pedido a Valencia o a Bilbao?'),
      calls(null, call('call_1', 'buscar_ultimo_pedido', { cliente_id: 'C-1042' })),
      returns('call_1', ORDER),
      calls(null, call('call_2', 'cotizar_envio', QUOTE_VALENCIA)),
      returns('call_2', VALENCIA),
      says('Enviarlo a Valencia cuesta 6,90 € y tarda 2 días laborables.'),
    ],
  },
  {
    id: 'entorno',
    label: 'Entorno',
    does: 'Es el mundo sobre el que actúan las herramientas, como la base de datos de pedidos, el servicio de tarifas o, en un agente de código, el repositorio y su terminal. Lo que devuelve es lo único que el agente percibe de él.',
    symptom:
      'El agente no puede comprobar si su acción funcionó y la da por buena. Aquí, sin poder ejecutar los tests, propone un cambio y confía en que el test pase.',
    withoutLabel: 'Sin acceso al entorno',
    module: { number: 10, slug: 'seguridad-y-agentes-de-codigo', title: 'Seguridad y agentes de código' },
    withPart: [
      asks('El test de cotizar_envio falla: precio_eur esperado 6.9, recibido "6.90". Arréglalo.'),
      calls(
        null,
        call('call_1', 'editar_archivo', {
          ruta: 'src/envios.js',
          buscar: 'precio.toFixed(2)',
          reemplazar: 'Math.round(precio * 100) / 100',
        }),
      ),
      returns('call_1', 'Archivo editado: 1 cambio.'),
      calls(null, call('call_2', 'ejecutar_tests', { ruta: 'tests/envios.test.js' })),
      returns('call_2', '48 tests, 0 fallos.'),
      says('Arreglado: precio_eur se devolvía como texto. Los 48 tests pasan.'),
    ],
    withoutPart: [
      asks('El test de cotizar_envio falla: precio_eur esperado 6.9, recibido "6.90". Arréglalo.'),
      says(
        'El problema es el redondeo: cambia precio.toFixed(2) por Math.round(precio * 100) / 100 en src/envios.js y el test debería pasar.',
      ),
    ],
  },
]
