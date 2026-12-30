let manual = 0,
  motion = 'q',
  lastLeg = '等待动作',
  graph = [],
  pulse = new Float64Array(6)
const senseNames = ['果香', '排斥气味', '甜味', '苦味', '光照', '触角']
const legs = ['左前', '左中', '左后', '右前', '右中', '右后']
function record(inputs, distance, touch, append = true) {
  if (append && isFinite(distance) && choice !== 4) {
    graph.push(distance)
    if (graph.length > 125) graph.shift()
  }
  inputs.forEach((x, i) => {
    let e = $('sense' + i)
    e.querySelector('i').style.width = x * 100 + '%'
    e.querySelector('b').textContent = Math.round(x * 100) + '%'
  })
  const summary = inputs
    .map((value, i) => (value > 0.005 ? senseNames[i] + ' ' + Math.round(value * 100) + '%' : ''))
    .filter(Boolean)
  $('currentInputs').textContent = summary.join('  ·  ') || '暂无输入'
  $('gap').textContent = choice === 4 ? '—' : isFinite(distance) ? distance.toFixed(2) + ' mm' : '—'
  $('touch').textContent = trial ? '—' : touch ? '接触' : '未接触'
  let c = $('curve').getContext('2d'),
    mx = Math.max(1, Math.ceil(Math.max(0, ...graph)))
  c.clearRect(0, 0, 560, 164)
  c.lineWidth = 1
  c.strokeStyle = '#385267'
  for (let i = 0; i < 4; i++) {
    c.beginPath()
    c.moveTo(0, 8 + i * 48)
    c.lineTo(560, 8 + i * 48)
    c.stroke()
  }
  c.beginPath()
  c.lineWidth = 4
  c.strokeStyle = '#ff9556'
  graph.forEach((v, i) => c.lineTo(4 + (552 * i) / 124, 152 - (144 * v) / mx))
  c.stroke()
  $('scale').textContent = '0 – ' + mx + ' mm'
  $('note').textContent =
    choice === 4
      ? '触角输入持续 160 ms，地面清扫由 aDN1 放电触发。'
      : trial
        ? '原码对照使用固定的输入放电时刻。'
        : graph.length && isFinite(distance)
          ? '距离从 ' +
            graph[0].toFixed(2) +
            ' mm 变到 ' +
            distance.toFixed(2) +
            ' mm。曲线保留最近 125 次采样。'
          : '投放一种刺激，观察气味与接触信号。'
}
function stop() {
  pilotChannel = -1
  motion = 'q'
  pulse.fill(0)
  lastLeg = '等待动作'
  document
    .querySelectorAll('[data-move]')
    .forEach((b) => b.classList.toggle('on', b.dataset.move === 'q'))
}
function runMotor(key) {
  if (flight.state.air || trial) return
  if (paused) $('pause').click()
  explorer.enable(false)
  pilotChannel = manual ? Number($('reverse').checked) : { w: 0, s: 1, a: 2, d: 3, q: -1 }[key]
  pulseEnd = ticks + 250
  if (manual === 0) {
    motion = key
    document
      .querySelectorAll('[data-move]')
      .forEach((b) => b.classList.toggle('on', b.dataset.move === key))
  } else {
    let n = +key
    pulse[n] = $('reverse').checked ? -1 : 1
    lastLeg = manual === 1 ? (n ? 'B 组' : 'A 组') : legs[n]
    document
      .querySelectorAll('#legs button,#pairs button')
      .forEach((b) => b.classList.toggle('on', b.dataset.move === key))
  }
}
function setMotor(m) {
  if (m) explorer.enable(false)
  manual = m
  stop()
  fly.legReset()
  $('motorTitle').textContent = ['行走方向', '两组三脚交替', '选择一条腿'][m]
  $('motorHelp').textContent = [
    'W/S 前后，A/D 转向，Q 停止手动行走。',
    '点一次迈一步。A 组为左前、右中、左后，B 组为另外三条腿。',
    '点一次迈一步，观察其他五条腿如何支撑身体。',
  ][m]
  ;['keys', 'pairs', 'legs'].forEach((id, i) => ($(id).hidden = m !== i))
  $('reverse').parentElement.hidden = m === 0
  document.querySelectorAll('[data-m]').forEach((b) => b.classList.toggle('on', +b.dataset.m === m))
}
// A touch drag on the scene can suppress the next synthetic click in Chromium.
// Handle a stationary touch on the tool itself, preserving normal scroll gestures.
function bindToolTap(button) {
  let start = null
  button.addEventListener(
    'touchstart',
    (event) => {
      start = event.touches.length === 1 ? event.touches[0] : null
    },
    { passive: true },
  )
  button.addEventListener(
    'touchmove',
    (event) => {
      const point = event.touches[0]
      if (
        start &&
        (event.touches.length !== 1 ||
          Math.hypot(point.clientX - start.clientX, point.clientY - start.clientY) > 8)
      )
        start = null
    },
    { passive: true },
  )
  button.addEventListener(
    'touchend',
    (event) => {
      if (!start || !event.cancelable || event.touches.length) return
      start = null
      event.preventDefault()
      button.click()
    },
    { passive: false },
  )
}
function setupControls() {
  for (const button of document.querySelectorAll('#panels button,#environment button'))
    bindToolTap(button)
  $('legs').insertAdjacentHTML(
    'afterend',
    '<label hidden><input type="checkbox" id="reverse"> 反向迈步</label>',
  )
  $('legsMonitor').innerHTML = [0, 3, 1, 4, 2, 5]
    .map((i) => '<span id="foot' + i + '">' + legs[i] + '　' + (i % 2 ? 'B' : 'A') + ' 组</span>')
    .join('')
  $('sensors').innerHTML = senseNames
    .map(
      (k, i) => '<div class="sensor" id="sense' + i + '">' + k + '<span><i></i></span><b>0%</b></div>',
    )
    .join('')
  $('keys').innerHTML = ['前进', '左转', '停止', '右转', '后退']
    .map(
      (x, i) =>
        '<button data-move="' +
        'waqds'[i] +
        '">' +
        x +
        ' <span class="key">' +
        'WAQDS'[i] +
        '</span></button>',
    )
    .join('')
  $('pairs').innerHTML = '<button data-move="0">A 组迈步</button><button data-move="1">B 组迈步</button>'
  $('legs').innerHTML = [0, 3, 1, 4, 2, 5]
    .map((i) => '<button data-move="' + i + '">' + legs[i] + '腿</button>')
    .join('')
  document.querySelectorAll('[data-move]').forEach((b) => (b.onclick = () => runMotor(b.dataset.move)))
  document.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => setMotor(+b.dataset.m)))
  $('peak').onclick = () => {
    if (live) {
      restore()
      return
    }
    if (!peak) return
    if (!paused) $('pause').click()
    live = snapshot()
    swap(peak)
    $('peak').textContent = '返回当前'
  }
  $('pause').onclick = () => {
    restore()
    paused = !paused
    report()
    $('pause').textContent = paused ? '继续' : '暂停'
  }
  $('center').onclick = () => {
    zoom = 1
    dx = dy = rot = 0
    dirty = true
  }
  $('big').onclick = () => {
    const expanded = document.body.classList.toggle('expanded')
    $('big').textContent = expanded ? '返回双窗' : '放大'
    $('center').click()
    $('brainPane').scrollIntoView({ block: 'nearest' })
  }
  $('find').oninput = (e) => {
    let q = e.target.value.trim().toLowerCase()
    search = q
      ? cells.flatMap((r, i) =>
          r[0].includes(q) ||
          r[1].toLowerCase().includes(q) ||
          (motorIndex[i] || '').toLowerCase().includes(q)
            ? [i]
            : [],
        )
      : null
    report()
  }
  $('info').onclick = $('list').onclick = (e) => {
    let el = e.target.closest('[data-id]')
    if (el) {
      e.preventDefault()
      pick(+el.dataset.id, true)
      report()
    }
  }
  cv.onwheel = (e) => {
    e.preventDefault()
    let z = Math.max(0.6, Math.min(100, zoom * Math.exp(-e.deltaY * 0.0017)))
    dx += (e.offsetX - W / 2 - dx) * (1 - z / zoom)
    dy += (e.offsetY - H / 2 - dy) * (1 - z / zoom)
    zoom = z
    dirty = true
  }
  cv.onpointerdown = (e) => {
    drag = [e.offsetX, e.offsetY, dx, dy, rot]
    cv.setPointerCapture(e.pointerId)
  }
  cv.onpointermove = (e) => {
    if (drag) {
      if (e.shiftKey) rot = drag[4] + (e.offsetX - drag[0]) * 0.01
      else {
        dx = drag[2] + e.offsetX - drag[0]
        dy = drag[3] + e.offsetY - drag[1]
      }
      dirty = true
    }
  }
  cv.onpointerup = (e) => {
    if (drag && Math.hypot(e.offsetX - drag[0], e.offsetY - drag[1]) < 5) {
      let best = 144,
        j = -1
      for (let i = 0; i < N; i++) {
        let d = (X[i] - e.offsetX) ** 2 + (Y[i] - e.offsetY) ** 2
        if (counts[i] && d < 144) d *= 0.02
        if (d < best) {
          best = d
          j = i
        }
      }
      pick(j)
      report()
    }
    drag = null
  }
  $('reset').onclick = resetWorld
  $('cut').onchange = () => {
    cut = $('cut').checked
    resetActivity()
    $('result').textContent = cut
      ? '突触已阻断，保留外部输入和手动控制。'
      : '突触已接通，神经计数重新开始。'
  }
  $('once').onchange = () => {
    stopAt = $('once').checked && fly.sources.size ? Math.ceil(ticks / 100) * 100 + 1200 : 0
  }
  $('ref').onchange = (e) => prepareRef(e.target.value)
  $('replay').onclick = () => prepareRef($('ref').value || 'sugar')
  $('ports').innerHTML = ports
    .map(
      ([k, title]) =>
        '<button id="port' +
        k +
        '"><b>' +
        k +
        '</b> ' +
        title +
        '<strong>0</strong><small></small></button>',
    )
    .join('')
  for (const [k, , keys] of ports) {
    $('port' + k).onclick = () =>
      focusGroup(
        keys.map((key) => out[key]),
        sums,
      )
  }
  for (const button of document.querySelectorAll('[data-population]')) {
    button.onclick = () => focusGroup(flight.circuit.targets[button.dataset.population], flightCounts)
  }
  $('focusGF').onclick = () => focusGroup(wings.gf, counts)
  $('focusMove').onclick = () => focusGroup(directions[Math.max(0, pilotChannel)], counts)
  for (const button of document.querySelectorAll('[data-panel]')) {
    button.onclick = () => showTools(button.dataset.panel)
  }
  $('cancelPlace').onclick = () => markSources()
  $('releaseWalk').onclick = () => {
    setMotor(0)
    $('auto').checked = true
  }
  for (const button of document.querySelectorAll('[data-k]')) {
    button.onclick = () => {
      const kind = +button.dataset.k
      if (kind === 4 || (kind === 5 && !flight.state.air)) deliver(kind)
      else markSources(false, pendingKind === kind ? null : kind)
    }
  }
  $('clear').onclick = () => {
    fly.clear()
    sourceId = null
    graph = []
    markSources()
  }
  $('remove').onclick = () => {
    fly.remove(sourceId)
    graph = []
    markSources()
  }
  $('sourcePicker').onchange = () => {
    sourceId = +$('sourcePicker').value
    graph = []
    markSources()
  }
  $('moveSource').onclick = () => {
    movingSource = !movingSource
    markSources(movingSource)
  }
  $('dose').oninput = () => {
    $('pct').textContent = $('dose').value + '%'
    const source = fly.sources.get(sourceId)
    if (source) source.dose = +$('dose').value / 100
    fly.update()
    refreshSenses()
  }
  $('gust').oninput = $('wind').onchange = () => {
    fly.update()
    refreshSenses()
  }
  $('waypoint').onchange = () => markSources()
  bindKeys()
}
function focusGroup(group, values) {
  if (!paused) $('pause').click()
  if (live) restore()
  const options = [...group].sort((a, b) => values[b] - values[a])
  if (dirty) project()
  pick(options[(options.indexOf(selected) + 1) % options.length], true)
  report()
  $('brainPane').scrollIntoView({ block: 'nearest' })
}
function updateCircuits() {
  for (const button of document.querySelectorAll('[data-population]')) {
    const values = [0, 0]
    for (const i of flight.circuit.targets[button.dataset.population]) {
      values[flight.circuit.output.get(i).side] += flightCounts[i]
    }
    button.querySelector('output').textContent = '左 ' + values[0] + '　右 ' + values[1]
    button.classList.toggle('firing', values[0] + values[1] > 0)
  }
}
function showTools(panel) {
  for (const button of document.querySelectorAll('[data-panel]')) {
    const open = button.dataset.panel === panel
    $(button.dataset.panel).hidden = !open
    button.setAttribute('aria-pressed', String(open))
  }
  $('movementDetails').hidden = panel !== 'manualPanel'
  $('neuralDetails').hidden = panel !== 'neuroscience'
  markSources()
}
function showDriver() {
  explorer.reportSpikes()
  const air = flight.state.air
  const driving = manual !== 0 || motion !== 'q' || !$('auto').checked
  $('releaseWalk').hidden = air || !driving || !!trial
  const text = trial
    ? '固定输入对照'
    : explorer.enabled()
      ? cut ? '突触已阻断' : explorer.label
    : air
      ? flight.state.goal
        ? '航点飞行'
        : '飞行控制器'
      : driving
        ? '手动控制'
        : cut
          ? '突触已阻断'
          : '神经信号控制爬行'
  if ($('controlState').textContent !== text) $('controlState').textContent = text
}
function refreshMode() {
  const air = flight.state.air
  $('chase').hidden = !air && !flight.state.follow
  $('radar').hidden = !air
  $('motionLabel').textContent = air ? '飞行控制' : '爬行控制'
  $('walking').hidden = air
  $('airborne').hidden = !air
  $('launch').hidden = air
  $('land').hidden = !air
  $('waypoint').checked = air
  $('navToggle').hidden = !air
  $('loom').hidden = air
  $('waypoint').disabled = !air
  $('speedGround').hidden = air
  $('speedAir').hidden = !air
  $('mode').textContent = air ? '空中飞行' : '地面爬行'
  document.querySelector('[data-k="5"]').lastChild.textContent = air ? '地面糖滴' : '口器给糖'
  labels[5] = air ? '地面糖滴' : '口器给糖'
  $('focusMove').hidden = air
  $('focusGF').hidden = !air
  markSources()
}
function lockInputs(locked) {
  for (const el of document.querySelectorAll(
    '#environment button,#environment input,#environment select,#walking button,#walking input,#cut,#once,#launch,#loom,#autonomy,#background',
  )) {
    el.disabled = locked
  }
  $('auto').disabled = locked || explorer.enabled()
  $('waypoint').disabled = locked || !flight.state.air
}
const labels = ['果香糖水', 'DA2 气味', '苦味液滴', '光源', '触碰触角', '口器给糖']
let sourceId = null,
  movingSource = false,
  pendingKind = null
