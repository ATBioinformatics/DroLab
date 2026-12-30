function setupFlightBrain() {
  const X = buf(),
    Y = buf()
  let modal = $('gfDialog'),
    canvas = $('gfCanvas'),
    c = canvas.getContext('2d'),
    bar = $('gfTime'),
    focus = -1,
    sx = 0,
    sy = 0,
    z = 1,
    drag4,
    wasPaused
  const lc = new Set(wings.lc),
    gf = new Set(wings.gf)
  function data(i) {
    return flight.log.spikes[i] || []
  }
  function draw() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    canvas.width = w * 2
    canvas.height = h * 2
    c.setTransform(2, 0, 0, 2, 0, 0)
    const scale = Math.min(w / 890, h / 360) * z,
      all = flight.log.spikes,
      user = +bar.value,
      end = user * 10,
      start = Math.max(0, end - 100)
    $('gfTick').textContent = (start / 10).toFixed(1) + ' – ' + user.toFixed(1) + ' ms'
    c.fillStyle = '#83c4d550'
    for (let i = 0; i < N; i++) {
      const p = cells[i],
        x = (X[i] = w / 2 + sx + (p[3] - 495) * scale),
        y = (Y[i] = h / 2 + sy + (p[5] - 145) * scale)
      if (x > 0 && y > 0 && x < w && y < h) c.fillRect(x, y, 1.25, 1.25)
    }
    function dot(i, r, color) {
      c.beginPath()
      c.arc(X[i], Y[i], r, 0, 7)
      c.fillStyle = color
      c.fill()
    }
    for (let k in all) {
      let i = +k
      if (!data(i).some((t) => t >= start && t < end)) continue
      let color = gf.has(i) ? '#ff94c9' : lc.has(i) ? '#ffbf5c' : '#4aefcc'
      dot(i, 6, color + '38')
      dot(i, 2.8, color)
    }
    for (let [k, i] of wings.gf.entries()) {
      let x = X[i],
        y = Y[i],
        f = data(i).some((t) => t >= start && t < end)
      c.strokeStyle = f ? '#ff96ce' : '#bbc8d1'
      c.lineWidth = 1.6
      c.beginPath()
      c.arc(x, y, 8, 0, 7)
      c.stroke()
      c.fillStyle = c.strokeStyle
      c.font = 'bold 14px system-ui'
      c.fillText(k ? '右 GF' : '左 GF', x + 12, y - 8)
    }
    if (focus >= 0) {
      c.strokeStyle = 'white'
      c.beginPath()
      c.arc(X[focus], Y[focus], 10, 0, 7)
      c.stroke()
      let a = cells[focus],
        fires = data(focus)
      $('gfSelected').textContent =
        (gf.has(focus) ? 'GF · ' : '') +
        a[1] +
        '　' +
        a[0] +
        '　累计 ' +
        fires.filter((t) => t < end).length +
        ' 次　' +
        (fires.length ? '首次放电 ' + (fires[0] / 10).toFixed(1) + ' ms' : '未放电')
    } else $('gfSelected').textContent = '滚轮放大，拖动平移，点击查看编号和放电时间。'
  }
  $('openGF').onclick = () => {
    wasPaused = paused
    paused = true
    bar.max = flight.log.tick / 10
    bar.value = bar.max
    focus = -1
    z = 1
    sx = sy = 0
    modal.showModal()
    draw()
  }
  modal.onclose = () => {
    paused = wasPaused
    dirty = true
  }
  $('closeGF').onclick = () => modal.close()
  $('gfTrigger').onclick = () => {
    if (flight.log.first !== null) bar.value = (flight.log.first + 1) / 10
    draw()
  }
  $('gfAll').onclick = () => {
    z = 1
    sx = sy = 0
    focus = -1
    bar.value = bar.max
    draw()
  }
  bar.oninput = draw
  for (let [k, i] of wings.gf.entries())
    $('focus' + k).onclick = () => {
      focus = i
      z = 2.9
      let scale = Math.min(canvas.clientWidth / 890, canvas.clientHeight / 360) * z
      sx = (495 - cells[i][3]) * scale
      sy = (145 - cells[i][5]) * scale
      draw()
    }
  canvas.onwheel = (e) => {
    e.preventDefault()
    let f = Math.min(50, Math.max(0.75, z * Math.exp(-e.deltaY * 0.0015))) / z
    sx += (e.offsetX - canvas.clientWidth / 2 - sx) * (1 - f)
    sy += (e.offsetY - canvas.clientHeight / 2 - sy) * (1 - f)
    z *= f
    draw()
  }
  canvas.onpointerdown = (e) => {
    drag4 = [e.offsetX, e.offsetY, sx, sy]
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    if (drag4) {
      sx = drag4[2] + e.offsetX - drag4[0]
      sy = drag4[3] + e.offsetY - drag4[1]
      draw()
    }
  }
  canvas.onpointerup = (e) => {
    if (drag4 && Math.hypot(e.offsetX - drag4[0], e.offsetY - drag4[1]) < 4) {
      let best = 100
      focus = -1
      for (let i = 0; i < N; i++) {
        let d = (X[i] - e.offsetX) ** 2 + (Y[i] - e.offsetY) ** 2
        if (d > 100) continue
        if (gf.has(i)) d *= 0.0001
        else if (flight.log.spikes[i]) d *= 0.01
        if (d < best) {
          best = d
          focus = i
        }
      }
      draw()
    }
    drag4 = null
  }
  window.addEventListener('resize', () => {
    if (modal.open) draw()
  })
}
