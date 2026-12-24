import { z } from 'zod'

/**
 * Every environment variable the API reads, in one place. The server checks
 * them once at startup and stops with a clear message if one is missing or
 * wrong, instead of failing later in the middle of a request.
 */
const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  // Environment variables are always strings, so coerce "3000" to 3000.
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  // Neon's pooled connection string. Required: the API cannot work without it.
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, error: 'must be a postgresql:// connection string' }),
  // Where the web app runs. Requests that change data must come from here (CSRF protection).
  APP_ORIGIN: z.url().default('http://localhost:5173'),
  // For the AI weekly review. Optional: without it the API still runs, and
  // only the review answers "try again later". So tests and CI need no key.
  // An empty value (ANTHROPIC_API_KEY= in .env) counts as not set.
  ANTHROPIC_API_KEY: z
    .string()
    .optional()
    .transform((value) => value || undefined),
})

export type Env = z.infer<typeof EnvSchema>

export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = EnvSchema.safeParse(source)
  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${z.prettifyError(result.error)}`)
  }
  return result.data
}
