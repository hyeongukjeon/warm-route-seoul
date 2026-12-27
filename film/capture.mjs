/**
 * Photographs a film page frame by frame in a private headless Chrome.
 *   node film/capture.mjs <folder> <port> <page> <first> <last> [every]     page: opening.html, film.html?04-two-ways ...
 * Pictures are named 0000.jpg and so on. film/README.md has the whole order of work.
 */
import { spawn } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'

const [folder, port, page, first, last, every = '1'] = process.argv.slice(2)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
mkdirSync(folder, { recursive: true })
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(`${tmpdir()}/film-`)}`, '--no-first-run',
  '--hide-scrollbars', '--force-color-profile=srgb', '--lang=en-US', '--accept-lang=en-US',
  // The backend answers only the deployed address. This throwaway browser may ask it too, so the app's check is a real one.
  '--disable-web-security', 'about:blank',
], { stdio: 'ignore' })
let ws
try {
  let list
  for (let i = 0; i < 40 && !list; i++) {
    await sleep(250)
    list = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).catch(() => null)
  }
  ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl)
  await new Promise((r) => (ws.onopen = r))
  let id = 0
  const wait = new Map()
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data)
    if (m.method === 'Runtime.exceptionThrown') console.log('ERROR', m.params.exceptionDetails.exception?.description)
    wait.get(m.id)?.(m.result ?? m.error)
    wait.delete(m.id)
  }
  const send = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
  const run = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
  // The filmed app sits in a frame that the camera enlarges, so its maps are drawn at twice the size.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: "if (self !== top) Object.defineProperty(self, 'devicePixelRatio', { value: 2 })" })
  await send('Page.navigate', { url: `http://localhost:5411/film/${page}` })
  const [from, to] = [Number(first), Math.min(Number(last), 1e5)]
  for (let i = 0; i < 150 && (await run('document.body?.dataset.ready')) !== 'yes'; i++) await sleep(200)
  if ((await run('document.body?.dataset.ready')) !== 'yes') throw new Error('the page did not get ready')
  const start = Date.now()
  const end = Math.min(to, (await run('frames')) - 1)
  let count = 0
  for (let f = from; f <= end; f += Number(every)) {
    const state = await run(`new Promise((r) => { Promise.resolve(seek(${f})).then((s) => requestAnimationFrame(() => requestAnimationFrame(() => r(JSON.stringify(s))))) })`)
    if (!state) throw new Error(`frame ${f} was not drawn: did the page reload?`)
    let shot
    for (let i = 0; i < 5 && !shot?.data; i++) {
      if (i) {
        console.log(f, 'again:', shot.message)
        await sleep(300)
      }
      shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 100 })
    }
    if ((await run('document.body.dataset.drawn')) !== String(f)) throw new Error(`frame ${f} changed while it was photographed`)
    writeFileSync(`${folder}/${String(f).padStart(4, '0')}.jpg`, Buffer.from(shot.data, 'base64'))
    count++
  }
  console.log(`${count} frames, ${Math.round((Date.now() - start) / count)} ms each`)
} finally {
  ws?.close()
  chrome.kill()
}
