import { describe, expect, it } from 'vitest'
import { loadEnv } from './env.ts'

// Made up, for tests only.
const DATABASE_URL = 'postgresql://user:password@localhost:5432/pomodoro'

describe('loadEnv', () => {
  it('uses defaults for everything except the database', () => {
    expect(loadEnv({ DATABASE_URL })).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      DATABASE_URL,
      APP_ORIGIN: 'http://localhost:5173',
    })
  })

  it('turns PORT from text into a number', () => {
    expect(loadEnv({ DATABASE_URL, PORT: '8080' }).PORT).toBe(8080)
  })

  it('stops with a message that names the bad variable', () => {
    expect(() => loadEnv({ DATABASE_URL, PORT: 'eighty' })).toThrow(/PORT/)
    expect(() => loadEnv({ DATABASE_URL, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/)
  })

  it('keeps the Anthropic API key, which is optional', () => {
    expect(loadEnv({ DATABASE_URL, ANTHROPIC_API_KEY: 'test-anthropic-key' }).ANTHROPIC_API_KEY).toBe(
      'test-anthropic-key',
    )
    expect(loadEnv({ DATABASE_URL }).ANTHROPIC_API_KEY).toBeUndefined()
  })

  it('treats an empty Anthropic API key as not set', () => {
    expect(loadEnv({ DATABASE_URL, ANTHROPIC_API_KEY: '' }).ANTHROPIC_API_KEY).toBeUndefined()
  })

  it('requires a PostgreSQL connection string', () => {
    expect(() => loadEnv({})).toThrow(/DATABASE_URL/)
    expect(() => loadEnv({ DATABASE_URL: 'mysql://localhost/pomodoro' })).toThrow(/DATABASE_URL/)
  })
})
