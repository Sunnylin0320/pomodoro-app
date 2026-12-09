import type { ErrorRequestHandler, RequestHandler } from 'express'
import { HttpError } from '../lib/httpError.ts'

/** The one shape every error response has (see docs/design.md, "API"). */
export type ErrorBody = {
  error: { code: string; message: string }
}

function errorBody(code: string, message: string): ErrorBody {
  return { error: { code, message } }
}

/** Runs when no route matched. */
export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json(errorBody('NOT_FOUND', 'Not found.'))
}

/**
 * Runs when anything before it throws or calls next(error). Express knows it
 * is an error handler because it takes four arguments, so `_next` must stay.
 */
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  // Errors our own code threw on purpose already know their answer.
  if (error instanceof HttpError) {
    if (error.retryAfterSeconds !== undefined) res.set('Retry-After', String(error.retryAfterSeconds))
    res.status(error.status).json(errorBody(error.code, error.message))
    return
  }

  // express.json() marks a body it cannot read with a 4xx status and a type.
  const status = typeof error?.status === 'number' ? error.status : 500

  if (error?.type === 'entity.parse.failed') {
    res.status(400).json(errorBody('INVALID_JSON', 'The request body is not valid JSON.'))
    return
  }
  if (error?.type === 'entity.too.large') {
    res.status(413).json(errorBody('BODY_TOO_LARGE', 'The request body is too large.'))
    return
  }
  if (status >= 400 && status < 500) {
    res.status(status).json(errorBody('BAD_REQUEST', 'The request could not be handled.'))
    return
  }

  // Unexpected: log the details for us, and tell the client nothing internal.
  console.error(error)
  res.status(500).json(errorBody('INTERNAL_ERROR', 'Something went wrong.'))
}
