import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import Papa from 'papaparse'

async function syntheticPlan(page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 600
    canvas.height = 400
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, 600, 400)
    ctx.strokeStyle = 'black'
    ctx.lineWidth = 6
    ctx.strokeRect(30, 30, 540, 340)
    ctx.beginPath()
    for (const x of [140, 395]) {
      ctx.moveTo(x, 30)
      ctx.lineTo(x, 370)
    }
    for (const y of [145, 245]) {
      ctx.moveTo(30, y)
      ctx.lineTo(570, y)
    }
    ctx.stroke()
    return canvas.toDataURL().split(',')[1]
  })
  return { name: 'local-only.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') }
}

export async function checkReview({ page, q, btn, match, ask, upload, close }) {
  await btn('导入房源').click()
  await upload(
    Papa.unparse([
      [
        'ML #',
        'Unit',
        'Address',
        'City',
        'Type',
        'Price',
        'Exposure',
        'ac',
        'FlrPlnCt',
        'Assoc Doc',
        'PicCount',
        'Floorplan URL',
        'Public Photo Caption',
        'planDirection',
        'yardDirection',
        'planMatched',
      ],
      ...[
        ['', 'Y', 1, 0, 25, 'https://example.org/not-exported', '', ''],
        ['South', '', 0, 1, 4, '', 'In-suite AC.', ''],
        ['North', 'Y', 1, 0, 20, '', '', ''],
        ['', '', '', '', '', '', '', ''],
        ['South', 'Y', 0, 0, 0, '', '', 'E'],
        ['South', 'Y', 1, 0, 9, '', '', ''],
      ].map((facts, i) => [
        'Q' + (i + 1),
        101 + i,
        '700 Test Road',
        'Richmond',
        'Condo',
        750000,
        ...facts,
        ...(i === 0 ? ['W', 'No'] : ['', '']),
      ]),
    ]),
  )
  await page.getByLabel(/追加到现有批次/).uncheck()
  await btn('替换并导入 6 套').click()
  await match(q('.progress'), '6 / 6')
  await ask('列治文公寓，客厅朝南，带空调')
  await match(q('.answer').last(), '1 套已符合')
  const tabs = async () => (await q('.tabs button span').allTextContents()).map(Number)
  assert.deepEqual(await tabs(), [4, 1, 3, 1, 1])
  await btn('待查清单').click()
  await match(q('.workspace-tools'), '显示 4 / 6 套')
  const tag = page.getByLabel('待查项目')
  const tools = q('.workspace-tools')
  assert.equal(await page.getByLabel('核实范围').inputValue(), 'all')
  await page.getByLabel('核实范围').selectOption('visible')
  await match(tools, '显示 3 / 4 套')
  await page.getByLabel('核实范围').selectOption('all')
  await btn('只差户内 A/C · 1 套').click()
  await match(tools, '显示 1 / 6 套')
  await match(q('.tool-row'), 'Q2')
  await btn('只差朝向 · 2 套').click()
  await match(tools, '显示 2 / 6 套')
  await tag.selectOption('来源冲突')
  assert.equal(await q('.tool-row').count(), 1)
  await match(q('.tool-row'), 'Q5')
  await tag.selectOption('有图纸或链接')
  await match(q('.tool-row'), 'Q1')
  await match(q('.tool-row'), '图纸 1 · 附件 0 · 照片 25')
  await page.setViewportSize({ width: 320, height: 700 })
  assert.equal(await tools.evaluate((el) => el.scrollWidth - el.clientWidth), 0)
  const exportRows = async (button) => {
    const [download] = await Promise.all([page.waitForEvent('download'), btn(button).click()])
    const csv = await readFile(await download.path(), 'utf8')
    assert.doesNotMatch(csv, /local-only\.png|example\.org|blob:|data:image/)
    return Papa.parse(csv, { header: true }).data
  }
  const pending = await exportRows('导出清单')
  assert.deepEqual(
    pending.map((r) => r['ML #']),
    ['Q1'],
  )
  assert.equal(pending[0]['Review Items'], '客厅朝向')
  await q('.tool-row').click()
  await btn('测客厅朝向').click()
  const input = q('.orientation-tool input')
  const plan = await syntheticPlan(page)
  await input.setInputFiles(Array(61).fill(plan))
  await match(q('.orientation-tool [role=alert]'), '一次最多选择 60 张')
  const photo = {
    name: 'room.jpg',
    mimeType: 'image/jpeg',
    buffer: await readFile('public/photos/6.jpg'),
  }
  await input.setInputFiles([photo, plan, { ...plan, buffer: Buffer.from('invalid image') }])
  await match(q('.photo-tray'), '已检查 3 / 3 张 · 疑似图纸 1 张 · 失败 1 张')
  const pictures = q('.photo-tray button')
  assert.equal(await pictures.first().getAttribute('aria-label'), '图片 2 · 疑似图纸')
  assert.equal(await q('.orientation-apply').count(), 0)
  await pictures.last().click()
  const image = q('.orientation-image')
  await image.locator('img').evaluate((i) => i.decode())
  await image.click({ position: { x: 50, y: 30 } })
  await match(q('.orientation-instruction'), '2 / 4')
  await pictures.first().click()
  await image.locator('img').evaluate((i) => i.decode())
  await match(q('.orientation-instruction'), '1 / 4')
  assert.equal(await q('.detail').evaluate((el) => el.scrollWidth - el.clientWidth), 0)
  const box = await image.boundingBox()
  for (const [x, y] of [
    [0.15, 0.6],
    [0.15, 0.1],
    [0.6, 0.4],
    [0.6, 0.86],
  ])
    await image.click({ position: { x: box.width * x, y: box.height * y } })
  await match(q('.orientation-instruction'), '客厅朝南')
  await q('.orientation-apply').click()
  await match(q('.detail .status'), '已符合')
  await match(q('.detail'), '本次选择第 2 张')
  await q('dialog[open]').last().getByRole('button', { name: '关闭' }).click()
  await match(tools, '显示 0 / 6 套')
  assert.equal(await btn('导出清单').isDisabled(), true)
  await tag.selectOption('户内 A/C')
  await match(tools, '显示 2 / 6 套')
  await page.getByLabel('按编号或地址查找').fill('Q2')
  await match(tools, '显示 1 / 6 套')
  await match(q('.tool-row'), '公开照片说明')
  await close()
  await page.setViewportSize({ width: 1280, height: 780 })
  await page.reload()
  await match(q('.progress'), '已分析 6 / 6')
  assert.deepEqual(await tabs(), [4, 2, 2, 1, 1])
  const result = await exportRows('导出当前分组')
  const measured = result.find((r) => r['ML #'] === 'Q1')
  assert.match(measured['Plan Evidence'], /本次选择第 2 张 · 客厅朝南/)
  assert.equal(measured['Review Items'], '')
  assert.match(measured['Checks'], /Floor Plan/)
  assert.match(result.find((r) => r['ML #'] === 'Q6')['Checks'], /仅有 Exposure/)
  const open = q('.listing').filter({ hasText: '#101' }).locator('.openListing')
  await open.click()
  await btn('核实资料').click()
  await q('.factform').getByLabel('户型图客厅朝向').selectOption('E')
  await btn('保存资料').click()
  await match(q('.detail .status'), '不符合')
  assert.doesNotMatch(await q('.detail').innerText(), /本次选择第 2 张/)
  await btn('核实资料').click()
  await q('.factform').getByLabel('房型').selectOption('house')
  await btn('保存资料').click()
  await match(q('.detail'), '缺少后院方向')
  assert.doesNotMatch(await q('.detail').innerText(), /地块图 · 西/)
  await close()
  console.log(
    'PASS · Unit-specific review → filtered export → image triage → measurement → saved evidence and correction',
  )
}
