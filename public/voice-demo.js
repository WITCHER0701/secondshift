const form = document.querySelector('#voice-form');
const input = document.querySelector('#voice-text');
const log = document.querySelector('#voice-log');
const sendButton = form.querySelector('button[type="submit"]');
const mic = document.querySelector('#demo-mic');
const reset = document.querySelector('#demo-reset');
const readReplies = document.querySelector('#read-replies');
const status = document.querySelector('#demo-status');
const liveStart = document.querySelector('#live-start');
const briefInput = document.querySelector('#business-brief');
const briefExample = document.querySelector('#brief-example');
const briefClear = document.querySelector('#brief-clear');
const standardScenarios = document.querySelector('#standard-scenarios');
const briefScenarios = document.querySelector('#brief-scenarios');
const scenarioPrompt = document.querySelector('#scenario-prompt');
const scenarioMarathi = document.querySelector('#scenario-marathi');
const pestControlExample = [
  'BrightHome Pest Control serves Pune and PCMC. The office is open from 8 AM to 8 PM.',
  'Our team handles termite, cockroach and bed bug enquiries.',
  'For an after-hours inspection request, take the locality, property type, pest issue, preferred day and a sample callback number.',
  'The team confirms visit times and prices during the callback.',
].join('\n');
const liveAudio = document.querySelector('#live-audio');
const liveEnd = document.querySelector('#live-end');
const liveStatus = document.querySelector('#live-status');
const voiceOutput = document.querySelector('#voice-output');
const speaker = document.querySelector('#voice-speaker');
const testSound = document.querySelector('#voice-tone');
const outputStatus = document.querySelector('#voice-output-status');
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
let liveCall;
let currentAttempt;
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
  briefInput.readOnly = live;
  briefExample.disabled = live;
  briefClear.disabled = live;
  liveEnd.hidden = !live;
  backupStart.disabled = busy;
  backupEnd.hidden = !backupAttempt;
}

function updateBrief() {
  const brief = briefInput.value.trim();
  briefClear.hidden = briefInput.value === '';
  standardScenarios.hidden = Boolean(brief);
  briefScenarios.hidden = !brief;
  const isPestControlExample = brief === pestControlExample;
  scenarioMarathi.hidden = !isPestControlExample;
  const prompt = isPestControlExample ? 'I found termites in my flat in Wakad. Can someone come tomorrow?'
    : brief ? 'Can I arrange a visit for tomorrow?'
    : standardScenarios.querySelector('input:checked').dataset.prompt;
  scenarioPrompt.textContent = '“' + prompt + '”';
}

briefInput.addEventListener('input', updateBrief);
briefExample.addEventListener('click', () => {
  briefInput.value = pestControlExample;
  updateBrief();
  briefInput.focus();
});
briefClear.addEventListener('click', () => {
  briefInput.value = '';
  updateBrief();
  briefInput.focus();
});
standardScenarios.addEventListener('change', updateBrief);

if (new URLSearchParams(window.location.search).get('example') === 'pest-control' && !briefInput.value) {
  briefInput.value = pestControlExample;
}
updateBrief();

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
  liveCall?.stop();
  liveCall = undefined;
  delete consolePanel.dataset.speaking;
  liveAudio.hidden = true;
  setLiveState(state, state === 'error' ? 'Call unavailable' : 'Ready to try', message);
  const restoreFocus = [liveEnd, liveAudio].includes(document.activeElement);
  updateControls();
  if (restoreFocus) liveStart.focus();
}

function showSoundControl() {
  if (!liveAudio.hidden) return;
  liveAudio.hidden = false;
  liveStatus.textContent = 'Select Enable sound to hear Sam.';
}

const AudioOutputContext = window.AudioContext || window.webkitAudioContext;
const speakerPreference = 'secondshift.voice.speaker';
let selectedSpeaker = '';
let usesMediaOutput = true;
try { selectedSpeaker = localStorage.getItem(speakerPreference) || ''; } catch (_) {}

