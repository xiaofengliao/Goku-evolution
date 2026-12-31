// Package the same entry point for file:// without a local server or CDN.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { build } from 'vite'

const result = await build({
  configFile: false,
  build: {
    write: false,
    lib: { entry: 'src/main.ts', formats: ['iife'], name: 'CanyonBrawl' },
    cssCodeSplit: false,
  },
})
const { output } = Array.isArray(result) ? result[0] : result
const js = output.find((f) => f.type === 'chunk' && f.isEntry).code
const css = output.find((f) => f.fileName.endsWith('.css')).source
const svg = await readFile('public/wind.svg', 'base64')
const license = await readFile('node_modules/three/LICENSE', 'utf8')
const html = (await readFile('index.html', 'utf8'))
  .replace('</head>', () => '<style>' + css + '</style></head>')
  .replace(
    '<script type="module" src="/src/main.ts"></script>',
    () => '<script>' + js.replaceAll('</script>', '<\\/script>') + '</script>',
  )
  .replaceAll('/wind.svg', 'data:image/svg+xml;base64,' + svg)
await mkdir('dist', { recursive: true })
await writeFile('dist/canyon-brawl.html', html + '\n<!-- ' + license + ' -->\n')
console.log('dist/canyon-brawl.html')
