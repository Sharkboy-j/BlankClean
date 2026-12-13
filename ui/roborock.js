// Only the native helper receives the one-time code. The picker sends an index.
window.roborockUI = (() => {
  const form = $('#rrForm'),
    email = $('#rrEmail'),
    code = $('#rrCode'),
    submit = $('#rrSubmit')
  function reset() {
    email.value = code.value = ''
    email.disabled = submit.disabled = false
    code.required = false
    form.hidden = false
    $('#rrVerify').hidden = $('#rrAgain').hidden = true
    $('#rrList').replaceChildren()
    submit.textContent = tr('Получить код на почту')
  }
  function show(info) {
    $('#rrAgain').hidden = false
    if (info.codeSent) {
      email.disabled = true
      submit.disabled = $('#rrVerify').hidden = false
      code.required = true
      code.focus()
      submit.textContent = tr('Войти и найти роботов')
      response(phrase('Введите код из письма Roborock.', 'Enter the code from the Roborock email.'))
      return
    }
    form.hidden = true
    email.value = ''
    response(
      info.devices.length
        ? phrase('Выберите робота. Карты доступны для V1.', 'Choose a robot. Maps are available for V1.')
        : phrase(
            'Роботов нет. Проверьте аккаунт в приложении Roborock.',
            'No robots found. Check the account in the Roborock app.',
          ),
    )
    info.devices.forEach((device, index) => {
      const button = document.createElement('button'),
        title = document.createElement('strong'),
        detail = document.createElement('small')
      title.textContent = device.name || device.model
      detail.textContent =
        device.model +
        ' · ' +
        (device.supported
          ? device.protocol === 'B01'
            ? 'Roborock B01'
            : 'Roborock V1'
          : tr('Нет профиля для этой модели'))
      button.append(ease.thumb(device.model), title, detail)
      if (device.supported) button.onclick = () => pair('roborock', index)
      else {
        button.disabled = true
        button.dataset.unsupported = '1'
      }
      $('#rrList').append(button)
    })
  }
  form.onsubmit = async (e) => {
    e.preventDefault()
    if (privacyUI.blocked || authBusy || submit.disabled || tab !== 'roborock') return
    const epoch = ++authVersion
    submit.disabled = true
    response(
      code.required
        ? phrase('Получаю список роботов…', 'Getting robots…')
        : phrase('Запрашиваю код у Roborock…', 'Requesting a code from Roborock…'),
    )
    try {
      const pending = code.required
        ? invoke('roborock_verify', { code: code.value.trim() })
        : invoke('roborock_begin', { account: email.value.trim() })
      code.value = ''
      await pending
      if (epoch === authVersion) readQR(epoch)
    } catch (error) {
      if (epoch === authVersion) {
        cancelQR()
        ease.failure(error, 'roborock')
      }
    }
  }
  $('#rrAgain').onclick = () => changeTab('roborock')
  return { reset, show }
})()
