import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase, ref, onValue, set, remove, update } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyDz1v0Duzh7-T2MduYl3l1vNUUYrIqZOYg",
  authDomain: "my-website-db48e.firebaseapp.com",
  databaseURL: "https://my-website-db48e-default-rtdb.firebaseio.com",
  projectId: "my-website-db48e",
  storageBucket: "my-website-db48e.firebasestorage.app",
  messagingSenderId: "722356712806",
  appId: "1:722356712806:web:90353081a1a531be2404a7"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

const SERVICE_KEY = "d0b4b2eefefaa0f6f372d3b29ce5da6aa66e69ae711ce96c163f21aa23f0150d";
const SIDO_LIST = ["서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종", "경기", "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주"];
const CHOSUNG_LIST = ["전체", "ㄱ", "ㄴ", "ㄷ", "ㄹ", "ㅁ", "ㅂ", "ㅅ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
const CHOSUNG_MAP = ["ㄱ", "ㄱ", "ㄴ", "ㄷ", "ㄷ", "ㄹ", "ㅁ", "ㅂ", "ㅂ", "ㅅ", "ㅅ", "ㅇ", "ㅈ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];

const GRADE_INFO = {
  "1": { label: "좋음", emoji: "😊", color: "#10b981", bg: "#ecfdf5", tip: "산책·환기하기 아주 좋은 공기입니다." },
  "2": { label: "보통", emoji: "🙂", color: "#3b82f6", bg: "#eff6ff", tip: "일상적인 야외 활동에 무리가 없습니다." },
  "3": { label: "나쁨", emoji: "😷", color: "#f59e0b", bg: "#fffbeb", tip: "장시간 야외 활동 자제 및 마스크 권장." },
  "4": { label: "매우나쁨", emoji: "🚨", color: "#ef4444", bg: "#fef2f2", tip: "실내에 머물고 환기를 자제하세요." }
};

let currentUser = null;
let authMode = "login";
let selectedSido = "서울";
let defaultSido = "서울";
let activeTab = "live";
let selectedChosung = "전체";
let airList = [];
let favorites = {};
let compareList = [];
let modalStation = null;

const $ = (id) => document.getElementById(id);

function getInitialChosung(text) {
  if (!text) return "";
  const code = text.trim().charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return "";
  return CHOSUNG_MAP[Math.floor(code / 588)] || "";
}

function showToast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 2600);
}

// 다크모드 초기화 및 토글
if (localStorage.getItem("airguard_dark") === "true") {
  document.body.classList.add("dark-mode");
  $("theme-toggle-btn").textContent = "☀️ 라이트모드";
}

$("theme-toggle-btn").onclick = () => {
  const isDark = document.body.classList.toggle("dark-mode");
  localStorage.setItem("airguard_dark", isDark);
  $("theme-toggle-btn").textContent = isDark ? "☀️ 라이트모드" : "🌙 다크모드";
  showToast(isDark ? "다크모드가 적용되었습니다." : "라이트모드가 적용되었습니다.");
};

