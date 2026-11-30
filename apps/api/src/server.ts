import { createApp } from './app.ts'
import { loadEnv } from './config/env.ts'

const env = loadEnv()
const app = createApp()

app.listen(env.PORT, (error) => {
  if (error) throw error
  console.log(`API listening on http://localhost:${env.PORT}`)
})
