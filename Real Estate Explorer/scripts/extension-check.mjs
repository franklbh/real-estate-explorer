// Smoke test with a fresh, isolated Chromium profile. All non-local requests are intercepted.
// This exercises the actual capture function on a synthetic table and the side panel bridge.
// The toolbar click / activeTab grant and a real MLS account are deliberately outside this test.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import path from 'node:path'
import { readVisibleResults } from '../extension/capture.js'
import { pageColumns } from '../extension/columns.js'
const dir = path.resolve('extension')
const chrome = await chromium.launchPersistentContext('', {
  executablePath: process.env.REE_CHROMIUM || chromium.executablePath(),
  headless: true,
  args: ['--disable-extensions-except=' + dir, '--load-extension=' + dir],
  viewport: { width: 320, height: 730 },
})
chrome.setDefaultTimeout(5000)
const url = 'http://127.0.0.1:4173/'
const errors = []
try {
  chrome.on('weberror', (e) => errors.push(e.error().message))
  await chrome.route('**/*', (route) => {
    const address = route.request().url()
    if (address.startsWith(url) || address.startsWith('chrome-extension:')) return route.continue()
    if (address === 'https://mock.paragonrels.com/demo')
      return route.fulfill({
        contentType: 'text/html',
        body: '<table><tr><th>ML #</th><th>Address</th><th>City</th><th>List Price</th><th>Yr Blt</th><th>Exposure</th><th>Private Remarks</th></tr><tr><td>M01</td><td>1 Example St</td><td>Richmond</td><td>850000</td><td>2008</td><td>South</td><td>IGNORE-ME</td></tr><tr hidden><td>M02</td><td>Ignore</td></tr></table>',
      })
    return route.abort()
  })
  const sw = chrome.serviceWorkers()[0] || (await chrome.waitForEvent('serviceworker'))
  const other = await chrome.newPage()
  await other.goto(url)
  await other.waitForSelector('.listing')
  const table = await chrome.newPage()
  await table.goto('https://mock.paragonrels.com/demo')
  const data = await table.evaluate(readVisibleResults, pageColumns)
  assert.equal(data.count, 1)
  assert.ok(!data.text.includes('IGNORE-ME') && !data.text.includes('M02'))
  const panel = await chrome.newPage()
  await panel.goto(new URL('/panel.html', sw.url()).href)
  await panel.waitForSelector('#analyze:enabled')
  const app = panel.frameLocator('iframe')
  await app.locator('.listing').first().waitFor()
  const layout = await app.locator('body').evaluate((el) => [el.clientWidth, el.scrollWidth])
  assert.equal(layout[0], layout[1])
  await panel.evaluate(
    ({ text, url }) =>
      document.querySelector('iframe').contentWindow.postMessage({ type: 'ree:import', text }, url),
    { text: data.text, url },
  )
  await app.locator('dialog button.primary').click()
  await other.locator('.listing').filter({ hasText: '1 Example St' }).waitFor()
  await other.locator('.listing').filter({ hasText: '2008 年建' }).waitFor()
  await other.locator('.heart').first().click()
  await app.locator('.heart[aria-pressed="true"]').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'PASS · unpacked extension, 320px side panel, synthetic Paragon grid, field allowlist, two-way browser sync',
  )
} finally {
  await chrome.close()
}
