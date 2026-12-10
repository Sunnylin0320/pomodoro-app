// A local stand-in for API Gateway's WebSocket API, for development only:
//   npm run dev:ws
// It runs the same roomEvents code as the room Lambda, so what works here
// works there. The real sockets live in this process, in a Map, which is fine
// for one process on a laptop and is exactly what Lambda cannot do.

import { randomUUID } from 'node:crypto'
import { WebSocketServer, type WebSocket } from 'ws'
import { loadEnv } from '../config/env.ts'
import { createDatabase } from '../db/client.ts'
import { HttpError } from '../lib/httpError.ts'
import { connect, disconnect, type Outgoing, receive } from './roomEvents.ts'

const env = loadEnv(process.env)
const { db, pool } = createDatabase(env.DATABASE_URL)
const port = Number(process.env.WS_PORT ?? 8081)

const sockets = new Map<string, WebSocket>()

function deliver(outgoing: Outgoing[]) {
  for (const { connectionId, message } of outgoing) {
    sockets.get(connectionId)?.send(JSON.stringify(message))
  }
}

const server = new WebSocketServer({ port })

server.on('connection', (socket, request) => {
  // Like API Gateway, give each socket an id of its own.
  const connectionId = randomUUID()
  const ticket = new URL(request.url ?? '/', 'http://localhost').searchParams.get('ticket') ?? undefined

  // Messages may arrive before the connect step has finished; they wait for it.
  const connected = connect(db, connectionId, ticket).then(
    (outgoing) => {
      sockets.set(connectionId, socket)
      deliver(outgoing)
      return true
    },
    (error: unknown) => {
      // API Gateway would refuse the handshake with this status. Here the
      // socket is already open, so close it with a code in the 4000s, which
      // are free for applications to use.
      const status = error instanceof HttpError ? error.status : 500
      if (status === 500) console.error('Connect failed:', error)
      socket.close(4000 + status, error instanceof HttpError ? error.message : 'Something went wrong.')
      return false
    },
  )

  socket.on('message', async (data) => {
    if (!(await connected)) return
    try {
      deliver(await receive(db, connectionId, data.toString()))
    } catch (error) {
      console.error('Message failed:', error)
    }
  })

  socket.on('close', async () => {
    sockets.delete(connectionId)
    if (await connected) deliver(await disconnect(db, connectionId))
  })
})

server.on('listening', () => console.log(`Room WebSocket server on ws://localhost:${port}`))

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    server.close(async () => {
      await pool.end()
      process.exit(0)
    })
    // close() waits for open sockets; tell them to go.
    for (const socket of server.clients) socket.close(1001, 'Server stopping')
  })
}
