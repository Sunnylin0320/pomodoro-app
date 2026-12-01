/**
 * An error that already knows its HTTP answer. Code anywhere can throw one,
 * and the error handler turns it into the standard error response.
 */
export class HttpError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}
