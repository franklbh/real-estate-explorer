// Real panel, chrome.scripting and content capture against synthetic local HTML.
// The mock host grant substitutes for the toolbar click. Never modify the installed extension.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { readVisibleResults } from '../extension/capture.js'
import { pageColumns } from '../extension/columns.js'
import { parseListings } from '../src/import.js'
import { checkAlignment, checkSpreadsheet, spreadsheet } from '../tests/capture.mjs'

const origin = 'https://mock.paragonrels.com'
const url = 'http://127.0.0.1:4173/'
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
const dir = await mkdtemp(path.join(tmpdir(), 'ree-extension-'))
let chrome
try {
  await cp(path.resolve('extension'), dir, { recursive: true })
  const manifestFile = path.join(dir, 'manifest.json')
  const manifest = JSON.parse(await readFile(manifestFile, 'utf8'))
  assert.deepEqual(manifest.host_permissions, ['http://127.0.0.1/*'])
  manifest.host_permissions.push(origin + '/*')
  await writeFile(manifestFile, JSON.stringify(manifest))
  chrome = await chromium.launchPersistentContext('', {
    executablePath: process.env.REE_CHROMIUM || chromium.executablePath(),
    headless: true,
    args: ['--disable-extensions-except=' + dir, '--load-extension=' + dir],
    viewport: { width: 320, height: 730 },
  })
  chrome.setDefaultTimeout(5000)
  const errors = []
  chrome.on('weberror', (e) => errors.push(e.error().message))
  await chrome.route('**/*', (route) => {
    const address = route.request().url()
    if (address.startsWith(url) || address.startsWith('chrome-extension:')) return route.continue()
    const html = (body) => route.fulfill({ contentType: 'text/html', body })
    if (address === origin + '/demo') return html(fixture)
    if (address === origin + '/workspace')
      return html('<iframe id="ifSpreadsheet" src="/sheet"></iframe>')
    if (address === origin + '/sheet') return html(spreadsheet)
    return route.abort()
  })
  const sw = chrome.serviceWorkers()[0] || (await chrome.waitForEvent('serviceworker'))
  const other = await chrome.newPage()
  await other.goto(url)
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
  const panel = await chrome.newPage()
  await panel.goto(new URL('/panel.html', sw.url()).href)
  await panel.waitForSelector('#analyze:enabled')
  const app = panel.frameLocator('iframe')
  await app.locator('.listing').first().waitFor()
  const layout = await app.locator('body').evaluate((el) => [el.clientWidth, el.scrollWidth])
  assert.equal(layout[0], layout[1])
  // In the real side panel the results tab stays active while the user clicks Analyze.
  await table.bringToFront()
  await panel.evaluate(() => document.querySelector('#analyze').click())
  await panel.waitForSelector('#analyze:enabled')
  assert.match(await panel.locator('#status').innerText(), /已读取当前表格 1 行/)
  assert.equal(await app.locator('dialog textarea').inputValue(), data.text)
  await app.locator('dialog button.primary').click()
  await other.locator('.listing').filter({ hasText: '1 Example St' }).waitFor()
  await other.locator('.listing').filter({ hasText: '2008 年建' }).waitFor()
  await other.locator('.heart').first().click()
  await app.locator('.heart[aria-pressed="true"]').waitFor()

  const sheet = await checkSpreadsheet(table, capture)
  await panel.evaluate(() => document.querySelector('#analyze').click())
  await panel.waitForSelector('#analyze:enabled')
  assert.match(await panel.locator('#status').innerText(), /已读取当前表格 2 行/)
  assert.equal(await app.locator('dialog textarea').inputValue(), sheet.text)
  await checkAlignment(table, capture)

  await table.setContent(fixture + fixture)
  assert.match((await capture()).error, /多个结果表/)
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
  await rm(dir, { recursive: true, force: true })
}
