import { chromium } from 'playwright'

// Chrome for Testing accepts unpacked extensions without altering a user's browser.
export function launchExtension(dir, viewport, profile = '') {
  return chromium.launchPersistentContext(profile, {
    executablePath: process.env.REE_CHROMIUM || chromium.executablePath(),
    headless: true,
    args: ['--disable-extensions-except=' + dir, '--load-extension=' + dir],
    viewport,
  })
}

export async function extensionRoot(context) {
  const worker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'))
  return new URL('/', worker.url()).href
}
