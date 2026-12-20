import { build } from 'esbuild'

const result = await build({
  entryPoints: ['scripts/auditSeedPools.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  logLevel: 'silent'
})
const source = result.outputFiles[0].text
await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
