/**
 * An error that already knows its HTTP answer. Code anywhere can throw one,
 * and the error handler turns it into the standard error response.
 */
export class HttpError extends Error {
  readonly status: number
  readonly code: string
  /** For 429 and 503: how many seconds to wait, sent as the Retry-After header. */
  readonly retryAfterSeconds?: number

  constructor(status: number, code: string, message: string, options: { retryAfterSeconds?: number } = {}) {
    super(message)
    this.status = status
    this.code = code
    this.retryAfterSeconds = options.retryAfterSeconds
  }
}
