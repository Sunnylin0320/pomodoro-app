// Turns a failed Zod check into one message per form field, so each input can
// show its own problem under it.

/** The part of a Zod error this needs. Written out, so the web app does not import Zod's types. */
type ValidationIssues = { issues: { path: readonly PropertyKey[]; message: string }[] }

/** Field name → the first problem with that field. */
export type FieldErrors = Partial<Record<string, string>>

export function fieldErrors(error: ValidationIssues): FieldErrors {
  const errors: FieldErrors = {}
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? 'form')
    // Keep the first message: it is usually the most basic one ("Enter a name.").
    errors[field] ??= issue.message
  }
  return errors
}
