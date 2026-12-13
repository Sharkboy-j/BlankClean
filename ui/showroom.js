// A procedural illustration, not a component diagram. Render only on demand.
const showroom = (() => {
  const T = THREE
  const views = new WeakMap()
  function standard(group, model, tower, l50, proUltra) {
    const p = models[model],
      brand = model.split('.')[0],
      graphite = !l50 && ['dreame', 'roborock', 'roidmi'].includes(brand),
      body = graphite ? 0x32353c : 0xe0e4ea,
      top = graphite ? 0x424650 : 0xf3f5f7,
      accent = brand === 'roborock' ? 0xc12d22 : brand === 'dreame' ? 0xb99864 : 0xaeb8c7
    const make = (shape, color, x, y, z, shine = false) => {
      const mesh = new T.Mesh(
        shape,
        new T.MeshStandardMaterial({ color, roughness: shine ? 0.26 : 0.48, metalness: shine ? 0.48 : 0.12 }),
      )
      mesh.position.set(x, y, z)
      group.add(mesh)
      return mesh
    }
    const cyl = (r, h, c, y, x = 0, z = 0, shine = false) =>
      make(new T.CylinderGeometry(r, r, h, 128), c, x, y, z, shine)
    const box = (w, h, d, r, c, x, y, z) => make(new T.RoundedBoxGeometry(w, h, d, 4, r), c, x, y, z)
    const rim = (r, y, w, c) => {
      const a = make(new T.RingGeometry(r - w, r, 128), c, 0, y, 0, true)
      a.rotation.x = -Math.PI / 2
    }
    if (l50) {
      // Recessed wash bay, raised access ramp and champagne-coloured front fascia.
      box(4.66, 4.18, 3.28, 0.39, top, 0, 3.79, -2.63)
      box(4.66, 0.13, 5.94, 0.064, body, 0, 0.05, -1.32)
      box(4.33, 0.042, 3.64, 0.02, 0x92979e, 0, 0.131, -1.29)
      box(4.51, 1.65, 1.81, 0.18, body, 0, 0.95, -3.27)
      box(4.29, 1.64, 0.16, 0.08, 0x393e43, 0, 0.93, -2.31)
      for (const x of [-2.197, 2.197]) box(0.26, 2.09, 2.88, 0.13, body, x, 1.1, -2.72)
      box(4.64, 1.67, 3.37, 0.28, 0xd1b995, 0, 2.4, -2.6)
      box(4.61, 0.055, 3.19, 0.027, 0xc3b9ab, 0, 5.8, -2.63)
      box(4.65, 0.18, 3.26, 0.09, top, 0, 5.9, -2.63)
      box(0.53, 0.038, 0.018, 0.009, 0x96ddfc, 0, 3.43, -0.981)
      const mark = (text, y, w, color, z) => {
        const c = document.createElement('canvas')
        c.width = 512
        c.height = 88
        const ctx = c.getContext('2d')
        ctx.font = '600 64px system-ui'
        ctx.fillStyle = color
        ctx.textAlign = 'center'
        ctx.fillText(text, 256, 66, 508)
        const texture = new T.CanvasTexture(c)
        texture.colorSpace = T.SRGBColorSpace
        const label = new T.Mesh(
          new T.PlaneGeometry(w, (w * 88) / 512),
          new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
        )
        label.position.set(0, y, z)
        group.add(label)
      }
      mark('dreame', 4.69, 1.88, '#9b7955', -0.978)
      mark('D E S I G N E D   B Y   D R E A M E', 2.33, 1.39, '#786348', -0.905)
      if (proUltra) {
        // The illustration uses a 4-unit robot diameter (350 mm).
        const sx = ((457 / 350) * 4) / 4.66,
          sy = ((590 / 350) * 4) / 5.99
        for (const part of group.children) {
          part.position.x *= sx
          part.position.y *= sy
          part.scale.x *= sx
          part.scale.y *= sy
        }
        for (const x of [-1.77, 1.77]) {
          box(0.23, 0.045, 2.52, 0.02, 0xc0c6ce, x, 0.173, 0.27)
          for (let i = 0; i < 10; i++) box(0.2, 0.021, 0.038, 0.01, 0x939ba4, x, 0.205, i * 0.18 - 0.18)
        }
        box(4.85, 0.026, 0.014, 0.006, 0xb7af9d, 0, 3.98, -0.97)
        box(4.9, 0.028, 0.014, 0.006, 0xd4d8dc, 0, 5.99, -0.97)
      }
    } else if (tower) {
      box(3.96, 3.54, 1.96, 0.28, body, 0, 1.82, -2.16)
      box(3.96, 0.15, 4.2, 0.075, body, 0, 0.03, -1.15)
      box(3.7, 1.12, 0.32, 0.14, 0x191f28, 0, 0.72, -1.27)
      box(3.86, 0.035, 1.84, 0.018, accent, 0, 3.57, -2.16)
      box(3.83, 0.12, 1.81, 0.06, top, 0, 3.62, -2.16)
      box(0.59, 0.024, 0.03, 0.01, 0x58acf4, 0, 2.81, -1.17)
      box(3.91, 0.042, 1.94, 0.021, accent, 0, 1.68, -2.16)
      for (const mesh of group.children) mesh.position.z -= 0.96
    }
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3 - 0.17
      const brush = box(
        1.13,
        0.034,
        0.108,
        0.017,
        0x374150,
        -1.18 + Math.cos(a) * 0.52,
        0.157,
        1.07 + Math.sin(a) * 0.52,
      )
      brush.rotation.y = -a
    }
    if (p.read.mop) for (const x of [-0.79, 0.79]) cyl(0.76, 0.11, 0x888f97, 0.17, x, -0.92)
    cyl(1.88, 0.18, 0x1e222b, 0.253)
    cyl(1.99, 0.26, body, 0.41)
    cyl(2, 0.035, 0x656e77, 0.549)
    cyl(2, 0.33, body, 0.728)
    cyl(1.97, 0.043, accent, 0.902, 0, 0, true)
    cyl(1.953, 0.04, top, 0.938)
    rim(1.86, 0.96, 0.012, 0x888f97)
    box(3.36, 0.006, 0.012, 0.002, 0x858d97, 0, 0.96, -0.748)
    if (l50) {
      box(1.43, 0.34, 0.19, 0.085, 0x15181e, 0, 0.66, 1.936)
      for (const x of [-0.48, 0, 0.48]) {
        const lens = make(
          new T.CylinderGeometry(x ? 0.087 : 0.11, x ? 0.087 : 0.11, 0.028, 32),
          0x474e59,
          x,
          0.665,
          2.034,
          true,
        )
        lens.rotation.x = Math.PI / 2
        make(new T.SphereGeometry(0.064, 16, 12), 0x132030, x, 0.666, 2.043, true)
      }
    } else box(0.96, 0.232, 0.088, 0.044, 0x121720, 0, 0.735, 1.987)
    if (!l50) box(0.25, 0.077, 0.022, 0.011, 0x30374c, 0, 0.73, 2.036)
    box(0.45, 0.113, 0.054, 0.027, 0x20252d, -1.964, 0.7, 0).rotation.y = Math.PI / 2
    const offset = model.includes('ov71') ? -0.31 : -0.49
    cyl(0.535, 0.068, accent, 1, 0, offset, true)
    cyl(0.479, 0.153, 0x161b22, 1.097, 0, offset)
    cyl(0.518, 0.035, accent, 1.176, 0, offset, true)
    cyl(0.525, 0.08, top, 1.232, 0, offset)
    cyl(0.489, 0.012, body, 1.278, 0, offset)
    box(0.696, 0.038, 0.286, 0.018, accent, 0, 0.974, 1.16)
    for (const x of [-0.16, 0.16]) {
      cyl(0.119, 0.022, top, 1, x, 1.16)
      cyl(0.033, 0.007, x > 0 ? 0x448edf : 0x8992a1, 1.014, x, 1.16)
    }
  }
  function show(el, model) {
    if (views.get(el)?.model === model) return
    clear(el)
    let renderer
    try {
      renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
    } catch {
      const icon = document.createElement('img')
      icon.src = 'robot.svg'
      icon.alt = tr('Робот-пылесос')
      el.append(icon)
      return
    }
    const scene = new T.Scene(),
      group = new T.Group(),
      camera = new T.OrthographicCamera(-3, 3, 2, -2, 0.1, 80)
    scene.add(group)
    const p = models[model],
      tower = !!p.actions.dust,
      l50 = p.kind === 'dreamehome' && tower,
      proUltra = p.name.startsWith('Dreame L50s Pro Ultra')
    const view = p.illustration
    if (view) view.display(group, scene)
    else standard(group, model, tower, l50, proUltra)
    scene.add(new T.HemisphereLight(0xffffff, 0x71819b, 1.37))
    for (const [x, y, z, power, color] of [
      [-5, 8, 3, 1.49, 0xfffcf6],
      [3, 4, -4, 1.1, 0xecf5ff],
      [4, 1, 4, 0.58, 0xd4e7ff],
    ]) {
      const light = new T.DirectionalLight(color, power)
      light.position.set(x, y, z)
      scene.add(light)
    }
    const canvas = renderer.domElement
    el.append(canvas)
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    canvas.setAttribute('aria-label', tr('Условная 3D-модель. Тяните для поворота.'))
    let angle = view?.angle ?? (l50 ? -0.39 : tower ? -0.49 : -0.67),
      start = null
    const center = view?.center ?? (tower ? 1.04 : 0)
    const draw = () => {
      const w = el.clientWidth,
        h = el.clientHeight
      if (!w || !h) return
      const height = Math.max(
          view?.height ?? (proUltra ? 9.18 : l50 ? 8.68 : tower ? 7.2 : 3.55),
          ((tower ? 7.95 : 5.15) * h) / w,
        ),
        width = (height * w) / h
      Object.assign(camera, { left: -width / 2, right: width / 2, top: height / 2, bottom: -height / 2 })
      camera.position.set(0, tower ? 6 : 8, 12)
      camera.lookAt(0, view?.target ?? (proUltra ? 3.24 : l50 ? 2.89 : tower ? 1.38 : 0.57), 0)
      camera.updateProjectionMatrix()
      group.rotation.y = angle
      group.position.set(Math.sin(angle) * center, 0, Math.cos(angle) * center)
      renderer.setSize(w, h, false)
      renderer.render(scene, camera)
    }
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId)
      start = e.clientX
    }
    canvas.onpointermove = (e) => {
      if (start != null) {
        angle += (e.clientX - start) * 0.011
        start = e.clientX
        draw()
      }
    }
    canvas.onlostpointercapture = () => (start = null)
    const obs = new ResizeObserver(draw)
    obs.observe(el)
    draw()
    views.set(el, {
      model,
      dispose: () => {
        obs.disconnect()
        group.traverse((m) => {
          m.geometry?.dispose()
          m.material?.map?.dispose()
          m.material?.dispose()
        })
        renderer.dispose()
        renderer.forceContextLoss()
      },
    })
  }
  function clear(el) {
    views.get(el)?.dispose()
    views.delete(el)
    el.replaceChildren()
  }
  return { show, clear }
})()
