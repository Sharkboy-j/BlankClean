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
        viewport: { width: locale === 'ru-RU' ? 1120 : 935, height: locale === 'ru-RU' ? 735 : 640 },
      })
      const errors = []
      p.setDefaultTimeout(5800)
      p.on('pageerror', (e) => {
        errors.push(e.message)
        console.error(e.message)
      })
      await p.addInitScript(() => {
        const ru = navigator.language.startsWith('ru')
        const mock = (window.x90 = {
          model: 'deerma.vacuum.a2505',
          unit: 'aacceeff',
          slot: 'aacceeff',
          status: 9,
          dockReady: true,
          rooms: [],
          battery: 89,
          mode: 1,
          water: 1,
          fan: 2,
          times: 1,
          area: 1150,
          time: 610,
          cloud: true,
          hasCloud: true,
          fw: 'SIM',
          ip: '192.0.2.1',
          baseWater: 68,
          dustBag: 0,
          washTray: 0,
          cleanTank: 0,
          drainTank: 0,
          autoDry: true,
          lock: false,
          autoCut: true,
          dryMinutes: 120,
          volume: 32,
          aiAvoid: true,
          boost: true,
          route: 1,
          plumbed: false,
          waterCheck: false,
          waterReport: { step: 0, code: 0 },
        })
        mock.reported = Object.keys(mock)
        window.floorId = 1
        window.ticket = 120
        window.sent = []
        window.__TAURI__ = {
          event: { listen: async () => {} },
          core: {
            invoke: async (op, args = {}) => {
              if (op === 'discover') return []
              if (op === 'pair' || (op === 'device' && args.op === 'poll')) return structuredClone(mock)
              if (op === 'fetch_map') {
                const c = document.createElement('canvas')
                c.width = 108
                c.height = 88
                c.getContext('2d').fillRect(4, 4, 100, 80)
                return {
                  scene: {
                    floor: floorId,
                    stamp: ++ticket,
                    mm: 50,
                    bounds: [5000, -11950, 9950, -8000],
                    width: 100,
                    height: 80,
                    pngPadding: 4,
                    blocks: [
                      [0, 0, 50, 80, 3],
                      [50, 0, 50, 80, 4],
                    ],
                    editable: ['walls', 'restricted', 'dry', 'carpets', 'thresholds'],
                    carpets: [
                      {
                        points: [
                          [45, 12],
                          [80, 12],
                          [80, 42],
                          [45, 42],
                        ],
                        prefer: window.changed ? [1, 0, 0, 0] : null,
                      },
                    ],
                    thresholds: [
                      [
                        [20, 44],
                        [44, 44],
                      ],
                    ],
                    walls: [
                      [
                        [48, 58],
                        [67, 58],
                      ],
                    ],
                    path: [],
                    restricted: [],
                    dry: [],
                    zones: [],
                    bot: [20, 30, 1],
                    dock: [10, 10, 1],
                    obstacles: [{ label: 1, x: 25, y: 23, score: 80 }],
                  },
                  png: c.toDataURL().split(',')[1],
                  floor: floorId,
                  saved: true,
                  rooms: [
                    { id: 3, name: ru ? 'Кухня' : 'Studio' },
                    { id: 4, name: '', number: 2 },
                  ],
                }
              }
              if (op === 'deerma_tool' && args.op === 'serial') return window.mockSerial ?? null
              if (op === 'deerma_tool' && args.op === 'details')
                return {
                  quiet: { startHour: 21, startMin: 0, endHour: 8, endMin: 0, notDust: true, notDry: false },
                  schedules: [],
                  zone: 180,
                  parts: { sideBrush: 67 },
                  floors: [
                    { id: 1, name: 'Main' },
                    { id: 2, name: ru ? 'Второй этаж' : 'Upper' },
                  ],
                }
              if (['device', 'deerma_tool', 'clean_zone'].includes(op)) sent.push({ op, ...args })
            },
          },
        }
      })
      const click = (s) => p.locator(s).click()
      const shot = async (n) => {
        if (!process.env.BLANKCLEAN_PREVIEWS) return
        await p.waitForTimeout(200)
        await p.screenshot({ path: process.env.BLANKCLEAN_PREVIEWS + '/' + locale + '-' + n + '.png' })
      }
      await p.goto(pathToFileURL('ui/index.html').href)
      await p.waitForFunction(() => !demo && online && !mapBusy && data.mapStamp === 121)
      await click('#station')
      const readings = p.locator('#dockReadings dd')
      const ru = locale === 'ru-RU'
      const ok = ru ? 'Норма' : 'OK'
      const missing = ru ? 'Не установлен' : 'Missing'
      const unknown = ru ? 'Нет данных' : 'No data'
      assert.deepEqual((await p.locator('#dockReadings dt').allTextContents()).slice(0, 2),
        ru ? ['Бак чистой воды', 'Бак грязной воды'] : ['Clean water tank', 'Wastewater tank'])
      assert.deepEqual(await readings.allTextContents(), [ok, ok, ok, ok])
      const tanks = async (cleanTank, drainTank, expected, warnings) => {
        await p.evaluate(async ([clean, drain]) => {
          Object.assign(x90, { cleanTank: clean, drainTank: drain, baseWater: 0 })
          await poll()
        }, [cleanTank, drainTank])
        assert.deepEqual(await readings.allTextContents(), [...expected, ok, ok])
        assert.equal(await p.locator('#dockReadings dd.warning').count(), warnings)
      }
      await tanks(3, 1, [ru ? 'Мало воды' : 'Low water', missing], 2)
      await tanks(2, 2, ru ? ['Требуется обслуживание', 'Проверьте бак'] : ['Service required', 'Check tank'], 2)
      await tanks(1, 0, [missing, ok], 1)
      await tanks(null, 99, [unknown, unknown], 0)
      await tanks(0, 0, [ok, ok], 0)
      assert.equal(await p.locator('[data-dock=checkWater]').count(), 0)
      await shot('station')
      assert(await p.locator('#stationPanel').evaluate((d) => d.scrollHeight <= d.clientHeight + 1))
      await click('[data-dock=wash]')
      await click('#cancelAction')
      await p.keyboard.press('Escape')
      await click('#featuresBtn')
      await click('[data-cap=read]')
      const stepLabel = p.locator('#capList [data-key=checkStep] b')
      const checkReport = async (plumbed, step, code = 0) => {
        await p.evaluate(async (report) => {
          Object.assign(x90, report)
          await poll()
        }, { plumbed, waterCheck: step > 0 && step < 7 && code === 0, waterReport: step == null ? null : { step, code } })
      }
      assert.equal(await stepLabel.textContent(), ru ? 'Модуль не установлен' : 'Module not installed')
      assert.equal(await stepLabel.getAttribute('class'), '')
      assert.equal(await p.textContent('[data-key=plumbed] b'), ru ? 'Не установлен' : 'Not installed')
      await checkReport(true, 0)
      assert.equal(await stepLabel.textContent(), ru ? 'Проверка не выполняется' : 'No check in progress')
      await checkReport(true, 2)
      assert.equal(await stepLabel.textContent(), ru ? 'Этап 2 из 6 · Наполнение бака' : 'Step 2 of 6 · Clean tank filling')
      assert.equal(await p.textContent('[data-key=waterCheck] b'), ru ? 'Выполняется' : 'Running')
      await checkReport(true, 7)
      assert.equal(await stepLabel.textContent(), ru ? 'Проверка пройдена' : 'Check passed')
      await checkReport(true, 4, 249)
      assert.match(await stepLabel.textContent(), /Нет связи со станцией|No dock connection/)
      assert.equal(await stepLabel.getAttribute('class'), 'pending')
      await checkReport(null, null)
      assert.equal(await stepLabel.textContent(), ru ? 'Нет данных' : 'No reading')
      await checkReport(false, 0)
      await click('#compat .dismiss')
      assert(await p.locator('#quickScenes svg > *').count() > 0)
      await p.evaluate(async () => {
        Object.assign(x90, { status: 14, dockTask: 'cut', dockReady: false })
        await poll()
      })
      assert.match(await p.getAttribute('#stop', 'title'), /срезание волос|cutting hair/)
      await click('#stop')
      await p.waitForFunction(() => awaiting)
      assert.equal(await p.evaluate(() => sent.pop().op), 'stop')
      await p.evaluate(() => Object.assign(x90, { status: 9, dockTask: 'checkWater' }))
      await p.waitForFunction(() => data.dockTask === 'checkWater')
      await p.evaluate(() => Object.assign(x90, { dockReady: true, dockTask: null }))
      await p.waitForFunction(() => !awaiting)
      assert(await p.isDisabled('#stop'))
      await p.evaluate(async () => {
        Object.assign(x90, { dockReady: false, dockTask: 'checkWater' })
        await poll()
      })
      assert.equal(await p.isDisabled('#stop'), false)
      await p.evaluate(async () => {
        Object.assign(x90, { dockReady: true, dockTask: null })
        await poll()
      })
      await click('#quickScenes')
      assert(await p.locator('#scenes').isVisible())
      await p.keyboard.press('Escape')
      await click('#advanced')
      assert.equal(await p.locator('#set-dryMinutes').inputValue(), '120')
      await click('[data-pane=robotService]')
      assert.match(await p.textContent('[data-pane=robotService]'), locale === 'ru-RU' ? /Сервис/ : /Service/)
      await p.waitForSelector('[data-service=status][aria-current]')
      assert.equal(await p.locator('[data-service=sideBrush] progress').getAttribute('value'), '67')
      assert.equal(await p.locator('#robotService details, #robotService svg:empty').count(), 0)
      await click('[data-service=sideBrush]')
      await click('.servicePage:visible .serviceBack')
      await click('[data-service=maps]')
      assert.match(await p.textContent('.servicePage:visible'), /Второй этаж|Upper/)
      await click('[data-service=room-3]')
      const fan = '.servicePage:visible [data-setting=fan] button:last-child'
      await click(fan)
      assert.equal(await p.getAttribute(fan, 'aria-pressed'), 'true')
      await click('[data-service=device]')
      await click('#deermaVoice [data-read=serial]')
      assert.match(await p.textContent('#deermaVoice'), /наклейку|label/)
      await p.evaluate(() => { window.mockSerial = 'SIM-123' })
      await click('#deermaVoice [data-read=serial]')
      assert.equal(await p.textContent('#deermaVoice code'), 'SIM-123')
      await click('[data-service=quiet]')
      assert.equal(await p.locator('#deermaVoice code').count(), 0)
      assert(await p.locator('.servicePage:visible input[type=checkbox]').first().isChecked())
      await click('[data-service=schedule]')
      await click('.servicePage:visible .serviceLink')
      await click('.servicePage:visible .scheduleDays label:first-child')
      assert(await p.locator('.servicePage:visible .scheduleDays input').first().isChecked())
      await click('[data-service=bit]')
      assert.equal(await p.locator('[data-bit]:disabled').count(), 16)
      await click('.servicePage:visible .seg button:last-child')
      assert.equal(await p.locator('[data-bit]:disabled').count(), 5)
      await click('.servicePage:visible .servicePair button:first-child')
      await click('#cancelAction')
      await click('[data-service=status]')
      await shot('service')
      await p.keyboard.press('Escape')
      assert.deepEqual(await p.evaluate(() => sent), [])
      await click('[data-page=map]')
      await click('#tilt')
      await click('#rotate')
      await click('#obstacleList')
      assert.match(await p.textContent('#obstacleRows'), /80%/)
      await click('#obstacleRows button')
      assert.equal(await p.evaluate(() => flatAngle), 30)
      await click('#center')
      await click('#tilt')
      await click('[data-scope=some]')
      await click('#roomlist [data-room="3"]')
      await p.evaluate(() => poll())
      assert.deepEqual(await p.evaluate(() => [data.rooms.length, ...selected]), [2, 3])
      await click('#go')
      await p.waitForFunction(() => !awaiting && !busy)
      assert.deepEqual(await p.evaluate(() => [sent[0].op, sent[0].stamp, ...sent[0].rooms]), [
        'start',
        121,
        3,
      ])
      await click('[data-scope=all]')
      await click('#zone')
      await p.waitForFunction(() => atlas.editing)
      const r = await p.locator('#arena').boundingBox()
      await p.mouse.move(r.x + r.width * 0.36, r.y + r.height * 0.35)
      await p.mouse.down()
      await p.mouse.move(r.x + r.width * 0.56, r.y + r.height * 0.64, { steps: 5 })
      await p.mouse.up()
      await p.locator('#sendZone').waitFor()
      await p.evaluate(async () => {
        x90.dockTask = 'wash'
        await poll()
        await refreshMap()
      })
      assert(await p.isDisabled('#sendZone'))
      assert.equal(await p.evaluate(() => ticket), 121)
      await p.evaluate(async () => {
        const now = performance.now.bind(performance)
        performance.now = () => now() + 106000
        await refreshMap()
        performance.now = now
        x90.dockTask = null
        await poll()
      })
      assert(await p.evaluate(() => atlas.editing && data.mapStamp === 122))
      assert(!(await p.isDisabled('#sendZone')))
      await click('#sendZone')
      await click('#doAction')
      await p.waitForFunction(() => !atlas.editing && !awaiting && !busy)
      assert.deepEqual(await p.evaluate(() => [sent[1].op, sent[1].stamp]), ['clean_zone', 122])
      await click('#zone')
      await p.evaluate(async () => {
        floorId = 2
        await refreshMap(true)
      })
      assert(
        await p.evaluate(() => !atlas.editing && data.floor === 2 && !selected.length && sent.length === 2),
      )
      await click('#editMarkings')
      assert.equal(await p.locator('#markingLayer option').count(), 5)
      await p.selectOption('#carpetMode', '0')
      await shot('markings')
      assert(await p.locator('#markingDialog').evaluate((d) => d.scrollHeight <= d.clientHeight + 1))
      await click('#markingUndo')
      assert(await p.isDisabled('#markingSave'))
      await p.selectOption('#carpetMode', '2')
      await click('#markingSave')
      await click('#cancelAction')
      assert.equal(await p.evaluate(() => sent.length), 2)
      // A newer layer from the phone must never be overwritten by this draft.
      await p.evaluate(() => {
        window.changed = true
      })
      await click('#markingSave')
      await click('#doAction')
      await p.waitForFunction(
        () => !busy && /сверить слой|verify this layer/.test($('#markingNote').textContent),
      )
      assert.equal(await p.evaluate(() => sent.length), 2)
      await click('#markingUndo')
      await click('#markingClose')
      await click('#editMarkings')
      await p.selectOption('#carpetMode', '2')
      await click('#markingSave')
      await click('#doAction')
      await p.waitForFunction(() => !busy && !$('#markingDialog').open && data.mapStamp != null)
      assert.deepEqual(
        await p.evaluate(() => [
          sent[2].op,
          sent[2].args.layer,
          sent[2].args.floor,
          sent[2].args.before[0].prefer[0],
          sent[2].args.items[0].prefer[0],
        ]),
        ['markings', 'carpets', 2, 1, 2],
      )
      // Verify that the X90 can refresh in the background without any motion command.
      await click('[data-page=overview]')
      const before = await p.evaluate(async () => {
        x90.status = 4
        await poll()
        return ticket
      })
      await p.waitForFunction((old) => ticket >= old + 2, before, { timeout: 9500 })
      assert(await p.evaluate(() => sent.length === 3))
      assert.deepEqual(errors, [])
      await p.close()
      console.log(
        'PASS · X90',
        locale,
        'dock, service, rotated obstacles, rooms, zone renewal and floor change',
      )
    }
  } finally {
    await b.close()
  }
})()
