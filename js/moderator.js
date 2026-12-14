// 저장한 가이드로 인터뷰 세션을 만든다.
import { api } from "./common.js";

const $ = (id) => document.getElementById(id);
function showError(message) {
  $("error").textContent = message;
  $("error").hidden = !message;
}
const report = (error) => { if (error.status === 401) location.replace("login.html?next=moderator"); else showError(error.message); };

$("form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const title = $("title").value.trim();
  if (!title) { showError("세션 이름을 적어 주세요."); return $("title").focus(); }
  showError("");
  $("create").disabled = true;
  try {
    const { session } = await api("POST", "/sessions", { guideId: $("guide").value, title, reward: $("reward").value });
    location.href = "session.html?id=" + session.id;
  } catch (error) { report(error); $("create").disabled = false; }
});

try {
  const { guides } = await api("GET", "/guides");
  $("guide").replaceChildren(...guides.map((g) => new Option(g.title, g.id)));
  $("form").hidden = !guides.length;
  $("no-guides").hidden = guides.length > 0;
} catch (error) { report(error); }
