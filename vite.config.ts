import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Genera sw.js con la lista exacta de archivos, para que la app abra entera sin conexión. */
const offline = (): Plugin => ({
  name: 'offline', apply: 'build',
  closeBundle() {
    const dir = resolve('dist')
    const files = (readdirSync(dir, { recursive: true, withFileTypes: true }) as import('node:fs').Dirent[])
      .filter(f => f.isFile() && f.name !== 'sw.js').map(f => join(f.parentPath, f.name).slice(dir.length + 1).replaceAll('\\', '/')).sort()
    const hash = createHash('sha256')
    for (const f of files) hash.update(f).update(readFileSync(join(dir, f)))
    const sw = readFileSync('src/sw.js', 'utf8').replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(files))
    writeFileSync(join(dir, 'sw.js'), sw)
  },
})
export default defineConfig({ base: './', plugins: [react(), offline()] })