function refreshSenses() {
  if (trial) return
  const current = fly.sample()
  record(current.inputs, current.distance, current.contact, false)
}
function markSources(moving = false, pending = null) {
  pendingKind = pending
  const list = Array.from(fly.sources.values())
  if (!fly.sources.has(sourceId)) {
    sourceId = list.at(-1)?.id ?? null
    graph = []
  }
  const current = fly.sources.get(sourceId)
  if (current) {
    choice = current.kind
    $('dose').value = Math.round(100 * current.dose)
  }
  $('pct').textContent = $('dose').value + '%'
  movingSource = moving && current && choice !== 4
  $('moveSource').classList.toggle('on', !!movingSource)
  $('moveSource').textContent = movingSource ? '取消移动' : '移动所选'
  $('sourcePicker').replaceChildren(
    ...list.map((source) => new Option('#' + source.id + ' · ' + labels[source.kind], source.id)),
  )
  if (!current) $('sourcePicker').add(new Option('未投放', ''))
  $('sourcePicker').value = sourceId ?? ''
  for (const b of document.querySelectorAll('[data-k]')) {
    const k = +b.dataset.k
    const count = list.filter((source) => source.kind === k).length
    b.classList.toggle('selected', pendingKind === k)
    b.setAttribute('aria-pressed', String(pendingKind === k))
    b.classList.toggle('present', count > 0)
    b.dataset.count = count || ''
    b.setAttribute('aria-label', '添加' + labels[k] + '，已有 ' + count + ' 份')
  }
  $('sourcePicker').disabled = $('remove').disabled = $('clear').disabled = !!trial || !current
  $('moveSource').disabled = !!trial || !current || choice === 4
  $('editSource').hidden = !current
  $('cancelPlace').hidden = pendingKind === null && !movingSource
  const placing = pendingKind !== null
  $('arena').classList.toggle('placing', placing || !!movingSource || $('waypoint').checked)
  $('placement').textContent = movingSource
    ? '点击地面移动 #' + sourceId
    : placing
      ? '点击地面放置' + labels[pendingKind]
      : $('waypoint').checked ? '点空地导航 · X 悬停' : ''
  $('placeTip').textContent = trial
    ? '固定输入对照期间，重置后可自由布置。'
    : placing
      ? '在地面点一下放置「' + labels[pendingKind] + '」，放好后自动结束。'
      : movingSource
        ? '请在地面点一下，移动 #' + sourceId + '。'
        : current
          ? '直接拖动色点或编号可移位，拖动空白处可旋转。'
          : '选一种刺激，点地面放一份。给糖和触碰直接生效。'
  fly.update()
  refreshSenses()
}
function selectSource(id) {
  if (sourceId !== id) graph = []
  sourceId = id
  if ($('environment').hidden) showTools('environment')
  else markSources()
}
function deliver(k, point) {
  if (trial) return
  restore()
  const source = fly.sources.get(sourceId)
  if (point && movingSource && source) {
    source.x = point.x
    source.y = point.y
  } else {
    sourceId = fly.place(k, point, 1)
  }
  choice = k
  graph = []
  startTrial()
  markSources()
  stopAt = Math.ceil(ticks / 100) * 100 + 1200
}
function bindKeys() {
  const keys = {
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'q',
    ArrowRight: 'e',
    KeyW: 'w',
    KeyA: 'a',
    KeyS: 's',
    KeyD: 'd',
    KeyQ: 'q',
    KeyE: 'e',
    KeyR: 'up',
    KeyF: 'down',
    KeyX: 'hover',
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
      markSources()
      return
    }
    if (
      e.metaKey ||
      e.altKey ||
      e.ctrlKey ||
      e.repeat ||
      trial ||
      document.querySelector('dialog[open]')
    )
      return
    if (e.target.matches('input[type="search"],input[type="text"],textarea,[contenteditable]')) return
    if (e.target.matches('input,select') && (e.code.startsWith('Arrow') || e.code === 'Space')) return
    if (e.code === 'Space' && e.target === $('autonomy') && e.target.matches(':focus-visible')) return
    if (e.code === 'Space') {
      e.preventDefault()
      $(flight.state.air ? 'land' : 'launch').click()
      return
    }
    const key = keys[e.code]
    if (!key) return
    if (flight.state.air) {
      e.preventDefault()
      flight.pilotKey(key, true)
    } else if (!manual && ['w', 's', 'a', 'd', 'q'].includes(key)) runMotor(key)
  })
  document.addEventListener('keyup', (e) => {
    if (flight.state.air && keys[e.code]) flight.pilotKey(keys[e.code], false)
  })
  window.addEventListener('blur', flight.release)
  document.addEventListener('visibilitychange', flight.release)
  document.addEventListener('focusin', (e) => {
    if (e.target.closest('dialog')) flight.release()
  })
}
