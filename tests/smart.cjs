const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    const p = await b.newPage({ locale: 'ru-RU', viewport: { width: 1200, height: 775 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 200))
    })
    p.setDefaultTimeout(7500)
    const click = (s) => p.locator(s).first().click()
    const map = async () => {
      await click('[data-page=map]')
      await p.locator('#arena canvas').waitFor()
    }
    await p.goto(pathToFileURL('ui/index.html').href)
    await map()
    await click('#visual')
    await click('[data-light=night]')
    await p.selectOption('#finish', 'tile')
    await p.locator('#wallSize').press('ArrowLeft')
    await click('#areaPaint')
    await click('#laser')
    await p.reload()
    await map()
    assert.deepEqual(
      await p.evaluate(() => [
        worldUI.dark(),
        worldUI.area,
        worldUI.laser,
        worldUI.height,
        $('#finish').value,
      ]),
      [true, false, false, 90, 'tile'],
    )
    await click('#visual')
    await click('#areaPaint')
    await click('#laser')
    await click('#place')
    await p.locator('#labEditor').waitFor()
    await p.keyboard.press('Escape')
    // The sample wall hit point below is measured at the original 3D angle.
    await click('#angleButton')
    await p.fill('#angleValue', '-22')
    await click('#angleApply')
    await click('#visual')
    await click('#moveBarrier')
    const before = await p.evaluate(() => worldUI.walls(atlas.sample))
    const bounds = await p.locator('#arena').boundingBox()
    // Pointer on the sample bathroom wall, then move toward the centre of the room.
    const x = bounds.x + bounds.width * 0.733,
      y = bounds.y + bounds.height * 0.53
    await p.mouse.move(x, y)
    await p.mouse.down()
    await p.mouse.move(x - 28, y - 7, { steps: 5 })
    await p.mouse.up()
    assert.notDeepEqual(await p.evaluate(() => worldUI.walls(atlas.sample)), before)
    assert.equal(await p.evaluate(() => worldUI.moving), false)
    await click('#replay')
    await click('#rate')
    assert.equal(await p.textContent('#rate'), '2×')
    await click('#rate')
    assert.equal(await p.textContent('#rate'), '4×')
    await click('#follow')
    await p.waitForFunction(
      () => worldUI.following && +$('#seek').value > 0 && $('#sceneLabels button').hidden,
    )
    await click('#playback')
    assert.equal(await p.isDisabled('#rotate'), true)
    await click('#doneReplay')
    assert.equal(await p.evaluate(() => worldUI.following), false)
    await click('#sceneLabels [data-room="11"]')
    await p.selectOption('#roomChoices select[name=fan]', '3')
    await p.selectOption('#roomChoices select[name=times]', '2')
    assert.deepEqual(await p.evaluate(() => [data.fan, data.times, running()]), [2, 1, false])
    await click('#roomGo')
    await p.waitForFunction(() => running())
    assert.deepEqual(await p.evaluate(() => [selected, data.fan, data.times]), [[11], 3, 2])
    assert.deepEqual(errors, [])
    console.log(
      'PASS · view persistence, furniture, barrier drag, replay, follow camera, room settings and start',
    )
  } finally {
    await b.close()
  }
})()
