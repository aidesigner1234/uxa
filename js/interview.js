// 참가자 인터뷰 화면. 주소의 # 뒤가 세션 링크, 시작할 때 받은 열쇠는 이 브라우저에만 둔다.
import { api, ask, el } from "./common.js";
import { startVoice } from "./voice.js";

const $ = (id) => document.getElementById(id);
const token = location.hash.slice(1);
const STORE = "uxa-interview:" + token;
const DRAFT = "uxa-answer:" + token;
let saved = null;       // { key, mode }
let mode = "text";
let progress = null;
let voice = null;       // 연결된 음성 대화
let busy = false;       // AI의 답을 기다리는 중
let retry = null;       // '다시 시도'가 할 일

const call = (method, path, body, options) => api(method, path, body, { ...options, key: saved.key });
const remember = () => localStorage.setItem(STORE, JSON.stringify(saved));
const show = (id) => { for (const name of ["message", "intro", "room"]) $(name).hidden = name !== id; };

function showMessage(title, text, again) {
  $("message-title").textContent = title;
  $("message-text").textContent = text;
  $("message-retry").hidden = !again;
  $("message-retry").onclick = again;
  show("message");
}

// ---- 대화 목록 ----
const bubbles = new Map();
function bubble({ id, role, text, pending }) {
  let li = bubbles.get(id);
  if (!li) {
    const near = $("talk").scrollHeight - $("talk").scrollTop - $("talk").clientHeight < 160;
    li = el("li", { className: role }, el("span", { className: "sr-only" }, role === "moderator" ? "모더레이터: " : "나: "), el("span"));
    bubbles.set(id, li);
    $("log").append(li);
    if (near || role === "participant") toBottom();
  }
  li.lastChild.textContent = text || (pending ? "…" : "");
  li.classList.toggle("pending", !!pending);
  li.hidden = !text && !pending;
  if ($("talk").scrollHeight - $("talk").scrollTop - $("talk").clientHeight < 160) toBottom();
}
const toBottom = () => requestAnimationFrame(() => { $("talk").scrollTop = $("talk").scrollHeight; });

function showProblem(message, again) {
  retry = again || null;
  $("problem-text").textContent = message;
  $("problem").hidden = !message;
  $("retry").hidden = !again;
}
$("retry").addEventListener("click", () => { const again = retry; showProblem(""); again?.(); });

// 저장이나 연결이 안 됐을 때 참가자에게 보일 말
const explain = (error) => (error.status === 0 || error.status === 500 ? "기록에 잠시 문제가 있어요. 다시 보내주세요" : error.message);

// ---- 상단 안내 ----
let leftAt = 0;
function setProgress(next) {
  progress = next;
  leftAt = Date.now() + next.left * 1000;
  $("step").textContent = `${next.step}/${next.steps} 블록`;
  $("step-bar").max = next.steps;
  $("step-bar").value = next.step;
  render();
  if (next.paused || next.finished) toBottom();
}
function renderTime() {
  if (!progress) return;
  const minutes = Math.ceil((progress.paused || progress.finished ? progress.left : Math.max(0, (leftAt - Date.now()) / 1000)) / 60);
  $("left").textContent = progress.finished ? "마침" : minutes ? `약 ${minutes}분 남음` : "마무리할 시간이에요";
}
setInterval(renderTime, 5000);

function render() {
  renderTime();
  const { paused, finished } = progress;
  const live = !paused && !finished;
  $("composer").hidden = !live || mode !== "text";
  $("voice").hidden = !live || mode !== "voice";
  $("rest").hidden = !paused || finished;
  $("ended").hidden = !finished;
  $("ended-reward").hidden = !progress.reward;
  $("ended-reward").textContent = progress.reward ? "리워드 안내: " + progress.reward : "";
  $("to-voice").setAttribute("aria-pressed", mode === "voice");
  $("to-text").setAttribute("aria-pressed", mode === "text");
  for (const id of ["to-voice", "to-text", "pause"]) $(id).disabled = !live || busy;
  $("stop").disabled = finished;
  $("typing").hidden = !busy;
  $("send").disabled = busy || !$("text").value.trim();
  if (finished) showProblem("");
}

// ---- 글 대화 ----
const newId = () => crypto.randomUUID();
// 같은 id로 다시 보내면 Worker가 한 번만 저장하고, 이미 만든 답이 있으면 그 답을 준다
async function turn(id, text) {
  busy = true;
  showProblem("");
  render();
  toBottom();
  try {
    const result = await call("POST", "/interview/turn", { id, text });
    bubbles.get(id)?.classList.remove("pending");
    if (result.message) bubble({ ...result.message, text: result.message.content });
    busy = false;
    setProgress(result.progress);
  } catch (error) {
    busy = false;
    if (await lostInterview(error)) return;
    if (["FINISHED", "PAUSED"].includes(error.code)) return reload();
    render();
    showProblem(explain(error), () => turn(id, text));
  }
  if (!$("composer").hidden && matchMedia("(pointer: fine)").matches) $("text").focus();
}
// 첫인사를 받거나, 아직 답하지 못한 마지막 말에 이어서 묻게 한다
function continueText() {
  const last = [...bubbles.entries()].at(-1);
  if (!last) return turn("opening-1");
  if (last[1].classList.contains("participant")) return turn(last[0]);
}

