const deermaEvents = (() => {
  const t = (ru, en) => bcLanguage === 'ru' ? ru : en
  let state = 'off', session, next = 0, pending = false, lastMap = 0, lastStatus = 0
  function label() {
    if (state === 'online') return t('События Xiaomi Home подключены.', 'Xiaomi Home events connected.')
    if (state === 'connecting') return t('Подключение событий Xiaomi Home…', 'Connecting to Xiaomi Home events…')
    if (state === 'failed') return t('Канал событий недоступен. Работает опрос.', 'Events unavailable. Polling is active.')
    return t('Работает опрос. Для событий нужен отдельный доступ Xiaomi OAuth.',
      'Polling is active. Events require separate Xiaomi OAuth access.')
  }
  async function check() {
    if (session !== version) {
      session = version
      next = lastMap = lastStatus = 0
      state = 'off'
    }
    const now = performance.now()
    if (pending || now < next || demo || authBusy || data?.hasCloud !== true ||
        profile()?.map !== 'deerma' || window.privacyUI?.blocked) return
    const unit = data.unit, epoch = version
    const active = () => epoch === version && data.unit === unit && !window.privacyUI?.blocked && data.hasCloud
    pending = true
    try {
      const events = await invoke('deerma_cloud', { unit, op: 'events', key: '' })
      if (!active()) return
      state = events?.state || 'off'
      if (state !== 'online') return
      const notice = events.message && deermaAlerts.notice(events.message)
      if (notice && events.message !== data.deviceMessage) toast(notice)
      if (events.status && now >= lastStatus + 2000) {
        lastStatus = now
        poll()
      }
      if (events.map && data.cloud && !mapBusy && now >= lastMap + 1800) {
        lastMap = now
        refreshMap()
      }
    } catch {
      if (active()) state = 'failed'
    } finally {
      pending = false
      if (active()) {
        next = state === 'off' ? Infinity : performance.now() + (state === 'failed' ? 60000 : 800)
        const text = $('#deermaEvents')
        if (text && text.textContent !== label()) text.textContent = label()
      }
    }
  }
  setInterval(check, 1000)
  return { label }
})()
