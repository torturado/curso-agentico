import type { JsonObject, JsonValue } from '@/agent/types'
import type { Highlight } from './format-json'
import { QUOTE_ARGUMENTS, SYSTEM_PROMPT, USER_QUESTION, quoteObservation, quoteTool } from './shipping-call'
import type { ResultKind } from './shipping-call'

/**
 * The same tool, call and result in four wire formats. Ids are fixed examples
 * in each provider's style; every other field follows the provider's
 * documentation (see the module's sources).
 */

export type PayloadSection = {
  title: string
  caption: string
  body: { kind: 'json'; value: JsonValue } | { kind: 'text'; text: string }
  highlight: Highlight | null
}

export type ProviderId = 'chat-completions' | 'responses' | 'anthropic' | 'qwen'

export type ProviderPayload = {
  id: ProviderId
  label: string
  /** Endpoint and model, in one line. */
  summary: string
  /** What the highlighted lines show. */
  link: string
  sections: Array<PayloadSection>
}

const definition = quoteTool.schema.function
const argumentsText = JSON.stringify(QUOTE_ARGUMENTS)

/** The model is the same one rendered raw in the Qwen tab, served through vLLM. */
const QWEN_MODEL = 'Qwen/Qwen3.8-27B'

const CHAT_CALL_ID = 'call_k3Xb8QmZ2pWvT9'
const RESPONSES_ITEM_ID = 'fc_68c0a1f2e9b4'
const RESPONSES_CALL_ID = 'call_Qm7Lx2Rv9TaB'
const ANTHROPIC_CALL_ID = 'toolu_01Ve9LqFz3HcN8w2KtX7mRbd'

function chatCompletions(result: ResultKind): ProviderPayload {
  const assistant: JsonObject = {
    role: 'assistant',
    content: null,
    tool_calls: [{ id: CHAT_CALL_ID, type: 'function', function: { name: definition.name, arguments: argumentsText } }],
  }
  return {
    id: 'chat-completions',
    label: 'Chat Completions',
    summary: `POST /v1/chat/completions con ${QWEN_MODEL} en vLLM. El mismo formato lo sirven llama.cpp, Ollama (en su ruta /v1) y Qwen Cloud.`,
    link: 'tool_calls[].id en la respuesta y tool_call_id en el resultado.',
    sections: [
      {
        title: 'Petición',
        caption: 'Cada herramienta va en tools, envuelta en function. El prompt de sistema es el primer mensaje.',
        body: {
          kind: 'json',
          value: {
            model: QWEN_MODEL,
            messages: [
              { role: 'system', content: SYSTEM_PROMPT },
              { role: 'user', content: USER_QUESTION },
            ],
            tools: [{ type: 'function', function: { ...definition } }],
          },
        },
        highlight: null,
      },
      {
        title: 'Respuesta del modelo (campos que lee el harness)',
        caption:
          'arguments llega como texto JSON. Hay que parsearlo para tener un objeto. finish_reason vale "tool_calls". El modelo se ha parado para pedir herramientas y todavía no ha terminado.',
        body: {
          kind: 'json',
          value: {
            object: 'chat.completion',
            model: QWEN_MODEL,
            choices: [{ index: 0, message: assistant, finish_reason: 'tool_calls' }],
          },
        },
        highlight: { kind: 'contains', text: CHAT_CALL_ID },
      },
      {
        title: 'Lo que añades a messages antes de volver a llamar',
        caption:
          'La API no recuerda la petición anterior. Vuelves a enviar el historial entero: el mensaje del asistente tal cual y, detrás, un mensaje tool por cada llamada, con su id.',
        body: {
          kind: 'json',
          value: [assistant, { role: 'tool', tool_call_id: CHAT_CALL_ID, content: quoteObservation[result] }],
        },
        highlight: { kind: 'contains', text: CHAT_CALL_ID },
      },
    ],
  }
}