const input = $("text");
function grow() {
  input.style.height = "auto";
  input.style.height = input.scrollHeight + 2 + "px";
}
input.addEventListener("input", () => { grow(); $("send").disabled = busy || !input.value.trim(); sessionStorage.setItem(DRAFT, input.value); });
// 컴퓨터에서는 Enter로 보내고 Shift+Enter로 줄을 바꾼다. 휴대전화에서는 Enter가 줄바꿈이다.
input.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.shiftKey || event.isComposing || !matchMedia("(pointer: fine)").matches) return;
  event.preventDefault();
  $("composer").requestSubmit();
});
$("composer").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text || busy) return;
  if (!$("problem").hidden && retry) return; // 앞의 말을 먼저 다시 보낸다
  const id = newId();
  bubble({ id, role: "participant", text, pending: true });
  input.value = "";
  sessionStorage.removeItem(DRAFT);
  grow();
  turn(id, text);
});

// ---- 음성 대화 ----
const STATES = { connecting: "연결하고 있어요…", listening: "듣고 있어요. 편하게 말씀하세요", thinking: "생각하고 있어요…", speaking: "모더레이터가 말하고 있어요. 끼어들어도 돼요", off: "음성이 멈춰 있어요" };
let voiceState = "off";
let muted = false;
let lostCount = 0;
let attempt = 0;        // 방식을 바꾸면 앞선 연결 시도를 무시한다
function setVoiceState(state) {
  voiceState = state;
  $("voice-state").dataset.state = state;
  $("voice-state").textContent = muted && state === "listening" ? "마이크가 꺼져 있어요" : STATES[state];
  $("voice-start").hidden = state !== "off";
  $("mute").hidden = state === "off" || state === "connecting";
}
async function connectVoice() {
  const mine = ++attempt;
  showProblem("");
  muted = false;
  $("mute").textContent = "마이크 끄기";
  $("mute").setAttribute("aria-pressed", "false");
  try {
    const started = await startVoice({
      call,
      on: {
        state: (s) => { if (mine === attempt) setVoiceState(s); },
        item: bubble,
        progress: (p) => { if (mine === attempt) setProgress(p); },
        saveFailed: (failed) => { if (mine === attempt && failed) showProblem("기록에 잠시 문제가 있어요. 자동으로 다시 저장하고 있어요"); else if (mine === attempt && !retry) showProblem(""); },
        ended: () => { voice = null; if (mine === attempt) reload(); },
        lost: () => {
          voice = null;
          if (mine !== attempt) return;
          setVoiceState("off");
          // 한 번은 알아서 다시 연결하고, 또 끊기면 참가자가 고르게 한다
          if (lostCount++ < 1) connectVoice();
          else showProblem("음성 연결이 끊겼어요. 다시 연결하거나 글로 이어가 주세요.", connectVoice);
        },
      },
    });
    if (mine !== attempt) return started.stop();
    voice = started;
  } catch (error) {
    if (mine !== attempt) return;
    setVoiceState("off");
    if (await lostInterview(error)) return;
    if (["FINISHED", "PAUSED"].includes(error.code)) return reload();
    showProblem(explain(error), error.code === "VOICE_LIMIT" || error.code === "NO_VOICE" ? null : connectVoice);
  }
}
async function closeVoice() {
  attempt++;
  const open = voice;
  voice = null;
  setVoiceState("off");
  await open?.stop();
}
$("voice-start").addEventListener("click", () => { lostCount = 0; connectVoice(); });
$("mute").addEventListener("click", () => {
  muted = !muted;
  voice?.mute(muted);
  $("mute").textContent = muted ? "마이크 켜기" : "마이크 끄기";
  $("mute").setAttribute("aria-pressed", muted);
  setVoiceState(voiceState);
});

async function setMode(next) {
  if (next === mode || busy) return;
  mode = next;
  saved.mode = next;
  remember();
  showProblem("");
  render();
  if (next === "voice") { lostCount = 0; return connectVoice(); }
  await closeVoice();
  render();
  continueText();
}
$("to-voice").addEventListener("click", () => setMode("voice"));
$("to-text").addEventListener("click", () => setMode("text"));

// ---- 쉬기, 그만하기, 철회 ----
$("pause").addEventListener("click", async () => {
  $("pause").disabled = true;
  if (mode === "voice") await closeVoice();
  try { setProgress((await call("POST", "/interview/pause", {})).progress); $("resume").focus(); } catch (error) {
    render();
    showProblem(error.status === 0 ? error.message : "지금은 쉬기로 바꾸지 못했어요. 다시 눌러 주세요.");
  }
});
$("resume").addEventListener("click", async () => {
  try {
    setProgress((await call("POST", "/interview/resume", {})).progress);
    if (mode === "voice") { lostCount = 0; connectVoice(); } else continueText();
  } catch (error) { showProblem(explain(error), () => $("resume").click()); }
});

