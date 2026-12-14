;(() => {
  const T = THREE
  const shell = '#303036', edge = '#17171b', glass = '#111116', champagne = '#ebceaf'

  function part(parent, geometry, color, x, y, z, roughness = 0.53) {
    const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ color, roughness }))
    mesh.position.set(x, y, z)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  function box(parent, width, height, depth, radius, color, x, y, z) {
    const shape = new T.RoundedBoxGeometry(width, height, depth, 2, radius)
    return part(parent, shape, color, x, y, z)
  }
  // Вертикальные углы корпуса закруглены на всю высоту, даже у тонкой окантовки.
  function casing(parent, width, height, depth, radius, color, x, y, z) {
    const steps = 12
    const shape = new T.CylinderGeometry(radius, radius, height, 4 * (steps + 1))
    const { position, normal } = shape.attributes
    for (let i = 0; i < position.count; i++) {
      if (position.getX(i) === 0 && position.getZ(i) === 0) continue
      const turn = Math.atan2(position.getX(i), position.getZ(i)) / (2 * Math.PI)
      const segment = Math.round((turn + 1) * 4 * (steps + 1))
      const corner = Math.floor(segment / (steps + 1)) % 4
      const angle = (corner + (segment % (steps + 1)) / steps) * Math.PI / 2
      const dx = Math.sin(angle), dz = Math.cos(angle)
      const cx = (corner < 2 ? 1 : -1) * (width / 2 - radius)
      const cz = (corner === 0 || corner === 3 ? 1 : -1) * (depth / 2 - radius)
      position.setX(i, cx + dx * radius)
      position.setZ(i, cz + dz * radius)
      if (normal.getY(i) === 0) normal.setXYZ(i, dx, 0, dz)
    }
    return part(parent, shape, color, x, y, z, color === champagne ? 0.3 : 0.42)
  }
  function disc(parent, radius, height, color, x, y, z) {
    return part(parent, new T.CylinderGeometry(radius, radius, height, 96), color, x, y, z)
  }
  function decal(parent, width, height, x, y, z, paint, size = 256) {
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = Math.round((size * height) / width)
    paint(canvas.getContext('2d'))
    const texture = new T.CanvasTexture(canvas)
    texture.colorSpace = T.SRGBColorSpace
    const label = new T.Mesh(
      new T.PlaneGeometry(width, height),
      new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
    )
    label.position.set(x, y, z)
    parent.add(label)
    return label
  }
  // Координаты в миллиметрах относительно центра станции или робота. Фасад обращён к +Z.
  function station(detail) {
    const dock = new T.Group()
    casing(dock, 354, 7, 450, 23, edge, 0, 3.5, 100)
    casing(dock, 340, 134, 97, 30, shell, 0, 68, -76.5)
    for (const side of [-1, 1]) {
      box(dock, 12, 134, 151, 2, shell, side * 164, 68, -10)
      disc(dock, 70, 5, '#434348', side * 78, 9, 78)
      disc(dock, 62, 6, glass, side * 78, 10, 78)
      if (detail) {
        for (let i = 0; i < 12; i++)
          box(dock, 40, 2, 3, 1, '#37373b', side * 142, 8, 224 + i * 8)
      }
    }
    casing(dock, 340, 145, 190, 30, shell, 0, 207.5, -30)
    casing(dock, 340.5, 137, 89, 31, '#625e5e', 0, 203.5, 80.5)
    casing(dock, 341, 8, 90, 31, champagne, 0, 276, 81)
    casing(dock, 340, 279, 250, 31, shell, 0, 419.5, 0)
    box(dock, 11, 2.4, 1.5, 0.7, '#ededf3', -105, 504, 125.4)
    for (const side of [-1, 1]) {
      const x = side * 77
      casing(dock, 152, 3, 210, 14, glass, x, 558.5, 0)
      casing(dock, 146, 3, 205, 12, '#49494b', x, 559.5, 0)
      casing(dock, 119, 2, 136, 8, '#101013', x, 561, -3)
      box(dock, 121, 5, 27, 2, shell, x, 562, -3)
      if (detail) disc(dock, 4, 1, side > 0 ? '#99b9c9' : '#dad7d3', x, 561.5, 85)
    }
    if (detail) {
      decal(dock, 278, 424, 0, 347, 125.3, (ctx) => {
        ctx.scale(2, 2)
        const light = ctx.createLinearGradient(0, 0, 278, 0)
        light.addColorStop(0, 'rgba(255,244,238,0)')
        light.addColorStop(0.33, 'rgba(255,244,238,.055)')
        light.addColorStop(1, 'rgba(255,244,238,0)')
        ctx.fillStyle = light
        ctx.fillRect(0, 0, 278, 424)
        ctx.fillStyle = 'rgba(0,0,0,.4)'
        for (let row = 0; row < 5; row++)
          for (let x = 0; x < 277; x += 2) ctx.fillRect(x + row % 2, 270 + row * 2, 1, 1)
        ctx.fillStyle = '#efe2d4'
        ctx.font = '500 8px sans-serif'
        ctx.fillText('DEERMA', 7, 300, 39)
        ctx.font = '4px sans-serif'
        ctx.fillText('X90 Ultra    Omni-Station   |   Dual FlexArm   |   Tangle-Free', 164, 411, 109)
        ctx.fillText('▼', 137, 420)
      }, 556)
    }
    return dock
  }

  function robot(detail) {
    const bot = new T.Group()
    for (const x of [-76, 76]) disc(bot, 72, 12, '#525159', x, 7, -84)
    disc(bot, 162, 16, edge, 0, 14, 0)
    disc(bot, 174, 5, '#44434a', 0, 20, 0)
    disc(bot, 175, 49, '#333336', 0, 47, 0).material.roughness = 0.38
    disc(bot, 174, 3, glass, 0, 73, 0)
    disc(bot, 170, 4, '#242429', 0, 76, 0)
    box(bot, 90, 47, 11, 5, '#424249', 0, 47, 170)
    box(bot, 80, 41, 10, 5, glass, 0, 47, 172)
    box(bot, 71, 34, 6, 3, '#18181c', 0, 47, 175).material.roughness = 0.24
    box(bot, 9, 3, 1, 0.5, '#d8d1c9', 0, 57, 178)
    for (const x of [-15, 15]) {
      const lens = disc(bot, 4.5, 2, '#9d9792', x, 40, 178)
      lens.rotation.x = Math.PI / 2
    }
    box(bot, 7, 29, 34, 3, glass, -173, 48, 0)
    box(bot, 326, 1, 1, 0.4, glass, 0, 78, 46)
    for (const side of [-1, 1]) {
      const strip = new T.Shape()
      strip.moveTo(0, 0)
      strip.lineTo(137, 0)
      strip.lineTo(118, -11)
      strip.lineTo(0, -11)
      const wing = part(bot, new T.ShapeGeometry(strip), champagne, 0, 78.9, 46, 0.34)
      wing.rotation.x = -Math.PI / 2
      wing.scale.x = side
      wing.material.side = T.DoubleSide
    }
    casing(bot, 22, 1, 44, 10, '#343439', 0, 78.5, 117)
    if (detail) {
      for (const z of [106, 128]) {
        disc(bot, 4.5, 1, '#807d80', 0, 79, z)
        disc(bot, 3.5, 1, '#39393c', 0, 79.5, z)
      }
      for (let i = 0; i < 3; i++) {
        const angle = (i * 2 * Math.PI) / 3 + 0.4
        const brush = box(bot, 66, 3, 7, 1, edge, -115 + Math.cos(angle) * 32, 5, 103 + Math.sin(angle) * 32)
        brush.rotation.y = -angle
      }
    }
    disc(bot, 41, 2, glass, 0, 79, 49)
    const lidar = disc(bot, 33, 11, '#fa812e', 0, 85, 49)
    lidar.material.emissive.set('#6c2500')
    for (const angle of [0, 2.1, -2.1]) {
      const post = box(bot, 5, 11, 4, 1, glass, 33 * Math.sin(angle), 85, 49 + 33 * Math.cos(angle))
      post.rotation.y = angle
    }
    disc(bot, 35, 7, edge, 0, 93, 49)
    disc(bot, 33, 1, '#cfb8a5', 0, 96.5, 49)
    if (detail) {
      decal(bot, 65, 65, 0, 97.2, 49, (ctx) => {
        const metal = ctx.createConicGradient(0.35, 128, 128)
        const shades = ['#e5d6c6', '#655a54', '#ded2c8', '#91857e', '#e5d6c6']
        shades.forEach((color, i) => metal.addColorStop(i / 4, color))
        ctx.fillStyle = metal
        ctx.beginPath()
        ctx.arc(128, 128, 128, 0, Math.PI * 2)
        ctx.fill()
      }).rotation.x = -Math.PI / 2
      decal(bot, 340, 340, 0, 79.1, 0, (ctx) => {
        const shade = ctx.createLinearGradient(0, 75, 0, 160)
        shade.addColorStop(0, 'rgba(0,0,0,.92)')
        shade.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = shade
        ctx.beginPath()
        ctx.arc(128, 128, 128, 0, Math.PI * 2)
        ctx.fill()
      }).rotation.x = -Math.PI / 2
    }
    return bot
  }

  function display(group, scene) {
    const base = station(true), vacuum = robot(true)
    base.position.z = -164
    vacuum.position.y = 14
    group.add(base, vacuum)
    group.scale.setScalar(4 / illustration.diameter)
    const strip = new T.DirectionalLight('#fff0de', 0.78)
    strip.position.set(-5, -1.5, 4)
    scene.add(strip)
  }

  const illustration = {
    robot, station, display, diameter: 350, lidar: [0, 85, 49],
    angle: 0.48, height: 8.15, target: 3.14, center: 0.68,
  }
  for (const profile of Object.values(models)) {
    if (profile.layout === 'deerma') profile.illustration = illustration
  }
})()
