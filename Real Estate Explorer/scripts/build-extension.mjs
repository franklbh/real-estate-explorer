import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { build } from 'vite'
import { Uint8ArrayReader, Uint8ArrayWriter, ZipWriter } from '@zip.js/zip.js/lib/zip-core-native.js'

const name = 'Real Estate Explorer'
const outDir = join('release', name)
const manifest = JSON.parse(await readFile('extension/manifest.json', 'utf8'))

// Both entry pages use the same app, storage and assets. Only the panel shows capture controls.
await build({
  mode: 'extension',
  build: { outDir, copyPublicDir: false, target: 'chrome' + manifest.minimum_chrome_version },
})
await copyFile(join(outDir, 'index.html'), join(outDir, manifest.side_panel.default_path))
for (const file of [
  'manifest.json',
  manifest.background.service_worker,
  ...Object.values(manifest.icons),
])
  await copyFile(join('extension', file), join(outDir, file))

// Ship only the demo assets and municipal layers. Never copy the project or a previous web build.
const publicAsset =
  /^(?:brand\.svg|photos\/(?:\d+\.jpg|credits\.txt)|geo\/(?:[a-z-]+\.json\.gz|credits\.txt))$/
for (const file of await readdir('public', { recursive: true })) {
  if (!publicAsset.test(file.replaceAll('\\', '/'))) continue
  await mkdir(dirname(join(outDir, file)), { recursive: true })
  await copyFile(join('public', file), join(outDir, file))
}

// Include the guide next to the folder Chrome expects in its "Load unpacked" picker.
const zip = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false })
const guide = 'Mac 安装指南.html'
await zip.add(guide, new Uint8ArrayReader(await readFile(join('docs', guide))))
for (const file of await readdir(outDir, { recursive: true, withFileTypes: true })) {
  if (!file.isFile()) continue
  const source = join(file.parentPath, file.name)
  const entry = relative('release', source).replaceAll('\\', '/')
  await zip.add(entry, new Uint8ArrayReader(await readFile(source)))
}
const output = join('release', name + ' - Mac.zip')
await writeFile(output, await zip.close())
console.log('Extension ' + manifest.version + ' · ' + output)
