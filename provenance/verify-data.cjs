const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const zlib = require('node:zlib')
const assert = require('node:assert/strict')
const root = path.resolve(__dirname, '..')
const read = name => fs.readFileSync(path.join(root,name))
const manifest = JSON.parse(read('provenance/SHA256SUMS.json'))
for (const [name, hash] of Object.entries(manifest)) {
  assert.equal(crypto.createHash('sha256').update(read(name)).digest('hex'), hash, name)
}
const cells = JSON.parse(zlib.gunzipSync(read('src/flylab-integrated/cells.gz')))
const bytes = zlib.gunzipSync(read('src/flylab-integrated/edges.gz'))
const count = cells.length
const graph = new Int32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4)
assert.equal(count,138639)
assert.equal(graph[count],15091983)
assert.equal(graph.length, count+1+graph[count])
let positive=0, negative=0
for(let i=count+1;i<graph.length;i++){
  const weight=graph[i] >> 18
  assert((graph[i]&262143)<count)
  if(weight>=0)positive+=weight
  else negative-=weight
}
assert.equal(positive,32494717)
assert.equal(negative,21998205)
const wing=read('src/flylab-flight/wing_pattern_fmech.npy')
const cycle=JSON.parse(read('src/flylab-flight/flight.json')).cycle
for(let i=0;i<500;i++) {
  for(let j=0;j<3;j++)assert.equal(cycle[i][j],wing.readFloatLE(128+12*i+4*j))
}
console.log('Verified inputs:', Object.keys(manifest).length, 'cells:',count,'connections:',graph[count],'sum:',positive+negative)
