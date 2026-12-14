const deermaLayers = (() => {
  const t = (ru, en) => (bcLanguage === 'ru' ? ru : en)
  const key = 'bc5.deermaLayers'
  const visible = { names: true, settings: true, ground: true, obstacles: true }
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

  function showHint(button, hint) {
    hint.textContent = button.getAttribute('aria-label')
    hint.hidden = false
    const bounds = button.closest('#arena, #viewport').getBoundingClientRect()
    const anchor = button.getBoundingClientRect()
    const width = hint.offsetWidth
    const center = anchor.left + anchor.width / 2
    const left = Math.max(bounds.left + 4, Math.min(center - width / 2, bounds.right - width - 4))
    hint.style.left = left - center + button.offsetWidth / 2 + 'px'
    hint.classList.toggle('above', anchor.top - 30 - hint.offsetHeight >= bounds.top)
  }

  const picker = document.getElementById('roomPicker')
  const choices = document.getElementById('roomPickerOptions')
  picker.onclose = () => {
    if (picker.open) return
    choices.replaceChildren()
    document.getElementById('roomPickerName').textContent = ''
  }
  picker.onclick = event => {
    if (event.target !== picker) return
    const box = picker.getBoundingClientRect()
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom)
      picker.close()
  }
  picker.onkeydown = event => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const buttons = Array.from(choices.children)
    const index = buttons.indexOf(document.activeElement)
    buttons[(index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length].focus()
  }
  window.addEventListener('resize', () => {
    if (picker.open) picker.close()
  })

  const routes = [
    'M3 12h18m-6-6 6 6-6 6',
    'M3 4h14a4 4 0 0 1 0 8H7a4 4 0 0 0 0 8h14',
    'M3 3h16a2.25 2.25 0 0 1 0 4.5H5A2.25 2.25 0 0 0 5 12h14a2.25 2.25 0 0 1 0 4.5H5A2.25 2.25 0 0 0 5 21h16',
  ]
  function settingIcon(setting, level) {
    if (level == null) {
      const fallback = { mode: 'circle-help', fan: 'fan', water: 'droplet', times: 'refresh-cw', route: 'route' }
      return icon(fallback[setting])
    }
    if (setting === 'mode') return icon(modes[level - 1][0])
    if (setting === 'times') return level + '×'
    if (setting === 'route')
      return '<svg class="ico routeLines" viewBox="0 0 24 24" aria-hidden="true"><path d="' + routes[level - 1] + '"/></svg>'
    if (setting === 'water' && level > 0) return '<span class="waterLevel">' + levelIcon(setting, level) + '</span>'
    return levelIcon(setting, level)
  }

  function pickSetting(button, room, title, options, current) {
    const setting = button.dataset.setting
    const apply = markings.quickSetting(room.id, setting)
    if (apply == null) return
    window.worldUI?.close()
    document.getElementById('roomPickerName').textContent = room.name
    document.getElementById('roomPickerTitle').textContent = title
    choices.replaceChildren()
    options.forEach((name, index) => {
      const option = document.createElement('button')
      const choice = index + 1
      option.dataset.value = choice
      option.setAttribute('aria-pressed', choice === current)
      if (setting !== 'times')
        option.innerHTML = '<span class="optionIcon" aria-hidden="true">' + settingIcon(setting, choice) + '</span>'
      option.append(name)
      if (choice === current) option.insertAdjacentHTML('beforeend', icon('check'))
      option.onclick = () => {
        picker.close()
        if (choice !== current) apply(choice, room.name + ' · ' + title + ' · ' + name)
      }
      choices.append(option)
    })
    const anchor = button.closest('.roomTag').getBoundingClientRect()
    const map = document.getElementById('map').getBoundingClientRect()
    picker.showModal()
    const { width, height } = picker.getBoundingClientRect()
    const clamp = (n, min, max) => Math.max(min, Math.min(n, max))
    const left = clamp(anchor.left + (anchor.width - width) / 2, map.left + 6, map.right - width - 6)
    const top = anchor.bottom + height + 12 < map.bottom ? anchor.bottom + 6 : anchor.top - height - 6
    picker.style.left = left + 'px'
    picker.style.top = clamp(top, Math.max(6, map.top + 6), Math.min(innerHeight, map.bottom) - height - 6) + 'px'
    const selected = choices.querySelector('[aria-pressed=true]') ?? choices.firstElementChild
    selected.focus({ preventScroll: true })
  }

  function roomTag(room) {
    const tag = document.createElement('div')
    tag.className = 'roomTag'
    const order = visible.settings && room.order > 0 ? '№' + room.order : ''
    if (visible.names || order) {
      const title = document.createElement('button')
      title.className = 'roomTitle'
      const name = visible.names ? deermaRooms.roomLabel(room.name, room.category) : ''
      title.textContent = [order, name].filter(Boolean).join(' ')
      title.setAttribute('aria-label', [room.name, order].filter(Boolean).join(' · '))
      tag.append(title)
    }
    if (visible.settings === false) return tag

    const fields = profile().controls.roomFields
    const current = fields.read(room)
    const quick = document.createElement('div')
    quick.className = 'roomQuick'
    quick.setAttribute('role', 'group')
    quick.setAttribute('aria-label', room.name)
    for (const [setting, label, options] of fields.options()) {
      const button = document.createElement('button')
      const hint = document.createElement('span')
      const choice = options[current[setting] - 1]
      const inactive = (setting === 'fan' && current.mode === 2) || (setting === 'water' && current.mode === 1)
      const title = setting === 'mode' ? tr('Режим уборки') : label
      const description = inactive ? tr('Выкл.') : choice ?? tr('Нет данных')
      button.dataset.setting = setting
      button.setAttribute('aria-haspopup', 'dialog')
      button.setAttribute('aria-label', title + ' · ' + description)
      button.classList.toggle('mutedSetting', inactive || choice == null)
      const level = inactive ? 0 : choice == null ? null : current[setting]
      button.innerHTML = settingIcon(setting, level)
      hint.className = 'roomHint'
      hint.setAttribute('aria-hidden', 'true')
      hint.hidden = true
      button.append(hint)
      button.onpointerenter = button.onfocus = () => showHint(button, hint)
      button.onpointerleave = button.onblur = () => { hint.hidden = true }
      button.onkeydown = event => {
        if (event.key === 'Escape') hint.hidden = true
      }
      button.onclick = event => {
        event.stopPropagation()
        hint.hidden = true
        pickSetting(button, room, title, options, current[setting])
      }
      quick.append(button)
    }
    tag.append(quick)
    return tag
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
