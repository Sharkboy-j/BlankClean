const deermaLayers = (() => {
  const t = (ru, en) => (bcLanguage === 'ru' ? ru : en)
  const key = 'bc5.deermaLayers'
  const visible = { names: true, settings: false, ground: true, obstacles: true }
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    for (const layer of Object.keys(visible))
      if (typeof saved?.[layer] === 'boolean') visible[layer] = saved[layer]
  } catch {}

  const panel = document.createElement('div')
  panel.className = 'roomLayers'
  for (const [layer, name] of [
    ['names', t('Названия комнат', 'Room names')],
    ['settings', t('Порядок и параметры уборки', 'Cleaning order and settings')],
    ['ground', t('Ковры и пороги', 'Carpets and thresholds')],
    ['obstacles', t('Препятствия', 'Obstacles')],
  ]) {
    const row = document.createElement('label')
    row.className = 'showArea'
    const toggle = document.createElement('input')
    toggle.type = 'checkbox'
    toggle.name = layer
    toggle.checked = visible[layer]
    toggle.onchange = () => {
      visible[layer] = toggle.checked
      try {
        localStorage.setItem(key, JSON.stringify(visible))
      } catch {
        toast(t('Вид карты сохранён только до выхода.', 'Map style applies until you quit.'))
      }
      atlas.invalidate()
    }
    row.append(name, toggle)
    panel.append(row)
  }

  function roomTag(button, room) {
    const caption = []
    if (visible.names) {
      const title = document.createElement('span')
      title.textContent = deermaRooms.roomLabel(room.name, room.category)
      button.append(title)
    }
    if (visible.settings) {
      const prefs = document.createElement('small')
      const add = (glyph, number, description) => {
        const part = document.createElement('span')
        if (glyph) part.innerHTML = icon(glyph)
        part.append(String(number))
        prefs.append(part)
        caption.push(description)
      }
      if (room.order > 0) add(null, '№' + room.order, t('Порядок ', 'Order ') + room.order)
      const mode = modes[room.mode - 1]
      if (mode) add(mode[0], '', mode[1])
      if (room.mode !== 2 && levels.fan[room.wind + 1])
        add('fan', room.wind + 1, tr('Мощность') + ' · ' + levels.fan[room.wind + 1])
      if (room.mode !== 1 && levels.water[room.water])
        add('droplet', room.water, tr('Подача воды') + ' · ' + levels.water[room.water])
      if (room.count > 0) add(null, room.count + '×', t('Проходы · ', 'Passes · ') + room.count)
      const route = [null, tr('Быстрый'), tr('Обычный'), tr('Тщательный')][room.drag]
      if (route) add('route', room.drag, tr('Маршрут') + ' · ' + route)
      if (caption.length) button.append(prefs)
    }
    button.title = [room.name, ...caption].join(' · ')
    button.setAttribute('aria-label', button.title)
  }

  const cables = t('Уберите провода с пола, чтобы они не намотались на щётку.',
    'Lift cables off the floor to keep them out of the brush.')
  const advice = [
    cables,
    t('Уберите обувь и свободные шнурки с пути робота.', 'Move shoes and loose laces out of the way.'),
    t('Проверьте, нет ли на полу одежды, полотенец или края шторы.',
      'Check for loose clothes, towels or curtains touching the floor.'),
    t('Проверьте зазор под мебелью. Если робот здесь застревает, добавьте запретную зону.',
      'Check the clearance under the furniture. Add a no-go zone if the robot gets stuck here.'),
    t('Низкие весы могут мешать проезду. Если робот наезжает на них, переставьте весы.',
      'Move low-profile scales if the robot runs onto them.'),
    t('Отражение может искажать контуры комнаты. Проверьте разметку возле зеркала.',
      'Reflections may distort room boundaries. Check the map near the mirror.'),
    t('Оставьте свободный проход для возврата на станцию.', 'Keep the approach to the dock clear.'),
    t('Приостановите уборку и проверьте пол, чтобы робот не разнёс загрязнение.',
      'Pause cleaning and check the floor to avoid spreading waste.'),
    t('Проверьте пятно. Перед продолжением уберите пролитую жидкость вручную.',
      'Inspect the stain and wipe up standing liquid before resuming.'),
    t('Проверьте, нет ли жидкости и крупного мусора. При необходимости уберите их вручную.',
      'Check for liquid and large debris and remove them by hand if needed.'),
    cables,
  ]
  function obstacleDetails(row, item) {
    const note = document.createElement('small')
    note.textContent = advice[item.label] ?? t('Проверьте отмеченное место.', 'Check the marked location.')
    row.querySelector('span').append(note)
  }
  return { visible, panel, roomTag, obstacleDetails }
})()
