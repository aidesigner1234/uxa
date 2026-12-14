// 여러 화면이 함께 쓰는 코드

// Worker(/api)를 부른다. 참가자 화면은 로그인 대신 key를 보낸다. 실패하면 code, status가 담긴 오류를 던지고, message는 화면에 그대로 보여줄 수 있다.
export async function api(method, path, body, { key, keepalive } = {}) {
  let response, data;
  try {
    response = await fetch("/api" + path, {
      method,
      headers: { ...(body && { "Content-Type": "application/json" }), ...(key && { Authorization: "Bearer " + key }) },
      keepalive,
      body: body && JSON.stringify(body),
    });
    data = await response.json();
  } catch {
    throw Object.assign(new Error("서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요."), { code: "NETWORK", status: 0 });
  }
  if (!response.ok) throw Object.assign(new Error(data.error.message), data.error, { status: response.status });
  return data;
}

// 로그인·가입 뒤에 돌아갈 곳. 주소창 값을 그대로 쓰지 않고 정해 둔 화면으로만 보낸다.
export function nextPage() {
  const query = new URLSearchParams(location.search);
  const next = query.get("next");
  const id = /^[0-9a-f-]{36}$/.test(query.get("id") || "") ? "?id=" + query.get("id") : "";
  if (next === "guide" || next === "moderator") return next + ".html" + id;
  return next === "session" && id ? "session.html" + id : "mypage.html";
}

// 확인 창. 확인을 누르면 true.
export function ask(message, okLabel) {
  const dialog = document.createElement("dialog");
  dialog.className = "ask";
  dialog.innerHTML = '<form method="dialog"><p></p><div class="ask-btns"><button value="">취소</button><button value="ok" class="ask-ok"></button></div></form>';
  dialog.querySelector("p").textContent = message;
  dialog.querySelector(".ask-ok").textContent = okLabel;
  document.body.append(dialog);
  dialog.showModal();
  return new Promise((resolve) => dialog.addEventListener("close", () => { dialog.remove(); resolve(dialog.returnValue === "ok"); }));
}

// 요소를 만든다. el("p", { className: "x" }, "글", 다른요소)
export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

export function download({ filename, markdown }) {
  const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown;charset=utf-8" }));
  el("a", { href: url, download: filename }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const inviteLink = (token) => location.origin + "/interview#" + token;
