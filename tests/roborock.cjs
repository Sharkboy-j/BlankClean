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
      p.setDefaultTimeout(6500)
      const errors = []
      p.on('pageerror', (e) => {
        errors.push(e.message)
        console.error(e)
      })
      await p.addInitScript(() => {
        const robot = {
          provider: 'roborock',
          unit: 'rr0123456789abcdef',
          model: 'roborock.vacuum.a15',
          product: 'Roborock S7',
          battery: 78,
          status: 2,
          time: 1680,
          area: 3200,
          rooms: [],
          faults: [],
          hasCloud: true,
          cloud: false,
          brush: 81,
          brushHours: 243,
          side: 64,
          filter: 42,
          fan: 2,
          water: 1,
          station: ['dust'],
          protocol: 'V1',
          dockSettings: true,
          floor: 0,
          writes: { fan: [1, 2, 3, 4], water: [1, 2, 3] },
          lifetime: { count: 189, area: 4530, seconds: 234000 },
        }
        let pending,
          blocked = false
        window.calls = []
        window.tools = []
        robot.floor = 0
        const start = Date.now() - 1900000
        let strength = 0
        let count = 0
        window.__TAURI__ = {
          core: {
            invoke: async (op, a = {}) => {
              if (op === 'cloud_privacy') {
                if (a.blocked != null) blocked = a.blocked
                return { blocked, login: 0, maps: 0, roborock: 6 }
              }
              if (op === 'cancel') {
                pending = null
                return
              }
              if (op === 'roborock_begin') {
                if (blocked || a.account !== 'user@example.invalid') throw 'Unexpected account'
                pending = { provider: 'roborock', codeSent: true }
              }
              if (op === 'roborock_verify') {
                if (blocked || a.code !== '002354')
                  throw 'Код Roborock неверный или истёк. Запросите новый код.'
                pending = {
                  provider: 'roborock',
                  devices: [
                    { name: 'Roborock S7', model: robot.model, supported: true },
                    { name: '<img src=x>', model: 'roborock.vacuum.sc01', supported: false },
                  ],
                }
              }
              if (op === 'qr_read') return pending
              if (op === 'pair') {
                if (blocked || a.token || a.ip) throw 'Invalid login'
                if (a.method === 'saved' && a.slot === robot.unit) window.restored = true
                else if (a.method !== 'roborock' || a.index !== 0 || !a.save) throw 'Wrong robot'
                return { ...robot, slot: robot.unit }
              }
              if (op === 'map_access') {
                robot.cloud = a.enabled
                if (!robot.cloud) robot.rooms = []
              }
              if (op === 'roborock_tool') {
                if (a.unit !== robot.unit || blocked) throw 'Wrong unit'
                tools.push(a)
                if (a.op === 'rrHistory') return { runs: [{ id: start, time: 1050, area: 2335 }], skipped: 0 }
                if (a.op === 'rrDock')
                  return {
                    settings: [
                      { key: 'empty', choices: [0, 1, 2], value: 1 },
                      { key: 'power', choices: [0, 1, 2, 4], value: strength },
                      { key: 'wash', choices: [0, 1, 2], value: 1 },
                      { key: 'dry', choices: [0, 1], value: 1 },
                    ],
                  }
                if (a.op === 'rrSetDock') {
                  strength = a.args.value
                  return
                }
                if (!robot.cloud) throw 'Map permission required'
                if (a.op === 'rrFloors')
                  return {
                    floors: [
                      { id: 0, name: 'Home' },
                      { id: 1, name: 'Studio' },
                    ],
                    current: robot.floor,
                  }
                if (a.op === 'rrFloor') {
                  robot.floor = a.args.id
                  robot.rooms = []
                  return
                }
                if (a.op === 'rrBarrier') {
                  count++
                  return
                }
                throw 'unexpected'
              }
              if (op === 'fetch_map') {
                if (blocked || !robot.cloud || a.unit !== robot.unit) throw 'Map unavailable'
                robot.rooms = [
                  { id: 16, name: 'Studio' },
                  { id: 17, name: '' },
                ]

                return {
                  png: document.createElement('canvas').toDataURL().split(',')[1],
                  rooms: robot.rooms,
                  floor: robot.floor,
                  revision: String(count).padStart(24, '0'),
                  scene: {
                    width: 170,
                    height: 125,
                    bounds: [0, 0, 8500, 6250],
                    mm: 50,
                    blocks: [
                      [5, 5, 160, 2, -1],
                      [5, 7, 2, 111, -1],
                      [163, 7, 2, 111, -1],
                      [5, 118, 160, 2, -1],
                      [7, 7, 92, 111, 16],
                      [99, 7, 64, 111, 17],
                    ],
                    bot: [25, 60, 0],
                    dock: [10, 60, 0],
                    walls: [
                      [
                        [65, 42],
                        [86, 42],
                      ],
                    ],
                    path: [
                      [10, 60, 0],
                      [25, 60, 0],
                    ],
                    zones: [],
                    restricted: [
                      [
                        [23, 81],
                        [58, 81],
                        [58, 97],
                        [23, 97],
                      ],
                    ],
                    dry: [],
                  },
                }
              }
              if (op === 'forget') window.forgot = a.slot
              if (op === 'device') {
                if (a.unit !== robot.unit || blocked) throw 'Wrong unit'
                if (a.op === 'poll' || a.op === 'refresh') return { ...robot }
                calls.push([a.op, a.rooms])
                if (a.op === 'fan') robot.fan = a.value
                if (a.op === 'start') robot.status = 4
                if (a.op === 'stop') robot.status = 1
              }
            },
          },
        }
      })
      const shot = async (label) => {
        if (process.env.RR_SHOTS) {
          await p.waitForSelector('#toast', { state: 'hidden' })
          await p.waitForTimeout(330)
          await p.screenshot({ path: process.env.RR_SHOTS + '/' + locale + '-' + label + '.png' })
        }
      }
      const click = (sel) => p.click(sel)
      const enter = async (code) => {
        await p.fill('#rrEmail', 'user@example.invalid')
        await click('#rrSubmit')
        await p.fill('#rrCode', code)
        await click('#rrSubmit')
        assert.equal(await p.inputValue('#rrCode'), '')
      }
      await p.goto(pathToFileURL('ui/index.html').href)
      if (locale === 'ru-RU') await click('#theme')
      await click('#connect')
      await click('[data-tab=roborock]')
      await shot('form')
      if (locale === 'en-US') assert(!/[а-яё]/i.test(await p.innerText('#modal')))
      await enter('888888')
      await p.waitForFunction(
        () => $('#response').textContent.includes('Roborock') && !$('#rrEmail').disabled,
      )
      await enter('002354')
      await p.waitForSelector('#rrList button')
      assert.equal(await p.locator('#rrList img').count(), 0)
      assert(await p.locator('#rrList button').last().isDisabled())
      await click('#rrList button:first-child')
      await p.waitForFunction(() => !demo && online && data.rooms.length === 2 && !!mapSrc)
      assert.deepEqual(await p.evaluate(() => calls), [])
      assert.equal(await p.textContent('#badge'), 'Roborock')
      assert.equal(await p.evaluate(() => models['roborock.vacuum.a15'].kind), 'miio')
      for (const sel of ['[data-page=engineering]', '[data-page=remote]', '#mode'])
        assert(!(await p.isVisible(sel)))
      await shot('overview')
      await click('#station')
      assert.equal(await p.locator('#dockControls button').count(), 1)
      await click('#rrDockOpen')
      await p.waitForSelector('select[data-setting=power]')
      await shot('dock')
      await p.selectOption('select[data-setting=power]', '4')
      await click('#doAction')
      await p.waitForFunction(() => tools.some((t) => t.op === 'rrSetDock' && t.args.value === 4))
      await click('[data-dock=dust]')
      await click('#doAction')
      await click('#fan button[data-value="3"]')
      await p.waitForFunction(() => data.fan === 3)
      await click('[data-page=insights]')
      await click('[data-lens=health]')
      await p.waitForFunction(
        () => $('#items').textContent.includes('81%') && $('#rrLifetime').textContent.includes('189'),
      )
      await shot('health')
      await click('[data-lens=ledger]')
      await click('#rrImport')
      await p.waitForSelector('#runs .runRow')
      await shot('import')
      await click('#rrImport')
      await p.waitForFunction(
        () => tools.filter((t) => t.op === 'rrHistory').length === 2 && !$('#rrImport').disabled,
      )
      assert.equal(await p.locator('#runs .runRow').count(), 1)
      assert.match(await p.innerText('#runs'), /Roborock/)
      await shot('history')
      await click('[data-lens=activity]')
      assert.match(await p.innerText('#goalsKey'), /23[,.]4/)
      assert(await p.isEnabled('#reportBtn'))
      await click('[data-page=map]')
      await click('#rrPlan')
      await click('[data-floor="1"]')
      await click('#doAction')
      await p.waitForFunction(() => data.floor === 1 && !mapBusy && !!mapSrc && data.rooms.length === 2)
      await click('#rrPlan')
      await p.waitForSelector('#rrFloors button')
      const draw = async (x, y) => {
        const canvas = await p.locator('#rrCanvas').boundingBox()
        await p.mouse.click(canvas.x + canvas.width * x, canvas.y + canvas.height * y)
      }
      await draw(0.59, 0.37)
      await draw(0.71, 0.55)
      await shot('barrier')
      assert(
        await p.evaluate(
          () => $('#rrSave').getBoundingClientRect().bottom <= $('#rrPanel').getBoundingClientRect().bottom,
        ),
      )
      await click('#rrSave')
      await click('#cancelAction')
      assert.equal(await p.evaluate(() => tools.filter((t) => t.op === 'rrBarrier').length), 0)
      await click('#rrUndo')
      await click('[data-kind=wall]')
      await draw(0.48, 0.35)
      await draw(0.48, 0.68)
      await click('#rrSave')
      await click('#doAction')
      await p.waitForFunction(
        () =>
          !$('#rrPanel').open &&
          !mapBusy &&
          tools.some((t) => t.op === 'rrBarrier' && t.args.kind === 'wall' && t.args.floor === 1),
      )
      assert(!(await p.evaluate(() => tools.some((t) => t.op === 'rrBarrier' && 'wallIndex' in t.args))))
      await click('#rrPlan')
      await p.waitForSelector('#rrFloors button')
      await click('[data-kind=wall]')
      const coords = await p.locator('#rrCanvas').evaluate((canvas) => {
        const m = canvas.getContext('2d').getTransform(),
          b = canvas.getBoundingClientRect()
        return [
          b.left + ((75 * m.a + m.e) * b.width) / canvas.width,
          b.top + ((42 * m.d + m.f) * b.height) / canvas.height,
        ]
      })
      await p.mouse.move(...coords)
      await p.mouse.down()
      await p.mouse.move(coords[0] + 22, coords[1] + 35, { steps: 4 })
      await p.mouse.up()
      await click('#rrSave')
      assert.match(await p.textContent('#confirmBody'), /Переместить|Move/)
      await click('#doAction')
      await p.waitForFunction(
        () =>
          !$('#rrPanel').open &&
          !mapBusy &&
          tools.some((t) => t.op === 'rrBarrier' && t.args.wallIndex === 0),
      )
      assert.equal(await p.evaluate(() => tools.filter((t) => t.op === 'rrBarrier').length), 2)
      await click('[data-scope=some]')
      await click('#roomlist [data-room="17"]')
      await click('#go')
      await p.waitForFunction(() => data.status === 4 && !awaiting)
      assert.deepEqual(await p.evaluate(() => calls), [
        ['dust', []],
        ['fan', []],
        ['start', [17]],
      ])
      await click('#stop')
      await p.waitForFunction(() => data.status === 1 && !awaiting)
      assert(
        !(await p.evaluate(() => Object.values(localStorage).some((v) => /002354|user@example/.test(v)))),
      )
      await p.reload()
      await p.waitForFunction(
        () => window.restored && !demo && online && data.rooms.length === 2 && savedLogin,
      )
      await click('#connect')
      assert(await p.isChecked('#autoLogin'))
      assert(!/Dreame|Xiaomi/.test(await p.innerText('#paired')))
      await click('#mapAccess')
      await p.waitForFunction(() => !data.cloud && !data.rooms.length && !mapSrc)
      await click('#forget')
      await p.waitForFunction(() => window.forgot === data.unit && !savedLogin)
      await click('#close')
      await click('#mac')
      await click('#privacyTab')
      await p.waitForFunction(() => $('#privacyLink').textContent === 'Roborock')
      assert.equal(await p.textContent('#requestCount'), '6')
      await click('#localOnly')
      await p.waitForFunction(() => privacyUI.blocked && demo)
      await p.keyboard.press('Escape')
      await click('#connect')
      assert(!(await p.isVisible('[data-tab=roborock]')))
      await p.keyboard.press('Escape')
      await p.evaluate(() => {
        window.sampleBefore = demo
        demo = false
        online = true
        data = registerRobot({
          unit: 'rraaaaaaaaaaaaaaaa',
          provider: 'roborock',
          protocol: 'B01',
          model: 'roborock.vacuum.ss07',
          status: 2,
          battery: 68,
          fan: 2,
          water: 1,
          rooms: [],
          faults: [],
          station: [],
          dockSettings: true,
          writes: { fan: [1, 2, 3, 4], water: [1, 2, 3] },
          commands: ['start', 'pause', 'resume', 'home', 'stop'],
        })
        tabTo('overview')
        update()
      })
      for (const selector of ['[data-page=map]', '#scope', '#rrPlan', '#locate'])
        assert(await p.isHidden(selector))
      assert(await p.isVisible('#station'))
      assert.deepEqual(errors, [])
      await p.close()
      console.log('PASS · Roborock', locale)
    }
  } finally {
    await b.close()
  }
})().catch((err) => {
  console.error(err)
  process.exit(1)
})
