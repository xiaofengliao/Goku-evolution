// Standalone debugging page. Keep the audit and its styles out of both game entries.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { build } from 'vite'

const result = await build({
  configFile: false,
  build: {
    write: false,
    lib: { entry: 'scripts/gait/view.ts', formats: ['iife'], name: 'GaitAudit' },
    cssCodeSplit: false,
  },
})
const { output } = Array.isArray(result) ? result[0] : result
const js = output.find((f) => f.type === 'chunk' && f.isEntry).code
const css = output.find((f) => f.fileName.endsWith('.css')).source
const license = await readFile('node_modules/three/LICENSE', 'utf8')
const html = (await readFile('scripts/gait/index.html', 'utf8'))
  .replace('</head>', () => '<style>' + css + '</style></head>')
  .replace(
    '<script type="module" src="./view.ts"></script>',
    () => '<script>' + js.replaceAll('</script>', '<\\/script>') + '</script>',
  )
await mkdir('dist', { recursive: true })
await writeFile('dist/gait-audit.html', html + '\n<!-- ' + license + ' -->\n')
console.log('dist/gait-audit.html')
