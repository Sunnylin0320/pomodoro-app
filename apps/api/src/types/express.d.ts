import type { PublicUser } from '@pomodoro/shared'

// Tells TypeScript what our middleware puts in `res.locals`.
declare global {
  namespace Express {
    interface Locals {
      /** Set by requireAuth. */
      user?: PublicUser
    }
  }
}
