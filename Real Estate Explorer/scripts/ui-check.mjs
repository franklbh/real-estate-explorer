// Run with a production build served on 127.0.0.1:4173. All data is synthetic.
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { scenarios } from '../src/demo.js'
const b = await chromium.launch({ channel: process.env.REE_CHANNEL || 'chrome', headless: true })
const context = await b.newContext({ viewport: { width: 1280, height: 780 } })
const url = 'http://127.0.0.1:4173/'
const errors = []
context.on('weberror', (e) => errors.push(String(e.error())))
context.on('request', (req) => {
  if (!req.url().startsWith(url) && !req.url().startsWith('blob:'))
    errors.push('Unexpected request: ' + req.url())
})
context.setDefaultTimeout(4000)
const page = await context.newPage()
const q = (selector) => page.locator(selector)
const btn = (name) => page.getByRole('button', { name, exact: true })
const close = () => btn('关闭').click()
const match = async (loc, string) => {
  await loc.filter({ hasText: string }).first().waitFor()
}
const choose = async (i) => {
  await btn('快捷搜索').click()
  await q('.choice').filter({ hasText: scenarios[i][0] }).click()
  await q('.listing').first().waitFor()
}
try {
  await page.goto(url)
  await match(q('.progress'), '27 / 27')
  await match(q('h1'), '11')
  assert.equal(await q('.listing').count(), 11)
  assert.equal(await q('.summary-line').count(), 7)
  await btn('筛选').click()
  const school = page.getByPlaceholder('如 Semiahmoo Secondary')
  assert.ok((await school.boundingBox()).width > 250)
  await page.getByPlaceholder('不限').first().fill('1100000')
  await btn('应用筛选').click()
  await match(q('h1'), '12')
  await btn('比较筛选条件').click()
  await match(q('.compare-body'), '新入选 · 1')
  await btn('恢复上一轮筛选').click()
  await match(q('h1'), '11')
  await q('.heart').first().click()
  await q('nav button').nth(1).click()
  assert.equal(await q('.listing').count(), 1)
  await btn('房源搜索').click()
  await q('.tabs button').nth(2).click()
  await q('.openListing').first().click()
  const ac = q('.criterion').filter({ hasText: '户内制冷' })
  await ac.getByText('确认符合').click()
  await match(q('.detail .status'), '已符合')
  await ac.getByText('撤销人工核实').click()
  await match(q('.detail .status'), '待核实')
  await btn('测客厅朝向').click()
  await q('.orientation-tool input').setInputFiles('public/photos/6.jpg')
  const target = q('.orientation-image')
  await target.locator('img').evaluate((i) => i.decode())
  const box = await target.boundingBox()
  for (const [x, y] of [
    [0.2, 0.3],
    [0.2, 0.1],
    [0.6, 0.4],
    [0.6, 0.8],
  ])
    await target.click({ position: { x: box.width * x, y: box.height * y } })
  await match(q('.orientation-instruction'), '客厅朝南')
  await q('.orientation-apply').click()
  await match(q('.detail'), 'Floor Plan')
  await close()
  await choose(1)
  await q('.openListing').first().click()
  await match(q('.detail'), '地图未注明学年')
  await close()
  await q('textarea').first().fill('预算和学区不变，加上 South Surrey')
  await btn('发送').click()
  await match(q('.filter-summary'), 'South Surrey')
  await match(q('.tags'), '新入选')
  for (const i of [2, 3, 4, 5, 6]) {
    await choose(i)
    assert.ok((await q('.listing').count()) > 0)
    if (i === 5) {
      await q('.openListing').first().click()
      await match(q('.detail'), 'OCP')
      await close()
    }
  }
  await btn('列表视图').click()
  await q('.cards.list').waitFor()
  await page.reload()
  await match(q('.filter-summary'), '出租')
  await match(q('nav'), '1')
  console.log(
    'PASS · 7 demo scenarios, edit + compare, bookmarks, history, manual review, orientation, GIS and persistence',
  )
  const peer = await context.newPage()
  await peer.goto(url)
  await peer.waitForSelector('.listing')
  await btn('导入房源').click()
  const csv =
    'ML #,PID,Address,City,Type,List Price,Exposure,Public Remarks\nA001,123456789,Unit A,Richmond,Condo,850000,South,In-suite A/C.\nA002,123456780,Unit B,Richmond,Condo,850001,North,Heat pump\n'
  await q('dialog textarea').fill(csv)
  await btn('核对数据').click()
  await btn('导入并分析 2 套').click()
  await match(q('.progress'), '2 / 2')
  await match(peer.locator('.progress'), '2 / 2')
  await btn('管理数据').click()
  await q('.choice').filter({ hasText: '补充 BC Assessment' }).click()
  await q('dialog textarea').fill(
    'PID,Actual Total,Assessment Year\n123456789,1000000,2026\n123456780,1000000,2026',
  )
  await btn('应用 2 套评估').click()
  await choose(2)
  await match(q('h1'), '1')
  await match(q('.tags'), '15.0%')
  const [download] = await Promise.all([page.waitForEvent('download'), btn('导出当前分组').click()])
  const data = await readFile(await download.path(), 'utf8')
  assert.ok(data.includes('A001') && !data.includes('A002'))
  await btn('管理数据').click()
  await q('.choice').filter({ hasText: '清除本地数据' }).click()
  await btn('确认清除').click()
  await match(q('.progress'), '27 / 27')
  await peer.close()
  console.log('PASS · CSV, BC Assessment, exact threshold, tab sync, export and reset')
  for (const width of [1440, 1280, 1024, 885, 768, 640, 585, 420, 380, 320]) {
    await page.setViewportSize({ width, height: 740 })
    assert.deepEqual(
      await page.evaluate(() =>
        [document.body, document.querySelector('main'), document.querySelector('.tabs')].map(
          (n) => n.scrollWidth - n.clientWidth,
        ),
      ),
      [0, 0, 0],
      'layout ' + width,
    )
  }
  await btn('Agent').click()
  await btn('编辑').click()
  assert.ok((await school.boundingBox()).width > 190)
  await close()
  await btn('返回结果').click()
  await q('.openListing').first().click()
  await btn('核实资料').click()
  assert.equal(await q('.mbody').evaluate((el) => el.scrollWidth - el.clientWidth), 0)
  await close()
  assert.deepEqual(errors, [])
  console.log('PASS · widths 320–1440px, no unexpected network requests or browser errors')
} catch (e) {
  console.error('UI state:', (await page.locator('body').innerText()).slice(-950), errors)
  throw e
} finally {
  await b.close()
}
