const form = document.querySelector('#voice-form');
const input = document.querySelector('#voice-text');
const log = document.querySelector('#voice-log');
const sendButton = form.querySelector('button[type="submit"]');
const mic = document.querySelector('#demo-mic');
const reset = document.querySelector('#demo-reset');
const readReplies = document.querySelector('#read-replies');
const status = document.querySelector('#demo-status');
const liveStart = document.querySelector('#live-start');
const liveAudio = document.querySelector('#live-audio');
const liveEnd = document.querySelector('#live-end');
const liveStatus = document.querySelector('#live-status');
const consolePanel = document.querySelector('.voice-console');
const lineLabel = document.querySelector('#line-label');
const backupStart = document.querySelector('#backup-start');
const backupEnd = document.querySelector('#backup-end');
const backupStatus = document.querySelector('#backup-status');
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

let callId;
let recognition;
let sending = false;
let live = false;
let widget;
let widgetUrl;
let connectTimeout;
let backup;
let backupAttempt;
let backupTimeout;

mic.hidden = !SpeechRecognition || !window.isSecureContext;
document.querySelector('#read-option').hidden = !window.speechSynthesis;

async function request(url, body) {
  const response = await fetch(url, {
    ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const error = new Error('The service is unavailable.');
    error.status = response.status;
    throw error;
  }
  return response.json();
}

function addMessage(role, text) {
  log.querySelector('.voice-placeholder')?.remove();
  const line = document.createElement('p');
  line.className = role;
  const name = document.createElement('strong');
  name.textContent = role === 'caller' ? 'You: ' : 'Receptionist: ';
  line.append(name, text);
  log.append(line);
  log.scrollTop = log.scrollHeight;
}

function clearDemo() {
  callId = undefined;
  window.speechSynthesis?.cancel();
  log.replaceChildren();
  const hint = document.createElement('p');
  hint.className = 'voice-placeholder';
  hint.textContent = 'Try asking about opening hours.';
  log.append(hint);
  reset.hidden = true;
  status.textContent = '';
}

function updateControls() {
  const busy = sending || live || Boolean(backupAttempt);
  sendButton.disabled = busy;
  reset.disabled = busy;
  mic.disabled = busy;
  liveStart.disabled = busy;
  liveStart.hidden = live;
  liveEnd.hidden = !live;
  backupStart.disabled = busy;
  backupEnd.hidden = !backupAttempt;
}

document.querySelector('#scenarios-heading').closest('fieldset').addEventListener('change', event => {
  const prompt = event.target.dataset.prompt;
  if (prompt) document.querySelector('#scenario-prompt').textContent = `“${prompt}”`;
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text || sending || live || backupAttempt) return;
  sending = true;
  recognition?.abort();
  updateControls();
  status.textContent = 'Waiting for the receptionist…';
  try {
    if (!callId) {
      const start = await request('/api/voice/start', { channel: 'web' });
      callId = start.callId;
      addMessage('agent', start.reply);
      reset.hidden = false;
    }
    const reply = await request('/api/voice/turn', { callId, text });
    addMessage('caller', text);
    addMessage('agent', reply.reply);
    if (input.value.trim() === text) input.value = '';
    status.textContent = '';
    if (readReplies.checked) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(reply.reply);
      utterance.lang = 'en-US';
      window.speechSynthesis.speak(utterance);
    }
  } catch (error) {
    if (error.status === 404) {
      clearDemo();
      status.textContent = 'The session expired. Send your message to start a new demo.';
    } else {
      status.textContent = error.status === 429 ? 'The demo is busy. Wait a moment and try again.' : 'Could not get a reply. Your message is still in the box.';
    }
  } finally {
    sending = false;
    updateControls();
    input.focus();
  }
});

reset.addEventListener('click', () => {
  clearDemo();
  input.value = '';
  input.focus();
});
readReplies.addEventListener('change', () => {
  if (!readReplies.checked) window.speechSynthesis.cancel();
});

