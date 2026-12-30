const { cycle } = wings
const pressure = cycle.map((_, i) => (cycle[(i + 1) % 500][0] - cycle[(i + 499) % 500][0]) ** 2)
const mean = pressure.reduce((s, k) => s + k, 0) / 500
function advanceFlight(s, dt, held, circuit, obstacles, action, landBody, signals) {
  const { abs, sin, cos, atan2, hypot, min, max, sqrt } = Math
  const bound = (x, m) => max(-m, min(x, m))
  if (!s.air) return
  s.t += dt
  const axIn = Number(held.has('w')) - Number(held.has('s')),
    ayIn = Number(held.has('a')) - Number(held.has('d')),
    norm = max(1, hypot(axIn, ayIn))
  let cruise = (axIn * (axIn > 0 ? 40 : 25)) / norm,
    slide = (ayIn * 30) / norm,
    turn = (Number(held.has('q')) - Number(held.has('e'))) * 4.4
  if (explorer.enabled() && !cut && !s.land) {
    cruise = explorer.speed
    turn = explorer.turn
  }
  const climb = Number(held.has('up')) - Number(held.has('down'))
  if (climb) {
    s.alt = max(1, min(9, (s.alt ?? +$('altitude').value) + climb * dt * 21))
    $('altitude').value = s.alt.toFixed(2)
  } else s.alt = null
  if (s.goal) {
    let u = s.goal.x - s.x,
      v = s.goal.y - s.y,
      d = hypot(u, v),
      a = atan2(v, u) - s.yaw
    if (d < 0.55) action('q')
    else {
      turn = bound(atan2(sin(a), cos(a)) * 10, 5)
      cruise = min(45, d * 8) * max(0, cos(a))
    }
  }
  const feedback = circuit.controls
  turn += Math.abs(turn) * feedback.turn
  let a = s.yaw,
    F = cos(a),
    G = sin(a),
    vx = F * cruise - G * slide,
    vy = G * cruise + F * slide
  if (s.goal) {
    let dx = s.goal.x - s.x,
      dy = s.goal.y - s.y,
      d = hypot(dx, dy)
    let speed = min(44, 8 * d)
    vx = (dx / d) * speed
    vy = (dy / d) * speed
    if (d < 1.2) turn = 0
  }
  s.avoiding = false
  let speed = hypot(vx, vy),
    f = vx / (speed || 1),
    g = vy / (speed || 1)
  if ($('avoid').checked && speed && !s.land)
    for (let [x, y, r, h] of obstacles) {
      let u = x - s.x,
        v = y - s.y,
        along = u * f + v * g,
        side = v * f - u * g
      if (along > 0 && along < 8 && abs(side) < r + 2.7 && s.z < h + 1) {
        let push = (side > 0 ? -1 : 1) * min(43, 12 * (r + 2.7 - abs(side))) * (1 + feedback.avoidance)
        vx = 0.58 * vx - g * push
        vy = 0.58 * vy + f * push
        s.avoiding = true
      }
    }
  let wind = +$('gust').value,
    alt = s.land ? -0.15 : +$('altitude').value
  let ax = bound(29 * (vx - s.vx) + 7 * vx, 2700),
    ay = bound(29 * (vy - s.vy) + 7 * vy - 3 * wind, 2700)
  let az = bound((bound(16 * (alt - s.z), s.land ? 21 : 55) - s.vz) * 39, 3600)
  let thrust = hypot(ax, ay, 9810 + az + 7 * s.vz + feedback.lift)
  const pitch = atan2(F * ax + G * ay, 9810),
    roll = atan2(G * ax - F * ay, 9810) - (s.goal ? 0 : 0.004) * turn
  s.pitch += (pitch - s.pitch) * dt * 80
  s.roll += (roll - s.roll) * dt * 80
  s.rate += (turn - s.rate) * dt * 28
  s.yaw += s.rate * dt
  const powered = $('power').checked
  s.spread = max(0, min(1, s.spread + dt * (powered ? 72 : -42)))
  s.hz = powered ? 218 * sqrt(thrust / 9810) * s.spread : 0
  s.phase = (s.phase + s.hz * dt) % 1
  let lift = (9810 * (s.hz / 218) ** 2 * pressure[Math.floor(500 * s.phase)]) / mean
  let u = lift * sin(s.pitch) * cos(s.roll),
    v = -lift * sin(s.roll)
  s.vx += dt * (u * F - v * G - 7 * s.vx)
  s.vy += dt * (u * G + v * F + 7 * (wind - s.vy))
  s.vz += dt * (lift * cos(s.pitch) * cos(s.roll) - 9810 - 7 * s.vz)
  if (!s.z && s.vz < 0) s.vz = 0
  s.x += dt * s.vx
  s.y += dt * s.vy
  s.z += dt * s.vz
  for (let [x, y, r, h] of obstacles) {
    let u = s.x - x,
      v = s.y - y,
      d = hypot(u, v)
    if (d < r + 1.5 && s.z < h + 0.7) {
      s.hit = true
      let a = atan2(v, u)
      s.x = x + cos(a) * (r + 1.5)
      s.y = y + sin(a) * (r + 1.5)
      s.vx *= 0.1
      s.vy *= 0.1
    }
  }
  if (max(abs(s.x), abs(s.y)) > 31) {
    action('q')
    s.x = bound(s.x, 31)
    s.y = bound(s.y, 31)
    s.vx = s.vy = 0
  }
  if (s.z < 0) {
    s.z = s.vz = 0
  }
  if (!s.z && (s.land || !powered || s.t > 0.06)) {
    signals.settle = 1400
    s.air = s.land = false
    s.vx = s.vy = s.rate = s.pitch = s.roll = s.hz = s.spread = 0
    action('q')
    s.from = powered ? '已降落' : '失去升力'
    landBody(s)
    stop()
    refreshMode()
  }
}
