const $ = (id) => document.getElementById(id),
  N = 138639,
  cv = $('brain'),
  ctx = cv.getContext('2d'),
  base = document.createElement('canvas'),
  bg = base.getContext('2d')
let choice = 0,
  fly,
  cells,
  edges,
  paused = false,
  selected = -1,
  groups = [],
  ticks = 0,
  history = [],
  active = [],
  search = null,
  stat = [],
  zoom = 1,
  dx = 0,
  dy = 0,
  rot = 0,
  W = 0,
  H = 0,
  dirty = true,
  drag = null
const buf = () => new Float32Array(N),
  X = buf(),
  Y = buf(),
  input = buf(),
  counts = buf(),
  bins = Array.from({ length: 10 }, () => []),
  recent = new Set()
let peak = null,
  live = null
function snapshot() {
  return { counts: counts.slice(), active, stat, ticks }
}
function swap(s) {
  counts.set(s.counts)
  active = s.active
  stat = s.stat
  report()
}
function restore() {
  if (live) {
    let s = live
    live = null
    swap(s)
    $('peak').textContent = '回看最强反应'
  }
}
function startTrial() {
  restore()
  peak = null
  $('peak').disabled = true
}
function project() {
  W = cv.clientWidth
  H = cv.clientHeight
  if (!W || !H) return
  base.width = cv.width = W * 2
  base.height = cv.height = H * 2
  ctx.setTransform(2, 0, 0, 2, 0, 0)
  bg.setTransform(2, 0, 0, 2, 0, 0)
  let scale = Math.min(W / 895, H / 410) * zoom,
    C = Math.cos(rot),
    S = Math.sin(rot)
  bg.fillStyle = '#85bccf45'
  for (let i = 0; i < N; i++) {
    let r = cells[i],
      x = (X[i] = W / 2 + dx + scale * ((r[3] - 495) * C + (r[4] - 245) * S)),
      y = (Y[i] = H / 2 + dy + scale * (r[5] - 145))
    if (x >= 0 && x < W && y >= 0 && y < H)
      bg.fillRect(x, y, Math.min(2, 0.8 + zoom * 0.16), Math.min(2, 0.8 + zoom * 0.16))
  }
  dirty = false
}
let linked = []
function pick(i, focus = false) {
  selected = i
  linked = []
  if (i < 0) {
    $('info').textContent = '点一下亮点，看看它连到哪里。'
    return
  }
  if (focus) {
    let z = Math.max(zoom, 3)
    dx = ((dx + W / 2 - X[i]) * z) / zoom
    dy = ((dy + H / 2 - Y[i]) * z) / zoom
    zoom = z
    dirty = true
  }
  for (let e = edges[i]; e < edges[i + 1]; e++) {
    let q = edges[N + 1 + e]
    linked.push([q & 262143, q >> 18])
  }
  linked.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
  let r = cells[i]
  $('info').innerHTML =
    '<b>' +
    (motorIndex[i] || r[1]) +
    '</b> · <span id="hz"></span><br><a target="_blank" href="https://codex.flywire.ai/app/cell_detail?root_id=' +
    r[0] +
    '">' +
    r[0] +
    ' ↗</a><br>信号可直接传给 ' +
    linked.length +
    ' 个神经元<br>最多显示 12 条下游连接<br>' +
    linked
      .slice(0, 2)
      .map(
        ([j, w]) =>
          '<a href="#" data-id="' + j + '">→ ' + cells[j][1] + ' (' + (w > 0 ? '+' : '') + w + ')</a>',
      )
      .join('　')
}
function drawBrain() {
  if (dirty || cv.clientWidth !== W || cv.clientHeight !== H) project()
  ctx.clearRect(0, 0, W, H)
  ctx.drawImage(base, 0, 0, W, H)
  function point(i, r, color) {
    ctx.beginPath()
    ctx.arc(X[i], Y[i], r, 0, 7)
    ctx.fillStyle = color
    ctx.fill()
  }
  if (selected >= 0)
    for (const [source, weight] of flight.circuit.links.get(selected) || []) {
      ctx.strokeStyle = counts[source] ? '#ffc876aa' : '#a4c9e951'
      ctx.beginPath()
      ctx.moveTo(X[source], Y[source])
      ctx.lineTo(X[selected], Y[selected])
      ctx.stroke()
      point(source, 2, '#e5c297')
    }
  if (selected >= 0)
    for (let [j, w] of linked.slice(0, 12)) {
      ctx.strokeStyle = w > 0 ? '#82ffdae0' : '#ff839ae0'
      ctx.beginPath()
      ctx.moveTo(X[selected], Y[selected])
      ctx.lineTo(X[j], Y[j])
      ctx.stroke()
      point(j, 2.4, 'white')
    }
  for (let i of active) {
    let col = isOutput.has(i) ? '#ff86d1' : input[i] ? '#ffc457' : '#55ffdc',
      r = 1.7 + Math.min(2, counts[i] * 0.09)
    if (active.length < 1200 || input[i] || isOutput.has(i)) {
      point(i, r * 2.4, col + '28')
      point(i, r, col)
    } else {
      ctx.fillStyle = '#55ffdc80'
      ctx.fillRect(X[i], Y[i], 1.5, 1.5)
    }
  }
  if (selected >= 0) {
    point(selected, 5, '#ffa5dc')
    ctx.strokeStyle = '#ffa5dc'
    ctx.beginPath()
    ctx.arc(X[selected], Y[selected], 10, 0, 7)
    ctx.stroke()
    $('hz').textContent = counts[selected] * 10 + ' Hz'
  }
  $('label').textContent =
    (live ? '最强反应 · ' : '') +
    zoom.toFixed(1) +
    '×　' +
    (selected < 0 ? 'FlyWire · FAFB 783' : cells[selected][1] + '  ' + cells[selected][0])
}
function report() {
  $('stat').textContent = active.length.toLocaleString()
  $('read').textContent =
    ['果香', 'DA2', '甜', '苦', '光', '触角']
      .map((k, i) => k + ' ' + Math.round(stat[i] || 0))
      .join(' · ') + ' Hz'
  let q = search || active,
    ls = q.slice(0, 120)
  if (!search && q.length)
    ls = [
      ...q.filter((i) => !input[i]).slice(0, 3),
      ...q.filter((i) => input[i]).slice(0, 3),
      ...q.filter((i) => !input[i]).slice(3),
      ...q.filter((i) => input[i]).slice(3),
    ].slice(0, 80)
  if (!search) ls = [...new Set([...outputIds.filter((i) => counts[i]), ...ls])]
  if (!$('list').matches(':hover') || paused)
    $('list').innerHTML = ls
      .map(
        (i) =>
          '<button data-id="' +
          i +
          '" class="' +
          (i === selected ? 'sel' : '') +
          '"><span style="color:' +
          (isOutput.has(i) ? '#ffa5dc' : input[i] ? '#ffc457' : '#55ffdc') +
          '">●</span>' +
          (motorIndex[i] || cells[i][1]) +
          '<small class="push">' +
          (motorIndex[i]?.endsWith('_left')
            ? '左'
            : motorIndex[i]?.endsWith('_right')
              ? '右'
              : { left: '左', right: '右' }[cells[i][2]] || '–') +
          '</small> ' +
          counts[i] * 10 +
          '</button>',
      )
      .join('')
  $('total').textContent = '显示 ' + ls.length + ' / ' + q.length + ' · 可输入编号查找'
  let c = $('signal'),
    t = c.getContext('2d')
  c.width = 480
  c.height = 96
  t.beginPath()
  t.strokeStyle = '#ff9456'
  t.lineWidth = 3
  history.forEach((v, i) => t.lineTo(i * 4.8, 90 - (v * 80) / Math.max(25, ...history)))
  t.stroke()
}
async function decompress(id) {
  let el = $(id),
    str = el.textContent,
    arr = new Uint8Array(str.length * 0.75),
    k = 0
  for (let i = 0; i < str.length; i += 1048576) {
    let s = atob(str.slice(i, i + 1048576))
    for (let j = 0; j < s.length; j++) arr[k++] = s.charCodeAt(j)
  }
  el.remove()
  return new Response(
    new Blob([arr.subarray(0, k)]).stream().pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer()
}
