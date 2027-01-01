// Pure state helpers for the in-app call. There is no telephony API here:
// "calling" means a local call panel over the existing chat/voice channels.
export const CALL_IDLE = 'idle'
export const CALL_DIALING = 'dialing'
export const CALL_CONNECTED = 'connected'
export const CALL_CONNECT_DELAY_MS = 800
// Hands-free call voice activity detection. The capture keeps recording while
// listening; this gate only decides when a spoken turn has ended.
export const CALL_VAD_SAMPLE_MS = 60
export const CALL_VAD_THRESHOLD = 0.018
export const CALL_VAD_MIN_VOICE_MS = 120
export const CALL_VAD_SILENCE_MS = 800

export const IDLE_CALL = Object.freeze({
  phase: CALL_IDLE,
  attempt: 0,
  startedAt: 0,
  connectedAt: 0,
  preCall: null,
})

export function startCallSession(previous, preCall, at, attempt) {
  if (previous.phase !== CALL_IDLE) return previous
  return {
    phase: CALL_DIALING,
    attempt,
    startedAt: at,
    connectedAt: 0,
    preCall,
  }
}

export function connectCallSession(session, attempt, at) {
  if (session.phase !== CALL_DIALING || session.attempt !== attempt) return session
  return {
    ...session,
    phase: CALL_CONNECTED,
    connectedAt: at,
  }
}

export function hangUpCallSession(session) {
  if (session.phase === CALL_IDLE) return session
  return {
    phase: CALL_IDLE,
    attempt: session.attempt + 1,
    startedAt: 0,
    connectedAt: 0,
    preCall: null,
  }
}

export function callElapsedSeconds(session, now = Date.now()) {
  if (session.phase !== CALL_CONNECTED || !session.connectedAt) return 0
  return Math.max(0, Math.floor((now - session.connectedAt) / 1000))
}

export function callStatusText(session) {
  if (session.phase === CALL_DIALING) return '正在接通…'
  if (session.phase === CALL_CONNECTED) return '通话中'
  return '已挂断'
}

/**
 * Pure voice-activity gate fed with RMS amplitudes from the microphone.
 * It emits one `speech-start` after `minVoiceMs` of voiced samples and one
 * `utterance-end` after `silenceMs` without voice. After that it stays
 * `finished` so a slow React effect cannot submit the same recording twice.
 */
export function createCallVoiceGate({
  threshold = CALL_VAD_THRESHOLD,
  minVoiceMs = CALL_VAD_MIN_VOICE_MS,
  silenceMs = CALL_VAD_SILENCE_MS,
} = {}) {
  let candidateSince = null
  let lastVoiceAt = null
  let speaking = false
  let finished = false
  return {
    push(amplitude, now) {
      if (finished) return 'finished'
      const voiced = Number.isFinite(amplitude) && amplitude >= threshold
      if (!speaking) {
        if (!voiced) {
          candidateSince = null
          return 'silent'
        }
        if (candidateSince === null) candidateSince = now
        if (now - candidateSince < minVoiceMs) return 'silent'
        speaking = true
        lastVoiceAt = now
        return 'speech-start'
      }
      if (voiced) {
        lastVoiceAt = now
        return 'speech'
      }
      if (now - lastVoiceAt < silenceMs) return 'speech'
      speaking = false
      finished = true
      return 'utterance-end'
    },
    hasSpeech() {
      return speaking || finished
    },
    reset() {
      candidateSince = null
      lastVoiceAt = null
      speaking = false
      finished = false
    },
  }
}

/**
 * Whether the hands-free call should open a fresh listening capture. It waits
 * until replies have finished playing (or failed/disabled) and never runs while
 * the window is hidden, the call was paused, or a send/transcription is busy.
 */
export function shouldAutoListenCall({
  phase,
  sending,
  voicePhase,
  readingPhase,
  listeningEnabled,
  pageVisible,
  canRecord,
}) {
  return phase === CALL_CONNECTED
    && listeningEnabled === true
    && pageVisible === true
    && canRecord === true
    && sending === false
    && voicePhase === 'idle'
    && readingPhase === 'idle'
}

export function describeCallActivity({
  phase,
  sending,
  voicePhase,
  readingPhase,
  listeningEnabled,
  pageVisible,
  canRecord,
}) {
  if (phase === CALL_DIALING) return '正在接通…'
  if (phase !== CALL_CONNECTED) return ''
  if (sending || voicePhase === 'transcribing') return '本鱼正在想…'
  if (readingPhase !== 'idle') return '本鱼正在说…'
  if (!canRecord) return '语音输入未就绪，可以打字'
  if (!pageVisible) return '窗口隐藏，监听已暂停'
  if (!listeningEnabled) return '监听已暂停，点麦克风继续'
  if (voicePhase === 'starting') return '正在打开麦克风…'
  if (voicePhase === 'recording') return '正在听你说…'
  return '正在准备听…'
}
