// One 0.1 ms clock. The pilot, sensory network and escape replay have independent
// solvers, so commanding a step cannot contaminate the sensory reference trials.
let pilotBrain,
  directions,
  pulseEnd = 0,
  pilotChannel = -1,
  sample,
  frameTime = 0
const flightWindow = Array.from({ length: 5 }, () => [])
const flightCounts = new Uint16Array(N)
let spikes, outputs, flightEvents
// Bin each 1 ms column once per source category instead of storing every spike.
const rasterBins = new Uint8Array(240)
function drawRaster() {
  const plot = $('raster').getContext('2d')
  plot.clearRect(0, 0, 960, 108)
  plot.font = '22px Microsoft YaHei UI, sans-serif'
  const labels = ['输入', '响应', '输出']
  const palette = ['#ffc457', '#55ffdc', '#ffa5dc']
  const now = Math.floor((ticks - 1) / 10)
  for (let row = 0; row < 3; row++) {
    plot.fillStyle = palette[row]
    plot.fillText(labels[row], 0, 27 + 36 * row)
    for (let x = 0; x < 240; x++) {
      if (rasterBins[(now + x + 1) % 240] & (1 << row)) plot.fillRect(68 + 3.7 * x, 6 + 36 * row, 3, 24)
    }
  }
}
function addSpike(i) {
  rasterBins[Math.floor(ticks / 10) % 240] |= isOutput.has(i) ? 4 : input[i] ? 1 : 2
  counts[i]++
  recent.add(i)
  spikes.push(i)
}
function flightSpike(i, t, kind) {
  addSpike(i)
  if (kind === 2) {
    flightEvents.push(i)
    flightCounts[i]++
  }
}
function sensorySpike(i, t) {
  explorer.spike(i)
  if (trial && !trial.mask.has(i)) {
    trial.actual++
    if (trial.expected[i]?.[sums[i]] === t) trial.matched++
  }
  sums[i]++
  addSpike(i)
  if (isOutput.has(i)) {
    recentMotor[i]++
    outputs.push(i)
  }
}
function beginSample() {
  const index = ticks / 100
  spikes = bins[index % 10]
  outputs = win[index % 4]
  flightEvents = flightWindow[index % 5]
  for (const i of spikes) if (!--counts[i]) recent.delete(i)
  for (const i of flightEvents) flightCounts[i]--
  spikes.length = flightEvents.length = 0
  sample = fly.sample()
  if (trial) {
    sample.inputs = names.map((_, k) => Number(k === trial.ch))
    sample.rates = sample.inputs.map((x) => 200 * x)
  }
  // Residual sensory spikes stay visible after removing all sources.
  // In manual standby they must not restart unsolicited walking.
  const standby = !trial && !explorer.enabled() && !fly.sources.size
  // Read all four completed bins before reusing the oldest one.
  fly.setCommand(standby ? decodeSilent : explorer.decide(motor()))
  for (const i of outputs) recentMotor[i]--
  outputs.length = 0
}
const decodeSilent = {drive:0,steer:0,feed:0,groom:false,state:'暂无运动指令'}
const pilotRates = [0, 0, 0, 0]
function stepWorld() {
  if (ticks % 10 === 0) rasterBins[(ticks / 10) % 240] = 0
  if (ticks % 100 === 0) beginSample()
  solver.advance(1, explorer.encode(sample), sensorySpike, trial?.clamp, cut)
  if (!trial) {
    pilotRates.fill(0)
    if (!flight.state.air && pilotChannel >= 0 && (!manual || ticks < pulseEnd))
      pilotRates[pilotChannel] = manual ? 200 : 140
    if (!explorer.enabled()) pilotBrain.advance(1, pilotRates, addSpike, null, cut)
    flight.tick()
    fly.advanceTouch()
  }
  fly.step()
  ticks++
  if (ticks % 100 === 0) endSample()
}
function endSample() {
  flight.update()
  active = Array.from(recent).sort((i, j) => counts[j] - counts[i])
  stat = groups.map((group) => group.reduce((sum, i) => sum + counts[i] * 10, 0) / group.length)
  const power = Math.max(...stat)
  if (power > 0 && (!peak || power > peak.power)) {
    peak = { ...snapshot(), power }
    $('peak').disabled = false
  }
  history.push(active.length)
  if (history.length > 100) history.shift()
  record(sample.inputs, sample.distance, sample.contact)
  drawRaster()
  refreshPorts()
  updateCircuits()
  report()
  if (trial && ticks === 1200) finishRef()
  if (!trial && $('once').checked && stopAt && ticks >= stopAt && !paused) {
    stopAt = 0
    $('pause').click()
  }
}
function resetActivity() {
  restore()
  startTrial()
  trial = null
  ticks = stopAt = pulseEnd = 0
  explorer.reset()
  pilotBrain.reset()
  solver.reset()
  flight.clearNerve()
  for (const list of [...bins, ...win, ...flightWindow]) list.length = 0
  for (const array of [recentMotor, counts, flightCounts, sums]) array.fill(0)
  recent.clear()
  rasterBins.fill(0)
  active = []
  stat = []
  history = []
  graph = []
  pick(-1)
  $('find').value = ''
  search = null
  $('ref').value = ''
  $('pause').disabled = false
  $('result').className = ''
  $('result').textContent = '选择固定输入，逐次比对 120 ms 内的下游放电。'
  lockInputs(false)
  markSources()
  drawRaster()
  refreshPorts()
  updateCircuits()
  report()
}
function resetWorld() {
  explorer.enable(false)
  stop()
  fly.reset()
  resetActivity()
  setMotor(0)
  $('center').click()
  if (paused) $('pause').click()
  choice = 0
  sourceId = null
  refreshMode()
  record([0, 0, 0, 0, 0, 0], Infinity, false)
}
function frame(now) {
  const elapsed = Math.min(85, now - frameTime)
  frameTime = now
  if (!document.hidden && !paused && !fly.draggingSource()) {
    const factor = flight.state.air || flight.log.run ? +$('speed4').value : +$('speed').value
    const steps = Math.round(elapsed * factor * 10)
    const deadline = performance.now() + 24
    for (let i = 0; i < steps && !paused; i++) {
      stepWorld()
      if (i % 8 === 7 && performance.now() >= deadline) break
    }
  }
  const state = live
    ? '峰值回看'
    : paused
      ? '已暂停'
      : trial
        ? '原码对照'
        : cut
          ? '突触阻断'
          : '模拟时间'
  $('status').textContent = state + ' · ' + ((live ? peak.ticks : ticks) / 10).toFixed(1) + ' ms'
  showDriver()
  fly.draw()
  drawBrain()
  requestAnimationFrame(frame)
}
async function main() {
  ;[fly, cells, edges] = await Promise.all([
    buildFly(),
    decompress('cells').then((a) => JSON.parse(new TextDecoder().decode(a))),
    decompress('edges').then((a) => new Int32Array(a)),
  ])
  if (edges[N] !== 15091983 || cells.length !== N) throw Error('数据校验失败')
  const ids = (type) => cells.flatMap((r, i) => (r[1] === type ? [i] : []))
  groups = names.map((t) => panel.inputs[t] || ids('R7').filter((_, i) => i % 20 === 0))
  directions = [
    ids('DNp09'),
    ids('MDN'),
    [out.DNa01_left, out.DNa02_left],
    [out.DNa01_right, out.DNa02_right],
  ]
  for (const i of [...groups.flat(), ...wings.lc]) input[i] = 1
  flight.clearNerve()
  pilotBrain = makeSolver(N, edges, directions)
  explorer = makeExplorer()
  solver = makeSolver(N, edges, explorer.pools, explorer)
  $('background').onchange = resetActivity
  $('autonomy').onclick = (event) => {
    explorer.enable(!explorer.enabled())
    // Leave Space available for takeoff after a mouse or touch click.
    if (event.detail) event.currentTarget.blur()
  }
  setupControls()
  setupFlightBrain()
  resetWorld()
  for (const i of [...wings.gf, ...flight.circuit.output.keys()]) isOutput.add(i)
  for (const links of flight.circuit.links.values()) for (const [i] of links) input[i] = 1
  $('loading').hidden = true
  frameTime = performance.now()
  requestAnimationFrame(frame)
}
window.addEventListener('DOMContentLoaded', () =>
  main().catch((e) => {
    $('loading').hidden = false
    $('wait').textContent = e.message
    console.error(e)
  }),
)
