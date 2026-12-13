const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    for (const [service, model, id] of [
      ['trouver', 'trouver.vacuum.r2475r', 'tr'],
      ['eufy', 'T2351', 'eu'],
      ['ecovacs', 'rvo6ev', 'ec'],
      ['tuya', 'testproduct', 'ty'],
    ]) {
      const errors = []
      const p = await b.newPage({
        locale: ['ecovacs', 'trouver'].includes(service) ? 'ru-RU' : 'en-US',
        viewport: { width: 980, height: 642 },
      })
      p.setDefaultTimeout(7500)
      p.on('pageerror', (e) => errors.push(e.message))
      await p.addInitScript(
        ({ service, model, id }) => {
          const unit = id + '0123456789abcdef'
          const robot = {
            unit,
            model,
            provider: service,
            battery: 83,
            status: 2,
            hasCloud: service === 'trouver',
            cloud: false,
            rooms: [],
            faults: [1],
            commands: ['start', 'resume', 'home', 'pause', 'stop'],
            reported: ['status', 'battery', 'faults'],
          }
          const choices = {
            provider: service,
            devices: [
              { name: 'Robot', model, supported: true },
              { name: '<img onerror=alert()>', model: 'unknown', supported: false },
            ],
          }
          let reply = null,
            local = false
          window.calls = []
          window.__TAURI__ = {
            core: {
              invoke: async (op, a = {}) => {
                calls.push(op)
                if (op === 'cloud_privacy') {
                  if (a.blocked != null) local = a.blocked
                  return { blocked: local, login: 0, maps: 0 }
                }
                if (op === 'cancel') reply = null
                if (op === 'trouver_begin' || op === 'partner_begin') {
                  if (
                    (a.service || 'trouver') !== service ||
                    a.password !== (service === 'tuya' ? '' : 'synthetic-pw') ||
                    local
                  )
                    throw 'wrong provider'
                  reply =
                    service === 'tuya'
                      ? {
                          provider: service,
                          qr: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
                        }
                      : service === 'ecovacs'
                        ? { provider: service, codeSent: true }
                        : choices
                }
                if (op === 'partner_verify') {
                  if (a.service !== service || a.code !== (service === 'ecovacs' ? '045678' : ''))
                    throw 'wrong verification'
                  reply = choices
                }
                if (op === 'qr_read') return reply
                if (op === 'pair') {
                  if (a.method === 'saved' && a.slot === unit) window.restored = true
                  else if (a.method !== service || !a.save || a.index !== 0) throw 'wrong slot'
                  return { ...robot, slot: unit }
                }
                if (op === 'device') {
                  if (a.unit !== unit) throw 'wrong target'
                  if (a.op === 'refresh' || a.op === 'poll') return { ...robot }
                  if (a.op === 'start') robot.status = 4
                }
                if (op === 'map_access') robot.cloud = a.enabled
              },
            },
          }
        },
        { service, model, id },
      )
      await p.goto(pathToFileURL('ui/index.html').href)
      const click = (sel) => p.locator(sel).click()
      await click('#connect')
      assert.equal(await p.locator('#tabs button:visible').count(), 9)
      assert(await p.locator('#modal').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
      await click('[data-tab=' + service + ']')
      const dh = service === 'trouver'
      await p.fill(dh ? '#dhAccount' : '#pxUser', service === 'tuya' ? 'A1234' : 'fake@example.invalid')
      if (service !== 'tuya') await p.fill(dh ? '#dhPassword' : '#pxPass', 'synthetic-pw')
      await click(dh ? '#dhSubmit' : '#pxSubmit')
      if (service === 'tuya') {
        await p.waitForSelector('#pxQR img')
        await click('#pxSubmit')
      }
      if (service === 'ecovacs') {
        await p.fill('#pxCode', '045678')
        await click('#pxSubmit')
      }
      const list = dh ? '#dhList' : '#pxList'
      await p.waitForSelector(list + ' button')
      assert.equal(await p.inputValue(dh ? '#dhPassword' : '#pxPass'), '')
      assert.equal(await p.locator(list + ' button:disabled').count(), 1)
      assert.equal(await p.locator(list + ' img').count(), 0)
      await click(list + ' button:first-child')
      await p.waitForFunction(() => !demo && online && savedLogin)
      assert.equal(await p.evaluate(() => data.provider), service)
      assert.equal(await p.isVisible('[data-page=map]'), dh)
      assert.equal(await p.isVisible('[data-page=remote]'), false)
      assert(!(await p.evaluate(() => JSON.stringify(localStorage).includes('synthetic-pw'))))
      await click('#connect')
      assert.equal(await p.isVisible('#mapSwitch'), dh)
      await click('#close')
      await p.reload()
      await p.waitForFunction(() => window.restored && !demo && online && savedLogin)
      assert.equal(await p.evaluate(() => profile().kind), service)
      await click('#connect')
      await click('#addAnother')
      await click('[data-tab=' + service + ']')
      if (service !== 'tuya') await p.fill(dh ? '#dhPassword' : '#pxPass', 'synthetic-pw')
      await click('[data-tab=nearby]')
      assert.equal(await p.inputValue(dh ? '#dhPassword' : '#pxPass'), '')
      assert.deepEqual(errors, [])
      console.log('PASS', service, 'login, picker, capabilities, restore, cancel')
      await p.close()
    }
  } finally {
    await b.close()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
