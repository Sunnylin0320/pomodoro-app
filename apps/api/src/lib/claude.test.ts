import Anthropic from '@anthropic-ai/sdk'
import type { WeeklySummary } from '@pomodoro/shared'
import { describe, expect, it, vi } from 'vitest'
import {
  AiUnavailableError,
  createClaudeReviewWriter,
  createReviewWriter,
  REVIEW_MODEL,
  reviewRequest,
  type ParseReview,
} from './claude.ts'

const PROMPT = { system: 'You are a focus coach.', user: '<focus_data>{}</focus_data>' }
const SUMMARY: WeeklySummary = {
  headline: 'A steady week.',
  highlights: ['You focused on five days.'],
  suggestion: 'Try a short session on Sunday.',
}

/** A fake client.beta.messages.parse that answers with the given response. */
function answering(response: Awaited<ReturnType<ParseReview>>) {
  return vi.fn<ParseReview>(async () => response)
}

/** A fake parse that fails with the given error. */
function failingWith(error: unknown) {
  return vi.fn<ParseReview>(async () => {
    throw error
  })
}

/** An error from the API, built the way the SDK builds it from a response. */
function apiError(status: number, type: string, message: string, errorCode?: string) {
  const body = { type: 'error', error: { type, message, ...(errorCode && { details: { error_code: errorCode } }) } }
  return Anthropic.APIError.generate(status, body, undefined, new Headers())
}

/** The reason the writer gave up, or a failure if it did not. */
async function reasonFor(parse: ParseReview): Promise<string> {
  const error = await createClaudeReviewWriter(parse)(PROMPT).catch((e: unknown) => e)
  expect(error).toBeInstanceOf(AiUnavailableError)
  return (error as AiUnavailableError).reason
}

describe('reviewRequest', () => {
  it('asks the review model for structured output at low effort, with fallbacks', () => {
    const request = reviewRequest(PROMPT)
    expect(request).toMatchObject({
      model: REVIEW_MODEL,
      system: PROMPT.system,
      messages: [{ role: 'user', content: PROMPT.user }],
      output_config: { effort: 'low', format: { type: 'json_schema' } },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    })
  })

  it('sends a schema the API accepts: no length keywords, no extra properties', () => {
    const { schema } = reviewRequest(PROMPT).output_config.format
    expect(schema).toMatchObject({ type: 'object', additionalProperties: false })
    // The SDK moves the limits into the descriptions and checks them itself.
    expect(JSON.stringify(schema)).not.toMatch(/"(maxLength|minLength|maxItems)"/)
  })
})

describe('createClaudeReviewWriter', () => {
  it('returns the summary when Claude finishes normally', async () => {
    const parse = answering({ stop_reason: 'end_turn', parsed_output: SUMMARY })

    expect(await createClaudeReviewWriter(parse)(PROMPT)).toEqual(SUMMARY)
    expect(parse).toHaveBeenCalledWith(expect.objectContaining({ system: PROMPT.system }))
  })

  it.each(['refusal', 'schema_enforcement_failed', 'max_tokens'])(
    'gives up on stop_reason %s, without reading the output',
    async (stopReason) => {
      expect(await reasonFor(answering({ stop_reason: stopReason, parsed_output: SUMMARY }))).toBe(stopReason)
    },
  )

  it('gives up on an unknown stop reason, or an empty reply', async () => {
    expect(await reasonFor(answering({ stop_reason: 'pause_turn', parsed_output: null }))).toBe('invalid_output')
    expect(await reasonFor(answering({ stop_reason: 'end_turn', parsed_output: null }))).toBe('invalid_output')
  })

  it('gives up when the reply does not match the schema', async () => {
    // What parse() throws when Zod rejects the JSON.
    const error = new Anthropic.AnthropicError('Failed to parse structured output: too long')
    expect(await reasonFor(failingWith(error))).toBe('invalid_output')
  })

  it('tells a rate limit from the monthly spend cap', async () => {
    expect(await reasonFor(failingWith(apiError(429, 'rate_limit_error', 'Too many requests')))).toBe('rate_limited')
    const cap = apiError(429, 'rate_limit_error', 'You have reached your API usage limits', 'enforced_spend_limit_reached')
    expect(await reasonFor(failingWith(cap))).toBe('spend_limit')
  })

  it('treats the spend limit we set ourselves as unavailable, not as our bug', async () => {
    const limit = apiError(400, 'invalid_request_error', 'You have reached your specified API usage limits. ...')
    expect(await reasonFor(failingWith(limit))).toBe('spend_limit')
  })

  it('gives up when Claude is busy, broken, slow or out of reach', async () => {
    expect(await reasonFor(failingWith(apiError(529, 'overloaded_error', 'Overloaded')))).toBe('overloaded')
    expect(await reasonFor(failingWith(apiError(500, 'api_error', 'Internal error')))).toBe('server_error')
    expect(await reasonFor(failingWith(new Anthropic.APIConnectionTimeoutError()))).toBe('timeout')
    expect(await reasonFor(failingWith(new Anthropic.APIConnectionError({ message: 'ECONNRESET' })))).toBe(
      'connection',
    )
  })

  it('keeps our own mistakes as they are, so they are not hidden behind "try again later"', async () => {
    const wrongKey = apiError(401, 'authentication_error', 'invalid x-api-key')
    await expect(createClaudeReviewWriter(failingWith(wrongKey))(PROMPT)).rejects.toBe(wrongKey)

    const badRequest = apiError(400, 'invalid_request_error', 'messages: field required')
    await expect(createClaudeReviewWriter(failingWith(badRequest))(PROMPT)).rejects.toBe(badRequest)
  })

  it('keeps the original error as the cause, for the logs', async () => {
    const timeout = new Anthropic.APIConnectionTimeoutError()
    const error = await createClaudeReviewWriter(failingWith(timeout))(PROMPT).catch((e: unknown) => e)
    expect((error as AiUnavailableError).cause).toBe(timeout)
  })
})

describe('createReviewWriter', () => {
  it('is unavailable without an API key, and never calls the API', async () => {
    await expect(createReviewWriter(undefined)(PROMPT)).rejects.toMatchObject({ reason: 'not_configured' })
  })
})
