// Request and response shapes for accounts, shared by the web app and the API.
// The API validates every request with these schemas, and the web app's forms
// use the same ones, so both sides agree on what is valid.

import { z } from 'zod'

export const PASSWORD_MIN_LENGTH = 8
/** Long passphrases are welcome, but a limit stops someone sending megabytes to hash. */
export const PASSWORD_MAX_LENGTH = 128
export const DISPLAY_NAME_MAX_LENGTH = 40

/** Trimmed and lower-cased, so "  Sunny@Example.com " and "sunny@example.com" are one account. */
const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Enter a valid email address.' }).max(254))

export const SignupRequest = z.object({
  email,
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH, { error: `Use at least ${PASSWORD_MIN_LENGTH} characters.` })
    .max(PASSWORD_MAX_LENGTH, { error: `Use at most ${PASSWORD_MAX_LENGTH} characters.` }),
  displayName: z
    .string()
    .trim()
    .min(1, { error: 'Enter a name.' })
    .max(DISPLAY_NAME_MAX_LENGTH, { error: `Use at most ${DISPLAY_NAME_MAX_LENGTH} characters.` }),
})
export type SignupRequest = z.infer<typeof SignupRequest>

export const LoginRequest = z.object({
  email,
  // No length rules here: a login only checks whether the password matches.
  password: z.string().min(1, { error: 'Enter your password.' }).max(PASSWORD_MAX_LENGTH),
})
export type LoginRequest = z.infer<typeof LoginRequest>

/** What the API tells the web app about a user. Never the password hash. */
export type PublicUser = {
  id: string
  email: string | null
  displayName: string
  isGuest: boolean
}
