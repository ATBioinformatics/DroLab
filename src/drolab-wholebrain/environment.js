// Coordinates in mm. Keep sources independent from their shared neural channels.
function makeEnvironment(T, scene, pose) {
  const sources = new Map()
  const markers = new Map()
  const colors = ['#ffc457', '#ff7899', '#bba1ff', '#65d5ff', '#82d9ab', '#ff952f']
  let nextId = 1
  const beadGeometry = new T.SphereGeometry(0.4, 32, 18)
  const haloGeometry = new T.CircleGeometry(1, 64)
  const ringGeometry = new T.RingGeometry(0.54, 0.57, 60)
  // A fixed pool avoids recompiling every body shader when adding/removing lights.
  const lights = Array.from({ length: 4 }, () => {
    const lamp = new T.PointLight(0x92e2ff, 0, 9)
    scene.add(lamp)
    return lamp
  })
  function numberSprite(source) {
    const canvas = document.createElement('canvas')
    canvas.width = 112
    canvas.height = 72
    const c = canvas.getContext('2d')
    c.fillStyle = '#0c1c2ae6'
    c.beginPath()
    c.roundRect(5, 4, 102, 64, 30)
    c.fill()
    c.strokeStyle = source.color
    c.lineWidth = 4
    c.stroke()
    c.font = 'bold 40px Arial'
    c.fillStyle = '#fff'
    c.textAlign = 'center'
    c.fillText(source.id, 56, 50, 86)
    const texture = new T.CanvasTexture(canvas)
    texture.colorSpace = T.SRGBColorSpace
    const label = new T.Sprite(new T.SpriteMaterial({ map: texture, depthWrite: false }))
    label.scale.set(0.66, 0.43, 1)
    label.position.z = 0.69
    return label
  }
  function marker(source) {
    const { color, kind } = source
    const group = new T.Group()
    const bead = new T.Mesh(
      beadGeometry,
      new T.MeshStandardMaterial({
        color,
        roughness: 0.23,
        emissive: kind === 3 ? color : 0,
      }),
    )
    bead.position.z = 0.09
    const halo = new T.Mesh(
      haloGeometry,
      new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.14, depthWrite: false }),
    )
    const ring = new T.Mesh(
      ringGeometry,
      new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false }),
    )
    ring.position.z = 0.004
    const label = numberSprite(source)
    group.add(bead, halo, ring, label)
    scene.add(group)
    markers.set(source.id, { group, bead, halo, ring, label })
  }
  function remove(id) {
    const model = markers.get(id)
    if (model) {
      scene.remove(model.group)
      model.label.material.map.dispose()
      for (const child of model.group.children) child.material.dispose()
      markers.delete(id)
    }
    sources.delete(id)
  }
  function place(kind, point, dose) {
    const { x, y, yaw } = pose()
    const count = Array.from(sources.values()).filter((s) => s.kind === kind).length
    const angle = yaw + [0.38, -0.55, 0, 1.25, 0, 0][kind] + count * 2.4
    const radius = kind === 5 || kind === 2 ? 1.15 : 3.35 + 0.35 * (count % 3)
    const id = nextId++
    const source = {
      id,
      kind,
      dose,
      color: colors[kind],
      x: point?.x ?? x + radius * Math.cos(angle),
      y: point?.y ?? y + radius * Math.sin(angle),
      remaining: kind === 4 ? 1600 : Infinity,
    }
    sources.set(id, source)
    if (kind !== 4) marker(source)
    return id
  }
  function update() {
    for (const source of sources.values()) {
      const { id, kind, dose } = source
      if (kind === 4) continue
      const { group, bead, halo, ring } = markers.get(id)
      group.position.set(source.x, source.y, 0.024 + (id % 20) * 0.0006)
      const size = kind === 2 || kind === 5 ? 0.51 : 0.54 + 1.32 * dose
      halo.scale.set(size, size, 1)
      if (kind < 2) halo.position.set(+$('wind').value * 0.86, +$('gust').value / 60, 0)
      bead.scale.set(1, 1, 0.58).multiplyScalar(0.52 + dose * 0.49)
      bead.material.emissiveIntensity = 0.7 * dose
      ring.material.opacity = id === sourceId ? 1 : 0.34
      ring.scale.setScalar(id === sourceId ? 1.18 : 1)
    }
  }
  function lightScene() {
    const { x, y, z } = pose()
    const lamps = []
    for (const source of sources.values()) {
      if (source.kind !== 3) continue
      const distance = Math.hypot(source.x - x, source.y - y, z - 1.4)
      lamps.push({ source, power: source.dose / (1 + distance * distance) })
    }
    lamps.sort((a, b) => b.power - a.power)
    lights.forEach((lamp, i) => {
      const source = lamps[i]?.source
      lamp.intensity = source ? source.dose * 5 : 0
      if (source) lamp.position.set(source.x, source.y, 1.4)
    })
  }
  function advanceTouch() {
    for (const source of sources.values()) {
      if (source.kind === 4 && --source.remaining === 0) {
        remove(source.id)
        markSources(movingSource, pendingKind)
      }
    }
  }
  function sample() {
    const { x, y, z, yaw, air } = pose()
    const u = x + 1.15 * Math.cos(yaw),
      v = y + 1.15 * Math.sin(yaw)
    const inputs = [0, 0, 0, 0, 0, 0],
      left = inputs.slice(),
      right = inputs.slice()
    const wx = +$('wind').value,
      wy = +$('gust').value / 60
    const wind = Math.hypot(wx, wy)
    let distance = Infinity,
      contact = false
    // Bounded union, 1 - product(1 - contribution), preserves the original
    // single-source gain and the 200 Hz per-receptor limit on each side.
    function add(channel, strength, bias = 0) {
      inputs[channel] += (1 - inputs[channel]) * strength
      left[channel] += (1 - left[channel]) * Math.min(1, strength * (1 + bias))
      right[channel] += (1 - right[channel]) * Math.min(1, strength * (1 - bias))
    }
    for (const source of sources.values()) {
      const { kind, dose } = source
      if (kind === 4) {
        add(5, dose)
        continue
      }
      const dx = u - source.x,
        dy = v - source.y,
        d = Math.hypot(dx, dy, z)
      if (source.id === sourceId) distance = d
      const bias = 0.48 * Math.sin(Math.atan2(source.y - y, source.x - x) - yaw)
      if (kind < 2) {
        const attenuation = Math.max(0, d * wind - dx * wx - dy * wy)
        add(kind, dose * Math.exp(-d / 5 - 0.28 * attenuation), bias)
      }
      if (kind === 3) add(4, dose / (1 + 0.08 * d * d), bias)
      if (!air && d < 0.77 && [0, 2, 5].includes(kind)) {
        add(kind === 2 ? 3 : 2, dose)
        contact = true
      }
    }
    const rates = inputs.map((value, k) => {
      if (left[k] === right[k] && left[k] === value) return 200 * value
      return (i) => {
        const side = cells[i][2]
        return 200 * (side === 'left' ? left[k] : side === 'right' ? right[k] : value)
      }
    })
    return { inputs, rates, distance, contact, left, right }
  }
  function clear() {
    for (const id of sources.keys()) remove(id)
    nextId = 1
  }
  return { sources, place, sample, update, remove, clear, lightScene, advanceTouch }
}
