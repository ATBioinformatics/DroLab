function flightDisplay({
  T,
  rootPose,
  items,
  mats,
  shadow,
  goal,
  raster,
  map,
  profile,
  obstacles,
  held,
  action,
  highlight,
  resume,
  launch,
  loom,
  state,
  log,
  points,
  alts,
}) {
  const { abs, hypot } = Math,
    pi = Math.PI,
    tau = pi * 2
  function pose() {
    const s = state()
    let { matrix, center } = rootPose(),
      inv = matrix.clone().invert(),
      k = s.spread
    const body = new T.Matrix4()
      .makeRotationFromEuler(new T.Euler(s.roll, s.pitch - 0.19 * k, s.yaw, 'ZYX'))
      .setPosition(s.x, s.y, s.z + center.z)
    let move = body.clone().multiply(inv)
    for (let { mesh, leg } of items) {
      if (leg >= 0 && k) {
        let sign = leg < 3 ? 1 : -1,
          front = leg % 3
        let p = new T.Vector3(
          ...[
            [-0.161, 0.172 * sign, -0.23],
            [-0.557, 0.125 * sign, -0.482],
            [-0.72, 0.13 * sign, -0.46],
          ][front],
        )
        let r = new T.Matrix4().makeRotationFromEuler(
          new T.Euler(-sign * 0.28 * k, (front === 0 ? -0.35 : 0.48) * k, 0, 'ZYX'),
        )
        mesh.matrix
          .premultiply(inv)
          .premultiply(new T.Matrix4().makeTranslation(-p.x, -p.y, -p.z))
          .premultiply(r)
          .premultiply(new T.Matrix4().makeTranslation(p.x, p.y, p.z))
          .premultiply(body)
      } else mesh.matrix.premultiply(move)
      mesh.matrixWorldNeedsUpdate = true
    }
    const phase = s.phase * 500,
      ii = Math.floor(phase)
    let [sweep, dev, twist] = cycle[ii].map((v, i) => v + (cycle[(ii + 1) % 500][i] - v) * (phase - ii))
    for (let { m, side, pivot, rest } of mats) {
      let sweepAngle = sweep * (1 + side * 0.014 * s.rate)
      const q = new T.Quaternion().setFromEuler(
        new T.Euler(side * (dev + 0.16), twist - 0.8, side * sweepAngle, 'ZXY'),
      )
      const rot = rest.clone().slerp(q, k).multiply(rest.clone().invert())
      const M = new T.Matrix4().makeRotationFromQuaternion(rot)
      M.setPosition(pivot.clone().sub(pivot.clone().applyQuaternion(rot)))
      m.matrix.premultiply(body.clone().multiply(M).multiply(body.clone().invert()))
      m.material.opacity = 0.56
      m.material.color.set(0xabe7f4)
    }
    shadow.material.opacity = 1 / (1 + s.z * 0.48)
    shadow.scale.setScalar(1 + s.z * 0.1)
    goal.visible = !!s.goal
    if (s.goal) goal.position.set(s.goal.x, s.goal.y, 0.04)
    return [s.x, s.y, s.z + center.z, s.yaw]
  }
  function hud() {
    const s = state(),
      signals = log()
    const q = signals
    let status = !s.air
      ? s.from || '地面'
      : !$('power').checked
        ? '无动力'
        : s.land
          ? '降落中'
          : s.avoiding
            ? '绕障中'
            : s.hit
              ? '碰到障碍'
              : abs(s.z - +$('altitude').value) > 0.23
                ? '调节高度'
                : s.goal
                  ? '航点飞行'
                  : explorer.enabled() && !cut ? '探索中' : s.key === 'q'
                    ? '悬停'
                    : '飞行中'
    $('flightstate').textContent = status
    $('alt').textContent = s.z.toFixed(2)
    $('vel').textContent = hypot(s.vx, s.vy).toFixed(1)
    $('hz4').textContent = Math.round(s.hz)

    if (s.air)
      $('behavior').textContent =
        (explorer.enabled() ? '自主 · ' : s.from === '自主' ? '手动 · ' : s.from + ' · ') +
        status +
        '　航向 ' +
        Math.round(((((s.yaw * 180) / pi) % 360) + 360) % 360) +
        '°　翼相 ' +
        Math.floor(360 * s.phase) +
        '°'
    $('altout').textContent = (+$('altitude').value).toFixed(1) + ' mm'
    $('gustout').textContent = $('gust').value + ' mm/s'
    $('approach').style.width = $('approach').style.height =
      (q.run ? 10 + 170 * (q.tick / 1200) ** 2 : 0) + 'px'
    ;['lc', 'gfL', 'gfR'].forEach((id, i) => ($(id).textContent = q.counts[i]))
    $('openGF').disabled = !q.tick
    $('gfTrigger').disabled = q.first === null
    $('launch').disabled = s.air || q.run || !!trial
    $('land').disabled = $('hold').disabled = !s.air
    $('single').disabled = !s.air
    $('cut').disabled = q.run || !!trial
    $('loom').disabled = q.run || s.air || !!trial
    raster.fillStyle = '#091c2a'
    raster.fillRect(0, 0, 620, 128)
    raster.font = '19px Consolas'
    ;['LC4', 'GF L', 'GF R'].forEach((label, j) => {
      raster.fillStyle = ['#ffcc70', '#51efc4', '#80cdfc'][j]
      raster.fillText(label, 12, 32 + j * 40)
      q.fires[j].forEach((t, n) =>
        raster.fillRect(
          76 + t * 0.442,
          11 + j * 40 + (j ? 0 : q.lanes[n] * 0.24),
          j ? 3 : 1.5,
          j ? 27 : 1.6,
        ),
      )
    })
    profile.clearRect(0, 0, 560, 100)
    profile.fillStyle = '#0a1e2d'
    profile.fillRect(0, 0, 560, 100)
    profile.fillStyle = '#6b7c8a'
    profile.fillRect(0, 94 - +$('altitude').value * 9, 560, 2)
    profile.beginPath()
    alts.forEach((z, i) => profile.lineTo(i * 2.24, 94 - 9 * z))
    profile.strokeStyle = '#ff894c'
    profile.lineWidth = 4
    profile.stroke()
    map.clearRect(0, 0, 360, 360)
    function disc(x, y, r, color) {
      map.fillStyle = color
      map.beginPath()
      map.arc(180 + 5 * x, 180 - 5 * y, r, 0, tau)
      map.fill()
    }
    disc(0, 0, 175, '#0a1d2bcc')
    map.strokeStyle = '#e8844a'
    map.lineWidth = 2
    map.stroke()
    map.font = '21px Consolas'
    map.fillStyle = '#ffe5c8'
    map.fillText('N', 174, 33)
    for (let [x, y, r] of obstacles) disc(x, y, r * 5, '#eead50')
    for (const source of fly.sources.values()) {
      if (source.kind !== 4) disc(source.x, source.y, source.id === sourceId ? 8 : 5, source.color)
    }
    for (let [x, y] of points) disc(x, y, 1.65, '#64dfce')
    if (s.goal) disc(s.goal.x, s.goal.y, 6, '#fff9ac')
    map.save()
    map.translate(180 + s.x * 5, 180 - s.y * 5)
    map.rotate(-s.yaw)
    map.beginPath()
    map.moveTo(14, 0)
    map.lineTo(-10, -9)
    map.lineTo(-5, 0)
    map.lineTo(-10, 9)
    map.fillStyle = '#fff'
    map.fill()
    map.restore()
  }
  function pilotKey(key, on) {
    const s = state()
    if (!on) {
      held.delete(key)
      s.key = held.size ? 'pilot' : 'q'
      highlight()
      return
    }
    if (!s.air) return
    explorer.enable(false)
    if (key === 'hover') {
      command('q')
      return
    }
    s.land = false
    s.hit = false
    s.goal = null
    s.key = 'pilot'
    held.add(key)
    highlight()
    if (paused) resume()
  }
  function command(k) {
    const s = state()
    if (!s.air) return
    s.land = false
    s.hit = false
    explorer.enable(false)
    action(k)
    resume()
  }
  function bind() {
    $('loom').onclick = () => explorer.enabled() ? explorer.loom() : loom()
    $('launch').onclick = () => {
      $('power').checked = true
      resume()
      explorer.enable(false)
      launch('手动')
    }
    $('land').onclick = () => {
      const s = state()
      explorer.enable(false)
      action('q')
      s.land = true
      resume()
    }
    $('hold').onclick = () => command('q')
    $('wide').onclick = () => {
      const s = state()
      s.follow = false
      $('chase').classList.remove('on')
      s.wide = !s.wide
      $('wide').textContent = s.wide ? '近景' : '全景'
    }
    $('single').onclick = () => {
      const s = state()
      restore()
      if (!paused) $('pause').click()
      let d = 0,
        t = 0
      while (s.air && d < 1 / 12 && t < 0.02) {
        stepWorld()
        t += 0.0001
        d += s.hz * 0.0001
      }
    }
    $('power').onchange = () => {
      if (state().air) resume()
    }
    for (let b of document.querySelectorAll('[data-key]')) {
      b.onpointerdown = (e) => {
        if (e.button !== 0) return
        e.preventDefault()
        b.setPointerCapture(e.pointerId)
        pilotKey(b.dataset.key, true)
      }
      b.onlostpointercapture = b.onpointercancel = () => pilotKey(b.dataset.key, false)
      b.onclick = (e) => {
        if (!e.detail) {
          pilotKey(b.dataset.key, true)
          setTimeout(() => pilotKey(b.dataset.key, false), 240)
        }
      }
    }
  }
  bind()
  return { pose, hud, pilotKey, command }
}