// 대기질 상태별 히어로 다이나믹 테마 전환
function applyDynamicHeroTheme(sido, avgPm10) {
  const hero = $("hero-section");
  const pill = $("dynamic-status-pill");
  hero.classList.remove("theme-good", "theme-normal", "theme-bad", "theme-very-bad");

  const val = Number(avgPm10);
  if (isNaN(val) || val <= 0) {
    hero.classList.add("theme-normal");
    pill.textContent = `🌤️ ${sido} 실시간 대기질 모니터링 중`; return; } if (val <= 30) { hero.classList.add("theme-good"); pill.textContent = `😊 ${sido} 평균 대기질 '좋음' (${val} ㎍/㎥) · 청정 테마`; } else if (val <= 80) { hero.classList.add("theme-normal"); pill.textContent = `🙂 ${sido} 평균 대기질 '보통' (${val} ㎍/㎥) · 쾌적 테마`; } else if (val <= 150) { hero.classList.add("theme-bad"); pill.textContent = `😷 ${sido} 평균 대기질 '나쁨' (${val} ㎍/㎥) · 주의 테마`; } else { hero.classList.add("theme-very-bad"); pill.textContent = `🚨 ${sido} 평균 대기질 '매우나쁨' (${val} ㎍/㎥) · 경고 테마`; } }  SIDO_LIST.forEach((sido) => { const opt = document.createElement("option"); opt.value = sido; opt.textContent = sido; $("sido-select").appendChild(opt); });  $("tab-login").onclick = () => { authMode = "login"; $("tab-login").classList.add("active"); $("tab-signup").classList.remove("active"); $("name-group").classList.add("hidden"); $("auth-error").classList.add("hidden"); $("auth-submit-btn").textContent = "로그인하고 대기질 확인하기"; };  $("tab-signup").onclick = () => { authMode = "signup"; $("tab-signup").classList.add("active"); $("tab-login").classList.remove("active"); $("name-group").classList.remove("hidden"); $("auth-error").classList.add("hidden"); $("auth-submit-btn").textContent = "회원가입 완료"; };  $("auth-form").onsubmit = async (e) => { e.preventDefault(); const email = $("email").value.trim(); const password = $("password").value; const name = $("display-name").value.trim(); const errBox = $("auth-error"); errBox.classList.add("hidden");  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { errBox.textContent = "올바른 이메일 형식(예: user@example.com)을 입력해주세요."; errBox.classList.remove("hidden"); return; } if (password.length < 6) { errBox.textContent = "비밀번호는 최소 6자리 이상 입력해주세요."; errBox.classList.remove("hidden"); return; } if (authMode === "signup" && !name) { errBox.textContent = "화면에 표시할 사용자 이름을 입력해주세요."; errBox.classList.remove("hidden"); return; }  try { if (authMode === "signup") { const cred = await createUserWithEmailAndPassword(auth, email, password); await updateProfile(cred.user, { displayName: name }); await set(ref(db, `air_users/${cred.user.uid}/profile`), { name, email, createdAt: new Date().toISOString() });
      $("user-display-name").textContent = name;
      $("user-avatar").textContent = name[0].toUpperCase();
      $("hero-title").textContent = `${name}님의 실시간 대기질 대시보드`; showToast(`환영합니다, ${name}님! 회원가입이 완료되었습니다.`);
    } else {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      showToast(`${cred.user.displayName \vert{}\vert{} "사용자"}님, 환영합니다!`); } $("auth-form").reset(); } catch (err) { errBox.textContent = err.code === "auth/email-already-in-use" ? "이미 등록된 이메일입니다. 로그인 탭을 이용해 주세요." : "이메일 또는 비밀번호를 다시 확인해주세요."; errBox.classList.remove("hidden"); } };  $("logout-btn").onclick = async () => { await signOut(auth); showToast("로그아웃 되었습니다."); };  onAuthStateChanged(auth, (user) => { currentUser = user; if (!user) { $("auth-view").classList.remove("hidden"); $("app-view").classList.add("hidden"); return; } $("auth-view").classList.add("hidden"); $("app-view").classList.remove("hidden");  const name = user.displayName \vert{}\vert{} user.email.split("@")[0]; $("user-display-name").textContent = name; $("user-avatar").textContent = name[0].toUpperCase(); $("hero-title").textContent = `${name}님의 실시간 대기질 대시보드`;

  onValue(ref(db, `air_users/${user.uid}/favorites`), (snap) => { favorites = snap.val() \vert{}\vert{} {}; $("fav-count").textContent = Object.keys(favorites).length; renderCards(); });  onValue(ref(db, `air_users/${user.uid}/preferences/defaultSido`), (snap) => {
    const saved = snap.val();
    if (saved) {
      defaultSido = saved;
      selectedSido = saved;
      $("sido-select").value = saved;
      $("default-sido-label").textContent = saved;
      updatePinButton();
    }
    fetchAirQuality(selectedSido);
  });
});

function updatePinButton() {
  const btn = $("pin-sido-btn");
  if (defaultSido === selectedSido) {
    btn.textContent = "📌 기본 동네";
    btn.classList.add("pinned");
  } else {
    btn.textContent = "📍 기본 동네 고정";
    btn.classList.remove("pinned");
  }
}

$("pin-sido-btn").onclick = async () => {
  if (!currentUser) return;
  await set(ref(db, `air_users/${currentUser.uid}/preferences/defaultSido`), selectedSido); defaultSido = selectedSido; $("default-sido-label").textContent = selectedSido; updatePinButton(); showToast(`'${selectedSido}' 지역이 내 기본 동네로 고정되었습니다!`);
};

$("sido-select").onchange = (e) => {
  selectedSido = e.target.value;
  selectedChosung = "전체";
  updatePinButton();
  fetchAirQuality(selectedSido);
};

$("grade-filter").onchange = renderCards;
$("search-input").oninput = renderCards;

$("nav-live").onclick = () => {
  activeTab = "live";
  selectedChosung = "전체";
  $("nav-live").classList.add("active");
  $("nav-saved").classList.remove("active");
  $("kpi-section").classList.remove("hidden");
  $("sido-control").classList.remove("hidden");
  renderCards();
};

$("nav-saved").onclick = () => {
  activeTab = "saved";
  selectedChosung = "전체";
  $("nav-saved").classList.add("active");
  $("nav-live").classList.remove("active");
  $("kpi-section").classList.add("hidden");
  $("sido-control").classList.add("hidden");
  renderCards();
};

function updateGradeDistribution(items) {
  const total = items.length || 1;
  let c1 = 0, c2 = 0, c3 = 0, c4 = 0;
  items.forEach((i) => {
    const g = String(i.pm10Grade || "2");
    if (g === "1") c1++;
    else if (g === "3") c3++;
    else if (g === "4") c4++;
    else c2++;
  });
  $("bar-good").style.width = `${(c1 / total) * 100}\%`; $("bar-normal").style.width = `${(c2 / total) * 100}%`;
  $("bar-bad").style.width = `${(c3 / total) * 100}\%`; $("bar-very-bad").style.width = `${(c4 / total) * 100}%`;
  $("dist-legend").innerHTML = `
    <span><i class="dot good"></i>좋음 ${c1}곳</span>
    <span><i class="dot normal"></i>보통 ${c2}곳</span>
    <span><i class="dot bad"></i>나쁨 ${c3}곳</span>
    <span><i class="dot very-bad"></i>매우나쁨 ${c4}곳</span>
