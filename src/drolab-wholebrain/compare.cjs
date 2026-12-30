// Paired counterfactual with identical open-loop input trains. The packed
// file is only read. In the second pass, null other inputs to the 18 outputs.
const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')
const assert = require('node:assert/strict')
const makeSolver = require('./solver.js')
const panel = require('../flylab-neural/panel.json')
const wings = require('../flylab-flight/flight.json')
const read = file => fs.readFileSync(path.join(__dirname, file))
const cells = JSON.parse(zlib.gunzipSync(read('../flylab-integrated/cells.gz')))
const bytes = zlib.gunzipSync(read('../flylab-integrated/edges.gz'))
const N = cells.length
const edges = new Int32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength/4)
const groups = ['DM1','DA2','sugar','bitter','R7','JO'].map(key =>
  panel.inputs[key] || cells.flatMap((c,i)=>c[1]==='R7'?[i]:[]).filter((_,i)=>i%20===0))
const factory = new Function('cells','edges','N','groups','isOutput','wings','flight','$',
  read('explore.js')+';return makeExplorer()')
const circuit = new Function('makeSolver',read('flight-circuits.js')+';return makeFlightCircuits')(makeSolver)(
  cells,edges,[],require('../flylab-flight/altitude.json'))
const flight = {state:{air:false}, circuit}
const explorer = factory(cells,edges,N,groups,new Set(Object.values(panel.outputs)),wings,flight,
  () => ({value:10}))
const pools = explorer.pools
const background = new Set([...pools[6], ...pools.slice(14).flat()])
assert.equal(background.size,127)
const rates = pools.map((_,i)=>i===6 || i>=14 ? 10 : 0)


function simulate(){
  const solver = makeSolver(N,edges,pools)
  const spikes = []
  solver.advance(3000,rates,(i,t)=>{
    if(explorer.outputMask[i]) spikes.push([t,cells[i][1],i])
  })
  return {spikes}
}
const all = simulate()
let count=0
for(let i=0;i<N;i++){
  if(background.has(i)) continue
  for(let j=edges[i];j<edges[i+1];j++){
    const index=N+1+j
    if(!explorer.outputMask[edges[index]&262143]) continue
    edges[index] &= 262143
    count++
  }
}
assert.equal(count,8353)
const reduced = simulate()
const summarize = spikes => {
  const result={}
  for (const [,type] of spikes) result[type]=(result[type]||0)+1
  return result
}
assert.notDeepEqual(all.spikes,reduced.spikes)
console.log('300 ms, same RNG seed and background rates. All inputs vs 313 only',
    summarize(all.spikes),summarize(reduced.spikes))
