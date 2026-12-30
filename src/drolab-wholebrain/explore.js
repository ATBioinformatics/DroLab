// All autonomous decisions read the shared solver. The 313 edges are marked
// only for auditing. No subgraph is constructed and no weights are changed.
let explorer
function makeExplorer() {
  const channels = ['walk', 'left', 'right', 'launch', 'thrust', 'bankL', 'bankR', 'leg7', 'leg10', 'gf']
  const targets = new Map()
  const map = { DNp09:0, DNa02:1, DNp11:3, DNg02_a:4, DNb01:5, DNp07:7, DNp10:8 }
  for (let i = 0; i < N; i++) {
    const [, type, side] = cells[i]
    if (!Object.hasOwn(map, type)) continue
    let k = map[type]
    if (k === 1 || k === 5) k += Number(side === 'right')
    targets.set(i, k)
    isOutput.add(i)
  }
  const outputMask = new Uint8Array(N)
  const incoming = new Map()
  for (const i of targets.keys()) {
    outputMask[i] = 1
    incoming.set(i, [])
  }
  // Reproduce the original partner selection exactly, including its tie order.
  let connections = 0
  for (let i = 0; i < N; i++) {
    const eligible = !isOutput.has(i) && !cells[i][1].startsWith('DN')
    for (let j = edges[i]; j < edges[i+1]; j++) {
      const link = edges[N+1+j], to = link & 262143
      if (!outputMask[to]) continue
      connections++
      if (eligible && link > 0) incoming.get(to).push([i, link >> 18])
    }
  }
  const partner = new Uint8Array(N)
  for (const list of incoming.values()) {
    list.sort((a,b) => b[1] - a[1])
    for (const [i] of list.slice(0,8)) partner[i] = 1
  }
  let original = 0
  const background = []
  for (let i = 0; i < N; i++) {
    if (!partner[i]) continue
    background.push(i)
    for (let j = edges[i]; j < edges[i+1]; j++)
      original += outputMask[edges[N+1+j] & 262143]
  }
  if (original !== 313 || connections !== 8666 || background.length !== 127 || targets.size !== 18)
    throw Error('自主通路与连接组版本不匹配')

  // Some LC4 and flight inputs also belong to the background population.
  // Sum rates on those cells while submitting each cell to the solver once.
  const extra = [wings.lc, ...flight.circuit.channels]
  const extraInputs = extra.map(list => list.filter(i => !partner[i]))
  const overlap = extra.map(list => list.filter(i => partner[i]))
  const shared = new Set(overlap.flat())
  const pools = [...groups, background.filter(i => !shared.has(i)), ...extraInputs, ...overlap]
  const allInputs = pools.flat()
  if (new Set(allInputs).size !== allInputs.length ||
      allInputs.some(i => outputMask[i] || wings.gf.includes(i) || flight.circuit.output.has(i)))
    throw Error('全脑输入重叠或包含运动输出')
  const rates = new Array(pools.length).fill(0)
  const total = channels.map(() => 0)
  let cruiseSpikes = 0
  const received = [0, 0]
  const state = {speed:0, turn:0, label:'等待放电', total, received, connections, original, pools, outputMask}
  let active = false, takeoff = 0, landing = 0, loomUntil = 0
  const gf = new Set(wings.gf)

  function reset() {
    total.fill(0)
    cruiseSpikes = 0
    received.fill(0)
    rates.fill(0)
    takeoff = landing = loomUntil = state.speed = state.turn = 0
    state.label = '等待放电'
  }
  function enable(on) {
    if (on === active) return
    active = on
    const s = flight.state
    if (on) {
      setMotor(0)
      $('auto').checked = true
      flight.release()
      s.goal = null
      if (paused) $('pause').click()
    }
    s.land = false
    // The independent manual escape replay may have been running.
    flight.clearNerve()
    reset()
    $('autonomy').setAttribute('aria-pressed', String(on))
    $('autonomy').textContent = '自主行动 · ' + (on ? '开' : '关')
    $('auto').disabled = on || !!trial
    $('exploreReadout').hidden = !on
    $('loom').title = on ? '向全脑的 LC4 输入 120 ms 逼近刺激' : '独立逃逸对照实验'
    flight.highlight()
  }
  function loom() {
    loomUntil = ticks + 1200
    if (paused) $('pause').click()
  }
  function encode(sample) {
    if (!active) return sample.rates
    const base = +$('background').value
    const air = flight.state.air
    for (let k = 0; k < groups.length; k++) rates[k] = sample.rates[k]
    rates[groups.length] = base
    for (let k = 0; k < extra.length; k++) {
      const stimulus = k === 0 ? (ticks < loomUntil ? 200 : 0)
                               : (air ? flight.circuit.rates[k-1] : 0)
      rates[groups.length + 1 + k] = stimulus
      rates[groups.length + 1 + extra.length + k] = base + stimulus
    }
    return rates
  }
  function delivered(i) {
    if (active) received[partner[i] ? 0 : 1]++
  }
  function spike(i) {
    if (!active) return
    if (outputMask[i]) total[targets.get(i)]++
    if (gf.has(i)) total[9]++
    if (flight.circuit.observe(i)) {
      if (flight.circuit.output.get(i).group === 'DNg02') cruiseSpikes++
      flightEvents.push(i)
      flightCounts[i]++
    }
  }
  function count(list) {
    let value = 0
    for (const i of list) value += recentMotor[i]
    return value
  }
  const byChannel = channels.map(() => [])
  for (const [i,k] of targets) byChannel[k].push(i)
  function decide(cmd) {
    if (!active || cut) return cmd
    const s = flight.state
    const [walk,left,right,up,,bankL,bankR,leg7,leg10] = byChannel.map(count)
    const escape = count(wings.gf)
    const {tanh} = Math
    // All readouts use a common rolling window of 40 ms. No command timer,
    // source positions, or elapsed exploration/flight time enter the decision.
    if (!s.air) {
      state.speed = state.turn = 0
      if ((escape || up >= 2) && $('power').checked) {
        takeoff++
        flight.launch('自主')
        state.label = escape ? 'GF 起飞' : 'DNp11 起飞'
        return cmd
      }
      const reverse = count(directions[1])
      const drive = tanh(.73 * (walk - reverse))
      const steer = .59 * tanh(.68 * (left - right + recentMotor[out.DNa01_right] - recentMotor[out.DNa01_left]))
      const action = cmd.feed ? '伸喙' : cmd.groom ? '清扫' : steer ? (steer > 0 ? '左转' : '右转')
                          : drive ? (drive > 0 ? '前进' : '后退') : '等待放电'
      state.label = ticks < loomUntil ? 'LC4 逼近刺激' : '全脑 · ' + action
      return {...cmd, drive, steer, state:action}
    }
    const motion = flight.circuit.targets
    const avoid = count(motion.DNp03)
    const thrust = count(motion.DNg02)
    // Read landing activity only once the takeoff climb is almost complete.
    // The 40 ms window must consist entirely of airborne samples.
    const airborneWindow = s.t >= .04 && s.z >= .9 * Number($('altitude').value)
    if (!s.land && airborneWindow && leg7 && leg10 && leg7 + leg10 > avoid + up + escape) {
      s.land = true
      landing++
    }
    state.speed = s.land ? 0 : 22 * tanh(thrust / 9)
    state.turn = s.land ? 0 : 5 * tanh((bankL - bankR) / 3)
    state.label = s.land ? '准备降落' : s.avoiding ? '绕障' :
      state.turn ? 'DNb01 转向' : state.speed ? 'DNg02 巡飞' : '悬停'
    return cmd
  }
  function reportSpikes() {
    if (!active || $('neuroscience').hidden) return
    const [walk,l,r,up,thrust,bankL,bankR,leg7,leg10,escape] = total
    $('exploreCounts').textContent = [
      '爬行 DNp09 '+walk, '转向 DNa02 '+l+' / '+r, '起飞 DNp11 '+up+' · GF '+escape,
      '巡飞 DNg02 '+cruiseSpikes+'（其中 a 型 '+thrust+'）', '空中转向 DNb01 '+bankL+' / '+bankR,
      '降落 DNp07 '+leg7+' · DNp10 '+leg10
    ].join('　·　')
    $('received').textContent = '18 个输出神经元收到的突触事件　原 313 条连接 ' +
      received[0].toLocaleString() + ' 次　其余 8,353 条连接 ' + received[1].toLocaleString() + ' 次'
  }
  return Object.assign(state, {reportSpikes, enable, encode, spike, delivered, decide, reset, loom,
    enabled:()=>active, stats:()=>({takeoff,landing})})
}
