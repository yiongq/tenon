'use strict'
// PROBE (probe/packaging-p8, never merged): the `.node` entries in an app.asar, read from the asar
// header itself. A file that electron-builder moved out of the archive stays in the header with
// `unpacked: true` (its bytes are in app.asar.unpacked), so a listing alone cannot say which ones
// are really inside. One line per entry: "<path> unpacked=<true|false> size=<bytes>".
// usage: node asar-nodes.cjs <@electron/asar dir> <app.asar>
const asar = require(process.argv[2])
const { header } = asar.getRawHeader(process.argv[3])
const rows = []
const walk = (node, prefix) => {
  for (const [name, entry] of Object.entries(node.files || {})) {
    const path = `${prefix}/${name}`
    if (entry.files) walk(entry, path)
    else if (name.endsWith('.node')) {
      rows.push({ path, unpacked: entry.unpacked === true, size: entry.size })
    }
  }
}
walk(header, '')
for (const row of rows)
  process.stdout.write(`${row.path} unpacked=${row.unpacked} size=${row.size}\n`)
const inside = rows.filter((row) => !row.unpacked).length
process.stdout.write(
  `.node entries in the header: ${rows.length}; really inside the archive (not unpacked): ${inside}\n`,
)
