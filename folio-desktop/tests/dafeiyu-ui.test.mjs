import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer as createNetServer } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { createServer } from 'vite'

const ROOT = path.resolve(import.meta.dirname, '..')
const CHROME_CANDIDATES = [
  process.env.FOLIO_TEST_CHROME,
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean)
const chromePath = CHROME_CANDIDATES.find((candidate) => existsSync(candidate))

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function freePort() {
  const server = createNetServer()
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const { port } = server.address()
  await new Promise((resolve) => server.close(resolve))
  return port
}

const mockInitScript = String.raw`
(() => {
  const scenario = new URLSearchParams(location.search).get('scenario') || 'operator'
  const clone = (value) => JSON.parse(JSON.stringify(value))
  const review = window.__review = {
    calls: [], enabledChanges: [], operatorArgs: null, waitArgs: null, sent: null, transcribeCalls: 0,
    callMedia: {
      micRequests: 0, recordings: 0, recorderStops: 0, tracksStopped: 0, contextsClosed: 0, amplitude: 0,
    },
    state: {
      profile: { version: 1, name: '大肥鱼' },
      messages: [],
      voiceOutputEnabled: scenario === 'draft' || scenario === 'call-voice',
      sizePercent: 80,
      enabled: true,
      proactiveGreetingEnabled: false,
      memoryPath: 'E:/isolated/dafeiyu/memory.json',
      limits: { name: 24, message: 2000 },
    },
  }
  let callbackId = 0
  window.__TAURI_INTERNALS__ = {
    metadata: {
      currentWindow: { label: 'dafeiyu' },
      currentWebview: { label: 'dafeiyu', windowLabel: 'dafeiyu' },
    },
    transformCallback(callback) {
      callbackId += 1
      window.__dafeiyuTestCallbacks = window.__dafeiyuTestCallbacks || {}
      window.__dafeiyuTestCallbacks[callbackId] = callback
      return callbackId
    },
    unregisterCallback() {},
    convertFileSrc(value) { return value },
    invoke(cmd, args = {}) {
      review.calls.push({ cmd, args })
      const state = () => clone(review.state)
      if (cmd === 'plugin:event|listen') return Promise.resolve(1)
      if (cmd === 'plugin:event|unlisten') return Promise.resolve()
      if (cmd === 'dafeiyu_state') return Promise.resolve(state())
      if (cmd === 'dafeiyu_take_disable_request') return Promise.resolve(false)
      if (cmd === 'dafeiyu_speech_status') {
        if (scenario === 'call' || scenario === 'call-voice') {
          return Promise.resolve({
            available: true,
            providers: [{ id: 'test-asr', name: '测试识别', location: 'host-local', preparation: { phase: 'ready' } }],
            selection: { providerId: 'test-asr', language: 'zh' },
          })
        }
        return Promise.resolve({ available: false, reason: 'test-asr' })
      }
      if (cmd === 'dafeiyu_speech_output_status') return Promise.resolve({ available: false, reason: 'official-plugin-disabled' })
      if (cmd === 'dafeiyu_set_hit_region') return Promise.resolve()
      if (cmd === 'dafeiyu_set_enabled') {
        review.state.enabled = args.enabled
        review.enabledChanges.push(args.enabled)
        return Promise.resolve(state())
      }
      if (cmd === 'dafeiyu_speak') {
        if (scenario === 'call-voice') {
          return Promise.resolve({ ok: true, audioBase64: btoa(String.fromCharCode(0, 0)), sampleRate: 24000 })
        }
        return Promise.resolve({ ok: false, error: 'test provider unavailable', code: 'provider-unavailable' })
      }
      if (cmd === 'dafeiyu_transcribe') {
        review.transcribeCalls += 1
        return Promise.resolve({ ok: true, text: '本鱼在吗' })
      }
      if (cmd === 'dafeiyu_operator') {
        review.operatorArgs = args
        return new Promise((resolve) => {
          review.deliverOperator = (outcome) => resolve(outcome)
        })
      }
      if (cmd === 'dafeiyu_operator_wait') {
        review.waitArgs = args
        return Promise.resolve({ ok: true, status: 'replied', reply: '检查完成', sessionId: args.sessionId })
      }
      if (cmd === 'dafeiyu_send') {
        review.sent = args.text
        return new Promise((resolve) => {
          review.deliverSend = (reply) => {
            review.state.messages.push(
              { role: 'user', text: args.text },
              { role: 'assistant', text: reply },
            )
            resolve(state())
          }
        })
      }
      if (cmd === 'dafeiyu_greet') return Promise.resolve({ state: state(), greeting: '你好' })
      return Promise.resolve(null)
    },
  }
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
    unregisterListener() {},
  }
  if (scenario === 'call' || scenario === 'call-voice') {
    const media = review.callMedia
    class FakeMediaRecorder {
      constructor() {
        this.state = 'inactive'
        this.mimeType = 'audio/webm'
        this.chunks = []
      }
      start() {
        if (this.state === 'recording') return
        this.state = 'recording'
        media.recordings += 1
        this.ondataavailable?.({ data: new Blob([new Uint8Array(64)], { type: 'audio/webm' }) })
      }
      stop() {
        if (this.state === 'inactive') return
        this.state = 'inactive'
        media.recorderStops += 1
        const done = this.onstop
        Promise.resolve().then(() => done?.())
      }
    }
    class FakeAudioContext {
      constructor() {
        this.state = 'running'
        this.destination = {}
        this.analyser = {
          fftSize: 256,
          getFloatTimeDomainData: (samples) => {
            samples.fill(review.callMedia.amplitude)
          },
        }
      }
      createAnalyser() { return this.analyser }
      createMediaStreamSource() { return { connect() {} } }
      createBuffer(_channels, frames) {
        const samples = new Float32Array(frames)
        return { getChannelData: () => samples }
      }
      createBufferSource() {
        return {
          buffer: null,
          onended: null,
          connect() {},
          start() {
            window.setTimeout(() => this.onended?.(), review.callMedia.playbackMs || 150)
          },
          stop() {},
        }
      }
      async close() {
        this.state = 'closed'
        review.callMedia.contextsClosed += 1
      }
      async decodeAudioData() { return { duration: 1 } }
    }
    class FakeOfflineAudioContext {
      constructor(_channels, frames) {
        this.frames = frames
      }
      createBufferSource() { return { buffer: null, connect() {}, start() {} } }
      async startRendering() {
        return { getChannelData: () => new Float32Array(this.frames) }
      }
    }
    const getUserMedia = async () => {
      media.micRequests += 1
      const track = {
        stop() { media.tracksStopped += 1 },
        addEventListener() {},
      }
      return { getTracks: () => [track] }
    }
    try {
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia },
      })
    } catch {
      navigator.mediaDevices.getUserMedia = getUserMedia
    }
    window.MediaRecorder = FakeMediaRecorder
    window.AudioContext = FakeAudioContext
    window.webkitAudioContext = FakeAudioContext
    window.OfflineAudioContext = FakeOfflineAudioContext
  }
})();
`

