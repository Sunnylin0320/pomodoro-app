import { describe, expect, it, vi } from 'vitest'
import { resolveSecrets } from './secrets.ts'

// Made up, for tests only.
const DATABASE_URL = 'postgresql://user:password@localhost:5432/pomodoro'
const PARAMETER = '/pomodoro/test/DATABASE_URL'

describe('resolveSecrets', () => {
  it('leaves the environment as it is when no parameter is named', async () => {
    const readParameter = vi.fn()
    const source = { DATABASE_URL, PORT: '3000' }

    expect(await resolveSecrets(source, readParameter)).toEqual(source)
    expect(readParameter).not.toHaveBeenCalled()
  })

  it('reads DATABASE_URL from the named parameter', async () => {
    const readParameter = vi.fn(async () => DATABASE_URL)

    const env = await resolveSecrets({ DATABASE_URL_PARAMETER: PARAMETER, PORT: '8080' }, readParameter)

    expect(readParameter).toHaveBeenCalledWith(PARAMETER)
    expect(env).toEqual({ DATABASE_URL_PARAMETER: PARAMETER, PORT: '8080', DATABASE_URL })
  })

  it('refuses both at once, instead of guessing which one was meant', async () => {
    const readParameter = vi.fn()

    await expect(resolveSecrets({ DATABASE_URL, DATABASE_URL_PARAMETER: PARAMETER }, readParameter)).rejects.toThrow(
      /not both/,
    )
    expect(readParameter).not.toHaveBeenCalled()
  })

  it('stops the start-up when the parameter cannot be read', async () => {
    const readParameter = vi.fn(async () => {
      throw new Error('AccessDeniedException')
    })

    await expect(resolveSecrets({ DATABASE_URL_PARAMETER: PARAMETER }, readParameter)).rejects.toThrow(/AccessDenied/)
  })
})