const stopDialog = $("stop-dialog");
$("stop").addEventListener("click", () => { stopDialog.returnValue = ""; stopDialog.showModal(); });
stopDialog.addEventListener("close", async () => {
  if (stopDialog.returnValue === "withdraw") return withdraw();
  if (stopDialog.returnValue !== "keep") return;
  await closeVoice();
  const finish = async () => {
    try { setProgress((await call("POST", "/interview/stop", {})).progress); } catch (error) { showProblem("아직 종료하지 못했어요. 다시 시도해 주세요.", finish); }
  };
  finish();
});
async function withdraw() {
  if (!(await ask("정말 참여를 철회할까요? 대화와 동의 기록이 모두 지워지고 되돌릴 수 없어요.", "철회하고 삭제"))) return;
  await closeVoice();
  const remove = async () => {
    try { await call("POST", "/interview/withdraw", {}); } catch (error) {
      if (error.status !== 401) return showProblem("아직 지우지 못했어요. 다시 시도해 주세요.", remove);
    }
    localStorage.removeItem(STORE);
    sessionStorage.removeItem(DRAFT);
    $("log").replaceChildren();
    bubbles.clear();
    showMessage("참여를 철회했어요", "대화와 동의 기록을 모두 지웠어요. 시간 내 주셔서 감사합니다. 이제 창을 닫으셔도 돼요.");
  };
  remove();
}
$("withdraw").addEventListener("click", withdraw);

// ---- 시작 ----
// 열쇠가 더는 맞지 않으면(다른 탭에서 철회한 경우 등) 처음 화면으로 돌아간다
async function lostInterview(error) {
  if (error.status !== 401) return false;
  await closeVoice();
  localStorage.removeItem(STORE);
  progress = null;
  await showIntro();
  return true;
}

async function reload() {
  try {
    const data = await call("GET", "/interview");
    $("log").replaceChildren();
    bubbles.clear();
    // 이미 마친 인터뷰를 다시 열면 대화는 보여주지 않는다
    if (!data.progress.finished || progress) for (const m of data.messages) bubble({ id: m.id, role: m.role, text: m.content });
    show("room");
    setProgress(data.progress);
    toBottom();
    return data.progress;
  } catch (error) {
    if (await lostInterview(error)) return null;
    showMessage("인터뷰를 불러오지 못했어요", "인터넷 연결을 확인하고 다시 시도해 주세요. 지금까지의 대화는 저장되어 있어요.", boot);
    return null;
  }
}

async function showIntro() {
  try {
    const info = await api("GET", "/links/" + token);
    if (info.closed) return showMessage("참여 기간이 끝났어요", "이 인터뷰는 더 이상 새 참가자를 받지 않아요. 궁금한 점은 안내한 담당자에게 물어봐 주세요.");
    $("topic").textContent = info.topic;
    $("minutes").textContent = `약 ${info.minutes}분 걸려요`;
    $("reward-note").hidden = !info.reward;
    $("reward-note").replaceChildren(el("strong", {}, "리워드"), info.reward);
    show("intro");
  } catch (error) {
    if (error.status === 404) showMessage("인터뷰 링크를 찾을 수 없어요", "주소가 잘리지 않았는지 확인해 주세요.");
    else showMessage("화면을 불러오지 못했어요", error.message, boot);
  }
}

$("start-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const problem = (message) => { $("start-error").textContent = message; $("start-error").hidden = !message; };
  if (!$("agree").checked) { problem("안내를 확인하고 동의에 체크해 주세요."); return $("agree").focus(); }
  problem("");
  $("start").disabled = true;
  try {
    const { key } = await api("POST", `/links/${token}/start`, { agree: true });
    mode = new FormData($("start-form")).get("mode");
    saved = { key, mode };
    remember();
    if (!(await reload())) return;
    if (mode === "voice") connectVoice(); else continueText();
  } catch (error) { problem(error.message); } finally { $("start").disabled = false; }
});

async function boot() {
  if (!/^[0-9a-f]{32}$/.test(token)) return showMessage("인터뷰 링크를 찾을 수 없어요", "주소가 잘리지 않았는지 확인해 주세요.");
  try { saved = JSON.parse(localStorage.getItem(STORE)); } catch { saved = null; }
  if (!saved?.key) return showIntro();
  mode = saved.mode === "voice" ? "voice" : "text";
  setVoiceState("off");
  const state = await reload();
  if (!state || state.paused || state.finished) return;
  input.value = sessionStorage.getItem(DRAFT) || "";
  grow();
  render();
  // 음성은 소리를 내려면 한 번 눌러야 해서 '음성으로 이어가기'를 기다린다
  if (mode === "text") continueText();
}
addEventListener("hashchange", () => location.reload());
boot();
