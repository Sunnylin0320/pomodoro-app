// Where the room WebSocket is. Not a secret: every browser in a room connects to it.
//
// In development it is the local stand-in (npm run dev:ws); the live site uses
// API Gateway. VITE_ROOM_SOCKET_URL overrides both, for example to try a
// production build (npm run preview) against the local server.
const LIVE_URL = 'wss://m41mphuo51.execute-api.eu-west-2.amazonaws.com/production'
const LOCAL_URL = 'ws://localhost:8081'

export const ROOM_SOCKET_URL: string =
  import.meta.env.VITE_ROOM_SOCKET_URL || (import.meta.env.DEV ? LOCAL_URL : LIVE_URL)
