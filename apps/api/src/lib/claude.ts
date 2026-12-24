// Asking Claude (Anthropic's model) to write the weekly focus review.
//
// The rest of the API only sees a ReviewWriter: a function from a prompt to a
// WeeklySummary. The route tests pass a fake one, and the tests here pass a
// fake `parse`, so no test ever calls the real API (or needs a key).
//
// Claude is an outside service that can say no, run late or be busy. Every
// such case becomes one AiUnavailableError, which the route answers with
// 503 "Try again later". Mistakes in our own setup (a wrong key, a bad
// request) are not turned into it: they stay errors, so they show up as a
// 500 in the logs instead of hiding behind "try again later".

import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { WeeklySummary } from '@pomodoro/shared'

/** Change only this line to use another model. */
export const REVIEW_MODEL = 'claude-opus-5-6'
/** A ceiling, not a target: the reply is a few sentences. Thinking counts too. */
export const REVIEW_MAX_TOKENS = 8000
/** A person is waiting, so give up long before the SDK's default of 10 minutes. */
export const REVIEW_TIMEOUT_MS = 30_000

export type ReviewPrompt = { system: string; user: string }
export type ReviewWriter = (prompt: ReviewPrompt) => Promise<WeeklySummary>

export type AiUnavailableReason =
  | 'not_configured'
  | 'refusal'
  | 'schema_enforcement_failed'
  | 'max_tokens'
  | 'invalid_output'
  | 'spend_limit'
  | 'rate_limited'
  | 'overloaded'
  | 'server_error'
  | 'timeout'
  | 'connection'

/** Claude could not write the review this time. Safe to try again later. */
export class AiUnavailableError extends Error {
  /** For the logs only, never shown to the user. */
  readonly reason: AiUnavailableReason

  constructor(reason: AiUnavailableReason, options?: { cause?: unknown }) {
    super(`The AI review is unavailable: ${reason}`, options)
    this.name = 'AiUnavailableError'
    this.reason = reason
  }
}

/** The request the writer sends; built here so the tests can check it. */
export function reviewRequest({ system, user }: ReviewPrompt) {
  return {
    model: REVIEW_MODEL,
    max_tokens: REVIEW_MAX_TOKENS,
    system,
    messages: [{ role: 'user' as const, content: user }],
    output_config: {
      // A short summary needs little thinking, and low effort costs less.
      effort: 'low' as const,
      // Structured outputs: Claude can only write JSON of this shape, and
      // parse() checks it against the Zod schema (with the length limits).
      format: betaZodOutputFormat(WeeklySummary),
    },
    // If a safety check declines the request, the API runs it again on the
    // model Anthropic recommends for that case, inside the same call.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default' as const,
  }
}

/** What the writer needs from the SDK: client.beta.messages.parse, or a fake. */
export type ParseReview = (request: ReturnType<typeof reviewRequest>) => Promise<{
  stop_reason: string | null
  parsed_output: WeeklySummary | null
}>

/** A ReviewWriter that asks Claude through `parse`. */
export function createClaudeReviewWriter(parse: ParseReview): ReviewWriter {
  return async (prompt) => {
    let response: Awaited<ReturnType<ParseReview>>
    try {
      response = await parse(reviewRequest(prompt))
    } catch (error) {
      throw toAiUnavailable(error)
    }

    // Always check why Claude stopped before reading the output. Only
    // end_turn means a finished answer; on a refusal, a schema failure or
    // running out of tokens, the content may be empty or cut short.
    switch (response.stop_reason) {
      case 'end_turn':
        break
      case 'refusal':
      case 'schema_enforcement_failed':
      case 'max_tokens':
        throw new AiUnavailableError(response.stop_reason)
      default:
        throw new AiUnavailableError('invalid_output')
    }
    if (!response.parsed_output) throw new AiUnavailableError('invalid_output')
    return response.parsed_output
  }
}

/**
 * Turns an error from the SDK into AiUnavailableError when trying again later
 * can help. Anything else is returned unchanged, to be thrown as it is.
 * The checks go from the most specific class to the least, since the SDK's
 * classes extend each other (every APIError is also an AnthropicError).
 */
export function toAiUnavailable(error: unknown): unknown {
  const cause = { cause: error }
  if (error instanceof Anthropic.APIConnectionTimeoutError) return new AiUnavailableError('timeout', cause)
  if (error instanceof Anthropic.APIConnectionError) return new AiUnavailableError('connection', cause)
  if (error instanceof Anthropic.RateLimitError) {
    // The same 429 is used when the organization reaches its monthly spend cap.
    const reason = error.errorCode === 'enforced_spend_limit_reached' ? 'spend_limit' : 'rate_limited'
    return new AiUnavailableError(reason, cause)
  }
  if (error instanceof Anthropic.BadRequestError && isOwnSpendLimit(error)) {
    return new AiUnavailableError('spend_limit', cause)
  }
  if (error instanceof Anthropic.APIError) {
    if (error.status === 529) return new AiUnavailableError('overloaded', cause)
    if (error.status !== undefined && error.status >= 500) return new AiUnavailableError('server_error', cause)
    // 400, 401, 403, 404...: our own mistake. Leave it as it is.
    return error
  }
  // parse() throws a plain AnthropicError when the reply is not valid JSON
  // or does not match the Zod schema (for example a headline too long).
  if (error instanceof Anthropic.AnthropicError) return new AiUnavailableError('invalid_output', cause)
  return error
}

/**
 * The monthly spend limit we set ourselves in the Claude Console. The API
 * answers it with a 400 and no error code, so the documented start of the
 * message is the only sign: "You have reached your specified (workspace)
 * API usage limits".
 */
function isOwnSpendLimit(error: InstanceType<typeof Anthropic.BadRequestError>): boolean {
  return error.apiMessage?.startsWith('You have reached your specified') ?? false
}

/**
 * The real ReviewWriter for the app. Without an API key the API still runs,
 * and only the review is unavailable.
 */
export function createReviewWriter(apiKey: string | undefined): ReviewWriter {
  if (!apiKey) {
    return async () => {
      throw new AiUnavailableError('not_configured')
    }
  }
  // One retry: the SDK waits a little and tries once more on 429, 5xx and
  // timeouts. So the longest wait is about two timeouts.
  const client = new Anthropic({ apiKey, timeout: REVIEW_TIMEOUT_MS, maxRetries: 1 })
  return createClaudeReviewWriter((request) => client.beta.messages.parse(request))
}
