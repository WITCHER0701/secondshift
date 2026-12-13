function watchVoiceInput(context, stream, speechActivity) {
  const track = stream?.getAudioTracks()[0];
  if (!track || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  let source;
  let analyser;
  try {
    source = context.createMediaStreamSource(stream);
    analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    // Analyse the existing microphone stream without playing it through the speakers.
    source.connect(analyser);
  } catch (_) {
    source?.disconnect();
    return;
  }

  const samples = new Float32Array(analyser.fftSize);
  let active = false;
  let loudFrames = 0;
  let lastSound = 0;
  let noiseFloor = 0;

  function setActivity(next) {
    if (next === active) return;
    active = next;
    speechActivity(next);
  }

  const timer = setInterval(() => {
    if (context.state !== 'running' || document.hidden || track.muted || !track.enabled || track.readyState !== 'live') {
      loudFrames = 0;
      setActivity(false);
      return;
    }

    analyser.getFloatTimeDomainData(samples);
    let energy = 0;
    for (const sample of samples) energy += sample * sample;
    const level = Math.sqrt(energy / samples.length);
    const now = performance.now();

    if (level >= Math.max(.012, noiseFloor * 2.6)) {
      lastSound = now;
      if (++loudFrames >= 2) setActivity(true);
    } else {
      loudFrames = 0;
      if (!active) noiseFloor = .92 * noiseFloor + .08 * level;
      if (now - lastSound >= 220) setActivity(false);
    }
  }, 45);

  return () => {
    clearInterval(timer);
    source.disconnect();
    setActivity(false);
  };
}

class SecondShiftVoiceTransport {
  constructor(events) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    this.context = new Audio();
    this.events = events;
    this.pendingAudio = [];
    this.playAt = 0;
    // Unlock playback during the original call-button gesture on mobile.
    this.context.resume().catch(() => {});
  }

  async start(config, brief, prepareOutput) {
    if (!this.context.audioWorklet) throw new Error('AudioWorklet unavailable');
    await this.context.audioWorklet.addModule('/voice-capture.js?v=stream');
    if (this.stopped) return;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    if (this.stopped) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    this.stream = stream;
    await prepareOutput();
    if (this.stopped) return;
    this.source = this.context.createMediaStreamSource(stream);
    this.capture = new AudioWorkletNode(this.context, 'secondshift-capture', {
      channelCount: 1, channelCountMode: 'explicit',
    });
    // The worklet's output is silent. Connecting it keeps capture running.
    this.source.connect(this.capture).connect(this.context.destination);

    const url = new URL(config.apiUrl + '/api/v1/public/embed/audio-stream');
    url.protocol = 'wss:';
    const socket = new WebSocket(url);
    this.socket = socket;
    socket.binaryType = 'arraybuffer';
    socket.addEventListener('open', () => {
      socket.send(JSON.stringify({ type: 'start', token: config.token, business_brief: brief }));
    });
    socket.addEventListener('message', event => {
      if (this.stopped) return;
      if (typeof event.data !== 'string') {
        this.play(event.data);
        return;
      }
      const message = JSON.parse(event.data);
      if (message.type === 'ready') {
        if (brief && message.business_brief !== true) {
          this.events.error('The business brief could not be loaded. Clear it to try the standard demo.');
          return;
        }
        this.ready = true;
        this.events.connected(this.context.state === 'running');
        this.stopInputWatch ??= watchVoiceInput(this.context, stream, this.events.speechActivity);
      } else if (message.type === 'error') {
        this.events.error('The audio connection couldn’t start. Try again or use the text demo.');
      }
    });
    socket.addEventListener('close', () => {
      if (!this.stopped) this.events.closed(this.ready);
    });
    this.capture.port.onmessage = event => {
      if (this.ready && socket.readyState === WebSocket.OPEN && socket.bufferedAmount < 16000) {
        socket.send(event.data);
      }
    };
  }

  play(bytes) {
    if (this.context.state !== 'running') {
      if (this.pendingAudio.length < 200) this.pendingAudio.push(bytes);
      this.events.soundNeeded();
      return;
    }
    for (const pending of this.pendingAudio.splice(0)) this.schedule(pending);
    this.schedule(bytes);
  }

  schedule(bytes) {
    const pcm = new Int16Array(bytes);
    if (!pcm.length) return;
    const buffer = this.context.createBuffer(1, pcm.length, 16000);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = pcm[i] / 32768;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.context.destination);
    source.onended = () => source.disconnect();
    if (this.playAt < this.context.currentTime) this.playAt = this.context.currentTime + 0.08;
    source.start(this.playAt);
    this.playAt += buffer.duration;
  }

  async enableSound() {
    await this.context.resume();
    if (this.stopped || this.context.state !== 'running') return false;
    for (const packet of this.pendingAudio.splice(0)) this.schedule(packet);
    return true;
  }

  setOutput(deviceId) {
    return this.context.setSinkId(deviceId);
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    this.stopInputWatch?.();
    this.socket?.close();
    this.stream?.getTracks().forEach(track => track.stop());
    this.capture?.disconnect();
    this.source?.disconnect();
    this.pendingAudio.length = 0;
    this.context.close().catch(() => {});
  }
}

