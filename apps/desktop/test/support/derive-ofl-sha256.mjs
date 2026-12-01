// Derives the sha256 written into apps/desktop/test/packaging/ofl-license.test.ts (docs/features/packaging
// 验收 6): of the SIL Open Font License 1.1 text that follows the three font copyright lines in
// apps/desktop/resources/licenses/OFL-1.1.txt. Run it by hand, once, and paste the result into the test.
// It imports nothing from the app, so the test's expectation is not computed with the code under test.
//
//   node derive-ofl-sha256.mjs            fetch the sources below, check that they agree, print the sha256
//   node derive-ofl-sha256.mjs --print    the same, then print the text itself (to make the file from)
//   node derive-ofl-sha256.mjs <file>...  use these local files instead of fetching
//
// Node's fetch does not look at the proxy variables by itself: behind a proxy, set NODE_USE_ENV_PROXY=1.
//
// "The text" is everything from the line of dashes above `SIL OPEN FONT LICENSE Version 1.1 - 26
// February 2007` to the end of the file, byte for byte. The sources are the SIL's license as the font
// projects ship it unchanged: three Google Fonts OFL.txt files (Inter, Source Serif 4, Roboto) and
// Adobe's Source Serif repository. They agree to the byte. Other copies of "the same" license differ in
// a space or a word, so a copy taken from them hashes differently and is not this text:
//   - the @fontsource packages' LICENSE files (what is in node_modules) drop the trailing space after
//     "embedded," on line 14;
//   - rsms/Inter's LICENSE.txt and GitHub's choosealicense copy also write "PERMISSION AND CONDITIONS"
//     where the SIL has "PERMISSION & CONDITIONS".
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const SOURCES = [
  'https://raw.githubusercontent.com/google/fonts/main/ofl/inter/OFL.txt',
  'https://raw.githubusercontent.com/google/fonts/main/ofl/sourceserif4/OFL.txt',
  'https://raw.githubusercontent.com/google/fonts/main/ofl/roboto/OFL.txt',
  'https://raw.githubusercontent.com/adobe-fonts/source-serif/main/LICENSE.md',
]

const START =
  '-----------------------------------------------------------\nSIL OPEN FONT LICENSE Version 1.1 - 26 February 2007'

const args = process.argv.slice(2)
const print = args.includes('--print')
const files = args.filter((arg) => !arg.startsWith('--'))

const sources = files.length > 0 ? files : SOURCES
const wholes = await Promise.all(
  sources.map(async (source) => {
    if (files.length > 0) return readFileSync(source, 'utf8')
    const response = await fetch(source)
    if (!response.ok) throw new Error(`${source}: HTTP ${response.status}`)
    return response.text()
  }),
)

const texts = new Map()
for (const [index, whole] of wholes.entries()) {
  const at = whole.indexOf(START)
  if (at < 0) throw new Error(`${sources[index]}: the license header is not in it`)
  texts.set(sources[index], whole.slice(at))
}

const hashes = new Map()
for (const [source, text] of texts) {
  const hash = createHash('sha256').update(text, 'utf8').digest('hex')
  hashes.set(source, hash)
  process.stdout.write(`${hash}  ${text.length} characters  ${source}\n`)
}
if (new Set(hashes.values()).size !== 1) {
  process.stderr.write('the sources do not agree: do not use any of these hashes\n')
  process.exit(1)
}
process.stdout.write(`\nsha256 of the text, to paste into the test:\n${[...hashes.values()][0]}\n`)
if (print) process.stdout.write(`\n${[...texts.values()][0]}`)
