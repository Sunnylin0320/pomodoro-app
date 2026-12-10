// One place where the web app talks to the API. Every call goes through
// `apiRequest`, which sends JSON, keeps the session cookie, and turns any
// failure into an ApiError with the API's error code.

/** An API call that did not succeed. `status` is 0 when the server could not be reached. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST'
  /** Sent as JSON. */
  body?: unknown
  /** Cancels the request, for example when a page closes. */
  signal?: AbortSignal
  /** Extra headers, such as a room member's "Authorization: Bearer …". */
  headers?: Record<string, string>
}

type ErrorBody = { error: { code: string; message: string } }

function isErrorBody(value: unknown): value is ErrorBody {
  if (typeof value !== 'object' || value === null || !('error' in value)) return false
  const { error } = value
  return typeof error === 'object' && error !== null && 'code' in error && 'message' in error
}

/**
 * Makes an API client around a fetch function. The app uses the browser's
 * fetch; tests pass a fake one, so they need no server.
 */
export function createApiClient(fetchFn: typeof fetch = (...args) => fetch(...args)) {
  return async function apiRequest<T>(
    path: string,
    { method = 'GET', body, signal, headers }: RequestOptions = {},
  ): Promise<T> {
    let response: Response
    try {
      response = await fetchFn(path, {
        method,
        // Same origin only: the cookie goes to our own API and nowhere else.
        credentials: 'same-origin',
        headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
      })
    } catch (error) {
      // Cancelling is not a failure to report.
      if (error instanceof DOMException && error.name === 'AbortError') throw error
      throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server. Check your connection.')
    }

    // 204 No Content, for example after logging out.
    if (response.status === 204) return undefined as T

    // Not every answer is our JSON: a proxy or a missing API can send an HTML page.
    const data: unknown = await response.json().catch(() => undefined)

    if (!response.ok) {
      if (isErrorBody(data)) throw new ApiError(response.status, data.error.code, data.error.message)
      throw new ApiError(response.status, `HTTP_${response.status}`, 'Something went wrong. Please try again.')
    }
    if (data === undefined) {
      throw new ApiError(response.status, 'INVALID_RESPONSE', 'The server sent an answer the app cannot read.')
    }
    return data as T
  }
}

export const apiRequest = createApiClient()

/**
 * Whether this site has an API behind it. In development it does; on the live
 * site it will once the API is deployed (phase 4). Until then the app hides
 * everything that needs an account, instead of offering a login that fails.
 */
export async function isApiAvailable(request = apiRequest): Promise<boolean> {
  try {
    await request<{ status: string }>('/api/health')
    return true
  } catch (error) {
    // 503 means the API is there but its database is not: still an API.
    return error instanceof ApiError && error.status === 503
  }
}