mic.addEventListener('click', () => {
  if (recognition) { recognition.stop(); return; }
  window.speechSynthesis?.cancel();
  const listener = new SpeechRecognition();
  recognition = listener;
  listener.lang = 'en-US';
  listener.onresult = event => {
    input.value = event.results[0][0].transcript.slice(0, input.maxLength);
    status.textContent = 'Review the transcription, then send it.';
    input.focus();
  };
  listener.onerror = event => {
    if (event.error !== 'aborted') {
      status.textContent = event.error === 'not-allowed'
        ? 'Microphone permission is blocked. You can type your message.'
        : 'Browser speech input is unavailable. You can type your message.';
    }
  };
  listener.onend = () => {
    recognition = undefined;
    mic.textContent = 'Use microphone';
    if (status.textContent === 'Listening…') status.textContent = 'No speech captured. Try again or type your message.';
  };
  try {
    listener.start();
    mic.textContent = 'Stop listening';
    status.textContent = 'Listening…';
  } catch (_) {
    listener.onend();
    status.textContent = 'Could not start the microphone. You can type your message.';
  }
});

function setLiveState(state, label, message) {
  consolePanel.dataset.state = state;
  lineLabel.textContent = label;
  liveStatus.textContent = message;
}

function liveFinished(message, state = 'idle') {
  clearTimeout(connectTimeout);
  live = false;
  liveAudio.hidden = true;
  setLiveState(state, state === 'error' ? 'Call unavailable' : 'Ready to try', message);
  const restoreFocus = [liveEnd, liveAudio].includes(document.activeElement);
  updateControls();
  if (restoreFocus) liveStart.focus();
}

function hangUp(message, state) {
  liveFinished(message, state);
  Promise.resolve().then(() => widget?.end()).catch(() => {});
}

function agentAudio() {
  return [...document.querySelectorAll('audio#dograh-widget-audio')].at(-1);
}

async function playLiveAudio(audio, attempt) {
  if (!audio?.srcObject) return;
  try {
    await audio.play();
    if (!live || currentAttempt !== attempt) return;
    const restoreFocus = document.activeElement === liveAudio;
    liveAudio.hidden = true;
    liveStatus.textContent = 'Audio is on. Ask in English or Hindi.';
    if (restoreFocus) liveEnd.focus();
  } catch (error) {
    if (!live || currentAttempt !== attempt) return;
    liveAudio.hidden = false;
    liveStatus.textContent = error?.name === 'NotAllowedError'
      ? 'Your browser paused call audio. Select Enable sound to hear Sam.'
      : 'Call audio hasn’t started. Select Enable sound to try again.';
  }
}

document.addEventListener('canplay', event => {
  if (live && consolePanel.dataset.state === 'connected' && event.target === agentAudio()) {
    void playLiveAudio(event.target, currentAttempt);
  }
}, true);

liveAudio.addEventListener('click', () => {
  const audio = agentAudio();
  if (audio?.srcObject) void playLiveAudio(audio, currentAttempt);
  else liveStatus.textContent = 'Waiting for Sam’s audio. If it stays quiet, hang up and try again.';
});

function loadWidget(src) {
  if (widget && src === widgetUrl) return Promise.resolve(widget);
  return new Promise((resolve, reject) => {
    document.querySelector('#dograh-widget-script')?.remove();
    const script = document.createElement('script');
    script.id = 'dograh-widget-script';
    script.src = src;
    const timeout = setTimeout(() => {
      script.remove();
      reject(new Error('Widget load timed out.'));
    }, 12000);
    script.onerror = () => {
      clearTimeout(timeout);
      script.remove();
      reject(new Error('Widget unavailable.'));
    };
    script.onload = () => {
      clearTimeout(timeout);
      const loaded = window.DograhWidget;
      if (typeof loaded?.start !== 'function' || typeof loaded.end !== 'function' || typeof loaded.onCallConnected !== 'function') {
        script.remove();
        reject(new Error('Voice widget is incompatible.'));
        return;
      }
      widgetUrl = src;
      resolve(loaded);
    };
    document.head.append(script);
  });
}

