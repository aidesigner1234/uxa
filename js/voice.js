// 실시간 음성 대화(OpenAI Realtime, WebRTC). 연결은 Worker가 열어 주고, 소리는 브라우저와 OpenAI가 직접 주고받는다.
// call(method, path, body, options): 이 인터뷰의 열쇠로 Worker를 부르는 함수
// on.state(상태), on.item({ id, role, text, pending }), on.progress(진행), on.saveFailed(실패 여부), on.lost(), on.ended()

const HEARTBEAT = 20_000;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, limit) {
  for (const end = Date.now() + limit; !check() && Date.now() < end;) await wait(100);
}

export async function startVoice({ call, on }) {
  if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) throw Object.assign(new Error("이 브라우저에서는 음성 대화를 쓸 수 없어요. 글로 이야기해 주세요."), { code: "NO_VOICE" });
  on.state("connecting");
  let mic;
  try {
    mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (error) {
    const none = error.name === "NotFoundError";
    throw Object.assign(new Error(none ? "마이크를 찾지 못했어요. 글로 이야기해 주세요." : "마이크를 쓸 수 없어요. 브라우저에서 마이크를 허용하거나, 글로 이야기해 주세요."), { code: "NO_MIC" });
  }

  const pc = new RTCPeerConnection();
  const audio = new Audio();
  audio.autoplay = true;
  pc.ontrack = (event) => { audio.srcObject = event.streams[0]; audio.play().catch(() => {}); };
  for (const track of mic.getTracks()) pc.addTrack(track, mic);
  const channel = pc.createDataChannel("oai-events");
  const send = (event) => { if (channel.readyState === "open") channel.send(JSON.stringify(event)); };

  let closed = false;
  let playing = false;       // 모더레이터의 소리가 나오는 중
  let responding = false;    // 모델이 답을 만드는 중
  let ending = false;        // 마지막 인사가 끝나면 닫는다
  let current = null;        // 지금 들리는 모더레이터의 말
  const items = new Map();   // id → { id, role, text, at, interrupted }
  const unheard = new Set(); // 아직 글로 옮겨지지 않은 참가자의 말
  let queue = [];            // 아직 저장하지 못한 말
  let saving = null;

  const item = (id, role) => {
    if (!items.has(id)) items.set(id, { id, role, text: "", at: Date.now(), interrupted: false });
    return items.get(id);
  };
  const enqueue = (m) => { if (m.text.trim() && !queue.includes(m)) queue.push(m); };

  // ---- 저장 ----
  // 실패하면 남겨 두었다가 다시 보낸다. 같은 말이 두 번 가도 Worker가 한 번만 저장한다.
  function flush(options) {
    saving = (saving || Promise.resolve()).then(async () => {
      const batch = queue;
      queue = [];
      try {
        const now = Date.now();
        const result = await call("POST", "/interview/voice/log", { items: batch.map((m) => ({ id: m.id, role: m.role, text: m.text, interrupted: m.interrupted, ago: now - m.at })) }, options);
        on.saveFailed(false);
        on.progress(result.progress);
        if (result.note) {
          send({ type: "conversation.item.create", item: { type: "message", role: "system", content: [{ type: "input_text", text: result.note }] } });
          if (result.speak && !responding) send({ type: "response.create" });
        }
        if (result.progress.finished && !ending) finishAfterSpeech();
      } catch (error) {
        queue = [...batch, ...queue];
        if (error.code === "FINISHED" || error.status === 401) queue = [];
        else on.saveFailed(true);
      }
    });
    return saving;
  }
  const saver = setInterval(() => { if (queue.length) flush(); }, 2000);
  const heartbeat = setInterval(() => flush(), HEARTBEAT);
  const leaving = () => { if (queue.length) flush({ keepalive: true }); };
  addEventListener("pagehide", leaving);

  // ---- 모델이 부른 update_interview ----
  async function runTool(tool, spoke) {
    let args = {};
    try { args = JSON.parse(tool.arguments); } catch { /* 아래에서 빈 값으로 처리 */ }
    if (args.event === "exclude") {
      // 방금 말까지 저장한 뒤에 표시해야 빠지는 말이 없다
      await until(() => !unheard.size, 4000);
      await flush();
    }
    let output = "기록하지 못했다. 그대로 이어서 말한다.";
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const result = await call("POST", "/interview/voice/progress", args);
        output = result.output;
        on.progress(result.progress);
        break;
      } catch (error) {
        if (error.status && error.status < 500) break;
        await wait(800);
      }
    }
    send({ type: "conversation.item.create", item: { type: "function_call_output", call_id: tool.call_id, output } });
    if (!spoke) send({ type: "response.create" });
    if (args.event === "end") {
      if (!spoke) { responding = true; await until(() => !responding, 10_000); }
      finishAfterSpeech();
    }
  }

  async function finishAfterSpeech() {
    if (ending) return;
    ending = true;
    await until(() => !responding && !playing, 20_000);
    await wait(600);
    await stop();
    on.ended();
  }

  // ---- OpenAI가 보내는 소식 ----
  const handlers = {
    "input_audio_buffer.speech_started"(e) {
      unheard.add(e.item_id);
      on.item({ ...item(e.item_id, "participant"), pending: true });
      on.state("listening");
    },
    "input_audio_buffer.speech_stopped"() { on.state("thinking"); },
    "conversation.item.input_audio_transcription.completed"(e) {
      unheard.delete(e.item_id);
      const m = item(e.item_id, "participant");
      m.text = e.transcript || "";
      on.item({ ...m, pending: false });
      enqueue(m);
    },
    "conversation.item.input_audio_transcription.failed"(e) {
      unheard.delete(e.item_id);
      const m = item(e.item_id, "participant");
      m.text = "(글로 옮기지 못한 말)";
      on.item({ ...m, pending: false });
      enqueue(m);
    },
    "response.created"() { responding = true; },
    "response.output_audio_transcript.delta"(e) {
      current = item(e.item_id, "moderator");
      current.text += e.delta;
      on.item({ ...current, pending: false });
      on.state("speaking");
    },
    "response.output_audio_transcript.done"(e) {
      const m = item(e.item_id, "moderator");
      m.text = e.transcript || m.text;
      on.item({ ...m, pending: false });
      enqueue(m);
    },
    "output_audio_buffer.started"() { playing = true; on.state("speaking"); },
    "output_audio_buffer.stopped"() { playing = false; on.state("listening"); },
    "output_audio_buffer.cleared"() { // 참가자가 끼어들어 소리가 멈췄다
      playing = false;
      if (current) { current.interrupted = true; enqueue(current); }
      on.state("listening");
    },
    "response.done"(e) {
      responding = false;
      const output = e.response?.output || [];
      if (e.response?.status === "cancelled" && current) { current.interrupted = true; enqueue(current); }
      if (e.response?.status === "failed") return lose();
      const spoke = output.some((o) => o.type === "message");
      if (!playing) on.state("listening");
      for (const tool of output.filter((o) => o.type === "function_call")) runTool(tool, spoke);
    },
  };
  channel.onmessage = (event) => { const e = JSON.parse(event.data); handlers[e.type]?.(e); };
  channel.onopen = () => { on.state("listening"); send({ type: "response.create" }); }; // 모더레이터가 먼저 말을 건다

  const lose = async () => {
    if (closed || ending) return;
    await stop();
    on.lost();
  };
  channel.onclose = lose;
  pc.onconnectionstatechange = async () => {
    if (pc.connectionState === "failed") lose();
    if (pc.connectionState === "disconnected") { await wait(6000); if (pc.connectionState !== "connected") lose(); }
  };

  async function stop() {
    if (closed) return;
    closed = true;
    clearInterval(saver);
    clearInterval(heartbeat);
    removeEventListener("pagehide", leaving);
    // 방금 한 말이 글로 옮겨질 때까지 잠깐 기다렸다가 닫는다
    for (const track of mic.getTracks()) track.stop();
    audio.pause();
    if (unheard.size && channel.readyState === "open") await until(() => !unheard.size, 2500);
    if (queue.length) await flush();
    channel.close();
    pc.close();
  }

  try {
    await pc.setLocalDescription(await pc.createOffer());
    const { sdp, progress } = await call("POST", "/interview/voice", { sdp: pc.localDescription.sdp });
    if (closed) throw Object.assign(new Error("연결을 멈췄어요."), { code: "STOPPED" });
    on.progress(progress);
    await pc.setRemoteDescription({ type: "answer", sdp });
  } catch (error) {
    await stop();
    throw typeof error.code !== "string" ? Object.assign(new Error("음성을 연결하지 못했어요. 다시 시도하거나 글로 이야기해 주세요."), { code: "VOICE" }) : error;
  }

  return {
    stop,
    mute(on) { for (const track of mic.getAudioTracks()) track.enabled = !on; },
  };
}