test('DafeiyuApp keeps in-flight operator and draft state across close confirmation', {
  skip: chromePath ? false : 'No Chromium/Chrome/Edge executable found for the UI behavior test',
  timeout: 90_000,
}, async () => {
  const profile = mkdtempSync(path.join(tmpdir(), 'dafeiyu-ui-test-'))
  const vite = await createServer({
    root: ROOT,
    logLevel: 'silent',
    server: { host: '127.0.0.1', port: 0, strictPort: false },
  })
  let chrome
  let ws
  try {
    await vite.listen()
    const viteUrl = vite.resolvedUrls.local[0]
    const debugPort = await freePort()
    chrome = spawn(chromePath, [
      '--headless=new',
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      '--window-size=420,680',
      'about:blank',
    ], { stdio: 'ignore' })
    let target
    for (let attempt = 0; attempt < 100 && !target; attempt += 1) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json()
        target = list.find((item) => item.type === 'page')
      } catch {}
      if (!target) await sleep(100)
    }
    assert.ok(target, 'headless browser opened a debug target')
    ws = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true })
      ws.addEventListener('error', reject, { once: true })
    })
    let nextId = 1
    const pending = new Map()
    const browserMessages = []
    ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data)
      if (message.method === 'Runtime.exceptionThrown') {
        browserMessages.push(message.params?.exceptionDetails?.text || 'browser exception')
      }
      if (message.method === 'Runtime.consoleAPICalled' && message.params?.type === 'error') {
        browserMessages.push(message.params.args?.map((arg) => arg.value ?? arg.description).join(' '))
      }
      if (!message.id || !pending.has(message.id)) return
      const { resolve, reject } = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) reject(new Error(JSON.stringify(message.error)))
      else resolve(message.result)
    })
    function send(method, params = {}) {
      const id = nextId++
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject })
        ws.send(JSON.stringify({ id, method, params }))
      })
    }
    async function evaluate(expression) {
      const result = await send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
        userGesture: true,
      })
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || 'evaluation failed')
      return result.result.value
    }
    async function waitFor(expression, timeoutMs = 8000) {
      const start = Date.now()
      let last
      while (Date.now() - start < timeoutMs) {
        last = await evaluate(expression)
        if (last) return last
        await sleep(80)
      }
      throw new Error(`waitFor timeout: ${expression} (last=${JSON.stringify(last)})`)
    }
    async function click(selector) {
      const clicked = await evaluate(`(() => {
        const element = document.querySelector(${JSON.stringify(selector)})
        if (!element) return false
        element.click()
        return true
      })()`)
      assert.equal(clicked, true, `clicked ${selector}`)
      await sleep(80)
    }
    async function fill(selector, value) {
      await evaluate(`(() => {
        const element = document.querySelector(${JSON.stringify(selector)})
        const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
        Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, ${JSON.stringify(value)})
        element.dispatchEvent(new Event('input', { bubbles: true }))
      })()`)
      await sleep(80)
    }
    async function openScenario(scenario) {
      await send('Page.addScriptToEvaluateOnNewDocument', { source: mockInitScript })
      await send('Page.navigate', { url: `${viteUrl}index.html?surface=dafeiyu&scenario=${scenario}` })
      try {
        await waitFor("Boolean(document.querySelector('.pet-tap'))", 15_000)
      } catch (error) {
        const diagnostic = await evaluate("({ href: location.href, title: document.title, text: document.body?.innerText || '' })")
        throw new Error(`${error.message}; page=${JSON.stringify(diagnostic)}; browser=${browserMessages.join(' | ')}`)
      }
    }
    async function popupLayout(selector) {
      return evaluate(`(() => {
        const rect = (sel) => {
          const element = document.querySelector(sel)
          if (!element) return null
          const r = element.getBoundingClientRect()
          return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
        }
        return {
          viewport: { width: innerWidth, height: innerHeight },
          pet: rect('.pet-sprite'),
          popup: rect(${JSON.stringify(selector)}),
          bubble: rect('.pet-speech-stack'),
        }
      })()`)
    }
    async function assertPopupClearsPet(label, selector) {
      const layout = await popupLayout(selector)
      assert.ok(layout.pet, `${label}: the pet sprite is rendered`)
      assert.ok(layout.popup, `${label}: the popup is rendered`)
      assert.ok(
        layout.pet.left >= 0
          && layout.pet.top >= 0
          && layout.pet.right <= layout.viewport.width
          && layout.pet.bottom <= layout.viewport.height,
        `${label}: the pet stays fully inside the window ${JSON.stringify(layout)}`,
      )
      const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
      assert.equal(
        overlaps(layout.pet, layout.popup),
        false,
        `${label}: the popup must not cover the pet ${JSON.stringify(layout)}`,
      )
      if (layout.bubble) {
        assert.equal(
          overlaps(layout.pet, layout.bubble),
          false,
          `${label}: the speech bubble must not cover the pet ${JSON.stringify(layout)}`,
        )
      }
    }

    // F-04: an operator result arrives while the close confirmation is open.
    await send('Page.enable')
    await send('Runtime.enable')
    // Render at the real 80% pet window size (396x664 design box scaled by
    // 0.8, 317x531 CSS px). Headless Chrome's default window is wider.
    await send('Emulation.setDeviceMetricsOverride', {
      width: 317,
      height: 531,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => {
        const RealDate = Date
        const realNow = RealDate.now()
        const midday = new RealDate(2026, 11, 30, 12, 0, 0).getTime()
        class DayDate extends RealDate {
          constructor(...args) {
            if (args.length === 0) super(midday + (RealDate.now() - realNow))
            else super(...args)
          }
          static now() { return midday + (RealDate.now() - realNow) }
        }
        window.Date = DayDate
      })()`,
    })
    await openScenario('operator')
    await click('.pet-tap')
    await waitFor("Boolean(document.querySelector('.operator-button'))")
    await assertPopupClearsPet('chat/options', '.pet-options')
    assert.equal(
      await evaluate("window.__review.calls.some((call) => call.cmd === 'dafeiyu_keep_visible')"),
      true,
      'opening the chat/options sheet asks the shell to keep the pet window on screen',
    )
    await click('.operator-button')
    await waitFor("document.querySelector('.operator-button').classList.contains('is-on')")
    await fill('.compose-input', '帮我看一下工作区')
    await waitFor("!document.querySelector('.send-button').disabled")
    await click('.send-button')
    await waitFor("typeof window.__review.deliverOperator === 'function'")
    await click('.pet-tap')
    await waitFor("Boolean(document.querySelector('.hide-button'))")
    await click('.hide-button')
    await waitFor("Boolean(document.querySelector('.disable-confirm'))")
    assert.ok(
      await evaluate("window.__review.calls.filter((call) => call.cmd === 'dafeiyu_keep_visible').length") >= 2,
      'opening the close confirmation asks the shell to keep the pet window on screen',
    )
    await evaluate("window.__review.deliverOperator({ ok: true, status: 'waiting', sessionId: 'sess-test-1', reply: '检查还在继续' })")
    await sleep(250)
    assert.equal(await evaluate("document.querySelectorAll('.disable-confirm').length"), 1)
    await click('.disable-confirm .primary-button')
    await waitFor("!document.querySelector('.disable-confirm')")
    await waitFor("document.querySelector('.operator-wait-row') !== null")
    const afterCancel = await evaluate(`({
      operatorOn: document.querySelector('.operator-button').classList.contains('is-on'),
      waitButtons: [...document.querySelectorAll('.operator-wait-button')].map((button) => button.textContent.trim()),
      compose: document.querySelector('.compose-input').value,
      enabledChanges: window.__review.enabledChanges,
    })`)
    assert.equal(afterCancel.operatorOn, false)
    assert.deepEqual(afterCancel.waitButtons, ['再等一分钟', '取消代办'])
    assert.equal(afterCancel.compose, '')
    assert.deepEqual(afterCancel.enabledChanges, [])
    await click('.operator-wait-button')
    await waitFor("window.__review.waitArgs !== null")
    assert.deepEqual(await evaluate('window.__review.waitArgs'), { sessionId: 'sess-test-1' })

    // F-01/F-05: confirm disable while a normal reply is in flight, deliver it
    // after disable, reopen through the state-refresh path and inspect the draft.
    await send('Page.navigate', { url: `${viteUrl}index.html?surface=dafeiyu&scenario=draft` })
    await waitFor("Boolean(document.querySelector('.pet-tap'))", 15_000)
    await click('.pet-tap')
    await waitFor("Boolean(document.querySelector('.compose-input'))")
    await fill('.compose-input', '待回复的消息')
    await waitFor("!document.querySelector('.send-button').disabled")
    await click('.send-button')
    await waitFor("typeof window.__review.deliverSend === 'function'")
    await click('.pet-tap')
    await waitFor("Boolean(document.querySelector('.hide-button'))")
    await click('.hide-button')
    await waitFor("Boolean(document.querySelector('.disable-confirm'))")
    await click('.disable-confirm .danger-button')
    await waitFor("window.__review.enabledChanges.includes(false)")
    await evaluate("window.__review.deliverSend('迟到的回复')")
    await sleep(400)
    const afterLateReply = await evaluate(`({
      enabled: window.__review.state.enabled,
      bubble: document.querySelector('.pet-speech')?.innerText || null,
      speakCalls: window.__review.calls.filter((call) => call.cmd === 'dafeiyu_speak').length,
      composeInDom: document.querySelector('.compose-input')?.value ?? null,
    })`)
    assert.equal(afterLateReply.enabled, false)
    assert.equal(afterLateReply.bubble, null)
    assert.equal(afterLateReply.speakCalls, 0)
    assert.equal(afterLateReply.composeInDom, null)
    await evaluate("window.__review.state.enabled = true; window.dispatchEvent(new Event('focus')); true")
    await waitFor("document.querySelector('.dafeiyu-app')?.dataset.petEnabled === 'true' && Boolean(document.querySelector('.pet-tap'))")
    await click('.pet-tap')
    await waitFor("Boolean(document.querySelector('.compose-input'))")
    const afterReopen = await evaluate(`({
      compose: document.querySelector('.compose-input').value,
      chat: document.querySelector('.pet-chat')?.innerText || '',
      speakCalls: window.__review.calls.filter((call) => call.cmd === 'dafeiyu_speak').length,
    })`)
    assert.equal(afterReopen.compose, '')
    assert.match(afterReopen.chat, /待回复的消息/)
    assert.match(afterReopen.chat, /迟到的回复/)
    assert.equal(afterReopen.speakCalls, 0)
    await assertPopupClearsPet('chat/options with history', '.pet-options')

    // Settings exposes an explicit close action, not a switch whose other
    // position becomes unreachable together with the hidden pet window.
    await send('Page.navigate', { url: `${viteUrl}index.html?surface=dafeiyu&scenario=operator` })
    await waitFor("Boolean(document.querySelector('.pet-tap'))", 15_000)
    await click('.pet-tap')
    await click('button[aria-label="打开名字、大小、记忆与声音设置"]')
    await waitFor("Boolean(document.querySelector('.pet-enabled-section'))")
    await assertPopupClearsPet('settings', '.settings-panel')
    assert.equal(
      await evaluate("window.__review.calls.some((call) => call.cmd === 'dafeiyu_keep_visible')"),
      true,
      'opening the settings sheet asks the shell to keep the pet window on screen',
    )
    const displayControls = await evaluate(`({
      switches: document.querySelectorAll('.pet-enabled-section [role="switch"]').length,
      closeLabel: document.querySelector('.pet-disable-button')?.textContent.trim() || '',
    })`)
    assert.equal(displayControls.switches, 0)
    assert.match(displayControls.closeLabel, /关闭大肥鱼/)
    await click('.pet-disable-button')
    await waitFor("Boolean(document.querySelector('.disable-confirm'))")
    await assertPopupClearsPet('close confirmation', '.disable-confirm')
    assert.equal(await evaluate("document.querySelectorAll('.disable-confirm').length"), 1)
    await click('.disable-confirm .primary-button')
    await waitFor("!document.querySelector('.disable-confirm')")
    await waitFor("Boolean(document.querySelector('.pet-enabled-section'))")
    assert.deepEqual(await evaluate('window.__review.enabledChanges'), [])

    // Hands-free call: connecting opens the microphone without any recording
    // click; a voiced turn followed by silence transcribes and sends itself;
    // the reply returns to listening, pause/resume works, and hangup stops
    // every listener and capture.
    await send('Page.navigate', { url: `${viteUrl}index.html?surface=dafeiyu&scenario=call` })
    await waitFor("Boolean(document.querySelector('.pet-tap'))", 15_000)
    await click('.pet-tap')
    await waitFor("Boolean(document.querySelector('.call-button'))")
    await click('.call-button')
    await waitFor("Boolean(document.querySelector('.pet-call-panel'))")
    await assertPopupClearsPet('in-app call', '.pet-call-panel')
    await waitFor("document.querySelector('.pet-call-status')?.innerText.includes('正在听你说')", 8_000)
    const callStarted = await evaluate(`({
      micRequests: window.__review.callMedia.micRequests,
      recordings: window.__review.callMedia.recordings,
      micPressed: document.querySelector('.call-compose .mic-button')?.getAttribute('aria-pressed'),
    })`)
    assert.ok(callStarted.micRequests >= 1)
    assert.ok(callStarted.recordings >= 1)
    assert.equal(callStarted.micPressed, 'true')

    await evaluate("window.__review.callMedia.amplitude = 0.06; true")
    await sleep(360)
    await evaluate("window.__review.callMedia.amplitude = 0; true")
    await waitFor("window.__review.sent === '本鱼在吗'", 8_000)
    await waitFor("document.querySelector('.pet-call-status')?.innerText.includes('本鱼正在想')", 3_000)
    const voiceTurn = await evaluate(`({
      sent: window.__review.sent,
      transcribeCalls: window.__review.transcribeCalls,
      status: document.querySelector('.pet-call-status')?.innerText || '',
    })`)
    assert.equal(voiceTurn.sent, '本鱼在吗')
    assert.equal(voiceTurn.transcribeCalls, 1)
    assert.match(voiceTurn.status, /本鱼正在想/)

    await evaluate("window.__review.deliverSend('本鱼在呢。')")
    await waitFor("document.querySelector('.pet-speech')?.innerText.includes('本鱼在呢。')", 5_000)
    await assertPopupClearsPet('in-app call with a reply bubble', '.pet-call-panel')
    await waitFor("document.querySelector('.pet-call-status')?.innerText.includes('正在听你说')", 5_000)
    const resumedAfterReply = await evaluate(`({
      micRequests: window.__review.callMedia.micRequests,
      recordings: window.__review.callMedia.recordings,
    })`)
    assert.ok(resumedAfterReply.micRequests > callStarted.micRequests)
    assert.ok(resumedAfterReply.recordings > callStarted.recordings)

    await click('.call-compose .mic-button')
    await waitFor("document.querySelector('.pet-call-status')?.innerText.includes('监听已暂停')", 3_000)
    const pausedCall = await evaluate(`({
      micRequests: window.__review.callMedia.micRequests,
      tracksStopped: window.__review.callMedia.tracksStopped,
      contextsClosed: window.__review.callMedia.contextsClosed,
      micPressed: document.querySelector('.call-compose .mic-button')?.getAttribute('aria-pressed'),
    })`)
    assert.equal(pausedCall.micPressed, 'false')
    assert.ok(pausedCall.tracksStopped >= 1)
    assert.ok(pausedCall.contextsClosed >= 1)
    await sleep(500)
    assert.equal(
      await evaluate('window.__review.callMedia.micRequests'),
      pausedCall.micRequests,
      'a paused call must not reopen the microphone',
    )

    await click('.call-compose .mic-button')
    await waitFor("document.querySelector('.pet-call-status')?.innerText.includes('正在听你说')", 5_000)
    assert.equal(await evaluate('window.__review.callMedia.micRequests'), pausedCall.micRequests + 1)
    await click('.call-hangup')
    await waitFor("!document.querySelector('.pet-call-panel')")
    const afterHangup = await evaluate(`({
      micRequests: window.__review.callMedia.micRequests,
      tracksStopped: window.__review.callMedia.tracksStopped,
    })`)
    await sleep(1_000)
    assert.equal(
      await evaluate('window.__review.callMedia.micRequests'),
      afterHangup.micRequests,
      'hangup must cancel automatic re-listening',
    )
    assert.ok(afterHangup.tracksStopped > pausedCall.tracksStopped)

    // With reply reading enabled, the call waits for the spoken reply to end
    // before reopening the microphone, then resumes the automatic loop.
    await send('Page.navigate', { url: `${viteUrl}index.html?surface=dafeiyu&scenario=call-voice` })
    await waitFor("Boolean(document.querySelector('.pet-tap'))", 15_000)
    await evaluate("window.__review.callMedia.playbackMs = 700; true")
    await click('.pet-tap')
    await waitFor("Boolean(document.querySelector('.call-button'))")
    await click('.call-button')
    await waitFor("document.querySelector('.pet-call-status')?.innerText.includes('正在听你说')", 8_000)
    await evaluate("window.__review.callMedia.amplitude = 0.06; true")
    await sleep(360)
    await evaluate("window.__review.callMedia.amplitude = 0; true")
    await waitFor("window.__review.sent === '本鱼在吗'", 8_000)
    const micBeforeReply = await evaluate('window.__review.callMedia.micRequests')
    await evaluate("window.__review.deliverSend('本鱼在呢。')")
    await waitFor("document.querySelector('.pet-call-status')?.innerText.includes('本鱼正在说')", 4_000)
    assert.equal(await evaluate('window.__review.callMedia.micRequests'), micBeforeReply)
    await waitFor("document.querySelector('.pet-call-status')?.innerText.includes('正在听你说')", 5_000)
    assert.ok(await evaluate('window.__review.callMedia.micRequests') > micBeforeReply)

    // A real local click on the sleeping silhouette must play the wake-up
    // gesture before settling, and the sticky night key must survive later
    // clock ticks. No Host is started; timers still run for real.
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => {
        const RealDate = Date
        const realNow = RealDate.now()
        const night = new RealDate(2026, 11, 30, 0, 0, 5).getTime()
        class NightDate extends RealDate {
          constructor(...args) {
            if (args.length === 0) super(night + (RealDate.now() - realNow))
            else super(...args)
          }
          static now() { return night + (RealDate.now() - realNow) }
        }
        window.Date = NightDate
      })()`,
    })
    await send('Page.navigate', { url: `${viteUrl}index.html?surface=dafeiyu&scenario=operator` })
    await waitFor("Boolean(document.querySelector('.pet-tap'))", 15_000)
    await waitFor("document.querySelector('.pet-tap')?.getAttribute('aria-label')?.startsWith('唤醒')", 5_000)
    await click('.pet-tap')
    const wakeActions = []
    for (let attempt = 0; attempt < 70; attempt += 1) {
      const requested = await evaluate("document.querySelector('.pet-sprite')?.dataset.petRequestedAction || ''")
      if (requested && wakeActions[wakeActions.length - 1] !== requested) wakeActions.push(requested)
      if (requested === 'idle' && wakeActions.length > 1) break
      await sleep(60)
    }
    assert.ok(wakeActions.includes('wake'), `wake gesture observed: ${wakeActions.join(' → ')}`)
    assert.ok(wakeActions.includes('stretch'), `stretch gesture observed: ${wakeActions.join(' → ')}`)
    await sleep(5_300)
    assert.equal(
      await evaluate("document.querySelector('.pet-tap')?.getAttribute('aria-label')?.startsWith('唤醒')"),
      false,
      'pet should stay awake after its clock advances during the same night',
    )
    const regionSizes = await evaluate(
      "window.__review.calls.filter((call) => call.cmd === 'dafeiyu_set_hit_region').map((call) => call.args.rects.length)",
    )
    assert.ok(regionSizes.length > 0, 'the rendered pet sends native hit regions')
    assert.ok(Math.max(...regionSizes) < 4096, 'the 256px mask stays within the Rust region budget')

    // The same no-overlap rule holds at the smallest and largest window
    // scales: the pet moves just enough to stay above the sheet.
    for (const percent of [70, 120]) {
      await send('Emulation.setDeviceMetricsOverride', {
        width: Math.round(396 * percent / 100),
        height: Math.round(664 * percent / 100),
        deviceScaleFactor: 1,
        mobile: false,
      })
      await evaluate(`window.__review.state.sizePercent = ${percent}; window.dispatchEvent(new Event('focus')); true`)
      await waitFor(`getComputedStyle(document.querySelector('.dafeiyu-app')).getPropertyValue('--pet-scale').trim() === '${percent / 100}'`)
      await click('.pet-tap')
      await waitFor("Boolean(document.querySelector('.pet-options'))")
      await assertPopupClearsPet(`chat/options at ${percent}%`, '.pet-options')
      await click('button[aria-label="打开名字、大小、记忆与声音设置"]')
      await waitFor("Boolean(document.querySelector('.settings-panel'))")
      await assertPopupClearsPet(`settings at ${percent}%`, '.settings-panel')
      await click('button[aria-label="关闭设置"]')
      await waitFor("!document.querySelector('.settings-panel')")
      await click('.pet-options-close')
      await waitFor("!document.querySelector('.pet-options')")
    }
  } finally {
    try { ws?.close() } catch {}
    try { chrome?.kill() } catch {}
    await vite.close().catch(() => undefined)
    await sleep(200)
    try { rmSync(profile, { recursive: true, force: true }) } catch {}
  }
})
