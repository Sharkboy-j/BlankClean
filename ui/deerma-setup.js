const deermaSetup = (() => {
  const t = (ru, en) => (bcLanguage === 'ru' ? ru : en)
  let unit, page = 0

  function service(root, { section, element, button, valid }) {
    if (unit !== data.unit) {
      unit = data.unit
      page = 0
    }
    const box = section(root, t('Первоначальная настройка', 'Initial setup'))
    const body = element('div')
    const heading = element('p')
    heading.setAttribute('role', 'status')
    const nav = element('div')
    nav.className = 'serviceRow'
    const back = button(t('Назад', 'Back'), () => show(page - 1))
    const next = button('', () => {
      if (page + 1 < steps.length) show(page + 1)
      else {
        box.open = false
        show(0)
      }
    })
    nav.append(back, next)
    box.append(heading, body, nav)

    function link(id, title) {
      const target = root.querySelector('#' + id)
      if (target) body.append(button(title, () => {
        if (valid() === false) return
        target.open = true
        target.querySelector('summary').focus()
        target.scrollIntoView({ block: 'nearest' })
      }))
    }
    function pane(name, title, focus) {
      const tab = $('[data-pane=' + name + ']')
      if (tab.hidden) return
      body.append(button(title, () => {
        if (valid() === false || busy) return
        tab.click()
        const field = $(focus)
        field?.focus()
        field?.scrollIntoView({ block: 'center' })
      }))
    }
    function settings(keys) {
      const fields = keys.map(key => $('#set-' + key)).filter(field => field && field.disabled === false)
      if (fields.length === 0) return
      const grid = element('div')
      grid.className = 'tuneGrid'
      for (const field of fields) {
        const label = field.closest('label').cloneNode(true)
        const draft = label.querySelector('select, input')
        draft.removeAttribute('id')
        draft.value = field.value
        draft.checked = field.checked
        draft.onchange = () => {
          if (valid() === false) return
          if (field.type === 'checkbox') field.checked = draft.checked
          else field.value = draft.value
        }
        grid.append(label)
      }
      body.append(grid)
    }
    const steps = [
      [t('Дом и карты', 'Home and maps'), () => {
        body.append(element('p', t('Установите робот на станцию. Включите сохранение карт, а для нескольких этажей — многоэтажный режим.',
          'Place the robot on its dock. Enable map storage and, if needed, multiple floors.')))
        settings(['saveMap', 'multiFloor'])
      }],
      [t('Уборка и препятствия', 'Cleaning and obstacles'), () => {
        settings(['aiAvoid', 'pets', 'autoLight', 'carpet', 'boost'])
        body.append(element('p', t('Настройки первых двух шагов остаются в черновике. На вкладке «Пылесос» проверьте все изменения и нажмите «Применить». Затем снова откройте мастер.',
          'The first two steps edit a draft. Review all changes under Vacuum and choose Apply. Then reopen this guide.')))
        pane('tune', t('Проверить настройки', 'Review settings'), '#applySettings')
      }],
      [t('Голос и карта', 'Voice and map'), () => {
        link('deermaVoice', t('Выбрать голос робота', 'Choose robot voice'))
        body.append(element('p', data.floorSaved
          ? t('Карта сохранена. Проверьте названия и режимы комнат.', 'Map saved. Review room names and cleaning settings.')
          : t('Перед построением карты откройте двери и уберите провода. В «Заданиях» выберите быстрое построение карты. Дождитесь возвращения на базу и проверьте сохранение карты.',
            'Open doors and clear loose cables. Select Quick mapping under Tasks. Once the robot returns to the dock, check that the map was saved.')))
        if (supports('fastMap')) pane('jobs', t('Перейти к заданиям', 'Open tasks'), '#extraJobs button')
        link('deermaMaps', t('Открыть карты и комнаты', 'Open maps and rooms'))
      }],
      [t('Прошивка', 'Firmware'), () => {
        if (data.fw) body.append(element('p', t('Текущая версия · ', 'Current version · ') + data.fw))
        if (data.hasCloud && window.privacyUI?.blocked !== true)
          link('deermaHistory', t('Перейти к проверке обновлений', 'Open update checks'))
        body.append(element('p', t('В Xiaomi Home на телефоне откройте робот → «…» → «Обновление прошивки». Если обновление доступно, установите его по подсказкам Xiaomi Home. Оставьте робот на зарядке.',
          'On your phone, open Xiaomi Home → robot → … → Firmware update. If an update is available, follow the prompts in Xiaomi Home and keep the robot charging.')))
      }],
      [t('Совместный доступ', 'Sharing'), () => {
        body.append(element('p', t('Владелец может открыть Xiaomi Home → робот → «…» → «Поделиться устройством», выбрать аккаунт получателя и отправить приглашение. Получатель принимает его в Xiaomi Home. Доступ к BlankClean оформляется отдельно.',
          'The owner can open Xiaomi Home → robot → … → Share device, select the recipient’s account and send an invitation. The recipient accepts it in Xiaomi Home. Access to BlankClean is separate.')))
      }],
    ]
    function show(index) {
      page = index
      heading.textContent = (page + 1) + ' / ' + steps.length + ' · ' + steps[page][0]
      body.replaceChildren()
      steps[page][1]()
      back.disabled = page === 0
      next.textContent = page + 1 < steps.length ? t('Далее', 'Next') : t('Готово', 'Done')
    }
    box.ontoggle = () => {
      if (box.open && valid()) show(page)
    }
  }
  return { service }
})()
