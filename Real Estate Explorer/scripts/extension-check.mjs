// Real panel, chrome.scripting and content capture against synthetic local HTML.
// Trigger the actual Chrome toolbar action on a test tab. Do not add site permissions.
import { Uint8ArrayReader, Uint8ArrayWriter, ZipReader } from '@zip.js/zip.js/lib/zip-core-native.js'
import { extensionRoot, launchExtension } from '../tests/chrome.mjs'
import assert from 'node:assert/strict'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { readVisibleResults } from '../extension/capture.js'
import { pageColumns } from '../extension/columns.js'
import { parseListings } from '../src/import.js'
import { checkAlignment, checkSpreadsheet, spreadsheet } from '../tests/capture.mjs'

const origin = 'https://mock.paragonrels.com'
const fixture =
  '<table><tr><th>ML #</th><th>Address</th><th>City</th><th>List Price</th>' +
  '<th>Yr Blt</th><th>BB5 - South</th><th>Private Remarks</th><th>Remarks</th>' +
  '<th>Public Remarks</th><th>内部 Public Remarks</th><th>Property Type</th>' +
  '<th>Type of Dwelling</th><th>A/C</th><th hidden>View</th></tr>' +
  '<tr><td>M01</td><td>1 Example St</td><td>Richmond</td><td>$850,000</td><td>2008</td>' +
  '<td>Yes</td><td>IGNORE-ME</td><td>IGNORE-ME</td>' +
  '<td>Bright "unit"<span aria-hidden="true">IGNORE-ME</span><span style="opacity:0">IGNORE-ME</span></td>' +
  '<td>IGNORE-ME</td><td>Residential Attached</td><td>APTU</td><td>Yes</td><td>IGNORE-ME</td></tr>' +
  '<tr hidden><td>M02</td><td>Ignore</td></tr></table>'