function responses(result: ResultKind): ProviderPayload {
  const call: JsonObject = {
    id: RESPONSES_ITEM_ID,
    call_id: RESPONSES_CALL_ID,
    type: 'function_call',
    name: definition.name,
    arguments: argumentsText,
  }
  return {
    id: 'responses',
    label: 'Responses API',
    summary: 'POST /v1/responses con gpt-6.2-sol. Con los modelos GPT-6.2, llamar a herramientas exige esta API.',
    link: 'call_id, igual en function_call y en function_call_output. El id fc_… solo identifica el elemento.',
    sections: [
      {
        title: 'Petición',
        caption:
          'La definición va sin envoltorio function. Con strict: true, el modelo se ciñe al esquema, que debe tener additionalProperties: false y todos los campos en required. El prompt de sistema va en un mensaje developer al principio de input. OpenAI lo pide ahí para aprovechar la caché de prefijo. Con los modelos GPT-6.2, el parámetro instructions se coloca detrás de input.',
        body: {
          kind: 'json',
          value: {
            model: 'gpt-6.2-sol',
            input: [
              { role: 'developer', content: SYSTEM_PROMPT },
              { role: 'user', content: USER_QUESTION },
            ],
            tools: [{ type: 'function', ...definition, strict: true }],
          },
        },
        highlight: null,
      },
      {
        title: 'Respuesta del modelo (output)',
        caption:
          'La llamada es un elemento de output. Con modelos de razonamiento como este, output trae también elementos de razonamiento (el ejemplo los omite), que la guía de OpenAI pide devolver junto al resultado.',
        body: { kind: 'json', value: { output: [call] } },
        highlight: { kind: 'contains', text: RESPONSES_CALL_ID },
      },
      {
        title: 'input de la siguiente petición',
        caption: 'El input anterior, los elementos de output y, detrás, un function_call_output. No hay rol tool.',
        body: {
          kind: 'json',
          value: [
            { role: 'developer', content: SYSTEM_PROMPT },
            { role: 'user', content: USER_QUESTION },
            call,
            { type: 'function_call_output', call_id: RESPONSES_CALL_ID, output: quoteObservation[result] },
          ],
        },
        highlight: { kind: 'contains', text: RESPONSES_CALL_ID },
      },
    ],
  }
}

function anthropic(result: ResultKind): ProviderPayload {
  const content: Array<JsonValue> = [
    { type: 'text', text: 'Calculo el envío de Zaragoza a Valencia.' },
    { type: 'tool_use', id: ANTHROPIC_CALL_ID, name: definition.name, input: QUOTE_ARGUMENTS },
  ]
  const toolResult: JsonObject = {
    type: 'tool_result',
    tool_use_id: ANTHROPIC_CALL_ID,
    content: quoteObservation[result],
  }
  if (result === 'error') {
    toolResult['is_error'] = true
  }
  return {
    id: 'anthropic',
    label: 'Anthropic Messages',
    summary: 'POST /v1/messages con claude-opus-5-5.',
    link: 'id del bloque tool_use y tool_use_id del bloque tool_result.',
    sections: [
      {
        title: 'Petición',
        caption: 'El esquema se llama input_schema y el prompt de sistema va aparte, en system.',
        body: {
          kind: 'json',
          value: {
            model: 'claude-opus-5-5',
            max_tokens: 1024,
            system: SYSTEM_PROMPT,
            tools: [
              { name: definition.name, description: definition.description, input_schema: definition.parameters },
            ],
            messages: [{ role: 'user', content: USER_QUESTION }],
          },
        },
        highlight: null,
      },
      {
        title: 'Respuesta del modelo',
        caption: 'La llamada es un bloque de content, y input ya es un objeto. stop_reason vale "tool_use".',
        body: {
          kind: 'json',
          value: {
            id: 'msg_01HkT4sQ9wPn2RbX6cVyLm3J',
            type: 'message',
            role: 'assistant',
            model: 'claude-opus-5-5',
            content,
            stop_reason: 'tool_use',
          },
        },
        highlight: { kind: 'contains', text: ANTHROPIC_CALL_ID },
      },
      {
        title: 'messages de la siguiente petición',
        caption:
          'El resultado va en un mensaje user, justo después del asistente, y el bloque tool_result va el primero de su content. Si la herramienta falla, is_error: true.',
        body: {
          kind: 'json',
          value: [
            { role: 'user', content: USER_QUESTION },
            { role: 'assistant', content },
            { role: 'user', content: [toolResult] },
          ],
        },
        highlight: { kind: 'contains', text: ANTHROPIC_CALL_ID },
      },
    ],
  }
}

/**
 * JSON as the template's tojson filter writes it (Python's json.dumps defaults):
 * a space after every comma and colon, non-ASCII characters kept as they are.
 */
function templateJson(value: JsonValue): string {
  if (Array.isArray(value)) {
    return `[${value.map(templateJson).join(', ')}]`
  }
  if (value !== null && typeof value === 'object') {
    const members = Object.entries(value).map(([key, inner]) => `${JSON.stringify(key)}: ${templateJson(inner)}`)
    return `{${members.join(', ')}}`
  }
  return JSON.stringify(value)
}

/*
 * The Qwen texts below follow Qwen3.8-27B's chat_template.jinja (Hugging Face,
 * November 2026) line by line; rendering the same messages through the real
 * template with @huggingface/jinja gives identical text.
 */
