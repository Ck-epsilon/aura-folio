import { HarnessError } from '@deepseek-ai/dsh-llm'

/** Build a stable-coded Favilla failure (the tool pipeline preserves HarnessError codes). */
export function favillaError(code, message) {
  return new HarnessError(message, code)
}

export function fail(code, message) {
  throw favillaError(code, message)
}