const tmp = await mkdtemp(path.join(tmpdir(), 'ree-extension-'))
const dir = path.join(tmp, 'Real Estate Explorer')
const profile = path.join(tmp, 'profile')
const errors = []
async function launch(userDir) {
  const context = await launchExtension(dir, { width: 320, height: 730 }, userDir)
  context.setDefaultTimeout(5000)
  context.on('weberror', (e) => errors.push(e.error().message))
  context.on('request', (req) => {
    if (!/^(chrome-extension:|blob:)/.test(req.url()) && !req.url().startsWith(origin + '/'))
      errors.push('Unexpected request: ' + req.url())
  })
  await context.route('**/*', (route) => {
    const address = route.request().url()
    if (/^(chrome-extension:|blob:)/.test(address)) return route.continue()
    const html = (body) => route.fulfill({ contentType: 'text/html', body })
    if (address === origin + '/demo') return html(fixture)
    if (address === origin + '/workspace')
      return html('<iframe id="ifSpreadsheet" src="/sheet"></iframe>')
    if (address === origin + '/sheet') return html(spreadsheet)
    return route.abort()
  })
  return context
}
async function unpack() {
  const bytes = await readFile('release/Real Estate Explorer - Mac.zip')
  const reader = new ZipReader(new Uint8ArrayReader(bytes), { useWebWorkers: false })
  try {
    for (const entry of await reader.getEntries()) {
      const file = path.resolve(tmp, entry.filename)
      assert.ok(file.startsWith(dir + path.sep) || file === path.join(tmp, 'Mac 安装指南.html'))
      assert.doesNotMatch(entry.filename, /\.(csv|log|map|xlsx?|zip)$|\.DS_Store/i)
      await mkdir(path.dirname(file), { recursive: true })
      await writeFile(file, await entry.getData(new Uint8ArrayWriter(), { checkSignature: true }))
    }
  } finally {
    await reader.close()
  }
  assert.match(await readFile(path.join(tmp, 'Mac 安装指南.html'), 'utf8'), /chrome:\/\/extensions/)
}
let chrome
try {
  await unpack()
  const manifestFile = path.join(dir, 'manifest.json')
  const manifest = JSON.parse(await readFile(manifestFile, 'utf8'))
  assert.deepEqual(manifest.permissions.toSorted(), ['activeTab', 'scripting', 'sidePanel'])
  assert.equal(manifest.host_permissions, undefined)

  chrome = await launch(profile)
  const base = await extensionRoot(chrome)
  const home = await chrome.newPage()
  await home.goto(base + manifest.side_panel.default_path)
  await home.locator('.listing').first().waitFor()
  assert.equal(await home.locator('iframe').count(), 0)
  await home.locator('#analyze').click()
  await home.locator('#status').filter({ hasText: '请在 Paragon 结果页' }).waitFor()
  await home.locator('.right-head .btn span').filter({ hasText: '导入房源' }).waitFor()
  await home.setViewportSize({ width: 320, height: 560 })
  await home.getByRole('button', { name: '导入房源' }).click()
  const upload = home.locator('dialog input[type=file][multiple]')
  const visibleInDialog = (selector) =>
    home.waitForFunction((selector) => {
      const item = document.querySelector(selector)?.getBoundingClientRect()
      const body = document.querySelector('dialog .mbody').getBoundingClientRect()
      return item && item.top >= body.top - 1 && item.bottom <= body.bottom + 1
    }, selector)
  await upload.setInputFiles({
    name: 'invalid.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Foo,Bar\nExample,100'),
  })
  await visibleInDialog('dialog [role=alert]')
  await home
    .locator('dialog textarea')
    .fill('ML #,Address,City,List Price\nDEMO0,200 Example St,Richmond,600000')
  await home.getByRole('button', { name: '核对数据' }).click()
  await visibleInDialog('.import-preview p')
  await home.getByRole('button', { name: '关闭', exact: true }).click()
  const [full] = await Promise.all([chrome.waitForEvent('page'), home.getByText('打开大窗口').click()])
  await full.waitForURL(base + 'index.html')
  await full.setViewportSize({ width: 1280, height: 800 })
  await full.locator('.listing').first().waitFor()
  assert.equal(await full.locator('#analyze').count(), 0)
  await full.getByRole('button', { name: '导入房源' }).click()
  await full.locator('dialog input[type=file][multiple]').setInputFiles({
    name: 'example.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('ML #,Address,City,List Price\nDEMO1,100 Example St,Richmond,700000'),
  })
  await full.getByRole('button', { name: '导入并分析 1 套' }).click()
  await home.locator('.listing').filter({ hasText: '100 Example St' }).waitFor()
  await home.locator('.heart').first().click()
  await full.locator('.heart[aria-pressed="true"]').waitFor()
  await chrome.close()
  chrome = await launch(profile)
  const restored = await chrome.newPage()
  await restored.setViewportSize({ width: 1280, height: 800 })
  // A delayed map used to cause a second analysis, briefly resetting all counts to zero.
  await restored.addInitScript(() => {
    const fetch = window.fetch
    window.fetch = (file, options) => {
      if (file !== '/geo/civic.json.gz') return fetch(file, options)
      return new Promise((resolve) => {
        window.skipMissingLayer = () => resolve(new Response(null, { status: 404 }))
      })
    }
  })
  await restored.goto(base + 'index.html')
  await restored.locator('.loading').filter({ hasText: '正在载入本地地图' }).waitFor()
  assert.equal(await restored.locator('.progress .complete').count(), 0)
  await restored.evaluate(() => window.skipMissingLayer())
  await restored
    .locator('.listing')
    .filter({ hasText: '100 Example St' })
    .locator('.heart[aria-pressed="true"]')
    .waitFor()
  await chrome.close()
  assert.deepEqual(errors, [])
  console.log(
    'PASS · offline Mac ZIP, wrong tab, full window, CSV, sync, Chrome restart and missing map',
  )

  chrome = await launch()
  assert.equal(await extensionRoot(chrome), base)
  const other = await chrome.newPage()
  await other.goto(base + 'index.html')
  await other.waitForSelector('.listing')
  const table = await chrome.newPage()
  await table.goto(origin + '/demo')
  const capture = () => table.evaluate(readVisibleResults, pageColumns)
  const data = await capture()
  assert.equal(data.count, 1)
  assert.ok(!data.text.includes('IGNORE-ME') && !data.text.includes('M02'))
  assert.deepEqual(parseListings(data.text).listings, [
    {
      id: 'M01',
      address: '1 Example St',
      city: 'Richmond',
      price: 850000,
      yearBuilt: 2008,
      exposure: 'South',
      remarks: 'Bright "unit"',
      mode: 'sale',
      type: 'condo',
      features: 'AX1 Air Conditioning',
    },
  ])
  // Opening the side panel must grant activeTab to this tab without a host grant.
  const browser = await chrome.browser().newBrowserCDPSession()
  const activeURL = () =>
    other.evaluate(async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0].url)
  async function clickToolbar(tab) {
    await tab.bringToFront()
    const { targetInfos } = await browser.send('Target.getTargets', { filter: [{ type: 'tab' }] })
    const { targetId } = targetInfos.find((target) => target.url === tab.url())
    assert.equal(await activeURL(), undefined)
    await browser.send('Extensions.triggerAction', { id: new URL(base).hostname, targetId })
    await other.waitForFunction(() =>
      chrome.extension.getViews().some((view) => view.document.querySelector('#analyze:enabled')),
    )
    assert.equal(
      await activeURL(),
      tab.url(),
      'The toolbar must grant temporary access to the results tab',
    )
  }
  await clickToolbar(table)
  const contexts = await other.evaluate(() =>
    chrome.runtime.getContexts({ contextTypes: ['SIDE_PANEL'] }),
  )
  assert.equal(contexts[0].documentUrl, base + manifest.side_panel.default_path)
  const native = await other.evaluateHandle(
    () => chrome.extension.getViews().find((view) => view.document.querySelector('#analyze')).document,
  )
  await native.evaluate((doc) => doc.querySelector('#analyze').click())
  await other.waitForFunction((doc) => doc.querySelector('dialog textarea'), native)
  assert.match(
    await native.evaluate((doc) => doc.querySelector('#status').innerText),
    /已读取当前表格 1 行/,
  )
  assert.equal(await native.evaluate((doc) => doc.querySelector('dialog textarea').value), data.text)
  await native.evaluate((doc) => doc.querySelector('dialog button.primary').click())
  await other.locator('.listing').filter({ hasText: '1 Example St' }).waitFor()
  await other.locator('.listing').filter({ hasText: '2008 年建' }).waitFor()
  await other.locator('.heart').first().click()
  await other.waitForFunction((doc) => doc.querySelector('.heart[aria-pressed="true"]'), native)
  // A second tab, even on the same site, needs its own click. Keep the panel open.
  const next = await chrome.newPage()
  await next.goto(origin + '/workspace')
  await native.evaluate((doc) => doc.querySelector('#analyze').click())
  await other.waitForFunction(
    (doc) => doc.querySelector('#status').textContent.includes('请在 Paragon 结果页'),
    native,
  )
  await clickToolbar(next)
  await native.evaluate((doc) => doc.querySelector('#analyze').click())
  await other.waitForFunction(
    (doc) => doc.querySelector('#status').textContent.includes('已读取当前表格 2 行'),
    native,
  )
  await next.close()
  console.log(
    'PASS · Chrome toolbar, two independent activeTab grants, native panel preview, import and sync',
  )

  // Also exercise the same panel document at a fixed narrow width.
  const panel = await chrome.newPage()
  await panel.goto(base + manifest.side_panel.default_path)
  await panel.waitForSelector('#analyze:enabled')
  const layout = await panel.locator('body').evaluate((el) => [el.clientWidth, el.scrollWidth])
  assert.equal(layout[0], layout[1])
  await table.bringToFront()
  await panel.locator('.heart[aria-pressed="true"]').waitFor()

  const sheet = await checkSpreadsheet(table, capture)
  await panel.evaluate(() => document.querySelector('#analyze').click())
  await panel.waitForSelector('#analyze:enabled')
  assert.match(await panel.locator('#status').innerText(), /已读取当前表格 2 行/)
  assert.equal(await panel.locator('dialog textarea').inputValue(), sheet.text)
  await panel.getByRole('button', { name: '关闭', exact: true }).click()
  await panel.locator('.listing').filter({ hasText: '1 Example St' }).waitFor()
  await checkAlignment(table, capture)

  await table.setContent(fixture + fixture)
  assert.match((await capture()).error, /多个结果表/)
  await table.bringToFront()
  await panel.evaluate(() => document.querySelector('#analyze').click())
  await panel.locator('#status').filter({ hasText: '多个结果表' }).waitFor()
  assert.equal(await panel.locator('dialog').count(), 0)
  await panel.locator('.listing').filter({ hasText: '1 Example St' }).waitFor()
  await table.setContent(fixture.replace('<th>Address', '<th colspan="2">Address'))
  assert.match((await capture()).error, /错位/)
  const grid =
    '<div role="grid"><div role="row"><span role="columnheader">ML #</span>' +
    '<span role="columnheader">Monthly Rent</span><span role="columnheader">BB5</span></div>' +
    '<div role="row"><span role="gridcell">M03</span><span role="gridcell">2400</span>' +
    '<span role="gridcell">Yes</span></div></div>'
  await table.setContent(grid)
  assert.deepEqual(parseListings((await capture()).text).listings, [
    { id: 'M03', price: 2400, mode: 'rent' },
  ])
  await table.setContent(grid.replace('role="gridcell">2400', 'role="gridcell" aria-colindex="3">2400'))
  assert.match((await capture()).error, /错位/)
  assert.deepEqual(errors, [])
  console.log(
    'PASS · unpacked extension, 320px side panel, synthetic Paragon nested jqGrid, HTML & ARIA grids, Analyze, field allowlist, two-way browser sync',
  )
} finally {
  await chrome?.close()
  await rm(tmp, { recursive: true, force: true })
}
