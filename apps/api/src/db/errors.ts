/**
 * True if PostgreSQL refused a row because a unique index already has that
 * value (SQLSTATE 23505). Drizzle wraps the driver's error, so look inside too.
 */
export function isUniqueViolation(error: unknown): boolean {
  const codeOf = (value: unknown) =>
    typeof value === 'object' && value !== null && 'code' in value ? value.code : undefined
  const cause = typeof error === 'object' && error !== null && 'cause' in error ? error.cause : undefined
  return codeOf(error) === '23505' || codeOf(cause) === '23505'
}
