const bcLanguage = (() => {
  try {
    const saved = localStorage.getItem('bc.language')
    if (saved === 'ru' || saved === 'en') return saved
    if (Object.keys(localStorage).some((k) => k.startsWith('bc.') || k.startsWith('bc5.'))) return 'ru'
  } catch {}
  return navigator.language?.startsWith('ru') ? 'ru' : 'en'
})()
// Remember the first-run locale before other preferences make this look like a legacy setup.
try {
  if (!localStorage.getItem('bc.language')) localStorage.setItem('bc.language', bcLanguage)
} catch {}
const bcLocale = bcLanguage === 'ru' ? 'ru-RU' : 'en-US'
const areaSystem = (() => {
  try {
    if (localStorage.getItem('bc.areaUnit') === 'imperial') return 'imperial'
  } catch {}
  return 'metric'
})()
const areaFactor = areaSystem === 'imperial' ? 1 / 0.3048 ** 2 : 1
const areaUnit = areaSystem === 'imperial' ? 'ft²' : bcLanguage === 'ru' ? 'м²' : 'm²'
function areaText(meters, maximumFractionDigits = 1) {
  return (meters * areaFactor).toLocaleString(bcLocale, { maximumFractionDigits }) + ' ' + areaUnit
}
const macOS = !/Windows|Linux/.test(navigator.userAgent)
function tr(text) {
  if (typeof text !== 'string') return text
  const key = text.trim().replace(/\s+/g, ' ')
  let result = text
  if (bcLanguage === 'en' && Object.hasOwn(english, key)) {
    result = text.replace(text.trim(), () => english[key])
  }
  if (!macOS) {
    result = result
      .replaceAll('⌘C', 'Ctrl+C')
      .replaceAll('в macOS', 'в настройках системы')
      .replaceAll('в Связке ключей Mac', 'в системном хранилище')
      .replaceAll('к Связке ключей', 'к системному хранилищу')
      .replaceAll('в Связке ключей', 'в системном хранилище')
      .replaceAll('Из Связки ключей', 'Сохранённый вход')
      .replaceAll('из Связки ключей', 'из системного хранилища')
      .replaceAll('на Mac.', 'на компьютере.')
      .replaceAll('на этом Mac', 'на этом компьютере')
      .replaceAll('на Mac', 'на компьютере')
      .replaceAll('с Mac', 'с компьютера')
      .replaceAll('Mac и робот', 'Компьютер и робот')
  }
  return result
}
function localizedError(value) {
  const message = String(value)
  if (message === 'dock.wait')
    return phrase(
      'Возврат заблокирован. Проверьте состояние и положение робота в Dreamehome.',
      'Dock request blocked. Check the robot’s state and location in Dreamehome.',
    )
  if (message === 'remote.unconfirmed')
    return phrase(
      'Остановка не подтверждена. Проверьте робота и остановите его вручную.',
      'Stop unconfirmed. Check the robot and stop it manually.',
    )
  if (message.startsWith('partner.') && window.partnerUI) return window.partnerUI.message(message.slice(8))
  if (bcLanguage === 'en' && message.includes('TROUVER'))
    return tr(message.replace('TROUVER', 'Dreamehome')).replace('Dreamehome', 'TROUVER')
  if (bcLanguage === 'en') {
    for (const [re, key, slot] of [
      [
        /^Ошибка miIO (-?\d+)\. Проверьте состояние робота\.$/,
        'Ошибка miIO {code}. Проверьте состояние робота.',
        '{code}',
      ],
      [/^Команда отклонена, код (-?\d+)\.$/, 'Команда отклонена, код {c}.', '{c}'],
      [
        /^Для (.+) пока нет проверяемого профиля команд\. Управление отключено\.$/,
        'Для {} пока нет проверяемого профиля команд. Управление отключено.',
        '{}',
      ],
    ]) {
      const m = message.match(re)
      if (m) return tr(key).replace(slot, () => m[1])
    }
  }
  return tr(message)
}
// Translate static content exactly once, before inserting any user input, names or robot data.
;(() => {
  document.documentElement.lang = bcLanguage
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  let node
  while ((node = walker.nextNode())) {
    if (!node.parentElement.closest('script,style,#language') && /[а-яё]/i.test(node.data))
      node.data = tr(node.data)
  }
  for (const element of document.querySelectorAll('[title],[placeholder],[aria-label],[alt]')) {
    for (const attr of ['title', 'placeholder', 'aria-label', 'alt']) {
      if (element.hasAttribute(attr)) element.setAttribute(attr, tr(element.getAttribute(attr)))
    }
  }
  const picker = document.getElementById('language')
  picker.value = bcLanguage
  const units = document.getElementById('areaUnits')
  document.querySelector('#areaBar label').textContent = bcLanguage === 'ru' ? 'Единицы площади' : 'Area units'
  units.options[0].textContent = bcLanguage === 'ru' ? 'м²' : 'm²'
  units.value = areaSystem
  picker.onchange = units.onchange = (event) => {
    const language = event.target === picker
    const result = document.getElementById('languageResult')
    result.hidden = false
    try {
      localStorage.setItem(language ? 'bc.language' : 'bc.areaUnit', event.target.value)
    } catch {
      result.textContent = language ? tr('Не удалось сохранить язык.') :
        phrase('Не удалось сохранить единицы площади.', 'Could not save area units.')
      event.target.value = language ? bcLanguage : areaSystem
      return
    }
    if (picker.value === bcLanguage && units.value === areaSystem) {
      result.hidden = true
      return
    }
    const temporary = [...fleet.bots.values()].some((b) => b.live && !b.slot)
    if (
      temporary ||
      (!demo && (!savedLogin || !autoEnabled() || running())) ||
      armed ||
      busy ||
      awaiting ||
      authBusy ||
      atlas.editing ||
      atlas.showingHistory
    ) {
      result.textContent = units.value === areaSystem ? tr('Язык изменится при следующем запуске.') :
        phrase('Настройки применятся при следующем запуске.', 'Settings will apply at next launch.')
      return
    }
    location.reload()
  }
})()
