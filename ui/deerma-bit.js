const deermaBit = (() => {
  const t = (ru, en) => (bcLanguage === 'ru' ? ru : en)
  // Третий столбец — код успешного события 7.1, следующий код означает ошибку.
  const tests = [
    [1, t('Приводные колёса', 'Drive wheels'), 1],
    [2, tr('Боковая щётка'), 3],
    [3, t('Водяной насос', 'Water pump'), 5],
    [4, tr('Основная щётка'), 7],
    [5, t('Вентилятор', 'Fan'), 9],
    [6, t('Мотор салфеток', 'Mop motor'), 11],
    [7, t('Датчики падения', 'Cliff sensors'), 13],
    [8, t('Инерциальный модуль', 'Inertial module') + ' (IMU)', 15],
    [9, t('Датчик пылесборника', 'Dustbin sensor'), 17],
    [10, t('Датчик Холла салфеток', 'Mop Hall sensor'), 19],
    [11, t('Бампер', 'Bumper'), 21],
    [12, t('Передний датчик', 'Front sensor'), 23],
    [13, t('Боковой датчик', 'Side sensor'), 25],
    [14, t('Ультразвуковой датчик', 'Ultrasonic sensor'), 27],
    [15, tr('Зарядка'), 29],
    [24, t('Лидар', 'LiDAR') + ' (LDS)', 41],
  ]
  const calibrations = [
    [17, t('Лидар', 'LiDAR'), 31],
    [18, 'IMU', 33],
    [19, t('Передний лазер', 'Front laser'), 35],
    [22, t('Боковой лазер', 'Side laser'), 37],
    [23, t('Лазер AI', 'AI laser'), 39],
  ]

  function service(root, { section, element, button, valid, call, unit, result }) {
    if (['bitTest', 'enterBitMode', 'quitBitMode'].every(supports) === false) return
    const box = section(root, t('Инженерная диагностика · BIT', 'Service diagnostics · BIT'))
    const status = element('p'), report = element('p')
    status.setAttribute('role', 'status')
    report.setAttribute('role', 'status')
    const warning = t('Для сервисных специалистов. Робот может начать движение, включить щётки или насос. Подготовьте место по инструкции производителя и оставайтесь рядом.',
      'For service technicians. Wheels, brushes or the pump may start. Follow the manufacturer’s setup instructions and stay with the robot.')
    const caution = t('Калибровка может изменить точность навигации. Нужны сервисная инструкция и соответствующее оборудование.',
      'Calibration can affect navigation accuracy. Follow the service procedure and use the required equipment.')
    let session, timer, generation = 0
    const enter = button(t('Войти в BIT', 'Enter BIT'), () => execute('enterBitMode', enter.textContent, warning))
    const exit = button(t('Выйти из BIT', 'Exit BIT'), () => execute('quitBitMode', exit.textContent,
      t('Отправить команду выхода из сервисного режима?', 'Send the command to leave service mode?')))
    const panel = element('div')
    box.append(element('p', warning), status, enter, exit, panel, report)
    for (const [items, isCalibration, title] of [
      [tests, false, t('Проверка узла', 'Component test')],
      [calibrations, true, t('Калибровка', 'Calibration')],
    ]) {
      const area = isCalibration ? section(panel, title) : panel
      if (isCalibration) area.append(element('p', caution))
      const pick = element('select')
      pick.setAttribute('aria-label', title)
      for (const [id, name] of items) pick.add(new Option(name, id))
      const run = button(title, () => {
        const [id, name, success] = items[pick.selectedIndex]
        execute('bitTest', title + ' · ' + name, isCalibration ? caution : warning,
          { id, calibration: isCalibration, session }, { name, success })
      })
      const row = element('div')
      row.className = 'serviceRow'
      row.append(pick, run)
      area.append(row)
    }

    function show(state) {
      clearTimeout(timer)
      if (state?.active !== true || state.exitFailed || state.started) session = null
      enter.hidden = state?.active === true
      panel.hidden = !session
      if (state?.exitFailed) {
        status.textContent = t('Выход из BIT не подтверждён. Проверьте робот и нажмите «Выйти из BIT».',
          'BIT exit was not confirmed. Check the robot and select Exit BIT.')
      } else if (state?.active) {
        status.textContent = state.started
          ? t('Операция запущена. Запрос выхода через 20 секунд.', 'Operation started. Exit requested after 20 seconds.')
          : session
            ? t('Выберите одну операцию в течение 45 секунд.', 'Choose one operation within 45 seconds.')
            : t('BIT уже открыт. Доступен выход из режима.', 'BIT is already open. You can exit the mode.')
        timer = setTimeout(refresh, state.started ? 21000 : session ? 46000 : 4000)
      } else {
        status.textContent = t('Сеанс BIT в BlankClean не открыт.', 'No active BIT session in BlankClean.')
      }
    }
    async function refresh() {
      if (valid() === false) return
      const request = generation
      try {
        const state = await call('bitState', {})
        if (valid() && request === generation) {
          show(state)
          if (state.active && state.started && state.exitFailed !== true) {
            clearTimeout(timer)
            timer = setTimeout(refresh, 2000)
          }
        }
      } catch {
        if (valid() && request === generation) status.textContent = t('Проверьте выход из BIT.', 'Check that BIT has stopped.')
      }
    }
    async function watch(started, { name, success }, request) {
      const current = () => valid() && request === generation
      report.textContent = name + ' · ' + t('Результат не подтверждён.', 'Result not confirmed.')
      for (const delay of [3500, 6500, 11000]) {
        await new Promise(resolve => setTimeout(resolve, delay))
        if (current() === false || data.hasCloud !== true || window.privacyUI?.blocked) return
        try {
          const { events } = await invoke('deerma_cloud', { unit, op: 'bitResults', key: '' })
          if (current() === false) return
          const match = events.find(event => event.timestamp >= started && event.timestamp <= started + 20 &&
            (event.code === success || event.code === success + 1))
          if (match) {
            report.textContent = name + ' · ' + (match.code === success
              ? t('Успешно', 'Passed') : t('Ошибка', 'Failed'))
            return
          }
        } catch { return }
      }
    }
    async function execute(op, title, description, args = {}, test) {
      const ready = () => valid() && online && !busy && !awaiting && !authBusy && !box.inert
      if (ready() === false || (await confirmAction(title + '?', description)) !== true || ready() === false) return
      if (op === 'bitTest' && (!session || args.session !== session)) return
      box.inert = true
      clearTimeout(timer)
      generation++
      try {
        const reply = await call(op, { ...args, confirmed: true })
        if (valid() === false) return
        session = reply.session
        if (op === 'enterBitMode') report.textContent = ''
        if (test) {
          show({ active: true, started: true })
          watch(reply.started, test, generation)
        } else show(reply)
      } catch (error) {
        if (valid()) {
          session = null
          panel.hidden = true
          report.textContent = localizedError(error)
          await refresh()
        }
      } finally {
        box.inert = false
      }
    }
    show(result.bit)
  }
  return { service }
})()
