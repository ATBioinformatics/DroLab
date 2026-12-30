const names = ['DM1', 'DA2', 'sugar', 'bitter', 'R7', 'JO'],
  out = panel.outputs
const ports = [
  ['MN9', '伸喙', ['MN9_left', 'MN9_right']],
  ['aDN1', '清扫', ['aDN1_left', 'aDN1_right']],
  ['oDN1', '前进', ['P9_oDN1_left', 'P9_oDN1_right']],
  ['MDN', '后退', ['MDN_1', 'MDN_2', 'MDN_3', 'MDN_4']],
  ['DNa01', '转向', ['DNa01_left', 'DNa01_right']],
  ['DNa02', '转向', ['DNa02_left', 'DNa02_right']],
]
let stopAt = 0
let outputIds = Object.values(out),
  isOutput = new Set(outputIds),
  solver,
  trial = null,
  cut = false
const sums = new Uint32Array(N),
  recentMotor = new Uint16Array(N),
  win = Array.from({ length: 4 }, () => [])
const motorIndex = Object.fromEntries(Object.entries(out).map(([k, i]) => [i, k]))
function decode(s) {
  // Only model output spike counts in the trailing 40 ms are visible here.
  let walk = s.P9_oDN1_left + s.P9_oDN1_right,
    back = s.MDN_1 + s.MDN_2 + s.MDN_3 + s.MDN_4
  let yaw = s.DNa01_left + s.DNa02_left - s.DNa01_right - s.DNa02_right
  let feed = s.MN9_left + s.MN9_right,
    groom = s.aDN1_left + s.aDN1_right
  let drive = Math.tanh(0.73 * (walk - back)),
    steer = 0.59 * Math.tanh(0.68 * yaw)
  let text = [
    feed ? '伸喙' : '',
    groom ? '清扫' : '',
    drive > 0 ? '前进' : drive < 0 ? '后退' : '',
    steer > 0 ? '左转' : steer < 0 ? '右转' : '',
  ]
    .filter(Boolean)
    .join(' · ')
  return { drive, steer, feed: Math.min(1, 0.5 * feed), groom: groom > 0, state: text || '暂无运动指令' }
}
function motor() {
  const s = {}
  for (let k in out) s[k] = recentMotor[out[k]]
  let cmd = decode(s)

  return cmd
}
function prepareRef(key) {
  $('reset').click()
  if (!key) return
  cut = $('cut').checked = false
  let clamp = Array.from({ length: 1200 }, () => []),
    expected = reference[key],
    ch = names.indexOf(key),
    mask = new Set(groups[ch])
  let total = 0
  for (let [id, spikes] of Object.entries(expected)) {
    if (mask.has(+id)) for (let t of spikes) clamp[t].push(+id)
    else total += spikes.length
  }
  trial = { key, clamp, expected, mask, ch, total, matched: 0, actual: 0 }
  $('ref').value = key
  markSources()
  lockInputs(true)
  $('result').textContent = '固定输入对照 · 正在重算 120 ms，不接收场地反馈'
}
function finishRef() {
  let ok = trial.matched === trial.total && trial.matched === trial.actual
  $('result').className = ok ? 'ok' : 'fail'
  $('result').textContent =
    (ok ? '放电时刻全部吻合' : '发现差异') +
    ' · 匹配 ' +
    trial.matched.toLocaleString() +
    ' / ' +
    trial.total.toLocaleString() +
    ' 次下游放电 · 120 ms 结束'
  if (!paused) $('pause').click()
  $('pause').disabled = true
}
function refreshPorts() {
  for (let [k, title, keys] of ports) {
    let el = $('port' + k),
      ns = keys.map((key) => sums[out[key]])
    el.querySelector('strong').textContent = ns.reduce((a, b) => a + b, 0)
    el.querySelector('small').textContent =
      ns.length === 2 ? '左 ' + ns[0] + '　右 ' + ns[1] : ns.join(' / ')
    el.classList.toggle(
      'firing',
      keys.some((x) => recentMotor[out[x]]),
    )
  }
}
