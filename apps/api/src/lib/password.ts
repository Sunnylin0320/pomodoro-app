// Password hashing with Argon2id, built into Node.js 24.7+ (node:crypto), so no
// native add-on has to be compiled for Docker or Lambda.
//
// Hashes are stored in the standard PHC string format, which records the
// algorithm and its settings next to the salt and the hash:
//   $argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>
// Raising the settings later does not break old hashes: each one is checked
// with the settings it was made with.

import { argon2, randomBytes, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const argon2Async = promisify(argon2)

/** OWASP's minimum for Argon2id: 19 MiB of memory, 2 passes, 1 lane. */
const SETTINGS = { memory: 19_456, passes: 2, parallelism: 1 }
const SALT_BYTES = 16
const HASH_BYTES = 32

type Settings = typeof SETTINGS

// PHC strings use base64 without the "=" padding.
const toBase64 = (bytes: Buffer) => bytes.toString('base64').replace(/=+$/, '')
const fromBase64 = (text: string) => Buffer.from(text, 'base64')

async function derive(password: string, salt: Buffer, settings: Settings, length: number): Promise<Buffer> {
  return argon2Async('argon2id', { message: password, nonce: salt, tagLength: length, ...settings })
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES)
  const hash = await derive(password, salt, SETTINGS, HASH_BYTES)
  const { memory, passes, parallelism } = SETTINGS
  return `$argon2id$v=19$m=${memory},t=${passes},p=${parallelism}$${toBase64(salt)}$${toBase64(hash)}`
}

const PHC = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/

/** True if `password` matches `stored`. False for a wrong password or a broken hash. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const match = PHC.exec(stored)
  if (!match) return false

  const [, memory, passes, parallelism, salt, hash] = match
  const expected = fromBase64(hash)
  const actual = await derive(
    password,
    fromBase64(salt),
    { memory: Number(memory), passes: Number(passes), parallelism: Number(parallelism) },
    expected.length,
  )
  // Compares in constant time, so the response time does not hint how many bytes matched.
  return timingSafeEqual(actual, expected)
}

let dummyHash: Promise<string> | undefined

/**
 * Checks a password against a throwaway hash. Logging in with an unknown email
 * calls this, so it takes as long as a wrong password for a real account, and
 * the response time does not reveal which emails are registered.
 */
export async function verifyAgainstDummy(password: string): Promise<false> {
  dummyHash ??= hashPassword('this account does not exist')
  await verifyPassword(password, await dummyHash)
  return false
}
