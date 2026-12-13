"""Carry public browser PCM over HTTPS and keep WebRTC on Dograh's private network."""

import asyncio
import logging
import secrets
from fractions import Fraction

from aiohttp import ClientSession, ClientTimeout, WSMsgType, web
from aiortc import AudioStreamTrack, RTCConfiguration, RTCPeerConnection, RTCSessionDescription
from aiortc.sdp import candidate_from_sdp
from av import AudioFrame, AudioResampler

RATE = 16_000
SAMPLES = 320
SILENCE = bytes(SAMPLES * 2)
ORIGINS = {"https://www.secondshift.space", "https://secondshift.space"}
DOGRAH = "http://api:8000"
MAX_CALLS = 10
MAX_CALL_SECONDS = 300
MAX_BRIEF_LENGTH = 1000
slots = asyncio.Semaphore(MAX_CALLS)
logger = logging.getLogger("voice-bridge")


class Caller(AudioStreamTrack):
    def __init__(self):
        super().__init__()
        self.audio = asyncio.Queue(maxsize=10)
        self.clock = None
        self.pts = 0

    def write(self, data):
        if self.audio.full():
            self.audio.get_nowait()
        self.audio.put_nowait(data)

    async def recv(self):
        loop = asyncio.get_running_loop()
        now = loop.time()
        self.clock = now if self.clock is None else max(now, self.clock + SAMPLES / RATE)
        await asyncio.sleep(self.clock - now)
        data = self.audio.get_nowait() if not self.audio.empty() else SILENCE
        frame = AudioFrame(format="s16", layout="mono", samples=SAMPLES)
        frame.planes[0].update(data)
        frame.sample_rate, frame.pts, frame.time_base = RATE, self.pts, Fraction(1, RATE)
        self.pts += SAMPLES
        return frame


async def read_audio(ws, caller):
    async for message in ws:
        if message.type == WSMsgType.BINARY:
            if len(message.data) != len(SILENCE):
                await ws.close(code=1003, message=b"Invalid audio frame")
                return
            caller.write(message.data)


async def relay_audio(track, ws):
    convert = AudioResampler(format="s16", layout="mono", rate=RATE)
    while not ws.closed:
        for frame in convert.resample(await track.recv()):
            await ws.send_bytes(bytes(frame.planes[0])[:frame.samples * 2])


async def signal(peer, socket, call):
    offer = await peer.createOffer()
    await peer.setLocalDescription(offer)
    await socket.send_json({"type": "offer", "payload": {
        "sdp": peer.localDescription.sdp,
        "type": "offer",
        "pc_id": "secondshift-" + secrets.token_hex(12),
        "workflow_run_id": call["workflow_run_id"],
    }})
    async for packet in socket:
        if packet.type != WSMsgType.TEXT:
            continue
        message = packet.json()
        payload = message.get("payload", {})
        if message["type"] == "answer":
            await peer.setRemoteDescription(RTCSessionDescription(sdp=payload["sdp"], type="answer"))
        elif message["type"] == "ice-candidate" and payload.get("candidate"):
            raw = payload["candidate"]
            candidate = candidate_from_sdp(raw["candidate"].removeprefix("candidate:"))
            candidate.sdpMid = raw["sdpMid"]
            candidate.sdpMLineIndex = raw["sdpMLineIndex"]
            await peer.addIceCandidate(candidate)
        elif message["type"] == "error":
            raise RuntimeError("Dograh signaling failed")


async def run_call(ws, token, origin, brief):
    caller = Caller()
    peer = RTCPeerConnection(RTCConfiguration(iceServers=[]))
    peer.addTrack(caller)
    peer.createDataChannel("chat")
    peer_ready = asyncio.Event()
    ended = asyncio.Event()
    audio_tasks = []

    @peer.on("track")
    def on_track(track):
        if track.kind == "audio":
            audio_tasks.append(asyncio.create_task(relay_audio(track, ws)))

    @peer.on("connectionstatechange")
    def on_state():
        if peer.connectionState == "connected":
            peer_ready.set()
        elif peer.connectionState in {"failed", "closed"}:
            ended.set()

    try:
        async with ClientSession(headers={"Origin": origin}, timeout=ClientTimeout(total=12)) as session:
            init = {"token": token}
            if brief:
                init["context_variables"] = {"business_brief": brief}
            async with session.post(DOGRAH + "/api/v1/public/embed/init", json=init) as response:
                response.raise_for_status()
                call = await response.json()
            signaling_url = DOGRAH + "/api/v1/ws/public/signaling/" + call["session_token"]
            async with session.ws_connect(signaling_url, heartbeat=20) as signaling:
                tasks = [asyncio.create_task(signal(peer, signaling, call)),
                         asyncio.create_task(read_audio(ws, caller)), asyncio.create_task(ended.wait())]
                ready = asyncio.create_task(peer_ready.wait())
                try:
                    done, _ = await asyncio.wait([*tasks, ready], timeout=15, return_when=asyncio.FIRST_COMPLETED)
                    if ready not in done:
                        for task in done:
                            task.result()
                        if not ws.closed:
                            raise TimeoutError("Dograh audio transport did not connect")
                        return
                    await ws.send_json({"type": "ready", "business_brief": bool(brief)})
                    done, _ = await asyncio.wait(tasks, timeout=MAX_CALL_SECONDS, return_when=asyncio.FIRST_COMPLETED)
                    for task in done:
                        task.result()
                finally:
                    for task in [*tasks, ready]:
                        task.cancel()
                    await asyncio.gather(*tasks, ready, return_exceptions=True)
    finally:
        for task in audio_tasks:
            task.cancel()
        await asyncio.gather(*audio_tasks, return_exceptions=True)
        await peer.close()


async def audio_stream(request):
    ws = web.WebSocketResponse(heartbeat=20, max_msg_size=8192, compress=False)
    if not ws.can_prepare(request).ok:
        return web.json_response({"ready": True}, headers={"Cache-Control": "no-store"})
    origin = request.headers.get("Origin")
    if origin not in ORIGINS:
        raise web.HTTPForbidden()
    if slots.locked():
        raise web.HTTPServiceUnavailable()
    async with slots:
        await ws.prepare(request)
        try:
            first = await ws.receive(timeout=5)
            if first.type != WSMsgType.TEXT:
                await ws.close(code=1008)
                return ws
            start = first.json()
            if not isinstance(start, dict):
                await ws.close(code=1008)
                return ws
            token = start.get("token")
            if start.get("type") != "start" or not isinstance(token, str) or not 8 <= len(token) <= 256:
                await ws.close(code=1008)
                return ws
            brief = start.get("business_brief", "")
            if not isinstance(brief, str) or len(brief) > MAX_BRIEF_LENGTH:
                await ws.close(code=1008)
                return ws
            await run_call(ws, token, origin, brief.strip())
        except Exception as error:
            logger.warning("Voice connection closed with %s", type(error).__name__)
            if not ws.closed:
                await ws.send_json({"type": "error", "message": "Sam’s line could not connect."})
        finally:
            await ws.close()
    return ws


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    app = web.Application()
    app.router.add_get("/api/v1/public/embed/audio-stream", audio_stream)
    web.run_app(app, port=8765, access_log=None)
