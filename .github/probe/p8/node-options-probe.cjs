'use strict'
// PROBE (probe/packaging-p8, never merged): loaded through NODE_OPTIONS=--require=<this file>.
// Leaving a marker file is the whole point: it shows whether Electron honoured NODE_OPTIONS.
const { appendFileSync } = require('node:fs')
const mark = process.env.P8_MARK
if (mark) appendFileSync(mark, `loaded in pid ${process.pid}, process.type=${process.type}\n`)
