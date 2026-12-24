import { describe, expect, it, vi } from 'vitest'
import { resolveSecrets } from './secrets.ts'

// Made up, for tests only.
const DATABASE_URL = 'postgresql://user:password@localhost:5432/pomodoro'
const PARAMETER = '/pomodoro/test/DATABASE_URL'
const API_KEY = 'test-anthropic-key'
const KEY_PARAMETER = '/pomodoro/test/ANTHROPIC_API_KEY'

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

  it('reads the Anthropic API key and the database from their own parameters', async () => {
    const values: Record<string, string> = { [PARAMETER]: DATABASE_URL, [KEY_PARAMETER]: API_KEY }
    const readParameter = vi.fn(async (name: string) => values[name])

    const env = await resolveSecrets(
      { DATABASE_URL_PARAMETER: PARAMETER, ANTHROPIC_API_KEY_PARAMETER: KEY_PARAMETER },
      readParameter,
    )

    expect(env.DATABASE_URL).toBe(DATABASE_URL)
    expect(env.ANTHROPIC_API_KEY).toBe(API_KEY)
  })

  it('reads only the parameters that are named', async () => {
    const readParameter = vi.fn(async () => API_KEY)

    const env = await resolveSecrets({ DATABASE_URL, ANTHROPIC_API_KEY_PARAMETER: KEY_PARAMETER }, readParameter)

    expect(readParameter).toHaveBeenCalledTimes(1)
    expect(readParameter).toHaveBeenCalledWith(KEY_PARAMETER)
    expect(env).toMatchObject({ DATABASE_URL, ANTHROPIC_API_KEY: API_KEY })
  })

  it('refuses the API key and its parameter at once, too', async () => {
    await expect(
      resolveSecrets({ ANTHROPIC_API_KEY: API_KEY, ANTHROPIC_API_KEY_PARAMETER: KEY_PARAMETER }, vi.fn()),
    ).rejects.toThrow(/ANTHROPIC_API_KEY or ANTHROPIC_API_KEY_PARAMETER/)
  })
})