let dograhWidgetLoad;
let dograhCloudStart;

function loadDograhWidget(config) {
  if (!dograhWidgetLoad) {
    dograhWidgetLoad = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const url = new URL('https://app.dograh.com/embed/dograh-widget.js');
      url.search = new URLSearchParams({
        token: config.token,
        environment: 'production',
        apiEndpoint: config.apiUrl,
      }).toString();
      script.src = url.href;
      script.onload = () => resolve(window.DograhWidget);
      script.onerror = () => {
        script.remove();
        dograhWidgetLoad = undefined;
        reject(new Error('Dograh widget could not load'));
      };
      document.head.appendChild(script);
    });
  }
  return dograhWidgetLoad;
}

class SecondShiftCloudVoiceTransport {
  constructor(events, context) {
    this.events = events;
    this.context = context;
  }

  async start(config, brief, prepareOutput) {
    // The hosted SDK owns one peer and microphone per page. Let a canceled
    // connection finish releasing them before starting another call.
    await dograhCloudStart;
    if (this.stopped) return;
    const widget = await loadDograhWidget(config);
    if (this.stopped) return;
    await widget.init();
    if (this.stopped) return;
    if (!widget.getState().isInitialized) throw new Error('Dograh widget is unavailable');
    this.widget = widget;
    this.audio = widget.getState().audioElement;
    this.audio.autoplay = false;
    this.onAudioReady = async () => {
      const playing = await this.enableSound();
      if (this.stopped || !this.connected) return;
      if (playing) this.events.soundReady();
      else this.events.soundNeeded();
    };
    this.audio.addEventListener('loadedmetadata', this.onAudioReady);
    await prepareOutput(true);
    if (this.stopped) return;

    widget.onCallConnected(() => {
      if (this.stopped) return;
      this.connected = true;
      this.events.connected(this.audio.paused ? null : true);
      this.stopInputWatch ??= watchVoiceInput(this.context, widget.getState().stream, this.events.speechActivity);
      if (this.audio.srcObject) this.onAudioReady();
    });
    widget.onCallEnd(() => {
      if (!this.stopped) this.events.closed(this.connected);
    });
    widget.onStatusChange(status => {
      if (!this.stopped && status === 'failed' && this.connected) {
        this.events.error('The connection dropped. Start a new call to try again.');
      }
    });
    widget.onError(error => {
      if (this.stopped) return;
      this.events.error(/microphone/i.test(error?.message)
        ? 'Check your browser’s microphone permissions and try again.'
        : 'The audio connection couldn’t start. Try again or use the text demo.');
    });

    if (brief && typeof widget.setContext !== 'function') {
      this.events.error('The business brief could not be loaded. Clear it to try the standard demo.');
      return;
    }
    // The widget is reused. Overwrite the previous call's brief even when this one is blank.
    widget.setContext?.({ business_brief: brief });
    const startup = Promise.resolve(widget.start()).finally(() => {
      if (this.stopped) widget.stop();
      dograhCloudStart = undefined;
    });
    dograhCloudStart = startup;
    await startup;
  }

  async enableSound() {
    if (this.stopped || !this.audio?.srcObject) return false;
    this.context.resume().catch(() => {});
    try {
      await this.audio.play();
      return !this.stopped;
    } catch (_) {
      return false;
    }
  }

  setOutput(deviceId) {
    return this.audio.setSinkId(deviceId);
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    this.stopInputWatch?.();
    this.audio?.removeEventListener('loadedmetadata', this.onAudioReady);
    this.widget?.stop();
    this.context.close().catch(() => {});
  }
}
