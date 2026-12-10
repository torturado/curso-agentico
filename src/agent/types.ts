/**
 * Canonical message format used by every simulation in the course. It follows
 * the OpenAI-compatible Chat Completions shape that vLLM, llama.cpp, Ollama and
 * most hosted open-model APIs accept, which is the format the book recommends
 * normalising every provider into.
 */

export type JsonValue = string | number | boolean | null | Array<JsonValue> | JsonObject
export type JsonObject = { [key: string]: JsonValue }

/** JSON.parse output is JSON by construction; this only checks it is an object, not an array or primitive. */
export function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export type JsonSchema = {
  type?: string | Array<string>
  description?: string
  properties?: Record<string, JsonSchema>
  required?: Array<string>
  items?: JsonSchema
  enum?: Array<string | number | boolean | null>
  minimum?: number
  maximum?: number
  minLength?: number
  maxLength?: number
  pattern?: string
  additionalProperties?: boolean | JsonSchema
}

export type ToolSchema = {
  type: 'function'
  function: {
    name: string
    description: string
    parameters: JsonSchema
  }
}

export type ToolCall = {
  id: string
  type: 'function'
  function: {
    name: string
    /** Always a JSON-encoded string, exactly as the API returns it. */
    arguments: string
  }
}

export type SystemMessage = { role: 'system'; content: string }
export type UserMessage = { role: 'user'; content: string }
export type AssistantMessage = {
  role: 'assistant'
  content: string | null
  tool_calls?: Array<ToolCall>
}
export type ToolMessage = { role: 'tool'; tool_call_id: string; content: string }

export type ChatMessage = SystemMessage | UserMessage | AssistantMessage | ToolMessage
export type Role = ChatMessage['role']

export type FinishReason = 'stop' | 'tool_calls' | 'length'

/** The part of a Chat Completions response a harness reads. */
export type ModelResponse = {
  message: AssistantMessage
  finish_reason: FinishReason
}
