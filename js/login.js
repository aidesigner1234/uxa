import { api, nextPage } from "./common.js";

const form = document.getElementById("login");
const submit = form.querySelector("button[type=submit]");
const error = document.getElementById("form-error");
const { email, password } = form.elements;

document.getElementById("to-signup").href = "signup.html" + location.search;
if (new URLSearchParams(location.search).get("next") === "guide") {
  document.getElementById("lead").textContent = "로그인하면 작업하던 가이드로 돌아갑니다.";
}

function showError(message) {
  error.textContent = message;
  error.hidden = !message;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (submit.disabled) return;
  showError("");
  const missing = [email, password].find((input) => !input.value.trim());
  if (missing) {
    showError(missing === email ? "이메일을 입력해 주세요." : "비밀번호를 입력해 주세요.");
    return missing.focus();
  }
  submit.disabled = true;
  submit.textContent = "로그인하는 중…";
  try {
    await api("POST", "/login", { email: email.value, password: password.value });
    form.reset();
    location.replace(nextPage());
  } catch (e) {
    const wait = e.retryAfter;
    showError(wait ? `로그인 시도가 너무 많아요. ${wait >= 60 ? Math.ceil(wait / 60) + "분" : wait + "초"} 뒤에 다시 시도해 주세요.` : e.message);
    submit.disabled = false;
    submit.textContent = "로그인";
    if (e.code === "BAD_LOGIN") password.select();
  }
});
