// What signing up and logging in mean, with no HTTP in sight. The routes call
// these; tests and other modules can too.

import type { LoginRequest, PublicUser, SignupRequest } from '@pomodoro/shared'
import { sql } from 'drizzle-orm'
import type { Database } from '../../db/client.ts'
import { isUniqueViolation } from '../../db/errors.ts'
import { users } from '../../db/schema.ts'
import { HttpError } from '../../lib/httpError.ts'
import { hashPassword, verifyAgainstDummy, verifyPassword } from '../../lib/password.ts'
import { toPublicUser } from '../../lib/sessions.ts'

export async function signUp(db: Database, input: SignupRequest): Promise<PublicUser> {
  const passwordHash = await hashPassword(input.password)
  try {
    const [user] = await db
      .insert(users)
      .values({ email: input.email, passwordHash, displayName: input.displayName })
      .returning()
    return toPublicUser(user)
  } catch (error) {
    // The unique index decides, so two sign-ups racing for one email cannot both win.
    if (isUniqueViolation(error)) {
      throw new HttpError(409, 'EMAIL_TAKEN', 'An account with this email already exists.')
    }
    throw error
  }
}

export async function logIn(db: Database, input: LoginRequest): Promise<PublicUser> {
  // lower(email) matches the unique index, so this lookup uses it.
  const [user] = await db
    .select()
    .from(users)
    .where(sql`lower(${users.email}) = ${input.email}`)

  // Unknown email and wrong password take the same time and get the same answer.
  const valid = user?.passwordHash
    ? await verifyPassword(input.password, user.passwordHash)
    : await verifyAgainstDummy(input.password)

  if (!user || !valid) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.')
  }
  return toPublicUser(user)
}
