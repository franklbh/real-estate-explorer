// Exercise the web build or the standalone extension's full window. All data is synthetic.
import { chromium } from 'playwright'
import path from 'node:path'
import { BlobWriter, TextReader, ZipWriter } from '@zip.js/zip.js/lib/zip-core-native.js'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { scenarios } from '../src/demo.js'
import { checkReview } from '../tests/review-ui.mjs'
import { extensionRoot, launchExtension } from '../tests/chrome.mjs'
const extension = process.argv.includes('--extension')
const viewport = { width: 1280, height: 780 }
const b = extension
  ? await launchExtension(path.resolve('release/Real Estate Explorer'), viewport)
  : await chromium.launch({ channel: process.env.REE_CHANNEL || 'chrome', headless: true })
const context = extension ? b : await b.newContext({ viewport })
const base = extension ? await extensionRoot(context) : 'http://127.0.0.1:4173/'
const url = extension ? base + 'index.html' : base
const errors = []
context.on('weberror', (e) => errors.push(String(e.error())))
context.on('request', (req) => {
  if (!req.url().startsWith(base) && !req.url().startsWith('blob:'))
    errors.push('Unexpected request: ' + req.url())
})
context.setDefaultTimeout(4000)
const page = await context.newPage()
const q = (selector) => page.locator(selector)
const btn = (name) => page.getByRole('button', { name, exact: true })
const close = () => btn('关闭').click()
const ask = async (message) => {
  await page.getByLabel('输入搜索条件').fill(message)
  await btn('发送').click()
}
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
  await page.getByLabel('预算上限 · CAD').fill('1100000')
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
  const propertyIds = page.getByLabel('待查 PropertyID')
  assert.equal(await propertyIds.isVisible(), false)
  await page.getByText('Paragon Tax 待查 · 2 个 PID').click()
  assert.equal(await propertyIds.inputValue(), '123456789,123456780')
  await q('dialog textarea').fill(
    'PID,Actual Total,Assessment Year\n123456789,1000000,2026\n123456780,1000000,2026',
  )
  await match(q('.import-preview p'), /A001.*Unit A/)
  await match(q('.import-preview p'), /A002.*Unit B/)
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
  const brief =
    '帮我找一套在白石的独立屋，预算是两百五十万以内，要求 semiahmoo 学区，房子必须是在一九九零年到二零一零年之间建成的。'
  await ask(brief)
  await match(q('.answer').last(), '2 套候选，0 套已符合，2 套待核实')
  assert.equal(await q('.listing').count(), 2)
  assert.equal(await q('.listing').filter({ hasText: '建造年份待查' }).count(), 2)
  const applied = await q('.filter-summary').innerText()
  assert.match(applied, /1990/)
  assert.match(applied, /2010/)
  assert.doesNotMatch(applied, /Richmond|朝向|卧室|A\/C/)
  await ask('只有这一套房子吗？其他的房子呢？')
  await match(q('.answer').last(), '超出 $190,000')
  await match(q('.answer').last(), '超出 $390,000')
  assert.equal(await q('.filter-summary').innerText(), applied)
  await btn('按原因查看房源').click()
  await q('.report .choice').filter({ hasText: '超预算' }).click()
  assert.equal(await q('.listing').count(), 2)
  await match(q('.listing'), 'Baywood')
  await match(q('.listing'), 'Pacific Ridge')
  await btn('筛选明细').click()
  await q('.report .choice').filter({ hasText: '学区' }).click()
  assert.equal(await q('.listing').count(), 1)
  await match(q('.listing'), 'Beachwood')
  await btn('查看所有待核实').click()
  assert.equal(await q('.listing').count(), 2)
  await btn('只用这句话新搜').click()
  await match(q('.listing'), 'Beachwood')
  await ask('预算改成 270 万，其他条件不变')
  await match(q('.answer').last(), '3 套候选')
  await ask('帮我找一套必须有两个车位的公寓')
  await match(q('.answer').last(), '本次未应用')
  assert.equal(await q('.listing').count(), 3)
  await btn('撤销上次调整').click()
  await match(q('.answer').last(), '2 套候选')
  await btn('筛选').click()
  await page.getByPlaceholder('如 1990').fill('2015')
  await match(q('.mfoot'), '不能晚于')
  assert.ok(await btn('应用筛选').isDisabled())
  await close()
  await btn('移除最早建成').click()
  assert.doesNotMatch(await q('.filter-summary').innerText(), /1990/)
  await btn('撤销上次调整').click()
  await btn('查看 1402 Oceanbank St').click()
  await btn('核实资料').click()
  await q('#fact-year').fill('220')
  assert.ok(await btn('保存资料').isDisabled())
  await q('#fact-year').fill('2010')
  await btn('保存资料').click()
  await match(q('.detail .status'), '已符合')
  await close()
  await match(q('.answer').last(), '1 套已符合，1 套待核实')
  await page.reload()
  await match(q('.listing'), '2010 年建')
  await page.getByLabel('搜索方式').selectOption('new')
  await ask('预算改到 270 万')
  assert.doesNotMatch(await q('.filter-summary').innerText(), /White Rock|Semiahmoo|1990/)
  await choose(0)
  console.log(
    'PASS · White Rock brief, read-only explanation, rejection groups, filter and year corrections',
  )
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
  await ask('其他的房子呢？')
  await btn('按原因查看房源').waitFor()
  assert.equal(await q('.panel-body').evaluate((el) => el.scrollWidth - el.clientWidth), 0)
  await btn('编辑').click()
  assert.ok((await school.boundingBox()).width > 190)
  await close()
  await btn('返回结果').click()
  await q('.openListing').first().click()
  await btn('核实资料').click()
  assert.equal(await q('.mbody').evaluate((el) => el.scrollWidth - el.clientWidth), 0)
  await close()
  await page.setViewportSize({ width: 1280, height: 780 })
  const upload = (csv) =>
    q('dialog input[type=file]')
      .last()
      .setInputFiles({
        name: 'test.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(csv),
      })
  const csvHeader = 'ML #,Unit,Address,City,Type,List Price,Beds,Baths,Sq Ft,BB,Status,PID\n'
  const csvRow = (i) =>
    [
      'D' + i,
      301 + i,
      '14970 Marine Drive',
      'VRI',
      'APTU',
      i === 0 ? '850000' : '850000.01',
      2,
      2.5,
      900,
      i < 30 ? 'BB5' : i < 54 ? 'BB6' : i < 134 ? 'BB1' : '',
      'A',
      String(i + 1).padStart(9, '0'),
    ].join(',')
  await btn('导入房源').click()
  await upload(csvHeader + Array.from({ length: 333 }, (_, i) => csvRow(i)).join('\n'))
  await btn('导入并分析 333 套').waitFor()
  await q('.coverage summary').click()
  await match(q('.data-line'), '134 / 333')
  // The next file replaces a valid preview, even if it is invalid.
  await upload('Address,Price\nX,1234')
  await match(q('dialog .warning'), '缺少 ML #')
  assert.equal(await btn('导入并分析 333 套').count(), 0)
  await upload(csvHeader + Array.from({ length: 333 }, (_, i) => csvRow(i)).join('\n'))
  await btn('导入并分析 333 套').click()
  await match(q('.progress'), '333 / 333')
  await ask('列治文公寓，100万以内，正好两卧，至少两卫，客厅朝南或东南')
  await match(q('.answer').last(), '54 套已符合')
  await match(q('.answer').last(), '199 套暂无资料')
  await match(q('.listing'), '仅 Exposure')
  await q('.heart').first().click()
  await btn('筛选').click()
  assert.equal(await q('dialog').getByLabel('最多卧室').inputValue(), '2')
  await q('dialog').getByLabel('最少卫浴').fill('2.5')
  await page.getByLabel('最小面积').fill('901')
  await page.getByLabel('最大面积').fill('900')
  await match(q('.mfoot'), '下限不能超过上限')
  await page.getByLabel('最小面积').fill('900')
  await btn('应用筛选').click()
  await match(q('.answer').last(), '54 套已符合')
  await btn('导入房源').click()
  await q('dialog textarea').fill(
    'ML #,Unit,Address,Public Remarks\nD0,301,14970 Marine Drive,In-suite A/C\nD1,999,14970 Marine Drive,Wrong home\nD333,634,14970 Marine Drive,Unknown',
  )
  await btn('核对数据').click()
  await match(q('.import-preview'), '新增 1 套 · 补齐 1 套 · 冲突 1 套')
  await btn('合并后共 334 套').click()
  await match(q('.progress'), '334 / 334')
  await match(q('nav .num'), '1')
  await match(q('.filter-summary'), '900 ft²')
  await btn('核实工具').click()
  await q('.address-lookup summary').click()
  await page.getByLabel('Unit（可选）').fill('301')
  await page.getByLabel('门牌和街道').fill('14970 Marine Drive')
  await match(q('.address-lookup'), 'Semiahmoo Secondary')
  await match(q('.address-lookup'), 'WHITE ROCK Elementary')
  await match(q('.address-lookup'), '未核实单元')
  await page.getByLabel('Unit（可选）').clear()
  await q('.address-lookup select').selectOption('Surrey')
  await page.getByLabel('门牌和街道').fill('13450 104 Avenue')
  await match(q('.address-lookup [role=status]'), 'Kwantlen Park Secondary')
  await match(q('.address-lookup [role=status]'), 'OLD YALE ROAD Elementary')
  await page.getByLabel('核实范围').selectOption('all')
  await btn('朝向').click()
  assert.equal(await q('.tool-row').count(), 40)
  await btn('再显示 40 套').click()
  assert.equal(await q('.tool-row').count(), 80)
  await page.getByLabel('只看需复查').check()
  const lookup = page.getByLabel('按编号或地址查找')
  await lookup.fill('列治文')
  await match(q('.workspace-tools'), '显示 333 / 334 套')
  await lookup.fill('D333')
  await match(q('.tool-row'), '缺朝向')
  await q('.tool-row').click()
  await btn('测客厅朝向').waitFor()
  await page.keyboard.press('Escape')
  await btn('规划').click()
  await match(q('.tool-row'), '待核实')
  await lookup.fill('')
  await btn('估值').click()
  await btn('补充评估表').click()
  await page.getByText('Paragon Tax 待查 · 333 个 PID').click()
  await page.getByLabel('待查 PID 分组').selectOption({ index: 33 })
  assert.equal(await propertyIds.inputValue(), '000000331,000000332,000000333')
  await upload('ML #,Actual Total,Assessment Year\nD0,1000000,2026\nD1,1000000,2026\nD2,1000000,2025')
  await btn('应用 3 套评估').click()
  await match(q('.tool-calc'), '试算 334 套 · 可比较 3 套 · 达标 1 套')
  await q('.tool-calc select').selectOption('2026')
  await match(q('.tool-calc'), '可比较 2 套 · 达标 1 套')
  await match(q('.tool-row'), '上限为 $850,000')
  const trialDetail = q('.detail .block').filter({
    has: page.getByRole('heading', { name: 'BC Assessment' }),
  })
  await match(q('.tool-row'), '< 15%')
  await q('.tool-row').filter({ hasText: '< 15%' }).first().click()
  await match(trialDetail, '尚未应用')
  await match(trialDetail, '< 15%')
  await match(trialDetail, '上限为 $850,000')
  // Updating this listing should update its trial without committing the proposed filter.
  for (const [price, expected] of [
    ['850000', '15.00%'],
    ['850000.01', '< 15%'],
  ]) {
    await btn('核实资料').click()
    await page.getByLabel('挂牌价 · CAD').fill(price)
    await btn('保存资料').click()
    await match(trialDetail, expected)
    await match(trialDetail, '尚未应用')
  }
  await page.keyboard.press('Escape')
  await match(q('.tool-calc'), '可比较 2 套 · 达标 1 套')
  await q('.tool-row').filter({ hasText: '评估年份不符' }).first().click()
  await match(trialDetail, '评估年份不符，请核对 2026 年数据')
  await page.keyboard.press('Escape')
  for (const width of [320, 420, 768, 1280]) {
    await page.setViewportSize({ width, height: 740 })
    assert.equal(
      await q('.workspace-tools').evaluate((el) => el.scrollWidth - el.clientWidth),
      0,
      'tools width ' + width,
    )
  }
  await btn('应用为必需条件').click()
  await match(q('.answer').last(), '1 套已符合')
  await match(q('.listing'), '15.0%')
  await q('.tabs button').last().click()
  await match(q('.listing'), '< 15%')
  await q('.listing').filter({ hasText: '< 15%' }).first().locator('.openListing').click()
  await match(q('.detail'), '上限为 $850,000')
  assert.doesNotMatch(await trialDetail.innerText(), /尚未应用/)
  await close()
  await page.reload()
  await match(q('.progress'), '334 / 334')
  await match(q('.filter-summary'), '2026')
  console.log(
    'PASS · 333-row import, bad-file recovery, partial append, school/plan/assessment tools and exact price boundaries',
  )

  // Simulate a tab that missed a broadcast while suspended. Its stale local
  // snapshot must never replace a newer batch, even with an identical ML #.
  const stale = await context.newPage()
  await stale.addInitScript(() => {
    delete window.BroadcastChannel
  })
  await stale.goto(url)
  await match(stale.locator('.progress'), '334 / 334')
  const editor = await context.newPage()
  await editor.goto(url)
  await editor.getByRole('button', { name: '管理数据' }).click()
  await editor.locator('.choice').filter({ hasText: '补充 BC Assessment' }).click()
  await editor.locator('dialog textarea').fill('ML #,Actual Total,Assessment Year\nD5,1000000,2026')
  await editor.getByText('应用 1 套评估').waitFor()
  await btn('导入房源').click()
  await upload('ML #,Unit,Address,City,List Price\nD5,888,100 New Road,Richmond,850000')
  await page.getByLabel(/追加到现有批次/).uncheck()
  await btn('替换并导入 1 套').click()
  await match(q('.listing'), '100 New Road')
  await match(editor.locator('.progress'), '1 / 1')
  assert.equal(await editor.locator('dialog').count(), 0)
  await stale.locator('.heart').first().click()
  await match(stale.locator('.warning'), '另一窗口已更新数据')
  await match(stale.locator('.listing'), '100 New Road')
  await page.reload()
  await match(q('.listing'), '100 New Road')
  await editor.close()
  await stale.close()
  console.log('PASS · cross-tab batch replacement cancels open joins and refuses stale writes')
  await btn('导入房源').click()
  await upload(
    'ML #,Address,City,Type,Mode,List Price,Actual Total,Assessment Year,Exposure,ac\n' +
      'A1,100 Test St,Richmond,Condo,sale,700000,,,South,\n' +
      'A2,200 Test St,Richmond,Condo,rent,3500,900000,2026,North,\n' +
      'A3,300 Test St,Richmond,Condo,sale,800000,,,,true',
  )
  await page.getByLabel(/追加到现有批次/).uncheck()
  await btn('替换并导入 3 套').click()
  await match(q('.progress'), '3 / 3')
  await btn('查看 200 Test St').click()
  await btn('核实资料').click()
  assert.equal(await page.getByLabel('月租 · CAD').inputValue(), '3500')
  await page.getByLabel('交易类型').selectOption('sale')
  assert.equal(await page.getByLabel('挂牌价 · CAD').inputValue(), '')
  await q('.factform').getByLabel('房型').selectOption('house')
  await page.getByLabel('后院朝向').waitFor()
  await btn('保存资料').click()
  await match(trialDetail, '缺少有效的挂牌价')
  await close()
  await page.reload()
  await btn('查看 200 Test St').click()
  await match(trialDetail, '缺少有效的挂牌价')
  await btn('还原这套房的核实记录').click()
  await match(q('.d-summary'), '$3,500 / 月')
  await close()
  await btn('查看 100 Test St').click()
  await btn('核实资料').click()
  await page.getByLabel('评估总额 · CAD').fill('1000000')
  await btn('保存资料').click()
  await match(trialDetail, '缺少评估年份')
  await close()
  await btn('导入房源').click()
  await upload('ML #,Address,Assessment Year\nA1,100 Test St,2026')
  await match(q('.import-preview'), '新增 0 套 · 补齐 0 套 · 冲突 1 套')
  await btn('合并后共 3 套').click()
  await btn('查看 100 Test St').click()
  await match(trialDetail, '缺少评估年份')
  await close()
  await btn('管理数据').click()
  await q('.choice').filter({ hasText: '补充 BC Assessment' }).click()
  await upload('ML #,Actual Total,Assessment Year,Mode\nA1,1000000,2026,sale\nA3,900000,2026,rent')
  await match(q('.import-preview'), '可补充 1 套 · 已一致 0 套 · 跳过 1 行')
  await btn('应用 1 套评估').click()
  await btn('查看 100 Test St').click()
  await match(trialDetail, '低于估值 30.00%')
  await btn('还原这套房的核实记录').click()
  await match(trialDetail, '未提供评估总额')
  await close()
  await btn('筛选').click()
  await q('dialog').getByLabel('至少低于评估价 %').fill('15')
  await match(q('dialog .hint'), '只筛选出售房源')
  await btn('应用筛选').click()
  await match(q('.filter-summary'), '在售')
  await btn('移除交易').click()
  await match(q('.toast'), '先移除估值要求')
  await match(q('.filter-summary'), '在售')
  await btn('撤销上次调整').click()
  await ask('带空调，低于评估价15%')
  await match(q('.filter-summary'), '在售')
  await ask('预算改到200万，评估价比挂牌价低15%')
  await match(q('.answer').last(), '本次未应用')
  assert.doesNotMatch(await q('.filter-summary').innerText(), /2,000,000/)
  await ask('找列治文公寓，朝南，带空调')
  await match(q('.answer').last(), '2 套待核实')
  await btn('筛选明细').click()
  await q('.report .choice').filter({ hasText: '户内制冷' }).click()
  await match(q('h1 span'), /^1$/)
  assert.equal(await q('.listing').count(), 1)
  await btn('查看 100 Test St').click()
  await ac.getByText('确认符合').click()
  await match(q('.detail .status'), '已符合')
  await close()
  await match(q('h1 span'), /^0$/)
  assert.equal(await q('.listing').count(), 0)
  await btn('查看所有待核实').click()
  await match(q('h1 span'), /^1$/)
  await match(q('.listing'), '300 Test St')
  console.log(
    'PASS · mode change, manual fact and partial append, undo, review group after last correction',
  )

  // Same building and price, reversed order. Only ML # identifies the matching unit.
  const spreadsheet = (status) => ({
    name: 'Spreadsheet.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'ML #,Status,City,Address,Price,TypeDwel\r\n' +
        `R101,${status},Richmond,101 700 Example Road,750000,APTU\r\n` +
        'R102,A,Richmond,102 700 Example Road,750000,APTU',
    ),
  })
  const zip = new ZipWriter(new BlobWriter(), { useWebWorkers: false })
  await zip.add(
    'Export.txt',
    new TextReader(
      'ML #\tStatus\tCity\tStreet Name\tList Price\tTypeDwel\tUnit AIRCO\tFaces S\tFaces SE\tPublic Remarks\r\n' +
        'R102\tActive\tRichmond\tEXAMPLE\t750000\tAPTU\t\t\t640\tNo in-suite AC.\r\n' +
        'R101\tActive\tRichmond\tEXAMPLE\t750000\tAPTU\t540\t639\t\t"Bright" home. In-suite AC.',
    ),
  )
  const custom = {
    name: 'Export.TMP.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(await (await zip.close()).arrayBuffer()),
  }
  await btn('导入房源').click()
  const pair = q('dialog input[type=file][multiple]')
  await pair.setInputFiles([spreadsheet('S'), custom])
  await match(q('dialog [role=alert]'), '挂牌资料不一致')
  assert.equal(await q('.import-preview').count(), 0)
  await pair.setInputFiles([spreadsheet('A'), custom])
  await match(q('.import-preview p'), 'R101 101 700 Example Road')
  await page.getByLabel(/追加到现有批次/).uncheck()
  await btn('替换并导入 2 套').click()
  await match(q('.progress'), '2 / 2')
  await ask('列治文公寓，客厅朝南或东南，带空调')
  await match(q('.answer').last(), '1 套已符合')
  assert.equal(await q('.listing').count(), 1)
  await btn('查看 101 700 Example Road').click()
  await match(q('.detail .status'), '已符合')
  await match(q('.detail .block'), '"Bright" home. In-suite AC.')
  await match(q('.detail .block'), 'AX1 Air Conditioning')
  await close()
  console.log('PASS · paired Paragon CSV + ZIP, status mismatch recovery and correct unit match')
  await checkReview({ page, q, btn, match, ask, upload, close })
  assert.deepEqual(errors, [])
  console.log('PASS · widths 320–1440px, no unexpected network requests or browser errors')
} catch (e) {
  console.error('UI state:', (await page.locator('body').innerText()).slice(-950), errors)
  throw e
} finally {
  await b.close()
}
