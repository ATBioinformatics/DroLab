    trail.length = 0
    origin = position()
    from = heading()
  }
  reset()
  if (!renderer) throw Error('需启用 WebGL 2')
  $('arena').append(board)
  const lo = [0.394, 0.977, 0.295, -2.578, -0.249, 0.358, -2.249],
    hi = [0.205, 0.789, 0.585, -2.482, -0.211, -0.087, -1.862]

  const resting = Float64Array.from(data.qpos)
  let feeding = 0,
    brushTime = 0,
    command,
    settling = 0
  function groundPose() {
    const [x, y] = position()
    return { x, y, z: 0, yaw: heading(), air: false }
  }
  function pose() {
    return flight.state.air ? flight.state : groundPose()
  }
  const environment = makeEnvironment(T, scene, pose)
  function cam() {
    theta = -1.18
    elevation = 0.62
    dist = 8.2
  }
  cam()
  function legReset() {
    ctrl.reset()
    for (let i = 0; i < 6; i++) ctrl.phases[i] = ctrl.tripodMap[i] * Math.PI
  }
  function landBody(s) {
    // Restore a stable stance at the actual landing site and rotate around world Z.
    data.qpos.set(resting)
    data.qpos[0] = s.x
    data.qpos[1] = s.y
    const q = new T.Quaternion(resting[4], resting[5], resting[6], resting[3])
    const heading0 = Math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.y * q.y + q.z * q.z))
    q.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), s.yaw - heading0))
    data.qpos.set([q.w, q.x, q.y, q.z], 3)
    data.qvel.fill(0)
    data.qacc_warmstart.fill(0)
    legReset()
    mj.mj_forward(model, data)
    origin = position()
    from = heading()
    feeding = brushTime = settling = 0
    command = null
  }
  function setCommand(next) {
    command = next
    feeding += 0.5 * ((flight.state.air ? 0 : command.feed) - feeding)
    if (!flight.state.air && command.groom && !brushTime) brushTime = 1600
  }
  const moves = { w: [1, 1], s: [-1, -1], a: [0, 1.2], d: [1.2, 0], q: [0, 0] }
  function step() {
    if (!command || flight.state.air) return
    const automatic = !manual && motion === 'q' && $('auto').checked
    const [left, right] = automatic
      ? [command.drive - command.steer, command.drive + command.steer]
      : moves[motion]
    if (left || right || pulse.some(Boolean) || brushTime) settling = 1600
    if (!settling) return
    settling--
    if (manual === 1) ctrl.stepTripod(data.ctrl, pulse)
    else if (manual === 2) ctrl.stepSingle(data.ctrl, pulse)
    else ctrl.stepCPG(data.ctrl, left, right)
    if (brushTime > 0) {
      const t = 16 - brushTime-- / 100,
        blend = Math.min(1, t / 3, (16 - t) / 3),
        phase = 0.5 - 0.5 * Math.cos(t * 0.78)
      for (const leg of [0, 3]) {
        data.ctrl[ctrl.adh[leg]] = 0
        for (let j = 0; j < 7; j++) {
          const at = leg * 7 + j
          data.ctrl[at] += blend * (lo[j] + (hi[j] - lo[j]) * phase - data.ctrl[at])
        }
      }
    }
    pulse.fill(0)
    mj.mj_step(model, data)
    // Use the same obstacle footprints and boundaries for walking and flight.
    let x = data.qpos[0],
      y = data.qpos[1]
    for (const [cx, cy, r] of flight.obstacles) {
      const d = Math.hypot(x - cx, y - cy)
      if (d < r + 1.5) {
        const angle = Math.atan2(y - cy, x - cx)
        x = cx + (r + 1.5) * Math.cos(angle)
        y = cy + (r + 1.5) * Math.sin(angle)
      }
    }
    data.qpos[0] = Math.min(31, Math.max(-31, x))
    data.qpos[1] = Math.min(31, Math.max(-31, y))
  }
  function groundReadout() {
    const { x, y, yaw } = groundPose()
    $('travel').textContent = Math.hypot(x - origin[0], y - origin[1]).toFixed(2) + ' mm'
    $('yaw').textContent =
      Math.round((Math.atan2(Math.sin(yaw - from), Math.cos(yaw - from)) * 180) / Math.PI) + '°'
    const state = manual
      ? (manual === 1 ? '三脚组 · ' : '单腿 · ') + lastLeg
      : motion !== 'q'
        ? { w: '前进', s: '后退', a: '左转', d: '右转' }[motion]
        : $('auto').checked && command?.state !== '暂无运动指令' && command
          ? command.state
          : '静止'
    $('behavior').textContent =
      state +
      (feeding > 0.1 && !state.includes('伸喙') ? ' · 伸喙' : '') +
      (brushTime && !state.includes('清扫') ? ' · 清扫' : '')
  }
  flight = makeFlight({
    T,
    scene,
    items,
    shadow,
    landBody,
    groundPose,
    rootPose() {
      const center = new T.Vector3().fromArray(data.xpos, root * 3),
        r = data.xmat,
        j = root * 9
      const matrix = new T.Matrix4().set(
        r[j],
        r[j + 1],
        r[j + 2],
        center.x,
        r[j + 3],
        r[j + 4],
        r[j + 5],
        center.y,
        r[j + 6],
        r[j + 7],
        r[j + 8],
        center.z,
        0,
        0,
        0,
        1,
      )
      return { matrix, center }
    },
  })
  function draw() {
    let W = board.clientWidth,
      H = board.clientHeight
    if (!W || !H) return
    if (board.width !== W * 1 || board.height !== H) {
      renderer.setSize(W, H, false)
      camera.aspect = W / H
      camera.updateProjectionMatrix()
    }
    syncMeshes(group, data)
    for (let item of items) {
      const mesh = item.mesh,
        name = mesh.userData.name
      if (name.includes('haustellum') || name.includes('rostrum')) {
        if (!item.baseColor) item.baseColor = mesh.material.color.clone()
        mesh.material.color.copy(item.baseColor).lerp(new T.Color(0xffca45), feeding)
        const m = mesh.matrix.elements,
          reach = (flight.state.air ? 0 : feeding) * (name.includes('haustellum') ? 0.32 : 0.12),
          h = heading()
        m[12] += reach * Math.cos(h)
        m[13] += reach * Math.sin(h)
        m[14] -= reach * 0.48
      }
    }
    for (let i = 0; i < 6; i++) {
      let j = ctrl.tripodMap[i],
        swing =
          !flight.state.air &&
          (manual === 0
            ? ctrl.mags[i] > 0.02 && !ctrl._adhesionOn(i, ctrl.phases[i])
            : manual === 1
              ? !!ctrl.tripodDir[j] && !ctrl._adhesionOn(i, ctrl.tripodPhases[j])
              : !!ctrl.stepDir[i] && !ctrl._adhesionOn(i, ctrl.legPhases[i]))
      $('foot' + i).classList.toggle('lit', swing)
      for (let item of items)
        if (item.leg === i) {
          item.mesh.material.color.copy(item.color)
          if (swing) item.mesh.material.color.set(0x39f4cb)
        }
    }

    const s = flight.state
    const [u, v, z, yaw] = s.air ? flight.pose() : [...position(), 0.58, heading()]
    if (!s.air) groundReadout()
    const wide = s.wide,
      d = wide ? 49 : dist,
      h = wide ? 1.35 : elevation,
      az = wide ? -Math.PI / 2 : s.follow ? yaw + Math.PI : theta
    ctr.set(wide ? 0 : u, wide ? 0 : v, wide ? 2 : z)
    camera.position.set(
      ctr.x + d * Math.cos(az) * Math.cos(h),
      ctr.y + d * Math.sin(az) * Math.cos(h),
      ctr.z + d * Math.sin(h),
    )
    camera.zoom = Math.min(1, Math.max(0.5, (W / H) * 0.94))
    camera.updateProjectionMatrix()
    camera.lookAt(ctr)
    camera.updateMatrixWorld()
    shadow.position.set(u - 0.4 * Math.cos(yaw), v - 0.4 * Math.sin(yaw), 0.015)
    shadow.rotation.z = yaw
    flight.clearView(camera.position, ctr)
    flight.hud()
    environment.lightScene()
    renderer.render(scene, camera)
  }

  const ray = new T.Raycaster()
  const groundPlane = new T.Plane(new T.Vector3(0, 0, 1), 0)
  function groundPoint(e) {
    const bounds = board.getBoundingClientRect()
    ray.setFromCamera(
      {
        x: ((e.clientX - bounds.left) * 2) / bounds.width - 1,
        y: 1 - ((e.clientY - bounds.top) * 2) / bounds.height,
      },
      camera,
    )
    return ray.ray.intersectPlane(groundPlane, new T.Vector3())
  }
  // Pick in screen space so the raised number and the drop both work at any zoom.
  function hitSource(e) {
    const bounds = board.getBoundingClientRect()
    let best = Infinity,
      hit = null
    for (const source of environment.sources.values()) {
      if (source.kind === 4) continue
      for (const z of [0.12, 0.71]) {
        const p = new T.Vector3(source.x, source.y, z).project(camera)
        if (p.z < -1 || p.z > 1) continue
        const x = bounds.left + ((1 + p.x) * bounds.width) / 2
        const y = bounds.top + ((1 - p.y) * bounds.height) / 2
        const distance = Math.hypot(e.clientX - x, e.clientY - y)
        const scale = (camera.projectionMatrix.elements[5] * bounds.height) / 2
        const radius =
          (scale * (z > 0.5 ? 0.33 : 0.4 * (0.52 + 0.49 * source.dose))) /
          camera.position.distanceTo(new T.Vector3(source.x, source.y, z))
        if (distance <= Math.max(e.pointerType === 'touch' ? 19 : 12, radius) && distance < best) {
          best = distance
          hit = source
        }
      }
    }
    return hit
  }
  function setDragPosition(e) {
    const point = groundPoint(e)
    if (!point || !drag.anchor) return
    const { source, initial, anchor } = drag
    source.x = Math.min(31, Math.max(-31, initial.x + point.x - anchor.x))
    source.y = Math.min(31, Math.max(-31, initial.y + point.y - anchor.y))
    environment.update()
    refreshSenses()
  }
  board.onpointerdown = (e) => {
    if (e.button !== 0 || drag) return
    const source = trial || movingSource ? null : hitSource(e)
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, theta, elevation, source, moved: false }
    board.setPointerCapture(e.pointerId)
    if (source) {
      drag.anchor = groundPoint(e)
      drag.initial = { x: source.x, y: source.y }
      selectSource(source.id)
      board.style.cursor = 'grabbing'
    }
  }
  board.onpointermove = (e) => {
    if (!drag) {
      board.style.cursor = !trial && hitSource(e) ? 'move' : ''
      return
    }
    if (e.pointerId !== drag.id) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (!drag.moved && Math.hypot(dx, dy) < 5) return
    drag.moved = true
    if (drag.source) {
      setDragPosition(e)
      return
    }
    if (flight.state.follow) {
      flight.state.follow = false
      $('chase').classList.remove('on')
      drag.theta = flight.state.yaw + Math.PI
    }
    theta = drag.theta - dx * 0.01
    elevation = Math.min(1.569, Math.max(0.15, drag.elevation + dy * 0.008))
  }
  board.onpointerup = (e) => {
    if (!drag || drag.id !== e.pointerId) return
    const gesture = drag
    if (gesture.source && gesture.moved) setDragPosition(e)
    drag = null
    board.style.cursor = ''
    if (trial) return
    if (gesture.source) {
      if (gesture.moved) {
        graph = []
        startTrial()
        markSources()
        stopAt = Math.ceil(ticks / 100) * 100 + 1200
      }
      return
    }
    if (gesture.moved || Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) >= 5) return
    const point = groundPoint(e)
    if (!point) return
    if (movingSource || pendingKind !== null) {
      point.x = Math.min(31, Math.max(-31, point.x))
      point.y = Math.min(31, Math.max(-31, point.y))
      deliver(pendingKind ?? choice, point)
    } else if (flight.state.air && $('waypoint').checked && !flight.state.land) {
      flight.target(point)
    }
  }
  board.onpointercancel = board.onlostpointercapture = (e) => {
    if (!drag || e.pointerId !== drag.id) return
    if (drag.source) {
      Object.assign(drag.source, drag.initial)
      environment.update()
      refreshSenses()
    }
    board.style.cursor = ''
    drag = null
  }
  board.onwheel = (e) => {
    e.preventDefault()
    dist = Math.max(2, Math.min(35, dist * Math.exp(e.deltaY * 0.001)))
  }
  $('chase').onclick = () => {
    flight.state.wide = false
    $('wide').textContent = '全景'
    flight.state.follow = !flight.state.follow
    $('chase').classList.toggle('on', flight.state.follow)
    if (flight.state.follow) {
      elevation = 0.72
      dist = 12
    } else cam()
  }
  function freeCamera() {
    flight.state.follow = false
    $('chase').classList.remove('on')
    flight.state.wide = false
    $('wide').textContent = '全景'
  }
  $('home').onclick = () => {
    freeCamera()
    cam()
  }
  $('topview').onclick = () => {
    freeCamera()
    theta = -Math.PI / 2
    elevation = 1.569
    dist = 13
  }

  return {
    ...environment,
    draggingSource: () => !!drag?.source,
    step,
    draw,
    pose,
    position,
    heading,
    legReset,
    setCommand,
    reset() {
      reset()
      cam()
      environment.clear()
      command = null
      feeding = brushTime = settling = 0
      flight.reset()
    },
  }
}
