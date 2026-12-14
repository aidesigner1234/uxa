// 세션 상세 화면. #P01은 전사, #debrief는 디브리핑, 그 밖은 세션 정보를 보여준다.
import { api, ask, download, el, inviteLink } from "./common.js";
import { openDebrief, leaveDebrief } from "./debrief.js";

const $ = (id) => document.getElementById(id);
const id = new URLSearchParams(location.search).get("id") || "";
const base = "/sessions/" + id;
const dateTime = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
const clock = new Intl.DateTimeFormat("ko-KR", { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
let session = null;

function showError(message) {
  $("error").textContent = message;
  $("error").hidden = !message;
  if (message) $("error").scrollIntoView({ block: "nearest" });
}
function announce(message) {
  $("live").textContent = message;
  clearTimeout(announce.timer);
  announce.timer = setTimeout(() => ($("live").textContent = ""), 2400);
}
function show(name) {
  for (const part of ["overview", "transcript", "debrief", "denied"]) $(part).hidden = part !== name;
  $("crumb").hidden = name !== "overview";
  hideMore();
}
function report(error) {
  if (error.status === 401) return location.replace("login.html?next=session&id=" + encodeURIComponent(id));
  if (error.code === "NO_SESSION") { showError(""); return show("denied"); }
  showError(error.message);
}
// 버튼 하나의 일을 하는 동안 잠그고, 실패하면 이유를 보여준다
async function run(button, work) {
  button.disabled = true;
  showError("");
  try { await work(); } catch (error) { report(error); } finally { button.disabled = false; }
}
const save = (path) => async () => { download(await api("GET", path)); announce("내려받았어요"); };

// ---- 세션 정보와 참가자 ----
const STATUS = { active: "진행 중", finished: "완료", withdrawn: "철회" };
async function openOverview() {
  const data = await api("GET", base);
  session = data.session;
  document.title = `${session.title} — UXA`;
  $("code").textContent = session.code;
  $("title").textContent = session.title;
  const facts = [
    ["연구 주제", session.topic],
    ["사용한 가이드", session.guide ? el("a", { href: "guide.html?id=" + session.guide.id }, session.guide.title) : "원본 가이드가 삭제되었어요. 인터뷰는 세션을 만들 때의 내용으로 진행돼요."],
    ["세션 시간", session.minutes + "분"],
    ["리워드 안내", session.reward || "없음"],
  ];
  $("facts").replaceChildren(...facts.flatMap(([name, value]) => [el("dt", {}, name), el("dd", {}, value)]));
  renderLink();

  const { participants } = data;
  $("no-people").hidden = participants.length > 0;
  $("people-wrap").hidden = !participants.length;
  $("people").replaceChildren(...participants.map((p) => {
    const state = el("span", { className: "state " + p.status }, STATUS[p.status] + (p.stopped ? " (중간 종료)" : ""));
    if (p.status === "withdrawn") return el("tr", {}, el("td", {}, p.code), el("td", {}, state), el("td", { colSpan: 4, className: "gone" }, "기록을 지웠어요"));
    return el("tr", {},
      el("td", {}, el("a", { href: "#" + p.code, ariaLabel: p.code + " 전사 보기" }, p.code)), el("td", {}, state),
      el("td", {}, dateTime.format(p.startedAt)), el("td", {}, p.finishedAt ? dateTime.format(p.finishedAt) : "-"),
      el("td", {}, p.minutes ? p.minutes + "분" : "-"), el("td", {}, String(p.messages)));
  }));
  $("export-all").disabled = !participants.some((p) => p.status !== "withdrawn");

  const { hasDraft, finalizedAt } = session.debrief;
  const done = participants.filter((p) => p.status === "finished").length;
  $("debrief-note").textContent = done ? `완료된 참가자 ${done}명의 전사를 AI가 읽고 초안을 써요. 분석 제외 구간과 철회한 참가자의 기록은 읽지 않아요.` : "인터뷰를 마친 참가자가 생기면 만들 수 있어요.";
  $("make-debrief").disabled = !done;
  $("make-debrief").textContent = hasDraft || finalizedAt ? "디브리핑 초안 다시 만들기" : "디브리핑 초안 만들기";
  $("open-debrief").hidden = !hasDraft && !finalizedAt;
  $("open-debrief").href = "#debrief";
  $("open-debrief").textContent = hasDraft ? "초안 이어서 보기" : "확정한 디브리핑 보기";
  show("overview");
}

function renderLink() {
  $("link").value = inviteLink(session.token);
  $("toggle-link").textContent = session.closed ? "링크 다시 열기" : "링크 닫기";
  $("link-state").textContent = session.closed ? "닫힌 링크예요. 새 참가자는 들어올 수 없고, 진행 중인 참가자는 마칠 수 있어요." : "이 링크를 아는 사람은 누구나 인터뷰를 시작할 수 있어요.";
}
$("copy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("link").value); announce("링크를 복사했어요"); } catch {
    $("link").select();
    announce("링크를 골라 두었어요. Ctrl+C로 복사해 주세요");
  }
});
$("toggle-link").addEventListener("click", () => run($("toggle-link"), async () => {
  await api("PATCH", base, { closed: !session.closed });
  session.closed = !session.closed;
  renderLink();
  announce(session.closed ? "링크를 닫았어요" : "링크를 다시 열었어요");
}));
$("export-all").addEventListener("click", () => run($("export-all"), save(base + "/export")));

