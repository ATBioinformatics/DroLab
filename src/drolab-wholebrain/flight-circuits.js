// Direct presynaptic projections onto three flight-related DN populations.
// Reuse the packed v783 matrix and DroLab's Brian2-compatible time step.
function makeFlightCircuits(cells, edges, obstacles, altitude) {
  const n = cells.length
  const targets = {DNg02: [], DNa10: [], DNp03: []}
  const byId = new Map()
  const output = new Map()
  for (let i = 0; i < n; i++) {
    const [id, type, side] = cells[i]
    const group = type.split('_')[0]
    if (Object.hasOwn(targets, group)) {
      targets[group].push(i)
      output.set(i, {group, side:side === 'left' ? 0 : 1})
    }
    if (type === 'LPT27' || type === 'LPT49' || type === 'DNa10') byId.set(id, i)
  }
  if (targets.DNg02.length !== 25 || targets.DNa10.length !== 2 || targets.DNp03.length !== 2)
    throw Error('飞行回路的神经元编号与数据版本不符')

  const verified = new Map()
  for (const [from,to,weight] of altitude.inputs)
    verified.set(byId.get(from)*n+byId.get(to),weight)
  // Channel assignment is a model assumption. Partner names and synapses
  // come from the graph. No descending output receives an injected spike.
  const partners = new Set(['PS027','PS041','PS018b','PS249','LAL197','PS181','IB025','PS109'])
  const channels = [[],[],[],[],[],[]] // steering L/R, common drive, vertical flow, looming L/R
  const links = new Map()
  const index = new Int32Array(n+1)
  const packed = []
  let verifiedCount = 0
  for (let i=0; i<n; i++) {
    index[i] = packed.length
    const [,type,side] = cells[i]
    const vertical = type === 'LPT27' || type === 'LPT49'
    const looming = type === 'LPLC1' || type === 'LPLC4'
    if (!vertical && !looming && !partners.has(type)) continue
    const group = vertical ? 'DNa10' : looming ? 'DNp03' : 'DNg02'
    const weights = [0,0], projections = []
    for (let j=edges[i]; j<edges[i+1]; j++) {
      const entry = edges[n+1+j], to = entry & 262143, weight = entry >> 18
      const dn = output.get(to)
      if (dn?.group !== group) continue
      if (vertical) {
        if (verified.get(i*n+to) !== weight) throw Error('DNa10 与公开连接表不一致')
        verifiedCount++
      }
      weights[dn.side] += weight
      projections.push(entry)
    }
    if (!projections.length) continue
    let channel
    if (vertical) channel = 3
    else if (looming) channel = side === 'left' ? 4 : 5
    else {
      if (Math.max(...weights)<30) continue
      channel = weights[0]>2*weights[1] ? 0 : weights[1]>2*weights[0] ? 1 : 2
    }
    channels[channel].push(i)
    for (const entry of projections) {
      packed.push(entry)
      const to = entry & 262143
      if (!links.has(to)) links.set(to, [])
      links.get(to).push([i,entry >> 18])
    }
  }
  index[n] = packed.length
  if (verifiedCount !== 8 || channels.some(group=>!group.length)) throw Error('缺少飞行回路输入')
  for (const list of links.values()) list.sort((a,b)=>b[1]-a[1])
  const graph = new Int32Array(n+1+packed.length)
  graph.set(index)
  graph.set(packed,n+1)
  targets.DNg02 = targets.DNg02.filter(i=>links.has(i))
  const solver = makeSolver(n,graph,channels)
  const rates = new Float64Array(6)
  const traces = {DNg02:[0,0],DNa10:[0,0],DNp03:[0,0]}
  const controls = {lift:0, turn:0, avoidance:0}
  const measured = altitude.conditions
  // Dimensionless asymmetry only. Calcium amplitude does not specify a spike rate.
  const suppression = Math.abs(measured['-1'].dff / measured['1'].dff)
  const pairs = Object.values(traces)
  const persistence = Math.exp(-.0001/.04)
  let lastZ=0, verticalSpeed=0, step=0, previousBlock=false
  function reset() {
    solver.reset()
    step=lastZ=verticalSpeed=0
    rates.fill(0)
    for (const pair of pairs) pair.fill(0)
    controls.lift=controls.turn=controls.avoidance=0
  }
  function encode(s,power,wind) {
    if (!s.air) { rates.fill(0); return }
    // Update at 2 ms intervals and smooth out within-wingbeat velocity oscillations.
    verticalSpeed += .12*((s.z-lastZ)/.002 - verticalSpeed)
    lastZ=s.z
    const forward=Math.cos(s.yaw), lateral=Math.sin(s.yaw)
    const slip=(s.vy-wind)*forward-s.vx*lateral
    const effort=Math.min(1, Math.hypot(s.vx,s.vy-wind)/54 + Math.max(0,verticalSpeed)/60)
    const bias=Math.tanh(.42*s.rate + slip/32 - s.roll*4)
    const drive=power ? s.spread*(1+.44*effort) : 0
    rates[0]=70*drive*(1+.90*bias)
    rates[1]=45*drive*(1-.90*bias)
    rates[2]=38*drive*(1-.46*Math.abs(bias))
    // Ascent creates downward optic flow. Its counter-response reduces lift.
    const flow=Math.tanh(verticalSpeed/(5+s.z*1.6))
    rates[3]=26 + (flow>0 ? 100 : 100*suppression)*flow
    rates[4]=rates[5]=0
    for (const [x,y,r,h] of obstacles) {
      const dx=x-s.x, dy=y-s.y, distance=Math.hypot(dx,dy)
      if (s.z>h+1 || distance<=r || distance>14) continue
      const closing=(dx*s.vx+dy*s.vy)/distance
      if (closing<2) continue
      const expansion=2*r*closing/(distance*Math.sqrt(distance*distance-r*r))
      const azimuth=(dy*forward-dx*lateral)/distance
      const strength=17*Math.tanh(expansion/1.6)
      rates[4]=Math.max(rates[4],strength*Math.min(1,Math.max(0,.65+azimuth)))
      rates[5]=Math.max(rates[5],strength*Math.min(1,Math.max(0,.65-azimuth)))
    }
  }
  function observe(i) {
    const dn = output.get(i)
    if (!dn) return false
    traces[dn.group][dn.side]++
    return true
  }
  function advance(s, power, wind, blocked, time, emit, shared = false) {
    if (blocked!==previousBlock) {
      reset()
      lastZ=s.z
      previousBlock=blocked
    }
    if (step===0) lastZ=s.z
    if (step++%20===0 || !s.air) encode(s,power,wind)
    for (const pair of pairs) {
      pair[0]*=persistence
      pair[1]*=persistence
    }
    if (!shared) solver.advance(1,rates,i=>{
      const dn=output.get(i)
      if (dn) traces[dn.group][dn.side]++
      emit(i,time,dn ? 2 : 0)
    },null,blocked)
    const [left,right]=traces.DNg02
    const brake=Math.min(1,(traces.DNa10[0]+traces.DNa10[1])/6)
    const steering=(left-right)/(left+right+4)
    // Conservative trim around the pilot's controller. Inhibiting synapses
    // removes neural trim, leaving manual and automatic piloting available.
    controls.turn=blocked ? 0 : .055*steering
    controls.lift=blocked ? 0 : 3*Math.min(16,left+right)-55*brake
    controls.avoidance=blocked ? 0 : Math.min(.12,.015*(traces.DNp03[0]+traces.DNp03[1]))
  }
  return {channels, observe, targets, output, links, rates, controls, reset, advance, verifiedCount, connections:packed.length}
}
