// Package the same entry point for file:// without a local server or CDN.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { build } from 'vite'

for (const [entry, page, file, name] of [
  ['src/main.ts', 'index.html', 'canyon-brawl.html', 'CanyonBrawl'],
  ['src/island/main.ts', 'island.html', 'island.html', 'Island'],
]) {
  const result = await build({
    configFile: false,
    build: {
      write: false,
      lib: { entry, formats: ['iife'], name },
      cssCodeSplit: false,
    },
  })
  const { output } = Array.isArray(result) ? result[0] : result
  const js = output.find((f) => f.type === 'chunk' && f.isEntry).code
  const css = output.find((f) => f.fileName.endsWith('.css')).source
  const portrait = await readFile('public/goku.png', 'base64')
  const license = await readFile('node_modules/three/LICENSE', 'utf8')
  const html = (await readFile(page, 'utf8'))
    .replace('</head>', () => '<style>' + css + '</style></head>')
    .replace(
      `<script type="module" src="/${entry}"></script>`,
      () => '<script>' + js.replaceAll('</script>', '<\\/script>') + '</script>',
    )
    .replaceAll('/goku.png', 'data:image/png;base64,' + portrait)
  await mkdir('dist', { recursive: true })
  await writeFile('dist/' + file, html + '\n<!-- ' + license + ' -->\n')
  console.log('dist/' + file)
}