async function updateSpeakers() {
  const outputPrototype = usesMediaOutput ? HTMLMediaElement.prototype : AudioOutputContext?.prototype;
  const supportsSpeakerSelection = typeof outputPrototype?.setSinkId === 'function';
  if (!supportsSpeakerSelection || !navigator.mediaDevices?.enumerateDevices) {
    outputStatus.textContent = 'This browser uses your system audio output.';
    return;
  }
  try {
    const outputs = (await navigator.mediaDevices.enumerateDevices())
      .filter(device => device.kind === 'audiooutput' && device.deviceId);
    const defaultDevice = outputs.find(device => device.deviceId === 'default');
    const alternatives = outputs.filter(device => !['default', 'communications'].includes(device.deviceId));
    speaker.replaceChildren(new Option(defaultDevice?.label || 'System default', ''),
      ...alternatives.map((device, index) => new Option(device.label || 'Output ' + (index + 2), device.deviceId)));
    speaker.disabled = alternatives.length === 0;
    speaker.value = alternatives.some(device => device.deviceId === selectedSpeaker) ? selectedSpeaker : '';
    if (speaker.value) {
      outputStatus.textContent = 'Saved output selected. Use Test sound to check it.';
    } else {
      outputStatus.textContent = /virtual audio|cable input|voicemeeter/i.test(defaultDevice?.label || '')
        ? 'Your default is a virtual audio device. Choose speakers or headphones for Sam.'
        : alternatives.length ? '' : 'Start a call to make more audio outputs available.';
    }
  } catch (_) {
    outputStatus.textContent = 'Audio devices are unavailable here. Check your system output.';
  }
}

voiceOutput.addEventListener('toggle', () => { if (voiceOutput.open) void updateSpeakers(); });
navigator.mediaDevices?.addEventListener('devicechange', () => { if (voiceOutput.open) void updateSpeakers(); });

speaker.addEventListener('change', async () => {
  const deviceId = speaker.value;
  speaker.disabled = true;
  try {
    await liveCall?.setOutput(deviceId);
    selectedSpeaker = deviceId;
    try { localStorage.setItem(speakerPreference, deviceId); } catch (_) {}
    outputStatus.textContent = 'Output selected. Use Test sound to check it.';
  } catch (_) {
    speaker.value = selectedSpeaker;
    outputStatus.textContent = 'The browser couldn’t switch to that output. Check your system audio settings.';
  } finally {
    speaker.disabled = speaker.options.length < 2;
  }
});

testSound.disabled = !AudioOutputContext;
testSound.addEventListener('click', async () => {
  testSound.disabled = true;
  let audio;
  let playback;
  try {
    audio = new AudioOutputContext();
    const started = audio.resume();
    const deviceId = speaker.value;
    let destination = audio.destination;
    if (usesMediaOutput) {
      destination = audio.createMediaStreamDestination();
      playback = new Audio();
      playback.srcObject = destination.stream;
      if (deviceId) await playback.setSinkId(deviceId);
      await Promise.all([started, playback.play()]);
    } else if (deviceId) {
      await Promise.all([started, audio.setSinkId(deviceId)]);
    } else {
      await started;
    }
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    const now = audio.currentTime;
    tone.frequency.value = 520;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.04);
    gain.gain.linearRampToValueAtTime(0, now + 0.45);
    tone.connect(gain).connect(destination);
    await new Promise(resolve => {
      tone.onended = resolve;
      tone.start(now);
      tone.stop(now + 0.45);
    });
    outputStatus.textContent = 'If you didn’t hear the tone, try another output or check your volume.';
  } catch (_) {
    outputStatus.textContent = 'Couldn’t play the tone on that output. Try a different device.';
  } finally {
    playback?.pause();
    if (playback) playback.srcObject = null;
    await audio?.close().catch(() => {});
    testSound.disabled = false;
  }
});

