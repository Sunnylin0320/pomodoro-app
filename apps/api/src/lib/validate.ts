import type { z } from 'zod'
import { HttpError } from './httpError.ts'

/**
 * Checks a request body against a Zod schema and returns the clean, typed
 * value. An invalid body becomes a 400 that names the first problem, for
 * example "password: Use at least 8 characters."
 */
export function parseBody<Schema extends z.ZodType>(schema: Schema, body: unknown): z.output<Schema> {
  const result = schema.safeParse(body)
  if (!result.success) {
    const [issue] = result.error.issues
    const field = issue.path.join('.')
    throw new HttpError(400, 'VALIDATION_FAILED', field ? `${field}: ${issue.message}` : issue.message)
  }
  return result.data
}
