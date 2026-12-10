// The room Lambda: API Gateway's WebSocket API calls it for every connect,
// message, and disconnect. It is bundled with esbuild into one file and runs
// on AWS's Node.js runtime (not in the API's container), so it has its own,
// smaller set of permissions: it may send to sockets, the API may not.

import {
  ApiGatewayManagementApiClient,
  GoneException,
  PostToConnectionCommand,
} from '@aws-sdk/client-apigatewaymanagementapi'
import { loadEnv } from '../config/env.ts'
import { resolveSecrets } from '../config/secrets.ts'
import { createDatabase, type Database } from '../db/client.ts'
import { HttpError } from '../lib/httpError.ts'
import { connect, disconnect, type Outgoing, receive } from './roomEvents.ts'

/** The parts of API Gateway's WebSocket event that we read. */
export type WebSocketEvent = {
  requestContext: {
    /** "$connect", "$disconnect", or "$default" for a message. */
    routeKey: string
    connectionId: string
    domainName: string
    stage: string
  }
  queryStringParameters?: Record<string, string | undefined> | null
  body?: string | null
}

/** What API Gateway expects back. For $connect, anything but 2xx refuses the socket. */
export type WebSocketResult = { statusCode: number; body?: string }

// Made once per Lambda instance, on the first event, then reused while the
// instance stays warm. A failed start is not cached, so the next event retries.
let database: Promise<Database> | undefined
function getDatabase(): Promise<Database> {
  database ??= resolveSecrets(process.env)
    .then((source) => createDatabase(loadEnv(source).DATABASE_URL).db)
    .catch((error: unknown) => {
      database = undefined
      throw error
    })
  return database
}

const clients = new Map<string, ApiGatewayManagementApiClient>()
/** Sends to sockets through the WebSocket API's own management endpoint. */
function clientFor(event: WebSocketEvent): ApiGatewayManagementApiClient {
  const endpoint = `https://${event.requestContext.domainName}/${event.requestContext.stage}`
  let client = clients.get(endpoint)
  if (!client) {
    client = new ApiGatewayManagementApiClient({ endpoint })
    clients.set(endpoint, client)
  }
  return client
}

async function deliver(db: Database, client: ApiGatewayManagementApiClient, outgoing: Outgoing[]) {
  const followUps = await Promise.all(
    outgoing.map(async ({ connectionId, message }): Promise<Outgoing[]> => {
      try {
        await client.send(new PostToConnectionCommand({ ConnectionId: connectionId, Data: JSON.stringify(message) }))
        return []
      } catch (error) {
        // The socket closed without a $disconnect reaching us (a phone went
        // to sleep, say). Forget it, so we stop sending to it, and tell the
        // others that this member is away.
        if (error instanceof GoneException) return disconnect(db, connectionId)
        throw error
      }
    }),
  )
  // Each round removes the sockets that were gone, so this ends.
  const more = followUps.flat()
  if (more.length > 0) await deliver(db, client, more)
}

export async function handler(event: WebSocketEvent): Promise<WebSocketResult> {
  const { routeKey, connectionId } = event.requestContext
  try {
    const db = await getDatabase()
    let outgoing: Outgoing[]
    if (routeKey === '$connect') {
      outgoing = await connect(db, connectionId, event.queryStringParameters?.ticket ?? undefined)
    } else if (routeKey === '$disconnect') {
      outgoing = await disconnect(db, connectionId)
    } else {
      outgoing = await receive(db, connectionId, event.body ?? '')
    }
    await deliver(db, clientFor(event), outgoing)
    return { statusCode: 200 }
  } catch (error) {
    if (error instanceof HttpError) return { statusCode: error.status, body: error.message }
    // Never log the event itself: on $connect its URL holds a ticket.
    console.error(`Room event ${routeKey} failed:`, error)
    return { statusCode: 500, body: 'Something went wrong.' }
  }
}
