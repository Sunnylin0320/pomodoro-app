import { describe, expect, it } from 'vitest'
import { hashPassword, verifyAgainstDummy, verifyPassword } from './password.ts'

describe('hashPassword', () => {
  it('stores Argon2id with its settings, never the password', async () => {
    const hash = await hashPassword('correct horse')

    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$[^$]+\$[^$]+$/)
    expect(hash).not.toContain('correct horse')
  })

  it('uses a new salt every time, so the same password gives different hashes', async () => {
    expect(await hashPassword('same')).not.toBe(await hashPassword('same'))
  })
})

describe('verifyPassword', () => {
  it('accepts the right password and rejects a wrong one', async () => {
    const hash = await hashPassword('correct horse')

    expect(await verifyPassword('correct horse', hash)).toBe(true)
    expect(await verifyPassword('Correct horse', hash)).toBe(false)
  })

  it('rejects a broken hash instead of throwing', async () => {
    expect(await verifyPassword('anything', 'not a hash')).toBe(false)
  })

  it('always says no for an account that does not exist', async () => {
    expect(await verifyAgainstDummy('anything')).toBe(false)
  })
})
