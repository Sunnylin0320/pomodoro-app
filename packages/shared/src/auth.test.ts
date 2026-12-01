import { describe, expect, it } from 'vitest'
import { LoginRequest, SignupRequest } from './auth.ts'

const valid = { email: 'sunny@example.com', password: 'correct horse', displayName: 'Sunny' }

describe('SignupRequest', () => {
  it('accepts a valid sign-up', () => {
    expect(SignupRequest.parse(valid)).toEqual(valid)
  })

  it('trims and lower-cases the email, and trims the name', () => {
    const parsed = SignupRequest.parse({ ...valid, email: '  Sunny@Example.COM ', displayName: ' Sunny ' })
    expect(parsed.email).toBe('sunny@example.com')
    expect(parsed.displayName).toBe('Sunny')
  })

  it('rejects a bad email, a short password, and an empty name', () => {
    expect(SignupRequest.safeParse({ ...valid, email: 'not-an-email' }).success).toBe(false)
    expect(SignupRequest.safeParse({ ...valid, password: 'short' }).success).toBe(false)
    expect(SignupRequest.safeParse({ ...valid, displayName: '   ' }).success).toBe(false)
  })

  it('rejects a password over 128 characters', () => {
    expect(SignupRequest.safeParse({ ...valid, password: 'x'.repeat(129) }).success).toBe(false)
  })
})

describe('LoginRequest', () => {
  it('accepts any non-empty password, even one shorter than sign-up allows', () => {
    expect(LoginRequest.safeParse({ email: 'sunny@example.com', password: 'x' }).success).toBe(true)
    expect(LoginRequest.safeParse({ email: 'sunny@example.com', password: '' }).success).toBe(false)
  })
})
