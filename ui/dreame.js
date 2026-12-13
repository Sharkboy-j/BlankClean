// Only the submitted login travels over the native pipe. Robot choices use array indices.
window.dreameUI = (() => {
  const form = $('#dhForm'),
    picker = $('#dhPicker'),
    password = $('#dhPassword')
  const submit = $('#dhSubmit'),
    account = $('#dhAccount')
  const region = $('#dhRegion')
  const options = [...region.options]
  const intro = $('#dreame .dhIntro p'),
    families = intro.textContent
  const note = $('#dreame .note'),
    original = note.textContent
  const regions = { dreame: bcLanguage === 'ru' ? 'ru' : 'eu', mova: 'eu' }
  region.onchange = () => {
    regions[tab] = region.value
  }
  function configure(method) {
    const mova = method === 'mova'
    const vendor = mova ? 'MOVAhome' : 'Dreamehome'
    $('#dreame h3').firstChild.textContent = vendor + ' '
    intro.textContent = mova ? 'P10 · P50 · V50 · V70 · Z50 · Z60 · Z70 · MOBIUS 60' : families
    note.textContent = mova
      ? phrase(
          'Используйте аккаунт MOVAhome. Карты, команды и статус передаются через облако MOVA. Для автовхода сохраняется токен сеанса. Пароль не сохраняется.',
          'Use your MOVAhome account. Maps, commands and status use the MOVA cloud. Auto sign-in stores a session token. Your password is never saved.',
        )
      : original
    account.parentNode.firstChild.textContent = tr('Логин ' + vendor)
    region.replaceChildren(...options.filter((o) => !mova || !['ru', 'by'].includes(o.value)))
    region.value = regions[method]
  }
  function reset() {
    account.value = password.value = ''
    form.hidden = false
    picker.hidden = true
    submit.disabled = false
    $('#dhList').replaceChildren()
  }
  function show(devices) {
    form.hidden = true
    picker.hidden = false
    response(
      devices.length
        ? phrase('Выберите робота, чтобы прочитать его состояние.', 'Select a robot to read its status.')
        : phrase('Роботов нет. Проверьте регион аккаунта.', 'No robots found. Check your account region.'),
    )
    devices.forEach((d, index) => {
      const button = document.createElement('button')
      const title = document.createElement('strong'),
        detail = document.createElement('small')
      const supported = d.supported && Object.hasOwn(tab === 'mova' ? movaModels : homeModels, d.model)
      title.textContent = d.name || d.model
      detail.textContent =
        (supported ? homeModels[d.model].name : tr('Нет профиля для этой модели')) + ' · ' + d.model
      button.append(ease.thumb(d.model), title, detail)
      if (!supported) {
        button.disabled = true
        button.dataset.unsupported = '1'
      } else button.onclick = () => pair(tab, index)
      $('#dhList').append(button)
    })
  }
  form.onsubmit = async (e) => {
    e.preventDefault()
    if (privacyUI.blocked || authBusy || submit.disabled || !['dreame', 'mova'].includes(tab)) return
    const epoch = ++authVersion,
      method = tab
    submit.disabled = true
    response(phrase('Получаю список из ', 'Getting devices from ') + vendorName(method + 'home') + '…')
    try {
      const request = invoke(method + '_begin', {
        region: $('#dhRegion').value,
        account: account.value.trim(),
        password: password.value,
      })
      password.value = ''
      await request
      if (epoch === authVersion) readQR(epoch)
    } catch (error) {
      if (epoch === authVersion) {
        cancelQR()
        ease.failure(error, method)
      }
    }
  }
  $('#dhAgain').onclick = () => changeTab(tab)
  return { reset, show, configure }
})()
