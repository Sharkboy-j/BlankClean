const markings = (() => {
  const t = (ru, en) => (bcLanguage === 'ru' ? ru : en)
  const el = (id) => document.getElementById(id)
  const dialog = el('markingDialog'), canvas = el('markingCanvas'), launcher = el('editMarkings')
  const layer = el('markingLayer'), select = el('markingItem'), mode = el('carpetMode')
  const add = el('markingAdd'), remove = el('markingDelete'), undo = el('markingUndo')
  const note = el('markingNote'), save = el('markingSave')
  const names = {
    carpets: t('Ковры', 'Carpets'),
    thresholds: t('Пороги', 'Thresholds'),
    walls: t('Виртуальные стены', 'Virtual walls'),
    restricted: t('Запретные зоны', 'No-go zones'),
    dry: t('Без влажной уборки', 'No-mop zones'),
  }
  const colors = { carpets: '#7554c8', thresholds: '#008b82', walls: '#ec4644', restricted: '#ec4644', dry: '#e98913' }
  const action = (key) => 'set' + key[0].toUpperCase() + key.slice(1)
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  const isLine = (pts) => pts.length === 2 || (same(pts[0], pts[3]) && same(pts[1], pts[2]))
  const max = () => layer.value === 'carpets' ? 20 : 10
  const flat = svg('svg', { class: 'floorMarkings', 'aria-hidden': true })
  let source, unit, epoch, floor, key, items, selectedIndex, adding, drag, saving = false
  const history = []
  const title = t('Разметка карты', 'Map markings')
  el('markingTitle').textContent = launcher.title = title
  launcher.setAttribute('aria-label', title)
  launcher.querySelector('span').textContent = t('Разметка', 'Markings')
  layer.setAttribute('aria-label', t('Слой', 'Layer'))
  select.setAttribute('aria-label', t('Объект', 'Object'))
  add.textContent = t('+ Добавить', '+ Add')
  undo.textContent = t('Отменить', 'Undo')
  remove.textContent = t('Удалить', 'Delete')
  save.textContent = t('Сохранить на роботе', 'Save to robot')
  const labels = el('carpetSettings').querySelectorAll('span')
  labels[0].textContent = t('Уборка', 'Cleaning')
  labels[1].textContent = t('Усиление', 'Boost')
  labels[2].textContent = t('Два прохода', 'Two passes')
  const modes = [t('Общие настройки', 'Use global settings'), tr('Автоматически'),
    tr('Объехать'), t('Только проход', 'Pass through only'), tr('Игнорировать')]
  modes.forEach((name, i) => mode.add(new Option(name, i - 1)))

  function svg(tag, attrs) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag)
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v)
    return node
  }
  function shape(root, kind, item, index, active) {
    const pts = item.points || item, color = colors[kind], line = isLine(pts)
    const attrs = {
      points: (line ? pts.slice(0, 2) : pts).join(' '),
      fill: line ? 'none' : color, 'fill-opacity': active ? 0.46 : 0.24,
      stroke: color, 'stroke-width': line ? 5 : active ? 3 : 1.8,
      'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke',
    }
    if (kind === 'carpets') attrs['stroke-dasharray'] = '6 3'
    if (index != null) attrs['data-index'] = index
    root.append(svg(line ? 'polyline' : 'polygon', attrs))
    if (line && index != null) {
      root.append(svg('polyline', { ...attrs, stroke: 'transparent', 'stroke-width': 20 }))
    }
  }
  function sync(scene, tilted, live, ground = true) {
    const editable = scene?.editable?.some((k) => names[k] && supports(action(k)))
    launcher.hidden = !(live && editable && data.floorSaved && data.cloud && !scene.offline)
    if (tilted || live === false || ground === false || (scene?.carpets == null && scene?.thresholds == null)) {
      flat.remove()
      return
    }
    if (flat.parentNode === el('plane')) return
    const pad = scene.pngPadding || 0
    flat.setAttribute('viewBox', [-pad, -pad, scene.width + pad * 2, scene.height + pad * 2].join(' '))
    flat.replaceChildren()
    const keys = scene.offline ? Object.keys(names) : ['carpets', 'thresholds']
    for (const kind of keys) {
      for (const item of scene[kind] || []) shape(flat, kind, item)
    }
    el('plane').append(flat)
  }

  function draw() {
    canvas.replaceChildren()
    for (const kind of Object.keys(names)) {
      if (kind === key) continue
      for (const item of source[kind] || []) shape(canvas, kind, item)
    }
    for (const [marker, color] of [[source.dock, '#263543'], [source.bot, '#167ffd']]) {
      if (marker) canvas.append(svg('circle', { cx: marker[0], cy: marker[1], r: 3, fill: color, stroke: 'white' }))
    }
    items.forEach((item, index) => shape(canvas, key, item, index, index === selectedIndex))
    const item = items[selectedIndex]
    if (item == null || adding) return
    const pts = item.points || item
    const radius = (matchMedia('(pointer: coarse)').matches ? 9 : 7) / canvas.getScreenCTM().a
    const handles = isLine(pts) ? pts.slice(0, 2) : pts
    handles.forEach(([cx, cy], i) => canvas.append(svg('circle', {
      cx, cy, r: radius, fill: 'white', stroke: colors[key], 'stroke-width': 2,
      'vector-effect': 'non-scaling-stroke', 'data-index': selectedIndex, 'data-handle': i,
    })))
  }
  const dirty = () => !same(items, source[key])
  function render() {
    const item = items[selectedIndex]
    select.replaceChildren(...items.map((entry, i) => {
      const policy = entry.prefer ? ' · ' + modes[entry.prefer[0] + 1] : ''
      return new Option(names[key] + ' · ' + (i + 1) + policy, i)
    }))
    if (items.length === 0) select.add(new Option(t('Пока пусто', 'No items')))
    select.disabled = items.length === 0
    select.selectedIndex = Math.max(0, selectedIndex)
    remove.disabled = item == null
    add.setAttribute('aria-pressed', adding)
    add.disabled = items.length >= max()
    undo.disabled = history.length === 0
    save.disabled = !dirty()
    el('carpetSettings').hidden = key !== 'carpets' || item == null || adding
    mode.value = item?.prefer?.[0] ?? -1
    for (const [id, i] of [['carpetBoost', 1], ['carpetTwice', 2]]) {
      el(id).checked = item?.prefer?.[i] === 1
      el(id).parentNode.hidden = mode.value !== '0'
    }
    note.textContent = adding
      ? (key === 'walls' || key === 'thresholds'
        ? t('Проведите линию на карте.', 'Draw a line on the map.')
        : t('Потяните по диагонали, чтобы выделить прямоугольник.', 'Drag diagonally to draw a rectangle.'))
      : t('Перетащите объект или потяните за белые точки. ', 'Drag an item or its white handles. ') +
        items.length + ' / ' + max()
    draw()
  }
  function loadLayer() {
    key = layer.value
    layer.style.setProperty('--marking-color', colors[key])
    items = structuredClone(source[key])
    history.length = 0
    selectedIndex = items.length ? 0 : -1
    adding = items.length === 0
    render()
  }
  function remember() {
    history.push({ items: structuredClone(items), selectedIndex })
    if (history.length > 50) history.shift()
  }
  function revert() {
    const last = history.pop()
    items = last.items
    selectedIndex = last.selectedIndex
    adding = items.length === 0
    render()
  }
  undo.onclick = revert
  select.onchange = () => {
    selectedIndex = select.selectedIndex
    adding = false
    render()
  }
  add.onclick = () => {
    adding = !adding
    render()
  }
  remove.onclick = () => {
    remember()
    items.splice(selectedIndex, 1)
    selectedIndex = Math.min(selectedIndex, items.length - 1)
    adding = items.length === 0
    render()
  }
  mode.onchange = () => {
    remember()
    const n = Number(mode.value)
    items[selectedIndex].prefer = n < 0 ? null : [n, n === 0 && data.boost ? 1 : 0, n === 0 && data.deep ? 1 : 0, 0]
    render()
  }
  for (const [id, i] of [['carpetBoost', 1], ['carpetTwice', 2]]) {
    el(id).onchange = () => {
      remember()
      items[selectedIndex].prefer[i] = el(id).checked ? 1 : 0
      render()
    }
  }
  function pointer(event) {
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(canvas.getScreenCTM().inverse())
    return [Math.round(x), Math.round(y)]
  }
  const clamp = (n, low, high) => Math.min(high, Math.max(low, n))
  function rect([x, y], [a, b]) {
    const l = Math.min(x, a), r = Math.max(x, a), top = Math.min(y, b), bottom = Math.max(y, b)
    return [[l, top], [r, top], [r, bottom], [l, bottom]]
  }
  function reshape(end) {
    const { start, original, handle } = drag
    if (adding) {
      if (key === 'walls') return [start, end]
      if (key === 'thresholds') return [start, end, end, start]
      return rect(start, end)
    }
    if (handle == null) {
      const shifts = end.map((n, i) => {
        const axis = original.map((p) => p[i])
        return clamp(n - start[i], -Math.min(...axis), (i ? source.height : source.width) - 1 - Math.max(...axis))
      })
      return original.map(([x, y]) => [x + shifts[0], y + shifts[1]])
    }
    const pts = structuredClone(original)
    if (isLine(pts)) {
      if (pts.length === 4) pts[3 - handle] = end
    } else {
      for (const neighbor of [(handle + 1) % 4, (handle + 3) % 4]) {
        for (const axis of [0, 1]) {
          if (pts[neighbor][axis] === pts[handle][axis]) pts[neighbor][axis] = end[axis]
        }
      }
    }
    pts[handle] = end
    return pts
  }
  canvas.onpointerdown = (event) => {
    if (event.button !== 0 || drag || saving) return
    const start = pointer(event)
    if (adding && (start[0] < 0 || start[1] < 0 || start[0] >= source.width || start[1] >= source.height)) return
    const { index, handle } = event.target.dataset
    if (adding === false && index == null) return
    remember()
    selectedIndex = adding ? items.length : Number(index)
    const item = items[selectedIndex]
    drag = {
      start, pointer: event.pointerId, original: item?.points || item,
      handle: handle == null ? null : Number(handle),
    }
    canvas.setPointerCapture(event.pointerId)
    if (adding) {
      const pts = reshape(start)
      items.push(key === 'carpets' ? { points: pts, prefer: null } : pts)
    }
    draw()
  }
  canvas.onpointermove = (event) => {
    if (drag?.pointer !== event.pointerId) return
    const [x, y] = pointer(event)
    const pts = reshape([clamp(x, 0, source.width - 1), clamp(y, 0, source.height - 1)])
    if (key === 'carpets') items[selectedIndex].points = pts
    else items[selectedIndex] = pts
    draw()
  }
  canvas.onpointerup = (event) => {
    if (drag?.pointer !== event.pointerId) return
    canvas.onpointermove(event)
    drag = null
    const item = items[selectedIndex], pts = item.points || item
    if (same(pts[0], pts[1]) || (key !== 'thresholds' && pts.length === 4 && same(pts[1], pts[2]))) {
      revert()
      return
    }
    if (same(history.at(-1).items, items)) history.pop()
    adding = false
    render()
  }
  canvas.onlostpointercapture = (event) => {
    if (drag?.pointer === event.pointerId) {
      drag = null
      revert()
    }
  }
  new ResizeObserver(() => {
    if (dialog.open && source) draw()
  }).observe(canvas)

  const discard = () => !dirty() || confirmAction(
    t('Отменить изменения?', 'Discard changes?'), names[key])
  layer.onchange = async () => {
    if (await discard()) loadLayer()
    else layer.value = key
  }
  el('markingClose').onclick = async () => {
    if (saving === false && await discard()) dialog.close()
  }
  dialog.oncancel = (event) => {
    event.preventDefault()
    el('markingClose').click()
  }
  function reset() {
    dialog.close()
    el('markingBoard').querySelector('img').removeAttribute('src')
    canvas.replaceChildren()
    flat.replaceChildren()
    flat.remove()
    source = items = drag = null
    history.length = 0
  }
  dialog.onclose = () => {
    if (dialog.open === false) reset()
  }
  launcher.onclick = () => {
    const scene = atlas.floorPlan
    if (demo || scene?.offline || scene?.editable == null || data.floorSaved !== true || scene.stamp !== data.mapStamp) return
    if (mapBusy || busy || data.dockTask || data.pausedJob || online === false || [1, 2, 9].includes(data.status) === false) {
      return toast(t('Дождитесь обновления карты и окончания работы робота.', 'Wait for the map to load and the robot to finish.'))
    }
    source = scene
    epoch = version
    unit = data.unit
    floor = data.floor
    layer.replaceChildren(...Object.keys(names)
      .filter((k) => scene.editable.includes(k) && supports(action(k)))
      .map((k) => new Option(names[k], k)))
    if (layer.options.length === 0) return
    el('markingBoard').querySelector('img').src = offline.flat(scene)
    canvas.setAttribute('viewBox', '0 0 ' + scene.width + ' ' + scene.height)
    dialog.showModal()
    loadLayer()
  }
  function available() {
    return dialog.open && version === epoch && unit === data.unit && data.cloud && data.floorSaved &&
      online && !demo && !offline.active && !data.dockTask && !data.pausedJob && !armed && !awaiting && !authBusy && !mapBusy &&
      [1, 2, 9].includes(data.status) && floor === data.floor && supports(action(key))
  }
  save.onclick = async () => {
    if (saving || drag || dirty() === false) return
    const msg = items.length
      ? t('Заменить слой на роботе? Объектов после записи — ', 'Replace this layer on the robot? Final item count — ') + items.length
      : t('Удалить все объекты этого слоя с карты робота?', 'Delete all items in this layer from the robot map?')
    if (!(await confirmAction(names[key], msg))) return
    if (available() === false || busy) {
      note.textContent = tr('Карта изменилась.')
      return
    }
    const session = epoch
    saving = busy = dialog.inert = true
    note.textContent = t('Сверяю карту с роботом…', 'Checking the latest map…')
    update()
    try {
      const fresh = await refreshMap(true)
      if (session !== version || available() === false || fresh?.editable?.includes(key) !== true ||
          !same(fresh.bounds, source.bounds) || !same(fresh[key], source[key])) {
        if (dialog.open) note.textContent = t('Не удалось сверить слой. Откройте разметку заново.', 'Could not verify this layer. Reopen the editor.')
        return
      }
      const args = { layer: key, floor, before: source[key], items }
      await invoke('deerma_tool', { unit, op: 'markings', args, stamp: fresh.stamp })
      if (version !== session) return
      engineering.ack(action(key), [], true)
      delete data.mapStamp
      dialog.close()
      toast(tr('Команда принята. Проверьте состояние пылесоса.'))
      setTimeout(() => version === session && refreshMap(true), 1200)
    } catch (error) {
      if (version === session && dialog.open) {
        engineering.ack(action(key), [], false)
        note.textContent = localizedError(error)
      }
    } finally {
      saving = dialog.inert = false
      if (session === version) {
        busy = false
        update()
      }
    }
  }
  return { sync, reset, colors, isLine }
})()
