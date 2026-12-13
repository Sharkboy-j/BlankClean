// Selection is by index. Sessions and endpoints stay inside CloudBridge.
window.partnerUI = (() => {
  const panel = $('#partner'),
    form = $('#partnerForm'),
    user = $('#pxUser'),
    pass = $('#pxPass'),
    code = $('#pxCode'),
    submit = $('#pxSubmit'),
    qr = $('#pxQR'),
    list = $('#pxList'),
    country = $('#ecCountry')
  const t = phrase
  const messages = {
    missingSDK: t(
      'Модуль подключения недоступен. Переустановите BlankClean.',
      'Connection module unavailable. Reinstall BlankClean.',
    ),
    login: t(
      'Войти не удалось. Проверьте аккаунт и доступ к сервису.',
      'Sign-in failed. Check your account and the service connection.',
    ),
    expired: t('Сеанс истёк. Войдите заново.', 'Session expired. Sign in again.'),
    unsupported: t(
      'Эта функция недоступна на выбранном роботе.',
      'This feature is unavailable on the selected robot.',
    ),
    mqttOnly: t(
      'В этом аккаунте нет доступа к роботам Eufy через MQTT. Модели только с Tuya пока недоступны.',
      'This account has no Eufy MQTT access. Tuya-only Eufy robots are not supported yet.',
    ),
    missing: t(
      'Сохранённый робот не найден. Выберите его заново.',
      'Saved robot not found. Select it again.',
    ),
    userCode: t(
      'Проверьте код пользователя в разделе «Я → Настройки → Учётная запись и безопасность».',
      'Check the user code under Me → Settings → Account and Security.',
    ),
    approval: t(
      'Подтверждение не получено. Запросите новый QR-код.',
      'No confirmation received. Request a new QR code.',
    ),
    endpoint: t('Этот регион Tuya пока недоступен.', 'This Tuya region is not supported yet.'),
    unreachable: t(
      'Нет подтверждения от робота. Проверьте состояние в приложении производителя.',
      'No response from the robot. Check its status in the manufacturer’s app.',
    ),
  }
  const countries =
    'ru de us gb fr it es ca au at be nl pl pt se ch no dk fi ie cz sk hu ro bg gr hr si ee lv lt ua by kz tr cn tw hk mo sg jp kr in id my nz ph th vn ae il sa za br mx ar cl co'.split(
      ' ',
    )
  const names = new Intl.DisplayNames([bcLocale], { type: 'region' })
  for (const id of countries.sort((a, b) =>
    names.of(a.toUpperCase()).localeCompare(names.of(b.toUpperCase()), bcLocale),
  ))
    country.add(new Option(names.of(id.toUpperCase()), id))
  country.value = bcLanguage === 'ru' ? 'ru' : 'us'
  $('#countryLine span').textContent = t('Страна аккаунта', 'Account country')
  $('#pxPassLine span').textContent = tr('Пароль')
  $('#pxCodeLine span').textContent = tr('Код из письма')
  let challenge = false
  function reset() {
    user.value = pass.value = code.value = ''
    qr.replaceChildren()
    list.replaceChildren()
    challenge = submit.disabled = code.required = form.hidden = user.disabled = false
    $('#pxCodeLine').hidden = qr.hidden = $('#pxAgain').hidden = true
    if (isPartner(tab)) configure(tab)
  }
  function configure(service) {
    panel.hidden = !isPartner(service)
    if (panel.hidden) return
    const tuya = service === 'tuya'
    $('#countryLine').hidden = service !== 'ecovacs'
    $('#pxPassLine').hidden = tuya
    $('#pxUserLine').hidden = false
    pass.required = !tuya
    user.required = true
    user.type = tuya ? 'text' : 'email'
    user.maxLength = tuya ? 64 : 254
    user.placeholder = tuya ? '' : 'name@example.com'
    $('#pxUserLine span').textContent = tuya
      ? t('Код пользователя', 'User code')
      : t('Электронная почта', 'Email')
    submit.textContent = tuya ? tr('Получить QR-код') : tr('Войти и найти роботов')
    $('#pxNote').textContent =
      {
        tuya: t(
          'В Smart Life или Tuya Smart откройте «Я → Настройки → Учётная запись и безопасность». При подтверждении Tuya покажет Home Assistant. Разрешение может включать все устройства дома. BlankClean показывает только пылесосы.',
          'In Smart Life or Tuya Smart, go to Me → Settings → Account and Security. Tuya will show Home Assistant for this sharing channel. Access may include all home devices. BlankClean lists only vacuums.',
        ),
        ecovacs: t(
          'Выберите страну регистрации в ECOVACS HOME. Для входа может понадобиться код из письма. Поддерживаются совместимые DEEBOT.',
          'Choose your ECOVACS HOME account country. You may need an email code. Compatible DEEBOT models only.',
        ),
        eufy: t(
          'Войдите с аккаунтом Eufy Clean. Поддерживаются роботы с MQTT и новым протоколом команд. Модели только с Tuya пока недоступны.',
          'Use your Eufy Clean account. Only MQTT robots with the newer command protocol are supported. Tuya-only models are not supported yet.',
        ),
      }[service] +
      t(
        ' Команды идут через облако. Карты пока недоступны.',
        ' Commands use the cloud. Maps are not available yet.',
      )
  }
  function show(info) {
    $('#pxAgain').hidden = false
    if (info.codeSent || info.qr) {
      challenge = true
      user.value = pass.value = ''
      user.required = pass.required = false
      $('#pxPassLine').hidden = $('#pxUserLine').hidden = $('#countryLine').hidden = true
      submit.disabled = false
      if (info.qr) {
        const image = new Image()
        image.alt = 'Smart Life / Tuya QR'
        image.src = 'data:image/png;base64,' + info.qr
        qr.replaceChildren(image)
        qr.hidden = false
        submit.textContent = t('Я подтвердил вход', 'I approved sign-in')
        response(
          t(
            'Отсканируйте код в Smart Life или Tuya Smart и подтвердите доступ.',
            'Scan with Smart Life or Tuya Smart and approve access.',
          ),
        )
      } else {
        $('#pxCodeLine').hidden = false
        code.required = true
        code.focus()
        submit.textContent = tr('Войти и найти роботов')
        response(t('Введите код из письма ECOVACS.', 'Enter the code from ECOVACS.'))
      }
      return
    }
    qr.replaceChildren()
    form.hidden = true
    user.value = ''
    const devices = info.devices || []
    response(
      devices.length
        ? t('Выберите робота, чтобы проверить связь.', 'Select a robot to check its connection.')
        : t(
            'Совместимых роботов не найдено. Проверьте аккаунт и приложение.',
            'No compatible robots found. Check your account and app.',
          ),
    )
    devices.forEach((unit, index) => {
      const row = document.createElement('button'),
        title = document.createElement('strong'),
        detail = document.createElement('small')
      row.type = 'button'
      title.textContent = unit.name
      detail.textContent = unit.supported
        ? vendorName(tab) + ' · ' + unit.model
        : tr('Нет профиля для этой модели')
      row.append(ease.thumb(tab + '.vacuum.' + unit.model), title, detail)
      if (unit.supported) row.onclick = () => pair(info.provider, index)
      else {
        row.dataset.unsupported = '1'
        row.disabled = true
      }
      list.append(row)
    })
  }
  form.onsubmit = async (e) => {
    e.preventDefault()
    if (authBusy || submit.disabled || privacyUI.blocked || !isPartner(tab)) return
    const epoch = ++authVersion,
      service = tab
    submit.disabled = true
    response(t('Подключаюсь к ', 'Connecting to ') + vendorName(service) + '…')
    try {
      const request = challenge
        ? invoke('partner_verify', { service, code: code.value.trim() })
        : invoke('partner_begin', {
            service,
            account: user.value.trim(),
            password: service === 'tuya' ? '' : pass.value,
            region: service === 'ecovacs' ? country.value : '',
          })
      pass.value = code.value = ''
      await request
      if (epoch === authVersion) readQR(epoch)
    } catch (error) {
      if (epoch === authVersion) {
        cancelQR()
        ease.failure(error, service)
      }
    }
  }
  $('#pxAgain').onclick = () => changeTab(tab)
  return { configure, show, reset, message: (key) => messages[key] || messages.login }
})()
