// Secrets from AWS Systems Manager Parameter Store.
//
// In production the API is not given the database connection string. It is
// given only the name of a Parameter Store parameter, and reads the value
// itself when it starts. So the secret never appears in the Lambda settings,
// and the deploy (a person, or GitHub Actions) never needs to see it.
//
// In local development nothing changes: DATABASE_URL comes from .env.

type EnvSource = Record<string, string | undefined>

/** Reads one parameter and returns its decrypted value. */
export type ReadParameter = (name: string) => Promise<string>

/**
 * Returns the environment with DATABASE_URL filled in from Parameter Store,
 * when DATABASE_URL_PARAMETER names a parameter. Otherwise returns it as it is.
 */
export async function resolveSecrets(
  source: EnvSource,
  readParameter: ReadParameter = readFromParameterStore,
): Promise<EnvSource> {
  const name = source.DATABASE_URL_PARAMETER
  if (!name) return source
  // Both set is a mistake in the setup: refuse, rather than guess which one was meant.
  if (source.DATABASE_URL) {
    throw new Error('Set either DATABASE_URL or DATABASE_URL_PARAMETER, not both.')
  }
  return { ...source, DATABASE_URL: await readParameter(name) }
}

/** Reads a SecureString parameter, with the permissions of the Lambda's role. */
export async function readFromParameterStore(name: string): Promise<string> {
  // Loaded only when needed, so local development never loads the AWS SDK.
  const { SSMClient, GetParameterCommand } = await import('@aws-sdk/client-ssm')
  // The Region and credentials come from the environment: on Lambda, from the
  // function itself; on a laptop, from AWS_PROFILE.
  const client = new SSMClient({})
  const { Parameter } = await client.send(new GetParameterCommand({ Name: name, WithDecryption: true }))
  if (!Parameter?.Value) throw new Error(`The parameter ${name} has no value.`)
  return Parameter.Value
}
