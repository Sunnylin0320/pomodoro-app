import { describe, expect, it } from 'vitest'
import { loadEnv } from './env.ts'

describe('loadEnv', () => {
  it('uses defaults when nothing is set', () => {
    expect(loadEnv({})).toEqual({ NODE_ENV: 'development', PORT: 3000 })
  })

  it('turns PORT from text into a number', () => {
    expect(loadEnv({ PORT: '8080' }).PORT).toBe(8080)
  })

  it('stops with a message that names the bad variable', () => {
    expect(() => loadEnv({ PORT: 'eighty' })).toThrow(/PORT/)
    expect(() => loadEnv({ NODE_ENV: 'staging' })).toThrow(/NODE_ENV/)
  })
})
