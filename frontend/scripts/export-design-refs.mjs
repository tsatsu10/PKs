/*
 * Exports the design references from a Penpot export (design/pks, git-ignored) into
 * design/reference/<page>/<board>.png plus an index.md, so screens can be compared to the design.
 *
 *   node scripts/export-design-refs.mjs <exportDir> <outDir>
 *
 * A board is a top-level frame (its parentId is the root frame). Its picture is the frame
 * thumbnail Penpot already rendered into objects/<mediaId>.png.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT_FRAME = '00000000-0000-0000-0000-000000000000'

const PAGE_SLUGS = {
  'Screens · desktop · dark': 'desktop-dark',
  'Screens · desktop · light': 'desktop-light',
  'Screens · mobile': 'mobile',
  Components: 'components',
}

/** Lowercase; every run of characters outside [a-z0-9] becomes one dash; trim dashes. */
export function slugBoard(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))

export function exportDesignRefs(exportDir, outDir) {
  const filesDir = path.join(exportDir, 'files')
  const [fileId] = fs.readdirSync(filesDir).filter((f) => !f.endsWith('.json'))
  const fileDir = path.join(filesDir, fileId)
  const pagesDir = path.join(fileDir, 'pages')
  const objectsDir = path.join(exportDir, 'objects')

  const lines = ['# Design references', '']
  let total = 0
  for (const pageFile of fs.readdirSync(pagesDir).filter((f) => f.endsWith('.json')).sort()) {
    const page = readJson(path.join(pagesDir, pageFile))
    const pageSlug = PAGE_SLUGS[page.name]
    if (!pageSlug) continue
    const pageOut = path.join(outDir, pageSlug)
    fs.mkdirSync(pageOut, { recursive: true })

    const used = new Set()
    const rows = []
    const frameDir = path.join(pagesDir, page.id)
    for (const frameFile of fs.readdirSync(frameDir).filter((f) => f.endsWith('.json')).sort()) {
      const frame = readJson(path.join(frameDir, frameFile))
      if (frame.parentId !== ROOT_FRAME || frame.id === ROOT_FRAME) continue
      const thumbFile = path.join(fileDir, 'thumbnails', 'frame', page.id, frameFile)
      if (!fs.existsSync(thumbFile)) continue
      const { mediaId } = readJson(thumbFile)
      const image = path.join(objectsDir, `${mediaId}.png`)
      if (!fs.existsSync(image)) continue

      let slug = slugBoard(frame.name)
      for (let n = 2; used.has(slug); n += 1) slug = `${slugBoard(frame.name)}-${n}`
      used.add(slug)
      fs.copyFileSync(image, path.join(pageOut, `${slug}.png`))
      rows.push({ name: frame.name, slug })
    }

    rows.sort((a, b) => a.slug.localeCompare(b.slug))
    lines.push(`## ${page.name} (${rows.length})`, '')
    for (const { name, slug } of rows) lines.push(`- ${name} — \`${pageSlug}/${slug}.png\``)
    lines.push('')
    total += rows.length
  }

  lines.splice(2, 0, `${total} boards.`, '')
  fs.mkdirSync(outDir, { recursive: true })
  fs.writeFileSync(path.join(outDir, 'index.md'), lines.join('\n'))
  return total
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [exportDir, outDir] = process.argv.slice(2)
  if (!exportDir || !outDir) {
    console.error('usage: export-design-refs.mjs <exportDir> <outDir>')
    process.exit(1)
  }
  console.log(`${exportDesignRefs(exportDir, outDir)} boards written to ${outDir}`)
}
