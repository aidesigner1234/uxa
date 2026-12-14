// 디브리핑 보기와 고치기. 초안은 고치면 저절로 저장되고, '확정'을 눌러야 내 디브리핑이 된다.
import { api, ask, download, el } from "./common.js";

const $ = (id) => document.getElementById(id);
const LEVELS = [["high", "높음"], ["medium", "보통"], ["low", "낮음"]];
const FIXES = [["probing", "놓친 프로빙"], ["unclear", "참가자가 이해하기 어려웠던 질문"], ["time", "시간이 모자란 블록"]];
let host = null;       // { base, report, announce }
let content = null;
let draft = true;
let timer = null;
let saving = Promise.resolve();

function state(message, bad) {
  $("save-state").textContent = message;
  $("save-state").className = "save-state" + (bad ? " bad" : "");
}

// ---- 저장 ----
function changed() {
  clearTimeout(timer);
  timer = setTimeout(store, 1200);
  state("저장하기 전이에요");
}
function store() {
  clearTimeout(timer);
  timer = null;
  const path = host.base + "/debrief";
  const body = { content };
  saving = saving.then(async () => {
    try { await api("PUT", path, body); state("초안을 저장했어요"); return true; } catch (error) {
      if (error.status === 401) host.report(error);
      state("저장하지 못했어요. " + error.message, true);
      return false;
    }
  });
  return saving;
}
export async function leaveDebrief() { if (timer) await store(); }
addEventListener("beforeunload", (event) => { if (timer) { store(); event.preventDefault(); } });

// ---- 그리기 ----
function editor(text, label, onInput, className = "") {
  if (!draft) return el("p", { className }, text);
  return el("textarea", { className: "edit " + className, value: text, rows: 2, maxLength: 1000, ariaLabel: label, oninput: (e) => { onInput(e.target.value); changed(); } });
}
const remover = (label, work) => draft && el("button", { type: "button", className: "remove", ariaLabel: label + " 빼기", onclick: () => { work(); changed(); render(); } }, "빼기");
// 초안의 인용은 전사로 이어 확인할 수 있게 한다
const quote = (e) => el("span", {}, el("a", { href: "#" + e.code, ariaLabel: e.code + " 전사 보기" }, e.code), " ", el("q", {}, e.text));
const without = (list, x) => list.splice(list.indexOf(x), 1);

function insight(x, i) {
  const low = x.confidence === "low";
  const level = LEVELS.find(([key]) => key === x.confidence)[1];
  return el("div", { className: "insight" }, el("div", { className: "row" },
    el("span", { className: "num" }, String(i + 1)),
    el("div", { className: "main" },
      editor(x.text, `인사이트 ${i + 1}`, (v) => { x.text = v; }, "text"),
      el("div", { className: "sure" },
        draft ? el("label", {}, "AI 확신도 ", el("select", { onchange: (e) => { x.confidence = e.target.value; changed(); render(); } }, ...LEVELS.map(([value, name]) => el("option", { value, selected: value === x.confidence }, name)))) : el("span", {}, "AI 확신도: " + level),
        low && el("span", { className: "check-me" }, "근거가 약해요. 리서처가 꼭 확인해 주세요")),
      el("ul", { className: "said-list" }, ...x.evidence.map((e) => el("li", {}, quote(e), x.evidence.length > 1 && remover("근거 발화", () => without(x.evidence, e)))))),
    content.insights.length > 1 && remover(`인사이트 ${i + 1}`, () => without(content.insights, x))));
}
function points(key, title, empty) {
  const list = content[key];
  return [
    title && el("h3", {}, title),
    list.length ? el("ul", { className: "points" }, ...list.map((p) => el("li", {}, editor(p.text, title || "포화 판단 힌트", (v) => { p.text = v; }), p.people.length > 0 && el("span", { className: "code" }, p.people.join(", ")), remover(title || "힌트", () => without(list, p))))) : el("p", { className: "empty" }, empty),
    draft && el("button", { type: "button", className: "text-btn", onclick: () => { list.push({ text: "", people: [] }); render(); } }, "+ 직접 추가"),
  ];
}
const part = (title, ...children) => el("section", { className: "part" }, el("h2", {}, title), ...children);

function render() {
  $("draft-mark").hidden = !draft;
  $("confirm-debrief").hidden = !draft;
  $("edit-debrief").hidden = draft;
  $("download-debrief").hidden = draft;
  $("debrief-people").textContent = `읽은 참가자: ${content.people.join(", ") || "없음"}` + (content.skipped.length ? `. 분량이 많아 ${content.skipped.join(", ")}는 읽지 못했어요.` : "");
  $("debrief-body").replaceChildren(
    part("톱 인사이트", ...content.insights.map(insight)),
    part("인상적인 인용구", content.quotes.length
      ? el("ul", { className: "said-list quotes" }, ...content.quotes.map((q) => el("li", {}, quote(q), remover("인용구", () => without(content.quotes, q)))))
      : el("p", { className: "empty" }, "옮길 만한 인용구가 없어요.")),
    part("다음 세션에서 고칠 점", ...FIXES.flatMap(([key, title]) => points(key, title, "찾은 것이 없어요.")).filter(Boolean)),
    part("포화 판단 힌트", ...points("saturation", "", content.people.length < 3 ? "참가자가 3명 이상이면 반복되는 주제를 알려드려요." : "아직 새 정보가 더 나오지 않는 주제는 없어요.").filter(Boolean)),
  );
}

export async function openDebrief(options) {
  host = options;
  const { session, debrief } = await api("GET", host.base + "/debrief");
  content = debrief.content;
  draft = debrief.status === "draft";
  $("debrief-code").textContent = session.code;
  $("debrief-name").textContent = `${session.title} 디브리핑`;
  state("");
  render();
}

// ---- 확정, 다시 고치기, 내려받기 ----
async function act(button, work) {
  button.disabled = true;
  try { await work(); } catch (error) { host.report(error); } finally { button.disabled = false; }
}
$("confirm-debrief").addEventListener("click", async () => {
  const low = content.insights.filter((x) => x.confidence === "low").length;
  if (low && !(await ask(`확신도가 ‘낮음’인 인사이트가 ${low}개 있어요. 근거를 확인하셨나요?`, "확인했고 확정"))) return;
  act($("confirm-debrief"), async () => {
    clearTimeout(timer);
    timer = null;
    await saving;
    const { debrief } = await api("POST", host.base + "/debrief/confirm", { content });
    content = debrief.content;
    draft = false;
    state("");
    render();
    host.announce("내 디브리핑으로 저장했어요");
  });
});
$("edit-debrief").addEventListener("click", () => act($("edit-debrief"), async () => {
  const { debrief } = await api("PUT", host.base + "/debrief", { content });
  content = debrief.content;
  draft = true;
  render();
  state("초안으로 열었어요. 다시 확정하기 전까지 확정본은 그대로 있어요");
}));
$("download-debrief").addEventListener("click", () => act($("download-debrief"), async () => download(await api("GET", host.base + "/debrief/export"))));
