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

  async start(config, prepareOutput) {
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
      socket.send(JSON.stringify({ type: 'start', token: config.token }));
    });
    socket.addEventListener('message', event => {
      if (this.stopped) return;
      if (typeof event.data !== 'string') {
        this.play(event.data);
        return;
      }
      const message = JSON.parse(event.data);
      if (message.type === 'ready') {
        this.ready = true;
        this.events.connected(this.context.state === 'running');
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
    this.socket?.close();
    this.stream?.getTracks().forEach(track => track.stop());
    this.capture?.disconnect();
    this.source?.disconnect();
    this.pendingAudio.length = 0;
    this.context.close().catch(() => {});
  }
}
