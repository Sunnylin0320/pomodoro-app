// Bundles the room Lambda (src/realtime/lambda.ts) and everything it imports,
// our TypeScript and the npm packages, into one file for AWS's Node.js runtime:
//   npm run build:ws -w @pomodoro/api
// Then dist/ws/index.mjs is zipped and uploaded (see the deploy workflow).

import { build } from 'esbuild'

const result = await build({
  entryPoints: ['src/realtime/lambda.ts'],
  outfile: 'dist/ws/index.mjs',
  bundle: true,
  platform: 'node',
  target: 'node24',
  // An ES module, like the rest of the code. ".mjs" says so on its own, with
  // no package.json beside it in the zip. The handler is "index.handler".
  format: 'esm',
  // Some packages (pg) are CommonJS and call require(), which an ES module
  // does not have. Give the bundle one.
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  // pg can use an optional native driver we do not install. Leave it out.
  external: ['pg-native'],
  minify: true,
  // Error stack traces point at our source files, not the minified bundle.
  sourcemap: 'inline',
  sourcesContent: false,
  metafile: true,
  logLevel: 'warning',
})

const bytes = Object.values(result.metafile.outputs).reduce((sum, output) => sum + output.bytes, 0)
console.log(`Built dist/ws/index.mjs (${(bytes / 1024 / 1024).toFixed(1)} MB)`)