liveStart.addEventListener('click', async () => {
  if (live || sending || backupAttempt) return;
  live = true;
  liveEnd.textContent = 'Cancel';
  updateControls();
  liveEnd.focus();
  recognition?.abort();
  window.speechSynthesis?.cancel();
  setLiveState('connecting', 'Checking line', 'Checking availability…');
  const attempt = Symbol();
  currentAttempt = attempt;
  try {
    const config = await request('/api/dograh/config');
    if (!live || currentAttempt !== attempt) return;
    if (!config.configured) {
      liveFinished('Sam is offline right now. Try the sample receptionist below.', 'error');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      liveFinished('Microphone access is unavailable here. You can use the text demo below.', 'error');
      return;
    }
    setLiveState('connecting', 'Connecting', 'Allow microphone access if your browser asks.');
    const src = new URL(config.uiUrl + '/embed/dograh-widget.js');
    src.search = new URLSearchParams({ token: config.token, environment: 'local', apiEndpoint: config.apiUrl });
    const cached = widget && widgetUrl === src.href;
    const loaded = await loadWidget(src.href);
    if (!live || currentAttempt !== attempt) {
      if (!live) Promise.resolve(loaded.end()).catch(() => {});
      return;
    }
    widget = loaded;
    widget.onCallConnected(() => {
      if (!live || currentAttempt !== attempt) return;
      clearTimeout(connectTimeout);
      liveEnd.textContent = 'Hang up';
      liveAudio.hidden = false;
      setLiveState('connected', 'On the line', 'Connected. Waiting for Sam’s audio…');
      void playLiveAudio(agentAudio(), attempt);
    });
    widget.onCallEnd?.(() => {
      if (live && currentAttempt === attempt) liveFinished('Call ended.');
    });
    widget.onError?.(error => {
      if (!live || currentAttempt !== attempt) return;
      hangUp(error?.name === 'NotAllowedError'
        ? 'Allow microphone access and try again, or use the text demo.'
        : 'The call could not connect. Try again or use the text demo.', 'error');
    });
    connectTimeout = setTimeout(() => hangUp('The call timed out. Try again or use the text demo.', 'error'), 30000);
    if (!config.autoStart || cached) await widget.start();
  } catch (_) {
    if (live && currentAttempt === attempt) hangUp('The live agent is unavailable right now. Try the text demo.', 'error');
  }
});

let currentAttempt;
liveEnd.addEventListener('click', () => hangUp('Call ended.'));

function finishBackup(message, stop = false) {
  clearTimeout(backupTimeout);
  backupAttempt = undefined;
  const call = backup;
  backup = undefined;
  backupStatus.textContent = message;
  updateControls();
  if (stop) Promise.resolve().then(() => call?.stop()).catch(() => {});
}

backupStart.addEventListener('click', async () => {
  if (sending || live || backupAttempt) return;
  const attempt = Symbol();
  backupAttempt = attempt;
  backupEnd.textContent = 'Cancel backup call';
  backupStatus.textContent = 'Checking the backup line…';
  updateControls();
  recognition?.abort();
  window.speechSynthesis?.cancel();
  backupTimeout = setTimeout(() => finishBackup('The backup call timed out.', true), 30000);
  try {
    const config = await request('/api/vapi/config');
    if (backupAttempt !== attempt) return;
    if (!config.configured) {
      finishBackup('The backup line is unavailable. You can still try the text demo.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      finishBackup('Microphone access is unavailable in this browser.');
      return;
    }
    // Keep the backup SDK off the page until someone chooses this line.
    const sdk = await import('https://cdn.jsdelivr.net/npm/@vapi-ai/web@2.7.1/+esm');
    const Vapi = [sdk.default?.default, sdk.default, sdk.Vapi].find(candidate => typeof candidate === 'function');
    if (backupAttempt !== attempt) return;
    if (!Vapi) throw new Error('Backup voice SDK is unavailable.');
    backup = new Vapi(config.publicKey);
    backup.on('call-start', () => {
      if (backupAttempt !== attempt) return;
      clearTimeout(backupTimeout);
      backupEnd.textContent = 'Hang up backup call';
      backupStatus.textContent = 'Connected to the sample receptionist.';
    });
    backup.on('call-end', () => {
      if (backupAttempt === attempt) finishBackup('Backup call ended.');
    });
    backup.on('error', () => {
      if (backupAttempt === attempt) finishBackup('The backup call could not connect. You can try the text demo.', true);
    });
    backupStatus.textContent = 'Connecting. Allow microphone access if asked.';
    await backup.start(config.assistantId);
  } catch (_) {
    if (backupAttempt === attempt) finishBackup('The backup line is unavailable right now.', true);
  }
});

backupEnd.addEventListener('click', () => finishBackup('Backup call ended.', true));
window.addEventListener('pagehide', () => {
  if (live) hangUp('Call ended.');
  if (backupAttempt) finishBackup('Backup call ended.', true);
});
