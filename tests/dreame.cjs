const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    for (const locale of ['ru-RU', 'en-US']) {
      const p = await b.newPage({
        locale,
        viewport: locale === 'ru-RU' ? { width: 1200, height: 775 } : { width: 935, height: 640 },
      })
      const errors = []
      p.setDefaultTimeout(4500)
      p.on('pageerror', (e) => {
        errors.push(String(e))
        console.error(e)
      })
      await p.addInitScript(() => {
        let local = false
        const model = 'dreame.vacuum.r502ka'
        const robot = {
          provider: 'dreamehome',
          unit: 'dh0123456789abcdef',
          model,
          mqtt: true,
          status: 9,
          battery: 93,
          area: 1200,
          time: 1140,
          faults: [],
          rooms: [],
          cloud: false,
          hasCloud: true,
          fan: 2,
          water: 2,
          mode: 3,
          dock: 0,
          brush: 81,
          brushHours: 220,
          side: 57,
          filter: 36,
          mop: 43,
          detergent: 79,
        }
        window.activityCalls = []
        window.__TAURI__ = {
          core: {
            invoke: async (op, a = {}) => {
              if (op === 'cloud_privacy') {
                if (a.blocked != null) local = a.blocked
                return { blocked: local, login: 0, maps: 0, dreame: 4 }
              }
              if (op === 'dreame_begin') {
                if (a.account !== 'user@example.invalid' || a.password !== 'synthetic-pass' || local)
                  throw Error('unexpected login')
                if (window.failLogin) throw 'Проверьте аккаунт и регион Dreamehome.'
                return
              }
              if (op === 'qr_read')
                return {
                  provider: 'dreamehome',
                  devices: [
                    { name: 'Robot', model, supported: true },
                    { name: '<img src=x>', model: 'dreame.vacuum.r5039x', supported: false },
                  ],
                }
              if (op === 'pair') {
                if (a.method === 'saved') {
                  if (a.slot !== robot.unit || local) throw 'Нет сохранённого подключения.'
                  window.restored = true
                  return { ...robot, slot: robot.unit }
                }
                if (a.method !== 'dreame' || a.index !== 0 || !a.save || a.token || a.ip)
                  throw 'Incorrect provider'
                return { ...robot, slot: robot.unit }
              }
              if (op === 'map_access') {
                robot.cloud = a.enabled
                if (!a.enabled) robot.rooms = []
                return
              }
              if (op === 'fetch_map') {
                if (local || a.unit !== robot.unit || !robot.cloud) throw Error('map not permitted')
                robot.rooms = [
                  { id: 2, name: 'Studio' },
                  { id: 7, name: '' },
                ]
                robot.floor = 12
                const scene = {
                  width: 170,
                  height: 125,
                  bounds: [0, 0, 8500, 6250],
                  mm: 50,
                  blocks: [
                    [5, 5, 160, 2, -1],
                    [5, 7, 2, 111, -1],
                    [163, 7, 2, 111, -1],
                    [5, 118, 160, 2, -1],
                    [99, 7, 2, 53, -1],
                    [99, 80, 2, 38, -1],
                    [7, 7, 92, 111, 2],
                    [101, 7, 62, 111, 7],
                    [99, 60, 2, 20, 2],
                  ],
                  bot: [25, 60, 0],
                  dock: [10, 60, 0],
                  walls: [],
                  path: [
                    [10, 60, 0],
                    [25, 60, 0],
                  ],
                  zones: [],
                  restricted: [],
                  dry: [],
                }
                const c = document.createElement('canvas')
                c.width = 680
                c.height = 500
                const ctx = c.getContext('2d')
                for (const [x, y, w, h, r] of scene.blocks) {
                  ctx.fillStyle = r === 2 ? '#385d72' : r === 7 ? '#596787' : '#bcc6ce'
                  ctx.fillRect(x * 4, y * 4, w * 4, h * 4)
                }
                return { rooms: robot.rooms, floor: robot.floor, scene, png: c.toDataURL().split(',')[1] }
              }
              if (op === 'forget') {
                window.forgot = a.slot
                return
              }
              if (op === 'device') {
                if (a.unit !== robot.unit || local) throw Error('wrong unit')
                window.activityCalls.push(a.op)
                if (a.op === 'poll' || a.op === 'refresh') return { ...robot }
                if (a.op === 'start') window.targetRooms = a.rooms
                if (['mode', 'fan', 'water'].includes(a.op)) {
                  robot[a.op] = a.value
                  return
                }
                if (a.op === 'dry') {
                  robot.dock = 2
                  return
                }
                if (a.op === 'stopDry') {
                  robot.dock = 0
                  return
                }
                robot.status = { start: 4, pause: 5, resume: 4, stop: 1, home: 6 }[a.op]
              }
            },
          },
        }
      })
      const shot = async (label) => {
        if (process.env.DH_SHOTS) {
          await p.waitForTimeout(340)
          await p.screenshot({ path: process.env.DH_SHOTS + '/' + locale + '-' + label + '.png' })
        }
      }
      const click = (sel) => p.click(sel)
      const enter = async () => {
        await p.fill('#dhAccount', 'user@example.invalid')
        await p.fill('#dhPassword', 'synthetic-pass')
        await click('#dhSubmit')
        assert.equal(await p.inputValue('#dhPassword'), '')
      }
      await p.goto(pathToFileURL('ui/index.html').href)
      if (locale === 'ru-RU') await click('#theme')
      await click('#myBots')
      await click('#catalogTab')
      await p.fill('#modelSearch', 'L10 Ultra')
      assert.equal(await p.locator('#modelList button').count(), 1)
      assert.match(await p.textContent('#modelId'), /dreame.vacuum.r2257o · Dreamehome/)
      await p.fill('#modelSearch', 'dreame.vacuum.r2228o')
      assert.equal(await p.locator('#modelList button').count(), 2)
      const profiles = await p.evaluate(() => {
        const raw = 'dreame.vacuum.r2228o'
        const local = registerRobot({ model: raw })
        const cloud = registerRobot({ model: raw, provider: 'dreamehome' })
        const ultra = models['dreame.vacuum.r2257o']
        return [
          models[local.model].kind,
          models[cloud.model].kind,
          ultra.writes.mode,
          ultra.read.water,
          'detergent' in ultra.read,
          models['dreame.vacuum.r2469a'].read.water,
        ]
      })
      assert.deepEqual(profiles, ['miot', 'dreamehome', [1, 2, 3], [4, 23], false, [28, 1]])
      await p.fill('#modelSearch', 'L50s')
      assert.equal(await p.locator('#modelList button').count(), 8)
      assert.match(await p.textContent('#modelId'), /Dreamehome/)
      await click('#fleetPanel .dismiss')
      await click('#connect')
      await click('[data-tab=dreame]')
      assert(await p.isVisible('#saveline'))
      await shot('form')
      if (locale === 'en-US') assert(!/[а-яё]/i.test(await p.innerText('#modal')))
      await p.evaluate(() => (window.failLogin = true))
      await enter()
      assert.match(await p.textContent('#response'), /Dreamehome/)
      await p.evaluate(() => (window.failLogin = false))
      await enter()
      await p.waitForSelector('#dhList button')
      assert.equal(await p.locator('#dhList img').count(), 0)
      assert(await p.locator('#dhList button').last().isDisabled())
      await shot('devices')
      await click('#dhList button:first-child')
      await p.waitForFunction(() => !demo && !$('#modal').open && online && data.provider === 'dreamehome')
      assert(
        !(await p.evaluate(
          () =>
            !savedLogin ||
            Object.values(localStorage).some(
              (v) => v.includes('synthetic-pass') || v.includes('user@example'),
            ),
        )),
      )
      assert.deepEqual(await p.evaluate(() => activityCalls), [])
      for (const sel of ['[data-page=engineering]', '[data-page=remote]', '#locate'])
        assert(!(await p.isVisible(sel)), sel)
      assert.equal(await p.textContent('#badge'), 'Dreamehome')
      await p.waitForTimeout(300)
      await p.waitForFunction(() => data.rooms.length === 2 && !!mapSrc)
      await shot('overview')
      for (const selector of ['[data-page=map]', '#station', '#advanced', '#mode', '#water', '#fan'])
        assert(await p.isVisible(selector), selector)
      await click('#station')
      await shot('station')
      await click('[data-dock=dry]')
      await click('#doAction')
      await p.waitForFunction(() => data.dock === 2)
      await click('#station')
      await click('[data-dock=stopDry]')
      await click('#doAction')
      await p.waitForFunction(() => data.dock === 0)
      for (const [k, v] of [
        ['mode', 4],
        ['fan', 3],
        ['water', 1],
      ]) {
        await click('#' + k + ' button[data-value="' + v + '"]')
        await p.waitForFunction(([k, v]) => data[k] === v, [k, v])
      }
      await click('[data-page=insights]')
      await click('[data-lens=health]')
      await p.waitForFunction(() => $('#items').textContent.includes('81%'))
      await shot('health')
      await click('[data-page=map]')
      await click('[data-scope=some]')
      await click('#roomlist [data-room="7"]')
      await p.waitForTimeout(280)
      await shot('rooms')
      await click('#go')
      await p.waitForFunction(() => data.status === 4 && !awaiting)
      assert.deepEqual(await p.evaluate(() => window.targetRooms), [7])
      await click('#stop')
      await p.waitForFunction(() => data.status === 1 && !awaiting)
      await click('[data-scope=all]')
      await click('[data-page=overview]')
      await p.reload()
      await p.waitForFunction(
        () => window.restored && !demo && online && data.rooms.length === 2 && savedLogin,
      )
      assert(
        !(await p.evaluate(() =>
          Object.values(localStorage).some((v) => v.includes('synthetic-pass') || v.includes('user@example')),
        )),
      )
      await shot('restored')
      await click('#connect')
      assert.match(await p.textContent('#pairedInfo'), /MQTT/)
      assert(await p.isChecked('#autoLogin'))
      assert(await p.isChecked('#mapAccess'))
      assert(!/Xiaomi/.test(await p.innerText('#paired')))
      await shot('paired')
      await click('#mapAccess')
      await p.waitForFunction(() => !data.cloud && !data.rooms.length && !mapSrc)
      await click('#mapAccess')
      await p.waitForFunction(() => data.cloud && data.rooms.length === 2 && !!mapSrc)
      await click('#forget')
      await p.waitForFunction(() => window.forgot === data.unit && !savedLogin)
      assert(!(await p.evaluate(() => localStorage.getItem('bc5.robots').includes(data.unit))))
      await click('#refresh')
      await click('#close')
      for (const [sel, state] of [
        ['#go', 4],
        ['#go', 5],
        ['#go', 4],
        ['#stop', 1],
        ['#home', 6],
      ]) {
        await click(sel)
        await p.waitForFunction((n) => !busy && !awaiting && data.status === n, state)
      }
      assert.deepEqual(await p.evaluate(() => activityCalls.filter((op) => op !== 'poll')), [
        'refresh',
        'start',
        'pause',
        'resume',
        'stop',
        'home',
      ])
      await click('#mac')
      await click('#privacyTab')
      await p.waitForFunction(() => $('#privacyLink').textContent === 'Dreamehome')
      assert.equal(await p.textContent('#requestCount'), '4')
      await shot('privacy')
      await click('#localOnly')
      await p.waitForFunction(() => privacyUI.blocked && demo)
      await p.keyboard.press('Escape')
      await click('#connect')
      for (const sel of ['[data-tab=dreame]', '[data-tab=qr]']) assert(!(await p.isVisible(sel)))
      assert.deepEqual(errors, [])
      await p.close()
      console.log('PASS · Dreamehome', locale)
    }
  } finally {
    await b.close()
  }
})()
