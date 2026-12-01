import { SignupRequest } from '@pomodoro/shared'
import { describe, expect, it } from 'vitest'
import { fieldErrors } from './formErrors'

describe('fieldErrors', () => {
  it('gives one message per field, from the same rules the API uses', () => {
    const result = SignupRequest.safeParse({ email: 'not-an-email', password: 'short', displayName: '' })
    if (result.success) throw new Error('expected the check to fail')

    expect(fieldErrors(result.error)).toEqual({
      email: 'Enter a valid email address.',
      password: 'Use at least 8 characters.',
      displayName: 'Enter a name.',
    })
  })

  it('keeps only the first message when a field has several', () => {
    const errors = fieldErrors({
      issues: [
        { path: ['password'], message: 'first' },
        { path: ['password'], message: 'second' },
      ],
    })

    expect(errors).toEqual({ password: 'first' })
  })

  it('files a problem with no field under "form"', () => {
    expect(fieldErrors({ issues: [{ path: [], message: 'Something is off.' }] })).toEqual({ form: 'Something is off.' })
  })
})
