let flight
function makeFlight({ T, scene, items, shadow, rootPose, landBody, groundPose }) {
  const pi = Math.PI,
    tau = 2 * pi,
    { sin, cos, hypot, min, max } = Math,
    bound = (x, m) => max(-m, min(x, m))
  const obstacles = [
    [9, 0, 1.55, 5.2],
    [-7, 7, 1.55, 4.6],
    [14, -11, 1.55, 6],
    [-11, -8, 1.35, 7],
  ]
  const room = new T.Group()
  scene.add(room)
  function ring(r, w, col, x, y, z) {
    let m = new T.Mesh(
      new T.RingGeometry(r - w, r, 80),
      new T.MeshBasicMaterial({ color: col, side: T.DoubleSide, transparent: true, opacity: 0.84 }),
    )
    room.add(m)
    m.position.set(x, y, z)
    return m
  }
  for (let r of [2.3, 2.5, 2.56]) ring(r, r === 2.5 ? 0.07 : 0.018, 0xff8439, 0, 0, 0.014)
  for (let i = 0; i < 24; i++) {
    let a = (tau * i) / 24
    let m = new T.Mesh(
      new T.PlaneGeometry(i % 6 ? 0.09 : 0.3, 0.042),
      new T.MeshBasicMaterial({ color: 0xffbe82 }),
    )
    room.add(m)
    m.position.set(cos(a) * 2.76, sin(a) * 2.76, 0.018)
    m.rotation.z = a
  }
  const posts = []
  for (let [x, y, r, h] of obstacles) {
    const firstMesh = room.children.length
    const post = new T.Mesh(
      new T.CylinderGeometry(r, r, h, 48),
      new T.MeshStandardMaterial({ color: 0x2a5265, metalness: 0.26, roughness: 0.46 }),
    )
    post.rotation.x = pi / 2
    room.add(post)
    post.position.set(x, y, h / 2)
    for (let z of [0.04, h + 0.01]) ring(r, 0.09, 0xffbf5d, x, y, z)
    for (let z = 0.35; z < h; z += 0.6) {
      let band = new T.Mesh(
        new T.CylinderGeometry(r + 0.006, r + 0.006, 0.026, 48, 1, true),
        new T.MeshBasicMaterial({ color: 0x6296a0 }),
      )
      band.rotation.x = pi / 2
      band.position.set(x, y, z)
      room.add(band)
    }
    posts.push(room.children.slice(firstMesh))
  }
  // Fade obstructions between the camera and the moving fly.
  function clearView(camera, center) {
    const dx = camera.x - center.x, dy = camera.y - center.y
    for (const [i, [x,y,r,h]] of obstacles.entries()) {
      const u = x - center.x, v = y - center.y
      const k = max(0, min(1, (dx*u + dy*v) / (dx*dx + dy*dy || 1)))
      const blocked = k > 0 && hypot(u-k*dx, v-k*dy) < r+.9 &&
        center.z + k*(camera.z - center.z) < h+.8
      for (const mesh of posts[i]) {
        const mat = mesh.material
        mat.transparent = blocked || mesh.geometry.type === 'RingGeometry'
        mat.opacity = blocked ? .12 : mat.transparent ? .84 : 1
        mat.depthWrite = !blocked
      }
    }
  }
  const goal = ring(0.65, 0.09, 0xffd36a, 0, 0, 0.03)
  const pathAttr = new T.BufferAttribute(new Float32Array(600 * 3), 3)
  let geo = new T.BufferGeometry()
  geo.setAttribute('position', pathAttr)
  geo.setDrawRange(0, 0)
  const line = new T.Line(
    geo,
    new T.LineBasicMaterial({ color: 0xffab62, transparent: true, opacity: 0.64 }),
  )
  line.frustumCulled = false
  room.add(line)
  const mats = items
    .filter((i) => i.mesh.userData.name.includes('_wing'))
    .map((it) => {
      const m = it.mesh,
        side = m.userData.name.includes('l_wing') ? 1 : -1
      const pivot = new T.Vector3(-0.674, side * 0.395, 0.081)
      const rest = new T.Quaternion(0.0360041 * side, -0.0650074, 0.757087 * side, 0.649074).normalize()
      return { m, side, pivot, rest, opacity: m.material.opacity, color: m.material.color.clone() }
    })
  const normalOpacity = shadow.material.opacity
  const clamp = Array.from({ length: 1200 }, () => [])
  for (let i of wings.lc) for (let tick of lcRef[i] || []) clamp[tick].push(i)
  let neural
  let circuit
  const raster = $('rasters').getContext('2d'),
    map = $('radar').getContext('2d'),
    profile = $('profile').getContext('2d')
  let held = new Set(),
    s,
    points = [],
    alts = [],
    signals
  function clearNerve() {
    neural ??= makeSolver(N, edges, [wings.lc])
    neural.reset()
    circuit ??= makeFlightCircuits(cells, edges, obstacles, altitudeData)
    circuit.reset()
    signals = {
      tail: 0,
      settle: 0,
      lanes: [],
      tick: 0,
      run: false,
      counts: [0, 0, 0],
      fires: [[], [], []],
      blocked: cut,
      first: null,
      spikes: {},
    }
    $('evidence').textContent = '点击逼近刺激，比较阻断前后的巨纤维放电。'
  }
  function action(k) {
    held.clear()
    s.key = k
    s.goal = null
    highlight()
  }
  function highlight() {
    for (let el of document.querySelectorAll('[data-key]'))
      el.classList.toggle(
        'on',
        el.dataset.key === 'hover' ? !explorer?.enabled() && !held.size && !s.goal : held.has(el.dataset.key),
      )
  }
  function reset() {
    s = {
      ...groundPose(),
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      roll: 0,
      pitch: 0,
      rate: 0,
      phase: 0,
      spread: 0,
      hz: 0,
      t: 0,
      air: false,
      land: false,
      wide: false,
      goal: null,
      avoiding: false,
      from: '',
      hit: false,
    }
    clearNerve()
    points.length = alts.length = 0
    action('q')
    geo.setDrawRange(0, 0)
    $('power').checked = true
    $('chase').classList.remove('on')
    $('wide').textContent = '全景'
    goal.visible = false
    shadow.material.opacity = normalOpacity
    shadow.scale.setScalar(1)
  }
  function resume() {
    if (paused) $('pause').click()
  }
  function launch(source) {
    if (s.air || trial) return
    Object.assign(s, groundPose(), { air: true, t: 0, from: source, land: false, hit: false, phase: 0 })
    action('q')
    stop()
    refreshMode()
  }
  function loom() {
    if (s.air || trial) return
    clearNerve()
    resume()
    signals.run = true
    $('power').checked = true
    $('evidence').textContent = 'LC4 接收固定脉冲，正在计算下游响应…'
  }
  function spiking() {
    const q = signals
    if (s.air || q.settle > 0) {
      circuit.advance(s, $('power').checked, +$('gust').value, cut, ticks, flightSpike, explorer.enabled())
      if (s.air) q.settle = 1400
      else if (--q.settle === 0) circuit.reset()
    }
    if (!q.run) {
      if (q.tick === 1200 && q.tail++ < 1000) neural.advance(1, [0], addSpike, null, cut)
      return
    }
    neural.advance(
      1,
      [200],
      (i, t) => {
        addSpike(i)
        let j = i === wings.gf[0] ? 1 : i === wings.gf[1] ? 2 : 0
        if (j || wings.lc.includes(i)) {
          if (!j) q.lanes.push(wings.lc.indexOf(i))
          q.counts[j]++
          q.fires[j].push(t)
        }
        if (j && q.first === null) {
          q.first = t
          launch('GF')
          $('evidence').textContent = 'GF 首次放电 ' + (t / 10).toFixed(1) + ' ms，启动逃逸飞行。'
        }
        ;(q.spikes[i] ??= []).push(t)
      },
      clamp,
      q.blocked,
    )
    if (++q.tick === 1200) {
      q.run = false
      const same =
        Object.keys(q.spikes).length === Object.keys(lcRef).length &&
        Object.keys(lcRef).every((i) => String(q.spikes[i]) === String(lcRef[i]))
      $('evidence').textContent = q.blocked
        ? '突触阻断 · 输入保留，GF ' + (q.counts[1] + q.counts[2]) + ' 次放电。'
        : (q.first === null ? '无触发' : 'GF 在 ' + (q.first / 10).toFixed(1) + ' ms 触发') +
          (same ? ' · 与 Brian2 放电记录逐次吻合。' : ' · 与参考放电记录存在差异。')
    }
  }
  function tick() {
    spiking()
    advanceFlight(s, 0.0001, held, circuit, obstacles, action, landBody, signals)
  }
  function update() {
    if (!s.air) {
      Object.assign(s, groundPose())
      shadow.material.opacity = normalOpacity
      shadow.scale.setScalar(1)
      for (const { m, color, opacity } of mats) {
        m.material.color.copy(color)
        m.material.opacity = opacity
      }
    }
    if (
      !points.length ||
      hypot(s.x - points.at(-1)[0], s.y - points.at(-1)[1], s.z - points.at(-1)[2]) > 0.14
    ) {
      points.push([s.x, s.y, s.z + 0.35])
      if (points.length > 600) points.shift()
      points.forEach((v, i) => pathAttr.setXYZ(i, ...v))
      pathAttr.needsUpdate = true
      geo.setDrawRange(0, points.length)
    }
    alts.push(s.z)
    if (alts.length > 250) alts.shift()
  }
  const display = flightDisplay({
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
    state: () => s,
    log: () => signals,
    points,
    alts,
  })
  return {
    ...display,
    clearView,
    highlight,
    launch,
    tick,
    update,
    reset,
    clearNerve,
    obstacles,
    get state() {
      return s
    },
    get circuit() {
      return circuit
    },
    get log() {
      return signals
    },
    target(p) {
      if (s.air) {
        display.command('q')
        s.goal = { x: bound(p.x, 30), y: bound(p.y, 30) }
      }
    },
    release() {
      if (held.size) action('q')
    },
  }
}