$("make-debrief").addEventListener("click", async () => {
  if (session.debrief.hasDraft && !(await ask("지금 초안을 새로 쓴 초안으로 바꿀까요? 고치던 내용은 사라져요.", "새로 만들기"))) return;
  await run($("make-debrief"), async () => {
    $("debrief-wait").hidden = false;
    try { await api("POST", base + "/debrief", {}); location.hash = "#debrief"; } finally { $("debrief-wait").hidden = true; }
  });
});

// ---- 전사 ----
let person = 0;
async function openTranscript(n) {
  person = n;
  $("lines").replaceChildren();
  $("transcript-title").textContent = "전사를 불러오고 있어요…";
  $("export-one").disabled = true;
  show("transcript");
  let data;
  try { data = await api("GET", `${base}/participants/${n}`); } catch (error) { $("transcript-title").textContent = "전사를 열지 못했어요"; throw error; }
  if (person !== n) return;
  $("transcript-title").textContent = data.name;
  $("export-one").disabled = false;
  const nodes = [];
  for (let i = 0; i < data.messages.length; i++) {
    if (!data.messages[i].excluded) { nodes.push(line(data.messages[i])); continue; }
    // 이어진 '분석 제외' 구간은 하나로 접어 둔다
    const group = [];
    while (data.messages[i]?.excluded) group.push(data.messages[i++]);
    i--;
    nodes.push(el("li", {}, el("details", { className: "excluded" }, el("summary", {}, `분석 제외 · 발화 ${group.length}개 (참가자 요청)`), el("ol", {}, ...group.map(line)))));
  }
  $("lines").replaceChildren(...(nodes.length ? nodes : [el("li", { className: "empty" }, "아직 나눈 대화가 없어요.")]));
}
$("export-one").addEventListener("click", () => run($("export-one"), save(`${base}/participants/${person}/export`)));

function line(m) {
  const said = el("p", { className: "said" });
  said.dataset.id = m.id;
  renderSaid(said, m.parts);
  const tags = [m.mode === "voice" && "음성", m.interrupted && "참가자가 끼어듦"].filter(Boolean).join(" · ");
  return el("li", { className: "line " + m.role },
    el("div", {}, el("p", { className: "who" }, el("b", {}, m.role === "moderator" ? "모더레이터" : "P" + String(person).padStart(2, "0")), ` ${clock.format(m.at)}${tags ? " · " + tags : ""}`), said),
    m.excluded ? null : memo(m));
}

function renderSaid(node, parts) {
  node.replaceChildren(...parts.map((p) => {
    if (p.mask === undefined) { const span = el("span", {}, p.text); span.dataset.at = p.at; return span; }
    const button = el("button", { type: "button", className: "mask" + (p.off ? " off" : p.auto ? " auto" : "") }, p.off ? p.text : "[REDACTED]");
    if (p.off) button.dataset.at = p.at;
    button.title = p.off ? "누르면 다시 가려요" : (p.auto ? "자동으로 가린 곳. " : "") + "누르면 원래 글을 보여줘요";
    button.addEventListener("click", () => { if (getSelection().isCollapsed) changeMask(node, { op: p.off ? "hide" : "show", i: p.mask }); });
    return button;
  }));
}
async function changeMask(node, change) {
  showError("");
  try {
    renderSaid(node, (await api("PUT", `/messages/${node.dataset.id}/masks`, change)).parts);
    announce({ show: "가린 곳을 풀었어요. 내보내기와 새 초안에도 그대로 나와요", hide: "다시 가렸어요", add: "가렸어요" }[change.op]);
  } catch (error) { report(error); }
}

