// Visual preferences only. No account data, positions or map images are persisted.
window.worldUI = (() => {
  const t = phrase,
    editor = $('#mapEditor'),
    card = $('#roomCard')
  const labels = {
    auto: t('Авто', 'Auto'),
    wood: t('Паркет', 'Wood'),
    tile: t('Плитка', 'Tile'),
    rug: t('Ковёр', 'Carpet'),
    plain: t('Без рисунка', 'Plain'),
  }
  const themes = { auto: labels.auto, day: t('День', 'Day'), night: t('Ночь', 'Night') }
  const defaults = { light: 'auto', height: 100, finish: 'auto', area: true, laser: true }
  let prefs = { ...defaults },
    frame,
    archive,
    mode,
    owner,
    focus,
    following = false,
    moving = false,
    demoWall
  const key = 'bc5.visual'
  const identity = () => [demo ? 'demo' : data.unit, data.floor, version].join('/')
  const dark = () =>
    prefs.light === 'auto' ? document.documentElement.dataset.scheme === 'night' : prefs.light === 'night'
  const names = { fan: t('Мощность', 'Suction'), water: t('Вода', 'Water'), times: t('Проходы', 'Passes') }
  const fill = (el, values) => {
    for (const [value, name] of Object.entries(values)) el.add(new Option(name, value))
  }
  const title = (el, text) => {
    el.title = text
    el.setAttribute('aria-label', text)
  }
  function showPrefs() {
    for (const b of $('#sunset').children) {
      b.classList.toggle('selected', prefs.light === b.dataset.light)
      b.setAttribute('aria-pressed', String(prefs.light === b.dataset.light))
    }
    $('#wallSize').value = prefs.height
    $('#heightLabel output').textContent = prefs.height + '%'
    $('#finish').value = prefs.finish
    $('#areaPaint').checked = prefs.area
    $('#laser').checked = prefs.laser
  }
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(prefs))
    } catch {
      toast(t('Вид карты сохранён только до выхода.', 'Map style applies until you quit.'))
    }
    showPrefs()
    atlas.invalidate()
  }
  try {
    const p = JSON.parse(localStorage.getItem(key))
    if (p) {
      if (Object.hasOwn(themes, p.light)) prefs.light = p.light
      if (Object.hasOwn(labels, p.finish)) prefs.finish = p.finish
      if (Number.isInteger(p.height) && p.height >= 0 && p.height <= 170) prefs.height = p.height
      for (const k of ['area', 'laser']) if (typeof p[k] === 'boolean') prefs[k] = p[k]
    }
  } catch {}
  for (const [k, v] of Object.entries(themes)) {
    const b = document.createElement('button')
    b.textContent = v
    b.dataset.light = k
    b.onclick = () => {
      prefs.light = k
      save()
    }
    $('#sunset').append(b)
  }
  $('#visual span').textContent = t('Вид', 'Style')
  title($('#visual'), t('Вид карты', 'Map style'))
  title($('#follow'), t('Камера за роботом', 'Follow robot'))
  title($('#rate'), t('Скорость повтора', 'Replay speed'))
  $('#mapEditor strong').textContent = t('Вид карты', 'Map style')
  $('#heightLabel span').textContent = t('Высота стен', 'Wall height')
  $('#heightLabel').htmlFor = 'wallSize'
  $('#finishLabel span').textContent = t('Пол', 'Floor')
  $('#areaPaint').previousElementSibling.textContent = t('След уборки', 'Coverage')
  title($('#areaPaint').parentElement, t('Оценка по маршруту', 'Estimated from the path'))
  $('#laser').previousElementSibling.textContent = t('Анимация лидара', 'LiDAR animation')
  $('#place').textContent = t('Расставить мебель', 'Arrange furniture')
  $('#moveBarrier').textContent = t('Виртуальная стена', 'Virtual wall')
  fill($('#finish'), labels)
  $('#finish').onchange = (e) => {
    prefs.finish = e.target.value
    save()
  }
  $('#wallSize').oninput = (e) => {
    $('#heightLabel output').textContent = e.target.value + '%'
  }
  $('#wallSize').onchange = (e) => {
    prefs.height = +e.target.value
    save()
  }
  $('#areaPaint').onchange = (e) => {
    prefs.area = e.target.checked
    save()
  }
  $('#laser').onchange = (e) => {
    prefs.laser = e.target.checked
    save()
  }
  showPrefs()

  // Tile the same texture through contiguous floor fragments, avoiding visible seams.
  function pattern(ctx, kind) {
    const c = document.createElement('canvas')
    c.width = c.height = 120
    const g = c.getContext('2d')
    if (kind === 'tile') {
      g.fillStyle = '#8cc6df28'
      g.fillRect(0, 0, 120, 120)
      g.strokeStyle = dark() ? '#efffff3d' : '#3157753a'
      for (let i = 0; i < 120; i += 60)
        for (let j = 0; j < 120; j += 60) g.strokeRect(i + 0.5, j + 0.5, 59, 59)
    } else if (kind === 'wood') {
      for (let j = 0; j < 6; j++) {
        g.fillStyle = ['#e7ab744a', '#c088532b', '#fbc59254'][j % 3]
        g.fillRect(0, j * 20, 120, 20)
        g.fillStyle = dark() ? '#fff5dc29' : '#59381336'
        g.fillRect(0, j * 20, 120, 1.3)
        g.fillRect((j * 37) % 120, j * 20, 1.3, 20)
        g.fillStyle = '#ffedda35'
        g.fillRect(0, j * 20 + 2, 120, 1.2)
        for (let i = 0; i < 6; i++) g.fillRect((i * 73 + j * 13) % 98, j * 20 + 4 + i * 2, 22, 0.65)
      }
    } else {
      g.fillStyle = '#947fc636'
      g.fillRect(0, 0, 120, 120)
      g.strokeStyle = '#eceaff4d'
      for (let x = -120; x < 120; x += 8) {
        g.beginPath()
        g.moveTo(x, 0)
        g.lineTo(x + 120, 120)
        g.stroke()
      }
    }
    return ctx.createPattern(c, 'repeat')
  }
  function surface(f, scene, u) {
    if (prefs.finish === 'plain') return
    const c = document.createElement('canvas'),
      s = 1536 / Math.max(f.width, f.height)
    c.width = Math.ceil(f.width * s)
    c.height = Math.ceil(f.height * s)
    const ctx = c.getContext('2d'),
      patterns = {}
    for (const [x, z, w, d, id] of f.blocks) {
      if (id < 0) continue
      const kind =
        prefs.finish === 'auto'
          ? f.sample && [12, 14].includes(id)
            ? 'tile'
            : f.sample && id === 11
              ? 'rug'
              : 'wood'
          : prefs.finish
      ctx.fillStyle = patterns[kind] ??= pattern(ctx, kind)
      ctx.fillRect(x * s, z * s, w * s, d * s)
    }
    const map = new THREE.CanvasTexture(c)
    map.colorSpace = THREE.SRGBColorSpace
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(f.width, f.height),
      new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
    )
    floor.renderOrder = -2
    floor.rotation.x = -Math.PI / 2
    floor.position.set(f.width / 2, 0.12 * u, f.height / 2)
    scene.add(floor)
  }
  function closeCard() {
    focus = null
    card.hidden = true
  }
  function close() {
    closeCard()
    editor.hidden = true
    $('#visual').classList.remove('selected')
    if (moving) {
      moving = false
      $('#arena').classList.remove('shifting')
      atlas.paint()
    }
  }
  function stopFollow() {
    following = false
    $('#follow').classList.remove('selected')
    $('#follow').setAttribute('aria-pressed', 'false')
    $('#angleButton').disabled = $('#rotate').disabled = false
  }
  for (const b of $$('.mapFloat .dismiss')) {
    title(b, t('Закрыть', 'Close'))
    b.onclick = close
  }
  document.addEventListener('keydown', (e) => {
    if (current !== 'map' || e.key !== 'Escape' || $('dialog[open]')) return
    if (!editor.hidden || !card.hidden || moving) close()
    else if (following) {
      stopFollow()
      atlas.paint()
    }
  })
  $('#visual').onclick = () => {
    const open = editor.hidden
    close()
    if (open) {
      editor.hidden = false
      $('#visual').classList.add('selected')
    }
  }
  $('#follow').onclick = () => {
    close()
    if (following) stopFollow()
    else {
      following = true
      $('#follow').classList.add('selected')
      $('#follow').setAttribute('aria-pressed', 'true')
      $('#angleButton').disabled = $('#rotate').disabled = true
    }
    atlas.sync()
  }
  $('#place').onclick = () => {
    close()
    coverageUI.furnish()
  }
  function setup(f, history) {
    if (owner !== identity()) {
      close()
      stopFollow()
    }
    frame = f
    archive = history
    owner = identity()
  }
  function sync(show, state, history, f) {
    mode = state
    const layers = state === 'live' && !history && !demo && !atlas.floorPlan?.offline
      ? profile()?.controls?.layers : null
    const panel = editor.querySelector('.roomLayers')
    if (panel && panel !== layers?.panel) panel.remove()
    if (layers && layers.panel.parentNode !== editor) $('#sunset').before(layers.panel)
    editor.classList.toggle('layersOnly', !show && !!layers)
    $('#follow').hidden = !show || state === 'zone'
    $('#visual').hidden = (!show && !layers) || state === 'zone'
    if (!show || state === 'zone') {
      if (layers && !moving) closeCard()
      else close()
      stopFollow()
      return
    }
    if (!f) return
    $('#follow').disabled = !(state === 'replay' ? f.path?.length : f.bot)
    if ($('#follow').disabled) stopFollow()
    if (following) $('#rotate').disabled = true
    $('#place').hidden = history || state !== 'live'
    $('#moveBarrier').hidden =
      history ||
      state !== 'live' ||
      f.offline ||
      !(demo || (data.provider === 'roborock' && !$('#rrPlan').hidden))
  }
  function currentRoom(c) {
    return (
      c &&
      focus === c &&
      current === 'map' &&
      !archive &&
      !frame?.offline &&
      mode === 'live' &&
      owner === identity() &&
      c.owner === owner &&
      some &&
      selected.includes(c.id) &&
      supports('rooms') &&
      data.rooms?.some((r) => r.id === c.id && r.name === c.name)
    )
  }
  const ready = (c) =>
    currentRoom(c) &&
    !mapBusy &&
    online &&
    !busy &&
    !awaiting &&
    !authBusy &&
    !armed &&
    !running() &&
    !$('#go').disabled
  const allowed = (k, v) =>
    writable(k, v) && !((k === 'fan' && data.mode === 2) || (k === 'water' && data.mode === 1))
  function checkRoom() {
    if (!focus) return
    if (!currentRoom(focus)) return closeCard()
    $('#roomEdit').disabled = mapBusy || busy || awaiting || online === false
    $('#roomGo').disabled = !ready(focus)
    for (const field of $$('#roomChoices select')) field.disabled = !ready(focus) || !allowed(field.name)
  }
  function openRoom(id) {
    const room = data.rooms?.find((r) => r.id === id)
    if (!room || !frame || frame.offline || archive || mode !== 'live' || moving || following) return
    close()
    focus = { id, owner, name: room.name, initial: {} }
    const area = frame.sample
      ? Number(rooms.find((r) => r[0] === id)?.[8].replace(',', '.'))
      : frame.blocks.reduce((v, r) => v + (r[4] === id ? r[2] * r[3] : 0), 0) * (frame.mm / 1000) ** 2
    const text =
      area > 0
        ? ' · ≈' + areaText(area)
        : ''
    $('#roomCard strong').textContent = room.name + text
    const fields = $('#roomChoices')
    fields.replaceChildren()
    for (const [k, name] of Object.entries(names)) {
      if (!allowed(k) || !writable(k, data[k])) continue
      const row = document.createElement('label'),
        sel = document.createElement('select')
      sel.name = k
      for (const v of profile().writes[k])
        if (writable(k, v)) sel.add(new Option(levels[k]?.[v] || v + '×', v))
      if (sel.length < 2) continue
      focus.initial[k] = data[k]
      sel.value = data[k]
      row.append(name, sel)
      fields.append(row)
    }
    const edit = $('#roomEdit')
    edit.hidden = demo || data.floorSaved !== true || profile()?.controls?.roomFields == null || supports('roomSettings') === false
    edit.textContent = t('Настройки комнаты', 'Room settings')
    edit.onclick = () => markings.open('roomSettings', id)
    $('#roomGo').textContent = t('Убрать эту комнату', 'Clean this room')
    const anchor = $('#sceneLabels [data-room="' + id + '"]')?.anchor
    card.classList.toggle('rightSide', (anchor?.x ?? 0) < frame.width / 2)
    card.hidden = false
    checkRoom()
  }
  $('#roomGo').onclick = async () => {
    const c = focus
    if (!ready(c)) return
    const changes = $$('#roomChoices select')
      .filter((s) => !s.disabled && +s.value !== c.initial[s.name])
      .map((s) => [s.name, +s.value, names[s.name] + ' · ' + s.selectedOptions[0].text])
    const detail = [c.name, ...changes.map((r) => r[2])]
    if (changes.length)
      detail.push(t('Настройки сохранятся на роботе.', 'Settings will remain on the robot.'))
    if (
      !demo &&
      !(await confirmAction(t('Убрать только эту комнату?', 'Clean just this room?'), detail.join('\n')))
    )
      return
    if (!ready(c) || changes.some(([k, v]) => !allowed(k, v) || data[k] !== c.initial[k])) {
      toast(
        t('Состояние изменилось. Выберите комнату заново.', 'Robot state changed. Select the room again.'),
      )
      return
    }
    for (const [k, v] of changes) {
      if (!ready(c) || !allowed(k, v) || !(await run(k, v))) return
    }
    if (!ready(c)) return
    closeCard()
    selected = [c.id]
    mapView()
    update()
    await run('start', 0, [c.id])
  }
  $('#moveBarrier').onclick = () => {
    close()
    if (!demo) {
      $('#rrPlan').click()
      $('#rrKinds [data-kind=wall]')?.click()
      return
    }
    stopFollow()
    moving = true
    $('#arena').classList.add('shifting')
    toast(t('Перетащите красную стену. Esc для отмены.', 'Drag the red wall. Esc to cancel.'), 4500)
    atlas.paint()
  }
  function walls(f) {
    return f.sample && demoWall ? [demoWall] : f.walls || []
  }
  function startWall(start) {
    if (!demo || !frame?.sample || !moving) return
    const [a, b] = walls(frame)[0],
      [x, z] = start
    if (x < a[0] - 18 || x > b[0] + 18 || Math.abs(z - a[1]) > 25) return
    return { start, a, b }
  }
  function dragWall(d, p) {
    if (!moving || !frame?.sample || !demo) return
    const dx = Math.max(-d.a[0], Math.min(frame.width - d.b[0], p[0] - d.start[0]))
    const dz = Math.max(-d.a[1], Math.min(frame.height - d.a[1], p[1] - d.start[1]))
    demoWall = [d.a, d.b].map(([x, z]) => [x + dx, z + dz])
    atlas.shiftWall((d.a[0] + d.b[0]) / 2 + dx, d.a[1] + dz)
  }
  function endWall() {
    if (moving) {
      close()
      atlas.paint()
    }
  }
  function reset() {
    close()
    stopFollow()
    frame = owner = demoWall = null
  }
  return {
    reset,
    surface,
    setup,
    sync,
    dark,
    close,
    closeCard,
    openRoom,
    checkRoom,
    stopFollow,
    walls,
    startWall,
    dragWall,
    endWall,
    get following() {
      return following
    },
    get moving() {
      return moving
    },
    get height() {
      return prefs.height
    },
    get area() {
      return prefs.area
    },
    get laser() {
      return prefs.laser
    },
  }
})()
