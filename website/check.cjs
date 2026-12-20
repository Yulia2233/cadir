const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { inflateSync } = require('node:zlib')
const rows = require('./data/rows.json')
const groups = require('./data/groups.json')
global.window = {}
require('./data/examples.js')
require('./data/meshes.js')
const {cadirExamples: examples, cadirMeshes: meshes} = window
assert.equal(new Set(rows.map(r => r.id)).size, rows.length)
const downloads = new Set()
for (const row of rows) {
  assert(groups[row.g] && examples[row.example], row.id)
  assert.equal(row.levels.length, 2)
  assert.deepEqual(Object.keys(row.params).sort(), Object.keys(row.fusion.params).sort(), row.id)
  for (const values of Object.values(row.params)) assert.equal(values.length, 2)
}
for (const [name, example] of Object.entries(examples)) {
  assert(meshes[name + '/source'], name)
  for (const [key, contents] of Object.entries(example.files)) {
    if (['py','manifest','fc','sw'].includes(key)) {
      const bytes = inflateSync(Buffer.from(contents,'base64'))
      assert(bytes.length)
      if (key === 'manifest') assert.equal(JSON.parse(bytes).definitions.length, 1)
      continue
    }
    assert.match(contents, /^downloads\/[a-zA-Z0-9_.-]+$/)
    assert(fs.statSync(path.join(__dirname,contents)).size > 0)
    downloads.add(contents)
  }
}
assert.equal(downloads.size, fs.readdirSync(path.join(__dirname,'downloads')).length)
console.log(rows.length, 'entries,', Object.keys(examples).length, 'examples,',
            Object.keys(meshes).length, 'meshes,', downloads.size, 'downloads')
