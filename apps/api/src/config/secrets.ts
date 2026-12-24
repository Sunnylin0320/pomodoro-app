// Secrets from AWS Systems Manager Parameter Store.
//
// In production the API is not given its secrets (the database connection
// string, the Anthropic API key). It is given only the name of a Parameter
// Store parameter for each, and reads the values itself when it starts. So the secret never appears in the Lambda settings,
// and the deploy (a person, or GitHub Actions) never needs to see it.
//
// In local development nothing changes: the values come from .env.

type EnvSource = Record<string, string | undefined>

/** Reads one parameter and returns its decrypted value. */
export type ReadParameter = (name: string) => Promise<string>

/**
 * The secrets that may come from Parameter Store. For each one, X_PARAMETER
 * names the parameter that holds X.
 */
export const SECRET_NAMES = ['DATABASE_URL', 'ANTHROPIC_API_KEY'] as const

/**
 * Returns the environment with each secret filled in from Parameter Store,
 * when its X_PARAMETER names a parameter. Secrets without one stay as they are.
 */
export async function resolveSecrets(
  source: EnvSource,
  readParameter: ReadParameter = readFromParameterStore,
): Promise<EnvSource> {
  const resolved = { ...source }
  for (const secret of SECRET_NAMES) {
    const name = source[`${secret}_PARAMETER`]
    if (!name) continue
    // Both set is a mistake in the setup: refuse, rather than guess which one was meant.
    if (source[secret]) {
      throw new Error(`Set either ${secret} or ${secret}_PARAMETER, not both.`)
    }
    resolved[secret] = await readParameter(name)
  }
  return resolved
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
