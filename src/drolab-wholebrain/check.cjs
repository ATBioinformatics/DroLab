const playwrightModule = process.env.DROLAB_PLAYWRIGHT_MODULE || 'playwright'
const { chromium } = require(playwrightModule)
const path = require('node:path')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const corePackage = require.resolve('playwright-core/package.json', {
  paths: [path.dirname(require.resolve(playwrightModule))]
})
const source = fs.readFileSync(path.join(path.dirname(corePackage), 'lib/coreBundle.js'), 'utf8')
const defaults = source.split('disabledFeatures = [')[1]?.split('].filter(Boolean)')[0]
if (!defaults) throw Error('Please use the pinned Playwright version to preserve Chromium feature defaults.')
const names = defaults.match(/^[ ]+"\w+"/gm).map(t => JSON.parse(t))
const chromiumSwitches = ['--disable-features=' + names.join(',')]
const featureFlags = chromiumSwitches.filter((arg) => arg.startsWith('--disable-features='))
assert.equal(featureFlags.length, 1)
const merged = featureFlags[0] + ',AutofillAiWalletPrivatePasses,AutofillAmbientAutofill'
async function run() {
  const browser = await chromium.launch({
    ...(process.env.DROLAB_CHROME_CHANNEL ? { channel: process.env.DROLAB_CHROME_CHANNEL } : {}),
    headless: true,
    ignoreDefaultArgs: featureFlags,
    args: [merged, '--enable-automation'],
  })
  try {
    const session = await browser.newBrowserCDPSession()
    const { arguments: args } = await session.send('Browser.getBrowserCommandLine')
    assert.deepEqual(
      args.filter((arg) => arg.startsWith('--disable-features=')),
      [merged],
    )
    const touch = process.argv.includes('--touch')
    const page = await browser.newPage({
      viewport: touch ? { width: 390, height: 860 } : { width: 1440, height: 920 },
      hasTouch: touch,
      offline: true,
    })
    const errors = []
    page.on('pageerror', (e) => {
      console.error(e)
      errors.push(e.message)
    })
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url())
    })
    page.setDefaultTimeout(60000)
    const ev = (fn) => page.evaluate(fn)
    const click = (selector) => page.click(selector, { timeout: 5000 })
    const wait = (fn) => page.waitForFunction(fn)
    const snap = async (name, fullPage = false) => {
      await page.waitForTimeout(180)
      await page.screenshot({ path: path.join(__dirname, name + '.png'), fullPage })
    }
    const pose = () => ev(() => fly.pose())
    const elapsed = async (ms) =>
      page.waitForFunction((end) => ticks >= end, (await ev(() => ticks)) + 10 * ms)
    await page.goto(
      require('node:url').pathToFileURL(path.resolve(__dirname, '../../ATGC DroLab-WholeBrain.html')).href,
    )
    await wait(() => $('loading').hidden || !$('wait').textContent.startsWith('正在加载'))
    assert(await ev(() => $('loading').hidden), await ev(() => $('wait').textContent))
    if (process.argv.includes('--whole')) {
      await click('#autonomy')
      await click('[data-panel="neuroscience"]')
      const run = async (steps, mode) => page.evaluate(([steps,mode]) => {
        if(!paused) $('pause').click()
        const changes=[]
        for(let i=0;i<steps;i++){
          const was=flight.state.air
          stepWorld()
          if(was!==flight.state.air) changes.push([ticks,explorer.label])
          if(mode==='flying' && flight.state.z>2)break
          if(mode==='land' && was && !flight.state.air)break
        }
        showDriver()
        return {ticks,changes,stats:explorer.stats(),counts:explorer.total,received:explorer.received,xyz:[fly.pose().x,fly.pose().y,fly.pose().z],active:recent.size}
      },[steps,mode])
      const air=await run(14000,'flying')
      console.log('flight',air)
      await snap('flying',true)
      assert(air.xyz[2]>1.9 && air.stats.takeoff>0)
      if(air.xyz[2]>0){
        const landed=await run(12000,'land')
        console.log('landing',landed)
        assert(landed.stats.landing > 0 && landed.xyz[2]===0)
      }
      await click('#reset')
      await click('#autonomy')
      await page.selectOption('#background','0')
      const silence=await run(1600)
      console.log('zero',silence)
      assert(!silence.active&&!silence.counts.some(Boolean))
      await click('#loom')
      const loom=await run(600)
      console.log('loom',loom)
      assert(loom.stats.takeoff&&loom.counts[9])
      await click('#reset')
      await click('#autonomy')
      await page.selectOption('#background','10')
      await ev(()=>$('cut').click())
      const blocked=await run(1500)
      console.log('cut',blocked)
      assert(!blocked.received.some(Boolean)&&!blocked.counts.some(Boolean))
      await ev(()=>{$('cut').click();deliver(0,{x:1.5,y:3})})
      const fruit=await run(1200)
      console.log('fruit',fruit)
      assert(fruit.received[1]>0)
      await page.setViewportSize({width:390,height:860})
      await snap('small',true)
      assert(await ev(()=>document.documentElement.scrollWidth<=390))
      assert.deepEqual(errors,[])
      return
    }
    if (touch) {
      await page.tap('#pause')
      await page.tap('[data-k="0"]')
      const field = page.locator('#arena canvas:not(#radar)')
      const bounds = await field.boundingBox()
      const x = bounds.x + 255,
        y = bounds.y + 135
      await page.touchscreen.tap(x, y)
      await page.touchscreen.tap(bounds.x + 40, bounds.y + 75)
      assert(await ev(() => fly.sources.size === 1 && pendingKind === null))
      const first = await ev(() => ({ ...fly.sources.get(1) }))
      const session = await page.context().newCDPSession(page)
      async function swipe(x, y, dx, dy) {
        for (let n = 0; n <= 6; n++) {
          await session.send('Input.dispatchTouchEvent', {
            type: n ? 'touchMove' : 'touchStart',
            touchPoints: [{ x: x + (n * dx) / 6, y: y + (n * dy) / 6, id: 0 }],
          })
        }
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      }
      await swipe(x, y, 48, -35)
      const next = await ev(() => ({ ...fly.sources.get(1) }))
      assert(Math.hypot(first.x - next.x, first.y - next.y) > 0.2)
      await swipe(bounds.x + 35, bounds.y + 65, 55, 15)
      assert.deepEqual(await ev(() => ({ ...fly.sources.get(1) })), next)
      const tap = (selector) => page.tap(selector)
      await tap('[data-k="3"]')
      await page.waitForFunction(() => pendingKind === 3, null, { timeout: 2200 })
      await field.tap({ position: { x: 120, y: 130 } })

      await snap('touch', true)
      assert(await ev(() => fly.sources.size === 2 && paused))
      console.log('touch drag, orbit, single placement', first, next)
      for (const width of [390, 320]) {
        await page.setViewportSize({ width, height: 820 })
        for (const tab of ['manualPanel', 'neuroscience', 'environment']) {
          await tap('[data-panel="' + tab + '"]')
          assert(
            await page.evaluate((id) => !$(id).hidden && document.body.scrollWidth <= innerWidth, tab),
          )
        }
      }
      assert.deepEqual(errors, [])
      return
    }
    await elapsed(120)
    console.log('no stimuli', await ev(() => [fly.pose(), motor(), active.length]))
    assert(
      await ev(() => !flight.state.air && !active.length && motor().drive === 0 && motor().steer === 0),
    )
    if(process.argv.includes('--nav')){
      const arena=page.locator('#arena canvas:not(#radar)')
      const ground=async(x,y)=>arena.click({position:{x,y}})
      await click('#launch')
      await wait(()=>flight.state.z>3.6)
      await ground(262,276)
      const first=await ev(()=>flight.state.goal)
      assert(first)
      await click('[data-panel="manualPanel"]')
      await ground(540,294)
      const target=await ev(()=>flight.state.goal)
      assert(target&&target.x!==first.x)
      await snap('navigation')
      await wait(()=>!flight.state.goal)
      const end=await pose()
      console.log('goals, arrival',first,target,end.x,end.y)
      assert(Math.hypot(end.x-target.x,end.y-target.y)<.8)
      await click('[data-panel="environment"]')
      await click('[data-k="0"]')
      await ground(175,240)
      assert(await ev(()=>fly.sources.size===1&&!flight.state.goal))
      await ground(485,252)
      assert(await ev(()=>!!flight.state.goal&&fly.sources.size===1))
      await page.keyboard.press('x')
      await click('#waypoint')
      await ground(330,300)
      assert(await ev(()=>!flight.state.goal&&!$('waypoint').checked))
      await click('#land')
      await wait(()=>!flight.state.air)
      await ground(260,235)
      assert(await ev(()=>!flight.state.goal&&fly.sources.size===1))
      assert.deepEqual(errors,[])
      console.log('navigation passed')
      return
    }
    await snap('desktop', true)
    await click('#pause')
    const strengths = []
    const field = page.locator('#arena canvas:not(#radar)')
    const panel = (name) => click('[data-panel="' + name + '"]')
    async function put(k, x, y) {
      await click('[data-k="' + k + '"]')
      const box = await field.boundingBox()
      await field.click({ position: { x: box.width * x, y: box.height * y } })
      assert(await ev(() => pendingKind === null))
    }
    await field.click({ position: { x: 100, y: 180 } })
    await click('[data-k="0"]')
    await page.keyboard.press('Escape')
    await field.click({ position: { x: 120, y: 180 } })
    assert(await ev(() => !fly.sources.size))
    await put(0, 0.71, 0.46)
    await field.click({ position: { x: 100, y: 130 } })
    await field.click({ position: { x: 180, y: 190 } })
    assert(await ev(() => fly.sources.size === 1))
    strengths.push(await ev(() => fly.sample().inputs[0]))
    for (const pt of [
      { x: 158, y: 142 },
      { x: 355, y: 279 },
    ]) {
      await click('[data-k="0"]')
      await field.click({ position: pt })
      strengths.push(await ev(() => fly.sample().inputs[0]))
    }
    await put(3, 0.58, 0.28)
    await put(1, 0.64, 0.72)
    console.log('three odors', strengths)
    assert(strengths[0] < strengths[1] && strengths[1] < strengths[2] && strengths[2] <= 1)
    assert(
      await ev(
        () =>
          paused &&
          fly.sources.size === 5 &&
          new Set([...fly.sources.values()].map((s) => s.x)).size === 5,
      ),
    )
    const beforeDrag = await ev(() => [...fly.sources.values()].map(({ x, y }) => [x, y]))
    const box = await field.boundingBox()
    await page.mouse.move(box.x + 158, box.y + 142)
    await page.mouse.down()
    await page.mouse.move(box.x + 210, box.y + 201, { steps: 7 })
    await page.mouse.up()
    const afterDrag = await ev(() => [...fly.sources.values()].map(({ x, y }) => [x, y]))
    assert.notDeepEqual(beforeDrag[1], afterDrag[1])
    for (const i of [0, 2, 3, 4]) assert.deepEqual(beforeDrag[i], afterDrag[i])
    assert(await ev(() => sourceId === 2 && fly.sources.size === 5 && paused))
    console.log('direct drag selected only #2', beforeDrag[1], afterDrag[1])
    await page.selectOption('#sourcePicker', '2')
    await ev(() => {
      $('dose').value = 35
      $('dose').dispatchEvent(new Event('input'))
    })
    assert(await ev(() => fly.sources.get(2).dose === 0.35 && fly.sources.get(1).dose === 1))
    await click('#moveSource')
    await field.click({ position: { x: 173, y: 168 } })
    assert(await ev(() => fly.sources.size === 5 && !movingSource && fly.sources.get(2).dose === 0.35))
    await panel('neuroscience')
    await click('#once')
    await panel('environment')
    await click('#pause')
    await wait(() => paused)
    const mixed = await ev(() => ({
      spikes: groups.map((ids) => ids.reduce((sum, i) => sum + sums[i], 0)),
      active: active.length,
      inputs: sample.inputs,
      left: sample.left,
      right: sample.right,
      downstream: active.filter((i) => !input[i]).length,
    }))
    console.log('five-source test', mixed)
    for (const index of [0, 1, 4]) assert(mixed.spikes[index] > 0 && mixed.inputs[index] > 0)
    assert(mixed.downstream > 0 && mixed.left[0] !== mixed.right[0])
    await ev(() => scrollTo(0, 0))
    console.log(
      'no pilot input',
      await ev(() => [motion, fly.pose(), motor(), $('controlState').textContent]),
    )
    assert(await ev(() => motion === 'q' && !flight.state.air && $('auto').checked))
    await snap('multi')
    await click('#remove')
    assert(await ev(() => !fly.sources.has(2) && fly.sources.size === 4))
    await panel('neuroscience')
    await click('#once')
    await panel('environment')
    await click('#reset')
    const origin = await pose()
    console.log('ready', origin)
    await page.keyboard.press('w')
    await elapsed(150)
    await page.keyboard.press('q')
    const ground = await pose()
    console.log('walk', ground)
    assert(ground.x > origin.x + 0.2)
    await put(3, 0.58, 0.28)
    await put(0, 0.76, 0.51)
    await elapsed(40)
    console.log('sources', await ev(() => [sample.inputs, active.length, Array.from(fly.sources)]))
    assert(await ev(() => sample.inputs[0] > 0 && sample.inputs[4] > 0 && active.length > 0))
    await snap('walk')
    const takeoff = await ev(() => {
      const before = fly.pose()
      $('launch').click()
      return [before, fly.pose()]
    })
    console.log('takeoff', takeoff)
    assert(Math.abs(takeoff[0].x - takeoff[1].x) < 0.001)
    await wait(() => flight.state.z > 3.5)
    await page.keyboard.down('d')
    await elapsed(95)
    await page.keyboard.up('d')
    await put(5, 0.37, 0.68)
    await elapsed(30)
    const air = await pose()
    console.log('flight', air, await ev(() => [sample.inputs, flight.circuit.controls]))
    assert(air.air && Math.hypot(air.x - takeoff[1].x, air.y - takeoff[1].y) > 0.45)
    assert(
      await ev(
        () =>
          fly.sources.size === 3 &&
          !sample.inputs[2] &&
          sample.inputs[0] > 0 &&
          flight.circuit.controls.lift !== 0,
      ),
    )
    await snap('flight', true)
    await click('#land')
    await wait(() => !flight.state.air)
    const arrival = await pose()
    console.log('land', arrival)
    assert(Math.hypot(arrival.x - air.x, arrival.y - air.y) < 1.5)
    assert(await ev(() => fly.sources.size === 3))
    await page.keyboard.press('w')
    await elapsed(120)
    await page.keyboard.press('q')
    const finish = await pose()
    assert(Math.hypot(finish.x - arrival.x, finish.y - arrival.y) > 0.1)
    console.log('walk after landing', finish)
    await click('#reset')
    await panel('neuroscience')
    await click('#once')
    await panel('environment')
    await click('[data-k="5"]')
    await wait(() => paused)
    console.log('sugar', await ev(() => [sums[out.MN9_left], sums[out.MN9_right], sample.inputs]))
    assert(await ev(() => sums[out.MN9_left] > 0 && sums[out.MN9_right] > 0))
    await panel('neuroscience')
    await click('#cut')
    await panel('environment')
    await click('[data-k="5"]')
    await click('#pause')
    await wait(() => paused)
    assert(await ev(() => !sums[out.MN9_left] && !sums[out.MN9_right] && active.length > 0))
    await click('#reset')
    await click('#loom')
    await wait(() => flight.log.tick === 1200)
    assert(await ev(() => !flight.state.air && flight.log.counts.join() === '2476,0,0'))
    await panel('neuroscience')
    await click('#cut')
    await click('#loom')
    await wait(() => flight.log.tick === 1200)
    console.log('escape', await ev(() => [flight.log.counts, flight.log.first, flight.state.air]))
    assert(
      await ev(
        () => flight.state.air && flight.log.first === 60 && flight.log.counts.join() === '2476,16,16',
      ),
    )
    await wait(() => flight.state.z > 3.8)
    await elapsed(85)
    console.log(
      'after escape without steering',
      await ev(() => [
        flight.state.z,
        flight.state.goal,
        flight.state.land,
        $('flightstate').textContent,
      ]),
    )
    assert(await ev(() => flight.state.air && !flight.state.goal && !flight.state.land))
    await click('#openGF')
    await click('#gfTrigger')
    await click('#closeGF')
    await click('#reset')
    for (const key of ['sugar', 'bitter', 'JO', 'DM1', 'DA2']) {
      await page.selectOption('#ref', key)
      await wait(() => paused && trial && ticks === 1200)
      console.log(key, await ev(() => $('result').textContent))
      assert(await ev(() => trial.actual === trial.total && trial.actual === trial.matched))
    }
    await click('#reset')
    await panel('neuroscience')
    await click('#once')
    await panel('environment')
    await panel('manualPanel')
    await click('[data-m="1"]')
    await click('#pairs [data-move="0"]')
    await elapsed(32)
    assert(await ev(() => manual === 1 && lastLeg === 'A 组'))
    await click('[data-m="2"]')
    await click('#legs [data-move="3"]')
    await elapsed(32)
    assert(await ev(() => manual === 2 && lastLeg === '右前'))
    await click('[data-m="0"]')
    await panel('environment')
    await put(0, 0.75, 0.42)
    await put(1, 0.64, 0.72)
    await put(3, 0.58, 0.28)
    await click('#pause')
    const drift = await ev(() => {
      $('wind').value = '1'
      const right = fly.sample().inputs[0]
      $('wind').value = '-1'
      const left = fly.sample().inputs[0]
      return [right, left]
    })
    console.log('odor under opposite flows', drift)
    assert(Math.abs(drift[0] - drift[1]) > 0.001)
    await click('#remove')
    assert(await ev(() => fly.sources.size === 2 && !fly.sources.has(3)))
    await click('#clear')
    assert(await ev(() => !fly.sources.size))
    await click('#reset')
    await page.keyboard.press('Space')
    await wait(() => flight.state.z > 3.5)
    await ev(() => {
      $('gust').value = 45
      $('gust').dispatchEvent(new Event('input'))
    })
    const windStart = await pose()
    await elapsed(140)
    const windEnd = await pose()
    console.log('sidewind drift', windEnd.y - windStart.y)
    assert(windEnd.y > windStart.y + 0.1)
    await panel('manualPanel')
    await click('#single')
    assert(await ev(() => paused && flight.state.air))
    await panel('neuroscience')
    await click('[data-population="DNg02"]')
    assert(await ev(() => flight.circuit.links.has(selected)))
    await click('#big')
    await click('#big')
    await panel('manualPanel')
    assert(await ev(() => $('waypoint').checked))
    await page.locator('#arena canvas:not(#radar)').click({ position: { x: 440, y: 240 } })
    assert(await ev(() => !!flight.state.goal))
    await click('#hold')
    assert(await ev(() => !flight.state.goal))
    await click('#power')
    await wait(() => !flight.state.air)
    await click('#reset')
    await panel('environment')
    await click('[data-k="4"]')
    await elapsed(175)
    assert(await ev(() => !fly.sources.size && !fly.sample().inputs[5]))
    await click('#reset')
    await page.setViewportSize({ width: 1366, height: 768 })
    await put(3, 0.58, 0.28)
    await put(0, 0.76, 0.51)
    await elapsed(35)
    await snap('laptop')
    await click('#reset')
    for (const width of [1152, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 850 })
      await page.waitForTimeout(200)
      const overflow = await ev(() => [
        document.body.scrollWidth,
        ...[...document.querySelectorAll('.well,nav,.pad,.actions,.sensor,header')]
          .filter((e) => e.scrollWidth > e.clientWidth + 2)
          .map((e) => e.id || e.className),
      ])
      console.log('width', width, overflow)
      assert(overflow[0] <= width)
      if (width === 390) await snap('mobile', true)
    }
    assert.deepEqual(errors, [])
    console.log('Offline QA passed')
  } finally {
    await browser.close()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