const QWEN_REASONING =
  'El cliente quiere saber cuánto cuesta enviar 2,4 kg de Zaragoza a Valencia. cotizar_envio pide origen, destino y peso_kg en kilogramos.'

const QWEN_PROMPT = `<|im_start|>system
Reasoning effort is set to xhigh. Please think carefully through the task, validate key assumptions, consider plausible alternatives, and prioritize correctness, consistency, and clarity in the final answer.

# Tools

You have access to the following functions:

<tools>
${templateJson(quoteTool.schema)}
</tools>

If you choose to call a function ONLY reply in the following format with NO suffix:

<tool_call>
<function=example_function_name>
<parameter=example_parameter_1>
value_1
</parameter>
<parameter=example_parameter_2>
This is the value for the second parameter
that can span
multiple lines
</parameter>
</function>
</tool_call>

<IMPORTANT>
Reminder:
- Function calls MUST follow the specified format: an inner <function=...></function> block must be nested within <tool_call></tool_call> XML tags
- Required parameters MUST be specified
- You may provide optional reasoning for your function call in natural language BEFORE the function call, but NOT after
- If there is no function call available, answer the question like normal with your current knowledge and do not tell the user about function calls
</IMPORTANT>

${SYSTEM_PROMPT}<|im_end|>
<|im_start|>user
${USER_QUESTION}<|im_end|>
<|im_start|>assistant
<think>
`

/** Each argument becomes a <parameter> block; strings go in as they are, anything else as JSON. */
const qwenParameters = Object.entries(QUOTE_ARGUMENTS)
  .map(
    ([key, value]) => `<parameter=${key}>\n${typeof value === 'string' ? value : templateJson(value)}\n</parameter>\n`,
  )
  .join('')

const QWEN_COMPLETION = `${QWEN_REASONING}\n</think>\n\n<tool_call>\n<function=${definition.name}>\n${qwenParameters}</function>\n</tool_call><|im_end|>`

function qwenResultTurn(result: ResultKind): string {
  return `<|im_start|>user
<tool_response>
${quoteObservation[result]}
</tool_response><|im_end|>
<|im_start|>assistant
<think>
`
}

function qwen(result: ResultKind): ProviderPayload {
  return {
    id: 'qwen',
    label: 'Qwen3.8 en crudo',
    summary:
      'El texto que procesa Qwen3.8-27B por debajo de la pestaña Chat Completions, servido con vllm serve Qwen/Qwen3.8-27B --enable-auto-tool-choice --tool-call-parser qwen3_coder --reasoning-parser qwen3.',
    link: 'En el texto no hay ids. Cada tool_response responde a la tool_call de la misma posición.',
    sections: [
      {
        title: 'Lo que recibe el modelo',
        caption:
          'La plantilla de chat convierte tools en líneas JSON dentro de <tools>, en el turno system, con instrucciones de formato en inglés. El prompt termina abriendo el turno del asistente y su <think>.',
        body: { kind: 'text', text: QWEN_PROMPT },
        highlight: null,
      },
      {
        title: 'Lo que genera el modelo',
        caption:
          'Razona, cierra </think> y escribe la llamada en su formato nativo, parecido a XML. Cada valor es texto.',
        body: { kind: 'text', text: QWEN_COMPLETION },
        highlight: { kind: 'block', from: '<tool_call>', to: '</tool_call>' },
      },
      {
        title: 'Lo que vLLM devuelve a tu código',
        caption:
          'El parser de razonamiento aparta lo que va entre <think> y </think>, y el parser qwen3_coder convierte el bloque en tool_calls e inventa el id. Mira el esquema para dar tipo a cada valor: "2.4" pasa a ser 2.4. Si no puede convertirlo, como con "2,4 kg", lo deja como texto.',
        body: {
          kind: 'json',
          value: {
            role: 'assistant',
            content: null,
            tool_calls: [
              { id: CHAT_CALL_ID, type: 'function', function: { name: definition.name, arguments: argumentsText } },
            ],
          },
        },
        highlight: null,
      },
      {
        title: 'El resultado, tal como lo escribe la plantilla',
        caption:
          'Tu mensaje tool se convierte en un bloque <tool_response> dentro de un turno user. El tool_call_id se descarta.',
        body: { kind: 'text', text: qwenResultTurn(result) },
        highlight: { kind: 'block', from: '<tool_response>', to: '</tool_response>' },
      },
    ],
  }
}

export function buildPayloads(result: ResultKind): Array<ProviderPayload> {
  return [chatCompletions(result), responses(result), anthropic(result), qwen(result)]
}