// 글을 끌어서 고르면 '고른 글 가리기'가 나온다
const hideMore = () => { $("hide-more").hidden = true; };
function selection() {
  const s = getSelection();
  if (!s.rangeCount || s.isCollapsed) return null;
  const range = s.getRangeAt(0);
  const node = (range.startContainer.parentElement || range.startContainer).closest?.(".said");
  if (!node || !node.contains(range.endContainer)) return null;
  // 고른 조각마다 원문 위치를 구한다
  let from = Infinity, to = -1;
  for (const piece of node.querySelectorAll("[data-at]")) {
    const text = piece.firstChild;
    if (!text || !range.intersectsNode(text)) continue;
    const at = Number(piece.dataset.at);
    const a = at + (range.startContainer === text ? range.startOffset : 0);
    const b = at + (range.endContainer === text ? range.endOffset : text.length);
    if (b > a) { from = Math.min(from, a); to = Math.max(to, b); }
  }
  return to > from ? { node, s: from, e: to, box: range.getBoundingClientRect() } : null;
}
document.addEventListener("selectionchange", () => {
  const picked = $("transcript").hidden ? null : selection();
  if (!picked) return hideMore();
  const button = $("hide-more");
  button.hidden = false;
  button.style.left = Math.max(8, Math.min(innerWidth - button.offsetWidth - 8, picked.box.left)) + "px";
  button.style.top = Math.min(innerHeight - 56, picked.box.bottom + 8) + "px";
});
addEventListener("scroll", hideMore, { passive: true });
$("hide-more").addEventListener("pointerdown", (event) => event.preventDefault()); // 고른 글이 풀리지 않게
$("hide-more").addEventListener("click", () => {
  const picked = selection();
  getSelection().removeAllRanges();
  if (picked) changeMask(picked.node, { op: "add", s: picked.s, e: picked.e });
});

// 관찰과 해석. 쓰기를 멈추면 저장한다.
function memo(m) {
  const box = el("div", { className: "memo" });
  const state = el("p", { className: "memo-state", role: "status" });
  const fields = ["observation", "interpretation"].map((key, i) => {
    const input = el("textarea", { value: m[key], rows: 1, maxLength: 2000, placeholder: i ? "그것이 뜻하는 바" : "본 것, 들은 것 그대로" });
    return el("label", {}, i ? "해석" : "관찰", input);
  });
  let timer, saving = Promise.resolve();
  const store = () => {
    clearTimeout(timer);
    timer = null;
    const [observation, interpretation] = fields.map((f) => f.lastChild.value);
    saving = saving.then(async () => {
      try {
        await api("PUT", `/messages/${m.id}/note`, { observation, interpretation });
        Object.assign(m, { observation, interpretation });
        state.className = "memo-state";
        state.textContent = "저장했어요";
      } catch (error) {
        if (error.status === 401) return report(error);
        state.className = "memo-state bad";
        state.textContent = "저장하지 못했어요. " + error.message;
      }
    });
  };
  for (const f of fields) {
    f.lastChild.addEventListener("input", () => { state.textContent = ""; clearTimeout(timer); timer = setTimeout(store, 1000); });
    f.lastChild.addEventListener("blur", () => { if (timer) store(); });
  }
  const open = (focus) => { box.replaceChildren(...fields, state); if (focus) fields[0].lastChild.focus(); };
  if (m.observation || m.interpretation) open(false);
  else box.append(el("button", { type: "button", className: "text-btn", onclick: () => open(true) }, "+ 관찰·해석 적기"));
  return box;
}

// ---- 화면 전환 ----
async function route() {
  await leaveDebrief();
  showError("");
  const part = location.hash.match(/^#P(\d{2,4})$/);
  try {
    if (part) await openTranscript(Number(part[1]));
    else if (location.hash === "#debrief") { await openDebrief({ base, report, announce }); show("debrief"); }
    else await openOverview();
  } catch (error) { report(error); }
  scrollTo(0, 0);
}
for (const link of document.querySelectorAll(".to-overview")) {
  link.addEventListener("click", (event) => { event.preventDefault(); history.pushState(null, "", location.pathname + location.search); route(); });
}
addEventListener("hashchange", route);
addEventListener("popstate", () => { if (!location.hash) route(); });

if (/^[0-9a-f-]{36}$/.test(id)) route(); else show("denied");
