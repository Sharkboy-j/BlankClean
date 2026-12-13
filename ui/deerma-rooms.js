;(() => {
  const t = (ru, en) => (bcLanguage === 'ru' ? ru : en)
  const tools = {
    splitRoom: t('Разделить комнату', 'Split room'),
    mergeRooms: t('Объединить комнаты', 'Merge rooms'),
    deleteMap: t('Удалить карту', 'Delete map'),
    replaceMap: t('Заменить сохранённую карту', 'Replace saved map'),
    clearMapsExcept: t('Оставить только выбранную карту', 'Keep only the selected map'),
    acceptExpansion: t('Сохранить расширение карты', 'Save expanded map'),
    rejectExpansion: t('Отменить расширение карты', 'Discard map expansion'),
  }
  const restore = t('Загрузить сохранённую карту заново', 'Reload saved map')
  const icons = ['', '🛋️', '🛁', '🛏️', '🍳', '🪴', '🍽️', '🖥️', '🏋️', '🚪', '🌿', '🧸', '📦', '🪑', '🧺', '🚪', '🛏️', '🛏️']
  const roomLabel = (name, category) => icons[category] ? icons[category] + ' ' + name : name

  function recommended(category) {
    // Номера комнат берутся из карты, уровень мощности в интерфейсе начинается с единицы.
    const defaults = { mode: 3, fan: 2, water: 2, times: 1, route: 2 }
    if ([4, 6].includes(category)) return { ...defaults, fan: 3, water: 3, times: 2, route: 3 }
    if ([1, 9, 15].includes(category)) return { ...defaults, times: 2 }
    if ([2, 5, 10, 14].includes(category)) return { ...defaults, route: 3 }
    if ([3, 7, 8, 11, 12, 13, 16, 17].includes(category)) return { ...defaults, water: 1 }
    return defaults
  }
  function presets(box, rows, { button, element }) {
    const message = element('p')
    message.setAttribute('role', 'status')
    let previous
    const undo = button(tr('Отменить'), () => {
      rows.forEach(({ room, prefs }) => prefs(previous.get(room.id)))
      message.textContent = ''
      undo.hidden = true
    })
    undo.hidden = true
    function apply(smart) {
      previous = new Map(rows.map(({ room, prefs }) => [room.id, prefs()]))
      rows.forEach(({ room, prefs }) => prefs(recommended(smart ? Number(room.category) : 0)))
      message.textContent = (smart ? t('Применены рекомендации по сохранённым типам комнат.',
        'Applied recommendations based on saved room types.') :
        t('Выбраны стандартные параметры.', 'Default settings selected.')) + ' ' +
        t('Проверьте параметры комнат и нажмите «Сохранить режимы комнат».',
          'Review each room and choose “Save room settings”.')
      undo.hidden = false
    }
    box.append(button(t('Умные рекомендации', 'Smart recommendations'), () => apply(true)),
      button(t('Вернуть стандартные параметры', 'Restore defaults'), () => apply(false)), message, undo)
  }
  function targets(frame) {
    const points = data.cleanTargets
    if (frame.mm !== 50 || frame.floor !== data.floor || Array.isArray(points) === false) return
    if (data.job === 3 && points.every(id => data.rooms.some(room => room.id === id)))
      return { rooms: points }
    if (data.job !== 2 || points.length % 8 !== 0 || points.length > 40) return
    const zones = []
    const [left, , , top] = frame.bounds
    for (let i = 0; i < points.length; i += 8) {
      const corners = []
      for (let j = i; j < i + 8; j += 2) {
        const x = points[j] - left / frame.mm, y = points[j + 1] + top / frame.mm
        if (x < 0 || y < 0 || x > frame.width || y > frame.height) return
        corners.push([x, y])
      }
      zones.push(corners)
    }
    return { zones }
  }

  async function result(op, timestamp, call, valid) {
    const unknown = t('Команда отправлена. Результат не подтверждён, проверьте карту.', 'Command sent. Result unconfirmed, check the map.')
    for (const delay of [500, 1000, 1800]) {
      await new Promise(resolve => setTimeout(resolve, delay))
      if (valid() === false) return unknown
      const code = await call('roomResult', { op, timestamp }).catch(() => null)
      if (code == null) continue
      if (code === 0) return t('Робот подтвердил изменение комнат.', 'Room edit confirmed by the robot.')
      if (op === 'mergeRooms') return code === 5
        ? t('Время объединения истекло. Проверьте карту.', 'Merge timed out. Check the map.') : unknown
      return ({
        1: t('Достигнут лимит комнат.', 'Room limit reached.'),
        2: t('После разделения комнаты будут слишком малы.', 'The resulting rooms would be too small.'),
        3: t('Линия должна пересекать всю комнату.', 'The line must cross the whole room.'),
        4: t('Выберите другую линию разделения.', 'Choose another dividing line.'),
      })[code] || unknown
    }
    return unknown
  }

  function categories(node, initial, element) {
    const row = element('label', t('Тип комнаты и значок', 'Room type and icon'))
    const select = element('select')
    const names = [
      t('По умолчанию', 'Default'), t('Гостиная', 'Living room'), t('Ванная', 'Bathroom'),
      t('Главная спальня', 'Main bedroom'), t('Кухня', 'Kitchen'), t('Балкон', 'Balcony'),
      t('Столовая', 'Dining room'), t('Кабинет', 'Study'), t('Спортзал', 'Gym'),
      t('Коридор', 'Hallway'), t('Зимний сад', 'Sunroom'), t('Детская', 'Kids’ room'),
      t('Кладовая', 'Storage'), t('Комната отдыха', 'Lounge'), t('Прачечная', 'Laundry'),
      t('Прихожая', 'Entrance'), t('Спальня', 'Bedroom'), t('Вторая спальня', 'Second bedroom'),
    ]
    names.forEach((name, id) => {
      if (id <= 14 || id === initial) select.add(new Option(roomLabel(name, id), id))
    })
    select.value = String(initial)
    row.append(select)
    node.append(row)
    return select
  }
  function maps(root, floors, edit, { section, element, button, live }) {
    const floor = data.floor
    if (live && data.expandedMap === true) {
      for (const op of ['acceptExpansion', 'rejectExpansion']) {
        if (supports(op)) root.append(button(tools[op], () => edit(op, { floor },
          t('Текущая карта №', 'Current map #') + floor)))
      }
    }
    if (floors == null) {
      root.append(element('p', t('Не удалось прочитать список карт с робота. Откройте «Сервис» ещё раз.',
        'Could not read the robot’s map list. Reopen Service to retry.')))
      return
    }
    if (floors.length === 0) {
      root.append(element('p', t('На роботе нет сохранённых карт.', 'No maps are saved on the robot.')))
      if (live === false) {
        root.append(element('p', t('Локальный план доступен только для просмотра. Для уборки по комнатам постройте новую карту.',
          'A local plan is for viewing only. Create a new map for room cleaning.')))
        if (supports('fastMap')) root.append(button(t('Перейти к заданиям', 'Open tasks'),
          () => $('[data-pane=jobs]').click()))
      }
      return
    }
    root.append(element('h4', t('Сохранённые карты', 'Saved maps')))
    const title = map => (map.name || t('Карта', 'Map')) + ' · #' + map.id
    for (const map of floors) {
      const active = live && floor === map.id
      const actions = section(root, title(map) + (active ? t(' · текущая', ' · current') : ''), 'floor-' + map.id, 'layers-2')
      if (live && active === false && data.floorSaved && supports('switchFloor')) {
        actions.append(button(t('Использовать эту карту', 'Use this map'), () => edit('switchFloor', map.id,
          title(map) + ' · ' + t('Убедитесь, что робот на этом этаже.', 'Make sure the robot is on this floor.'))))
      }
      const args = { floor, target: map.id, floors }
      if (supports('switchFloor') && (live ? data.floorSaved && map.id === floor : data.cloud && data.mapStamp == null)) {
        const load = { restore: true, floor: map.id, floors }
        actions.append(button(restore, () => edit('switchFloor', load,
          title(map) + ' · ' + t('Убедитесь, что робот на этом этаже. Он загрузит карту из своей памяти. Несохранённые изменения могут пропасть.',
            'Make sure the robot is on this floor. It will load the map from its memory. Unsaved changes may be lost.'))))
      }
      if (live === false) {
        if (!data.cloud || data.mapStamp != null)
          actions.append(element('p', t('Для повторной загрузки подключите карты Xiaomi Home.', 'Enable Xiaomi Home maps to reload.')))
        continue
      }
      if (data.floorSaved === false && floor !== map.id && supports('replaceMap'))
        actions.append(button(tools.replaceMap, () => edit('replaceMap', args,
          title(map) + ' · ' + t('Эта карта будет перезаписана текущей картой №', 'Overwrite this map with the current map #') + floor)))
      if (supports('deleteMap') || floors.length > 1 && supports('clearMapsExcept'))
        actions.append(element('h4', t('Удаление карт', 'Delete maps')))
      if (supports('deleteMap'))
        actions.append(button(tools.deleteMap, () => edit('deleteMap', args,
          title(map) + ' · ' + t('Карта и её настройки будут удалены с робота безвозвратно.', 'This permanently deletes the map and its settings from the robot.'))))
      if (floors.length > 1 && supports('clearMapsExcept')) {
        const removed = floors.filter(m => m.id !== map.id).map(title)
        actions.append(button(tools.clearMapsExcept, () => edit('clearMapsExcept', args,
          t('Оставить ', 'Keep ') + title(map) + t('. Безвозвратно удалить ', '. Permanently delete ') + removed.join(', '))))
      }
    }
  }
  function merge(root, edit, { section, input, element, button }) {
    const box = section(root, tools.mergeRooms)
    const floor = data.floor
    const rooms = data.rooms
    if (rooms.some(r => Array.isArray(r.neighbors) === false)) {
      box.append(element('p', t('Карта не содержит связей комнат.', 'This map has no room adjacency information.')))
      return
    }
    const checks = rooms.map(room => input(box, room.name, 'checkbox', false))
    const chosen = () => rooms.filter((_, n) => checks[n].checked)
    const apply = button(tools.mergeRooms, () => edit('mergeRooms', { floor, rooms: chosen().map(r => r.id) },
      chosen().map(r => r.name).join(' + ')))
    box.onchange = () => {
      const selected = chosen()
      const connected = new Set(selected.slice(0, 1))
      for (const room of connected)
        for (const other of selected)
          if (room.neighbors.includes(other.id)) connected.add(other)
      apply.disabled = selected.length < 2 || connected.size !== selected.length
    }
    box.append(element('p', t('Выберите смежные комнаты.', 'Choose adjoining rooms.')), apply)
    box.onchange()
  }
  function split(root, scene, edit, { section, element, button }) {
    const box = section(root, tools.splitRoom)
    const floor = data.floor
    const room = element('select')
    room.setAttribute('aria-label', t('Комната', 'Room'))
    for (const item of data.rooms) room.add(new Option(item.name, item.id))
    const canvas = element('canvas')
    const scale = Math.max(1, Math.ceil(800 / Math.max(scene.width, scene.height)))
    canvas.width = scene.width * scale
    canvas.height = scene.height * scale
    canvas.style.cssText = 'display:block;width:100%;height:auto;cursor:crosshair;border-radius:12px;background:var(--line)'
    const context = canvas.getContext('2d')
    const points = []
    const hint = element('p')
    const apply = button(tools.splitRoom, () => edit('splitRoom',
      { floor, room: Number(room.value), points: points.slice() }, room.selectedOptions[0].text))
    function draw() {
      context.clearRect(0, 0, canvas.width, canvas.height)
      const id = Number(room.value)
      const mask = new Uint8Array(scene.width * scene.height)
      for (const [x, y, w, h, area] of scene.blocks) {
        context.fillStyle = area === id ? '#4098ed' : area < 0 ? '#444c5c' : '#c1cbd9'
        context.fillRect(x * scale, y * scale, w * scale, h * scale)
        if (area === id) {
          for (let row = y; row < y + h; row++) {
            const start = row * scene.width + x
            mask.fill(1, start, start + w)
          }
        }
      }
      apply.disabled = true
      hint.textContent = t('Отметьте две точки вне синей комнаты так, чтобы линия пересекла её.', 'Tap two points outside the blue room so the line crosses it.')
      if (points.length === 2) {
        const [[x, y], [u, v]] = points
        const steps = Math.max(Math.abs(x - u), Math.abs(y - v))
        const inside = (a, b) => mask[b * scene.width + a] === 1
        if (inside(x, y) === false && inside(u, v) === false) {
          for (let i = 1; i < steps; i++) {
            const at = (a, b) => Math.round(a + (b - a) * i / steps)
            if (inside(at(x, u), at(y, v))) {
              apply.disabled = false
              break
            }
          }
        }
        if (apply.disabled) hint.textContent = t('Линия не разделяет комнату. Нарисуйте её заново.', 'This line does not split the room. Try again.')
      }
      context.strokeStyle = '#ff6b28'
      context.fillStyle = '#ff6b28'
      context.lineWidth = Math.max(3, canvas.width / 140)
      context.beginPath()
      for (const [x, y] of points) context.lineTo((x + 0.5) * scale, (y + 0.5) * scale)
      context.stroke()
      for (const [x, y] of points) {
        context.beginPath()
        context.arc((x + 0.5) * scale, (y + 0.5) * scale, context.lineWidth * 2, 0, Math.PI * 2)
        context.fill()
      }
    }
    canvas.onclick = event => {
      const rect = canvas.getBoundingClientRect()
      const x = Math.floor((event.clientX - rect.left) * scene.width / rect.width)
      const y = Math.floor((event.clientY - rect.top) * scene.height / rect.height)
      if (x < 0 || y < 0 || x >= scene.width || y >= scene.height) return
      if (points.length === 2) points.length = 0
      points.push([x, y])
      draw()
    }
    const reset = () => { points.length = 0; draw() }
    room.onchange = reset
    box.append(room, hint, canvas, button(t('Сбросить линию', 'Reset line'), reset), apply)
    draw()
  }
  window.deermaRooms = { presets, targets, roomLabel, result, maps, split, merge, categories, tools, restore }
})()
