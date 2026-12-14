import { api, ask, download, el } from "./common.js";

const $ = (id) => document.getElementById(id);
const toLogin = () => location.replace("login.html");

function showError(message) {
  $("error").textContent = message;
  $("error").hidden = !message;
}
function announce(message) {
  $("live").textContent = message;
  clearTimeout(announce.timer);
  announce.timer = setTimeout(() => ($("live").textContent = ""), 2400);
}
// 로그인이 풀렸으면 로그인 화면으로, 아니면 이유를 보여준다
function report(error) {
  if (error.status === 401) toLogin();
  else showError(error.message);
}

// ---- 탭 ----
const tabs = [$("tab-guides"), $("tab-sessions"), $("tab-debriefs")];
const hashOf = (tab) => "#" + tab.id.slice(4); // #guides, #sessions, #debriefs
function selectTab(tab) {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute("aria-selected", on);
    t.tabIndex = on ? 0 : -1;
    $(t.getAttribute("aria-controls")).hidden = !on;
  }
}
for (const tab of tabs) {
  tab.addEventListener("click", () => {
    selectTab(tab);
    history.replaceState(null, "", hashOf(tab));
  });
  tab.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const other = tabs.at((tabs.indexOf(tab) + (event.key === "ArrowRight" ? 1 : -1)) % tabs.length);
    other.focus();
    other.click();
  });
}

// ---- 내 인터뷰 가이드 ----
const dateFormat = new Intl.DateTimeFormat("ko-KR", { dateStyle: "long" });

function button(label, className, title, onClick) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "my-btn " + className;
  b.textContent = label;
  b.setAttribute("aria-label", `‘${title}’ ${label}`);
  b.addEventListener("click", onClick);
  return b;
}

function guideItem(guide) {
  const li = document.createElement("li");
  const info = document.createElement("div");
  info.className = "guide-info";
  const heading = document.createElement("h2");
  heading.textContent = guide.title;
  const details = document.createElement("dl");
  const rows = [["대상", guide.target], ["인터뷰 성격", guide.kind === "val" ? "검증형" : "탐색형"], ["저장한 날짜", dateFormat.format(guide.savedAt)]];
  for (const [name, value] of rows) {
    const row = document.createElement("div");
    row.append(Object.assign(document.createElement("dt"), { textContent: name }), Object.assign(document.createElement("dd"), { textContent: value }));
    details.append(row);
  }
  info.append(heading, details);

  const open = document.createElement("a");
  open.className = "my-btn open";
  open.href = "guide.html?id=" + guide.id;
  open.textContent = "열기";
  open.setAttribute("aria-label", `‘${guide.title}’ 열기`);
  const actions = document.createElement("div");
  actions.className = "guide-actions";
  actions.append(open, button("이름 바꾸기", "", guide.title, () => openRename(guide)), button("삭제", "danger", guide.title, () => removeGuide(guide)));
  li.append(info, actions);
  return li;
}

async function loadGuides() {
  const { guides } = await api("GET", "/guides");
  $("guides").replaceChildren(...guides.map(guideItem));
  $("no-guides").hidden = guides.length > 0;
}

async function removeGuide(guide) {
  if (!(await ask(`‘${guide.title}’ 가이드를 삭제할까요? 삭제하면 되돌릴 수 없어요.`, "삭제"))) return;
  showError("");
  try {
    await api("DELETE", "/guides/" + guide.id);
    await loadGuides();
    announce("가이드를 삭제했어요");
    tabs[0].focus();
  } catch (error) { report(error); }
}

let renaming = null;
function openRename(guide) {
  renaming = guide;
  $("rename-title").value = guide.title;
  $("rename-error").textContent = "";
  $("rename").showModal();
  $("rename-title").select();
}
$("rename-cancel").addEventListener("click", () => $("rename").close());
$("rename").querySelector("form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if ($("rename-ok").disabled) return;
  const title = $("rename-title").value.trim().replace(/\s+/g, " ");
  if (!title || [...title].length > 100) {
    $("rename-error").textContent = "제목을 1~100자로 입력해 주세요.";
    return;
  }
  $("rename-ok").disabled = true;
  try {
    await api("PATCH", "/guides/" + renaming.id, { title });
    await loadGuides();
    $("rename").close();
    announce("이름을 바꿨어요");
  } catch (error) {
    if (error.status === 401) return toLogin();
    $("rename-error").textContent = error.message;
  } finally { $("rename-ok").disabled = false; }
});

// ---- 내 인터뷰 세션, 내 디브리핑 ----
const details = (rows) => el("dl", {}, ...rows.map(([name, value]) => el("div", {}, el("dt", {}, name), el("dd", {}, value))));
function sessionItem(s) {
  const href = "session.html?id=" + s.id;
  return el("li", {},
    el("div", { className: "guide-info" },
      el("h2", {}, el("a", { href }, s.title)),
      details([
        ["세션", s.code + (s.closed ? " (링크 닫힘)" : "")],
        ["참가자", `${s.people}명`],
        ["진행 중", String(s.active)], ["완료", String(s.finished)], ["철회", String(s.withdrawn)],
        ["만든 날짜", dateFormat.format(s.createdAt)],
      ])),
    el("div", { className: "guide-actions" }, el("a", { className: "my-btn open", href, ariaLabel: `‘${s.title}’ 열기` }, "열기")));
}
async function loadSessions() {
  const { sessions } = await api("GET", "/sessions");
  $("sessions").replaceChildren(...sessions.map(sessionItem));
  $("no-sessions").hidden = sessions.length > 0;
  $("new-session").hidden = !sessions.length;
}
function debriefItem(d) {
  const href = `session.html?id=${d.id}#debrief`;
  const save = button("마크다운 내려받기", "", d.title, async () => {
    showError("");
    try { download(await api("GET", `/sessions/${d.id}/debrief/export`)); } catch (error) { report(error); }
  });
  return el("li", {},
    el("div", { className: "guide-info" },
      el("h2", {}, el("a", { href }, d.title)),
      details([["세션", d.code], ["확정한 날짜", dateFormat.format(d.finalizedAt)], ...(d.hasDraft ? [["고치는 중인 초안", "있음"]] : [])])),
    el("div", { className: "guide-actions" }, save, el("a", { className: "my-btn open", href, ariaLabel: `‘${d.title}’ 디브리핑 열기` }, "열기")));
}
async function loadDebriefs() {
  const { debriefs } = await api("GET", "/debriefs");
  $("debriefs").replaceChildren(...debriefs.map(debriefItem));
  $("no-debriefs").hidden = debriefs.length > 0;
}

$("logout").addEventListener("click", async () => {
  try {
    await api("POST", "/logout");
    sessionStorage.clear(); // 이 탭에 남은 작업 중 가이드도 지운다
    toLogin();
  } catch (error) { report(error); }
});

// ---- 시작 ----
selectTab(tabs.find((tab) => hashOf(tab) === location.hash) || tabs[0]);
try {
  const { user } = await api("GET", "/me");
  $("name").textContent = user.displayName;
  $("email").textContent = user.email;
  $("my").hidden = false;
  await Promise.all([loadGuides(), loadSessions(), loadDebriefs()]);
} catch (error) {
  $("my").hidden = error.status === 401;
  report(error);
}
