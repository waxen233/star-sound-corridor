import { build } from 'esbuild'

const result = await build({
  entryPoints: ['scripts/auditDailyResume.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  define: {
    'import.meta.env.DEV': 'false',
    'import.meta.env.PROD': 'true'
  },
  logLevel: 'silent'
})
const source = result.outputFiles[0].text
await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