liveAudio.addEventListener('click', async () => {
  const call = liveCall;
  try {
    if (await call?.enableSound() && liveCall === call) {
      liveEnd.focus();
      liveAudio.hidden = true;
      liveStatus.textContent = 'You’re connected. Speak in your preferred language.';
    } else if (liveCall === call) {
      liveStatus.textContent = 'Couldn’t start sound. Check Speakers and sound test below.';
    }
  } catch (_) {
    if (liveCall === call) liveStatus.textContent = 'Your browser couldn’t start audio. Try again or use the text demo.';
  }
});

liveStart.addEventListener('click', async () => {
  if (live || sending || backupAttempt) return;
  const brief = briefInput.value.trim().slice(0, briefInput.maxLength);
  const attempt = Symbol();
  currentAttempt = attempt;
  live = true;
  liveEnd.textContent = 'Cancel';
  updateControls();
  liveEnd.focus();
  recognition?.abort();
  window.speechSynthesis?.cancel();
  setLiveState('connecting', 'Checking line', 'Checking availability…');
  const current = () => live && currentAttempt === attempt;
  try {
    if (!navigator.mediaDevices?.getUserMedia || !(window.AudioContext || window.webkitAudioContext)) {
      liveFinished('Microphone access is unavailable here. You can use the text demo below.', 'error');
      return;
    }
    const events = {
      connected(soundOn) {
        if (!current()) return;
        clearTimeout(connectTimeout);
        liveEnd.textContent = 'Hang up';
        setLiveState('connected', 'On the line', soundOn === null
          ? 'Waiting for Sam’s audio…'
          : 'You’re connected. Speak in your preferred language.');
        if (soundOn === false) showSoundControl();
      },
      soundReady() {
        if (!current()) return;
        if (document.activeElement === liveAudio) liveEnd.focus();
        liveAudio.hidden = true;
        liveStatus.textContent = 'You’re connected. Speak in your preferred language.';
      },
      soundNeeded() {
        if (current()) showSoundControl();
      },
      speechActivity(speaking) {
        if (current()) consolePanel.toggleAttribute('data-speaking', speaking);
      },
      error(message) {
        if (current()) liveFinished(message, 'error');
      },
      closed(connected) {
        if (!current()) return;
        if (connected) liveFinished('Call ended.');
        else liveFinished('The audio connection could not open. Try again or use the text demo.', 'error');
      },
    };
    const localCall = new SecondShiftVoiceTransport(events);
    liveCall = localCall;
    const config = await request('/api/dograh/config');
    if (!current()) return;
    if (!config.configured) {
      liveFinished('Sam is offline right now. Try the sample receptionist below.', 'error');
      return;
    }
    if (config.transport === 'dograh-cloud') {
      // Keep the audio context unlocked by the original call-button press.
      liveCall = new SecondShiftCloudVoiceTransport(events, localCall.context);
    }
    const call = liveCall;
    setLiveState('connecting', 'Connecting', 'Allow microphone access if your browser asks.');
    connectTimeout = setTimeout(() => {
      if (current()) liveFinished('Audio did not connect. Check microphone access or try the text demo.', 'error');
    }, 35000);
    await call.start(config, brief, async (mediaOutput = false) => {
      usesMediaOutput = mediaOutput;
      if (selectedSpeaker) {
        try { await call.setOutput(selectedSpeaker); }
        catch (_) {
          voiceOutput.open = true;
          await updateSpeakers();
          outputStatus.textContent = 'Your saved output is unavailable. Sam is using the system output.';
          return;
        }
      }
      if (voiceOutput.open) void updateSpeakers();
    });
  } catch (error) {
    if (!current()) return;
    liveFinished(error?.name === 'NotAllowedError'
      ? 'Allow microphone access and try again, or use the text demo.'
      : 'The live agent is unavailable right now. Try the text demo.', 'error');
  }
});

liveEnd.addEventListener('click', () => liveFinished('Call ended.'));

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
  if (live) liveFinished('Call ended.');
  if (backupAttempt) finishBackup('Backup call ended.', true);
});
