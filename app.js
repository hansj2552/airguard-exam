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

// ③ 측정값 없음(NONE) 상태 분리
const GRADE_INFO = {
  "1": { label: "좋음", emoji: "😊", color: "#10b981", bg: "#ecfdf5", tip: "산책·환기하기 아주 좋은 공기입니다." },
  "2": { label: "보통", emoji: "🙂", color: "#3b82f6", bg: "#eff6ff", tip: "일상적인 야외 활동에 무리가 없습니다." },
  "3": { label: "나쁨", emoji: "😷", color: "#f59e0b", bg: "#fffbeb", tip: "장시간 야외 활동 자제 및 마스크 권장." },
  "4": { label: "매우나쁨", emoji: "🚨", color: "#ef4444", bg: "#fef2f2", tip: "실내에 머물고 환기를 자제하세요." },
  "NONE": { label: "측정 정보 없음", emoji: "⚪", color: "#64748b", bg: "#f1f5f9", tip: "현재 측정소 점검 또는 통신 지연으로 대기질을 판단할 수 없습니다." }
};

let currentUser = null;
let authMode = "login";
let selectedSido = "서울";
let defaultSido = "서울";
let activeTab = "live";
let selectedChosung = "전체";
let airList = [];
let latestAirMap = {}; // ④ 최신 실시간 수치 캐시 맵
let favorites = {};
let compareList = [];
let modalStation = null;
let unsubFavorites = null; // ⑤ Firebase 리스너 해제 함수
let unsubPrefs = null;

const $ = (id) => document.getElementById(id);

// ⑥ XSS 방지를 위한 HTML 이스케이프
function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ③ 측정값 유효성 검사 헬퍼
function isValidNumber(val) {
  if (val === null || val === undefined || val === "" || val === "-" || val === "통신장애") return false;
  return !isNaN(Number(val));
}

function resolveGrade(item) {
  const g = String(item.pm10Grade || "").trim();
  if (["1", "2", "3", "4"].includes(g)) return g;
  if (isValidNumber(item.pm10Value)) {
    const v = Number(item.pm10Value);
    if (v <= 30) return "1";
    if (v <= 80) return "2";
    if (v <= 150) return "3";
    return "4";
  }
  return "NONE";
}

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

function applyDynamicHeroTheme(sido, avgPm10) {
  const hero = $("hero-section");
  const pill = $("dynamic-status-pill");
  hero.classList.remove("theme-good", "theme-normal", "theme-bad", "theme-very-bad");

  const val = Number(avgPm10);
  if (isNaN(val) || val <= 0) {
    hero.classList.add("theme-normal");
    pill.textContent = `🌤️ ${sido} 실시간 대기질 모니터링 중`;
    return;
  }
  if (val <= 30) {
    hero.classList.add("theme-good");
    pill.textContent = `😊 ${sido} 평균 대기질 '좋음' (${val} ㎍/㎥) · 청정 테마`;
  } else if (val <= 80) {
    hero.classList.add("theme-normal");
    pill.textContent = `🙂 ${sido} 평균 대기질 '보통' (${val} ㎍/㎥) · 쾌적 테마`;
  } else if (val <= 150) {
    hero.classList.add("theme-bad");
    pill.textContent = `😷 ${sido} 평균 대기질 '나쁨' (${val} ㎍/㎥) · 주의 테마`;
  } else {
    hero.classList.add("theme-very-bad");
    pill.textContent = `🚨 ${sido} 평균 대기질 '매우나쁨' (${val} ㎍/㎥) · 경고 테마`;
  }
}

SIDO_LIST.forEach((sido) => {
  const opt = document.createElement("option");
  opt.value = sido;
  opt.textContent = sido;
  $("sido-select").appendChild(opt);
});

$("tab-login").onclick = () => {
  authMode = "login";
  $("tab-login").classList.add("active");
  $("tab-signup").classList.remove("active");
  $("name-group").classList.add("hidden");
  $("auth-error").classList.add("hidden");
  $("auth-submit-btn").textContent = "로그인하고 대기질 확인하기";
};

$("tab-signup").onclick = () => {
  authMode = "signup";
  $("tab-signup").classList.add("active");
  $("tab-login").classList.remove("active");
  $("name-group").classList.remove("hidden");
  $("auth-error").classList.add("hidden");
  $("auth-submit-btn").textContent = "회원가입 완료";
};

$("auth-form").onsubmit = async (e) => {
  e.preventDefault();
  const email = $("email").value.trim();
  const password = $("password").value;
  const name = $("display-name").value.trim();
  const errBox = $("auth-error");
  errBox.classList.add("hidden");

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errBox.textContent = "올바른 이메일 형식(예: user@example.com)을 입력해주세요.";
    errBox.classList.remove("hidden");
    return;
  }
  if (password.length < 6) {
    errBox.textContent = "비밀번호는 최소 6자리 이상 입력해주세요.";
    errBox.classList.remove("hidden");
    return;
  }
  if (authMode === "signup" && !name) {
    errBox.textContent = "화면에 표시할 사용자 이름을 입력해주세요.";
    errBox.classList.remove("hidden");
    return;
  }

  try {
    if (authMode === "signup") {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: name });
      await set(ref(db, `air_users/${cred.user.uid}/profile`), { name, email, createdAt: new Date().toISOString() });
      $("user-display-name").textContent = name;
      $("user-avatar").textContent = name[0].toUpperCase();
      $("hero-title").textContent = `${name}님의 실시간 대기질 대시보드`;
      showToast(`환영합니다, ${name}님! 회원가입이 완료되었습니다.`);
    } else {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      showToast(`${cred.user.displayName || "사용자"}님, 환영합니다!`);
    }
    $("auth-form").reset();
  } catch (err) {
    errBox.textContent = err.code === "auth/email-already-in-use"
      ? "이미 등록된 이메일입니다. 로그인 탭을 이용해 주세요."
      : "이메일 또는 비밀번호를 다시 확인해주세요.";
    errBox.classList.remove("hidden");
  }
};

// ⑤ 로그아웃 시 이전 사용자 상태 및 Firebase 리스너 완전 초기화
function resetUserSessionState() {
  if (unsubFavorites) { unsubFavorites(); unsubFavorites = null; }
  if (unsubPrefs) { unsubPrefs(); unsubPrefs = null; }
  favorites = {};
  compareList = [];
  selectedSido = "서울";
  defaultSido = "서울";
  activeTab = "live";
  selectedChosung = "전체";
  $("sido-select").value = "서울";
  $("default-sido-label").textContent = "서울";
  $("grade-filter").value = "ALL";
  $("search-input").value = "";
  $("fav-count").textContent = "0";
  $("nav-live").classList.add("active");
  $("nav-saved").classList.remove("active");
  $("kpi-section").classList.remove("hidden");
  $("sido-control").classList.remove("hidden");
  updatePinButton();
  updateCompareTray();
}

$("logout-btn").onclick = async () => {
  resetUserSessionState();
  await signOut(auth);
  showToast("로그아웃 되었습니다.");
};

onAuthStateChanged(auth, (user) => {
  currentUser = user;
  if (!user) {
    resetUserSessionState();
    $("auth-view").classList.remove("hidden");
    $("app-view").classList.add("hidden");
    return;
  }
  $("auth-view").classList.add("hidden");
  $("app-view").classList.remove("hidden");

  const name = user.displayName || user.email.split("@")[0];
  $("user-display-name").textContent = name;
  $("user-avatar").textContent = name[0].toUpperCase();
  $("hero-title").textContent = `${name}님의 실시간 대기질 대시보드`;

  if (unsubFavorites) unsubFavorites();
  unsubFavorites = onValue(ref(db, `air_users/${user.uid}/favorites`), (snap) => {
    favorites = snap.val() || {};
    $("fav-count").textContent = Object.keys(favorites).length;
    refreshSavedStationsLiveData();
    renderCards();
  });

  if (unsubPrefs) unsubPrefs();
  unsubPrefs = onValue(ref(db, `air_users/${user.uid}/preferences/defaultSido`), (snap) => {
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
  await set(ref(db, `air_users/${currentUser.uid}/preferences/defaultSido`), selectedSido);
  defaultSido = selectedSido;
  $("default-sido-label").textContent = selectedSido;
  updatePinButton();
  showToast(`'${selectedSido}' 지역이 내 기본 동네로 고정되었습니다!`);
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
  refreshSavedStationsLiveData();
  renderCards();
};

function updateGradeDistribution(items) {
  const total = items.length || 1;
  let c1 = 0, c2 = 0, c3 = 0, c4 = 0, cNone = 0;
  items.forEach((i) => {
    const g = resolveGrade(i);
    if (g === "1") c1++;
    else if (g === "2") c2++;
    else if (g === "3") c3++;
    else if (g === "4") c4++;
    else cNone++;
  });
  $("bar-good").style.width = `${(c1 / total) * 100}%`;
  $("bar-normal").style.width = `${(c2 / total) * 100}%`;
  $("bar-bad").style.width = `${(c3 / total) * 100}%`;
  $("bar-very-bad").style.width = `${(c4 / total) * 100}%`;
  $("dist-legend").innerHTML = `
    <span><i class="dot good"></i>좋음 ${c1}곳</span>
    <span><i class="dot normal"></i>보통 ${c2}곳</span>
    <span><i class="dot bad"></i>나쁨 ${c3}곳</span>
    <span><i class="dot very-bad"></i>매우나쁨 ${c4}곳</span>
    ${cNone > 0 ? `<span>⚪ 미측정 ${cNone}곳</span>` : ""}
  `;
}

function renderChosungButtons(sourceList) {
  const existingSet = new Set(sourceList.map((i) => getInitialChosung(i.stationName)));
  const container = $("chosung-buttons");
  container.innerHTML = "";

  CHOSUNG_LIST.forEach((ch) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `chosung-btn ${selectedChosung === ch ? "active" : ""}`;
    btn.textContent = ch;
    if (ch !== "전체" && !existingSet.has(ch)) {
      btn.disabled = true;
    }
    btn.onclick = () => {
      selectedChosung = ch;
      renderCards();
    };
    container.appendChild(btn);
  });
}

// ① & ② 페이지네이션으로 전체 측정소 조회 + resultCode 검증 + 오류 세분화
async function requestSidoPage(sido, pageNo, numOfRows = 100) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const url = `https://apis.data.go.kr/B552584/ArpltnInforInqireSvc/getCtprvnRltmMesureDnsty?serviceKey=${SERVICE_KEY}&returnType=json&numOfRows=${numOfRows}&pageNo=${pageNo}&sidoName=${encodeURIComponent(sido)}&ver=1.0`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(res.status === 504 ? "공공데이터포털 게이트웨이 시간 초과 (HTTP 504)" : `HTTP 통신 오류 (${res.status})`);
    }
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error("API 응답 형식이 올바르지 않습니다 (인증키 또는 XML 오류 응답 확인 필요).");
    }

    const header = json?.response?.header;
    if (header && header.resultCode !== "00") {
      throw new Error(`에어코리아 API 오류 [${header.resultCode}]: ${header.resultMsg || "인증키 또는 호출 한도 오류"}`);
    }
    return json?.response?.body || {};
  } catch (err) {
    clearTimeout(timer);
    if (err.name === "AbortError") {
      throw new Error("에어코리아 서버 응답 시간이 초과되었습니다 (Timeout).");
    }
    throw err;
  }
}

async function fetchAirQuality(sido, retryCount = 0) {
  // ① 조회 시작 시 이전 지역 데이터 즉시 초기화
  airList = [];
  $("kpi-sido").textContent = sido;
  $("kpi-total-stations").textContent = "측정소 조회 중...";
  $("kpi-avg-pm10").textContent = "- ㎍/㎥";
  $("kpi-time").textContent = "-";
  $("card-grid").innerHTML = `<div class="empty-state"><h3>📡 ${escapeHtml(sido)} 실시간 측정 데이터를 불러오는 중...</h3><p>${retryCount > 0 ? "서버 응답 지연으로 자동 재시도 중입니다..." : "잠시만 기다려 주세요."}</p></div>`;

  try {
    const firstBody = await requestSidoPage(sido, 1, 100);
    const totalCount = Number(firstBody.totalCount) || 0;
    let rawItems = firstBody.items ? (Array.isArray(firstBody.items) ? firstBody.items : [firstBody.items]) : [];

    // ② totalCount가 100 초과 시 나머지 페이지 추가 조회
    if (totalCount > rawItems.length) {
      const totalPages = Math.ceil(totalCount / 100);
      const pagePromises = [];
      for (let p = 2; p <= totalPages; p++) {
        pagePromises.push(requestSidoPage(sido, p, 100));
      }
      const restBodies = await Promise.all(pagePromises);
      restBodies.forEach((b) => {
        if (b.items) {
          const arr = Array.isArray(b.items) ? b.items : [b.items];
          rawItems = rawItems.concat(arr);
        }
      });
    }

    airList = rawItems.sort((a, b) => (a.stationName || "").localeCompare(b.stationName || "", "ko"));
    airList.forEach((item) => {
      latestAirMap[getStationKey(item)] = item;
    });

    $("kpi-sido").textContent = sido;
    $("kpi-total-stations").textContent = `총 ${airList.length}개 측정소 가동 중`;
    const valid = airList.map((i) => i.pm10Value).filter(isValidNumber).map(Number);
    const avg = valid.length ? Math.round(valid.reduce((a, b) => a + b, 0) / valid.length) : "-";
    $("kpi-avg-pm10").textContent = `${avg} ㎍/㎥`;
    $("kpi-time").textContent = airList[0]?.dataTime || "실시간";

    applyDynamicHeroTheme(sido, avg);
    updateGradeDistribution(airList);
    renderCards();
  } catch (err) {
    if (retryCount < 1) {
      return fetchAirQuality(sido, retryCount + 1);
    }
    $("kpi-total-stations").textContent = "데이터 조회 실패";
    $("card-grid").innerHTML = `
      <div class="empty-state">
        <h3>⚠️ 실시간 데이터를 불러오지 못했습니다</h3>
        <p style="margin: 8px 0 16px; color:#dc2626; font-weight:600;">원인: ${escapeHtml(err.message)}</p>
        <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
          <button type="button" id="retry-api-btn" class="primary-btn small-btn">🔄 실시간 다시 불러오기</button>
          <button type="button" id="load-fallback-btn" class="secondary-btn small-btn">📋 [오프라인 예비 샘플] 데이터로 보기</button>
        </div>
      </div>`;
    $("retry-api-btn").onclick = () => fetchAirQuality(sido, 0);
    $("load-fallback-btn").onclick = () => loadFallbackData(sido);
  }
}

function loadFallbackData(sido) {
  const sample = [
    { sidoName: sido, stationName: "강남구", pm10Value: "28", pm25Value: "14", pm10Grade: "1", o3Value: "0.032", khaiValue: "52", dataTime: "[예비 샘플] 오프라인 데이터" },
    { sidoName: sido, stationName: "마포구", pm10Value: "45", pm25Value: "22", pm10Grade: "2", o3Value: "0.041", khaiValue: "68", dataTime: "[예비 샘플] 오프라인 데이터" },
    { sidoName: sido, stationName: "성동구", pm10Value: "24", pm25Value: "11", pm10Grade: "1", o3Value: "0.029", khaiValue: "48", dataTime: "[예비 샘플] 오프라인 데이터" },
    { sidoName: sido, stationName: "종로구", pm10Value: "88", pm25Value: "41", pm10Grade: "3", o3Value: "0.055", khaiValue: "112", dataTime: "[예비 샘플] 오프라인 데이터" }
  ];
  airList = sample.sort((a, b) => a.stationName.localeCompare(b.stationName, "ko"));
  $("kpi-sido").textContent = `${sido} [예비 샘플]`;
  $("kpi-total-stations").textContent = `샘플 ${airList.length}개 표시 (실시간 아님)`;
  $("kpi-avg-pm10").textContent = "46 ㎍/㎥";
  $("kpi-time").textContent = "[예비 샘플 데이터]";
  applyDynamicHeroTheme(sido, 46);
  updateGradeDistribution(airList);
  renderCards();
}

// ④ 관심 측정소 탭 진입 시 다른 시·도의 저장된 측정소도 최신 API 수치로 자동 갱신
async function refreshSavedStationsLiveData() {
  const favItems = Object.values(favorites);
  if (favItems.length === 0) return;
  const sidosToFetch = [...new Set(favItems.map((f) => f.sidoName).filter(Boolean))];
  for (const s of sidosToFetch) {
    try {
      const body = await requestSidoPage(s, 1, 100);
      const arr = body.items ? (Array.isArray(body.items) ? body.items : [body.items]) : [];
      arr.forEach((item) => {
        latestAirMap[getStationKey(item)] = item;
      });
    } catch {
      // 개별 시·도 조회 실패 시 기존 캐시 또는 저장값 폴백 유지
    }
  }
  if (activeTab === "saved") renderCards();
}

function getStationKey(item) {
  return `${item.sidoName || selectedSido}_${item.stationName}`.replace(/[.#$/[\]]/g, "_");
}

function toggleCompare(item) {
  const key = getStationKey(item);
  const idx = compareList.findIndex((c) => c.key === key);
  if (idx >= 0) {
    compareList.splice(idx, 1);
    showToast(`'${item.stationName}' 비교함에서 제외했습니다.`);
  } else {
    if (compareList.length >= 3) {
      showToast("최대 3개 측정소까지만 나란히 비교할 수 있습니다.");
      return;
    }
    compareList.push({
      key,
      sidoName: item.sidoName || selectedSido,
      stationName: item.stationName,
      pm10Value: item.pm10Value || "-",
      pm25Value: item.pm25Value || "-",
      pm10Grade: resolveGrade(item),
      o3Value: item.o3Value || "-",
      khaiValue: item.khaiValue || "-",
      dataTime: item.dataTime || "-"
    });
    showToast(`'${item.stationName}' 비교함에 추가되었습니다.`);
  }
  updateCompareTray();
  renderCards();
}

function updateCompareTray() {
  const tray = $("compare-tray");
  $("compare-count").textContent = compareList.length;
  if (compareList.length === 0) {
    tray.classList.add("hidden");
    return;
  }
  tray.classList.remove("hidden");
  const chips = $("compare-chips");
  chips.innerHTML = "";
  compareList.forEach((c) => {
    const chip = document.createElement("span");
    chip.className = "compare-chip";
    chip.innerHTML = `${escapeHtml(c.sidoName)} ${escapeHtml(c.stationName)} <button type="button" title="제거">✕</button>`;
    chip.querySelector("button").onclick = () => {
      compareList = compareList.filter((x) => x.key !== c.key);
      updateCompareTray();
      renderCards();
    };
    chips.appendChild(chip);
  });
}

$("clear-compare-btn").onclick = () => {
  compareList = [];
  updateCompareTray();
  renderCards();
};

$("open-compare-modal-btn").onclick = () => {
  if (compareList.length < 2) {
    showToast("비교할 측정소를 2곳 이상 선택해 주세요.");
    return;
  }
  const maxPm10 = Math.max(...compareList.map((c) => Number(c.pm10Value) || 0), 100);
  const maxPm25 = Math.max(...compareList.map((c) => Number(c.pm25Value) || 0), 50);

  const headers = compareList.map((c) => `<th>${escapeHtml(c.sidoName)}<br/>${escapeHtml(c.stationName)}</th>`).join("");
  const gradeRow = compareList.map((c) => {
    const m = GRADE_INFO[resolveGrade(c)] || GRADE_INFO["NONE"];
    return `<td><span style="color:${m.color}; font-weight:800;">${m.emoji} ${m.label}</span></td>`;
  }).join("");

  const pm10Row = compareList.map((c) => {
    const v = Number(c.pm10Value) || 0;
    const pct = isValidNumber(c.pm10Value) ? Math.min(100, Math.round((v / maxPm10) * 100)) : 0;
    return `<td><strong>${escapeHtml(c.pm10Value)} ㎍/㎥</strong><div class="mini-bar-bg"><div class="mini-bar-fill" style="width:${pct}%"></div></div></td>`;
  }).join("");

  const pm25Row = compareList.map((c) => {
    const v = Number(c.pm25Value) || 0;
    const pct = isValidNumber(c.pm25Value) ? Math.min(100, Math.round((v / maxPm25) * 100)) : 0;
    return `<td><strong>${escapeHtml(c.pm25Value)} ㎍/㎥</strong><div class="mini-bar-bg"><div class="mini-bar-fill" style="width:${pct}%; background:#10b981;"></div></div></td>`;
  }).join("");

  const o3Row = compareList.map((c) => `<td>${escapeHtml(c.o3Value)} ppm</td>`).join("");
  const khaiRow = compareList.map((c) => `<td>${escapeHtml(c.khaiValue)}</td>`).join("");

  $("compare-table-wrap").innerHTML = `
    <table class="compare-table">
      <thead><tr><th>비교 항목</th>${headers}</tr></thead>
      <tbody>
        <tr><td>대기질 등급</td>${gradeRow}</tr>
        <tr><td>미세먼지 (PM10)</td>${pm10Row}</tr>
        <tr><td>초미세먼지 (PM2.5)</td>${pm25Row}</tr>
        <tr><td>오존 (O₃)</td>${o3Row}</tr>
        <tr><td>통합대기지수</td>${khaiRow}</tr>
      </tbody>
    </table>
  `;
  $("compare-modal").classList.remove("hidden");
};

$("compare-modal-close-btn").onclick = () => $("compare-modal").classList.add("hidden");
$("compare-modal").onclick = (e) => { if (e.target === $("compare-modal")) $("compare-modal").classList.add("hidden"); };

// ④ Firebase에는 식별자·메모·등록시각만 저장 (수치는 실시간 API 연동)
async function toggleFavorite(item) {
  if (!currentUser) return;
  const key = getStationKey(item);
  const targetRef = ref(db, `air_users/${currentUser.uid}/favorites/${key}`);
  if (favorites[key]) {
    await remove(targetRef);
    showToast(`'${item.stationName}' 관심 목록에서 삭제되었습니다.`);
  } else {
    await set(targetRef, {
      key,
      sidoName: item.sidoName || selectedSido,
      stationName: item.stationName,
      memo: "",
      savedAt: new Date().toISOString()
    });
    showToast(`'${item.stationName}' 관심 측정소에 저장되었습니다!`);
  }
}

function renderCards() {
  let rawSource = [];
  if (activeTab === "live") {
    rawSource = airList;
  } else {
    // ④ 저장된 식별 정보에 최신 실시간 수치를 결합
    rawSource = Object.values(favorites).map((fav) => {
      const live = latestAirMap[fav.key];
      return live
        ? { ...live, memo: fav.memo, isLiveSynced: true }
        : { ...fav, pm10Value: "-", pm25Value: "-", o3Value: "-", khaiValue: "-", dataTime: "실시간 수치 동기화 대기중", isLiveSynced: false };
    });
  }

  const source = [...rawSource].sort((a, b) => (a.stationName || "").localeCompare(b.stationName || "", "ko"));
  renderChosungButtons(source);

  const kw = $("search-input").value.trim().toLowerCase();
  const gradeVal = $("grade-filter").value;

  const filtered = source.filter((item) => {
    const key = getStationKey(item);
    // ⑥ 실시간 탭에서도 Firebase에 저장된 사용자 메모(favorites[key]?.memo)를 함께 검색
    const userMemo = (favorites[key]?.memo || item.memo || "").toLowerCase();
    const matchChosung = selectedChosung === "전체" || getInitialChosung(item.stationName) === selectedChosung;
    const matchKw = !kw ||
      (item.stationName && item.stationName.toLowerCase().includes(kw)) ||
      userMemo.includes(kw);
    const g = resolveGrade(item);
    const matchGrade = gradeVal === "ALL" || (gradeVal === "GOOD" && g === "1") || (gradeVal === "BAD" && (g === "3" || g === "4"));
    return matchChosung && matchKw && matchGrade;
  });

  $("visible-count").textContent = filtered.length;
  const grid = $("card-grid");
  grid.innerHTML = "";

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="empty-state"><h3>표시할 측정소가 없습니다.</h3><p>초성 필터나 검색 조건을 변경해 보세요.</p></div>`;
    return;
  }

  filtered.forEach((item) => {
    const key = getStationKey(item);
    const saved = favorites[key];
    const inCompare = compareList.some((c) => c.key === key);
    const gradeCode = resolveGrade(item);
    const meta = GRADE_INFO[gradeCode] || GRADE_INFO["NONE"];

    const card = document.createElement("article");
    card.className = "air-card";
    card.style.borderTop = `4px solid ${meta.color}`;
    card.innerHTML = `
      <div class="air-card-top">
        <div>
          <span class="sido-chip">${escapeHtml(item.sidoName || selectedSido)}</span>
          <h3 class="station-name">${escapeHtml(item.stationName)}</h3>
        </div>
        <div class="card-action-btns">
          <button type="button" class="fav-star-btn ${saved ? "active" : ""}">${saved ? "⭐ 저장됨" : "☆ 관심등록"}</button>
          <button type="button" class="compare-toggle-btn ${inCompare ? "active" : ""}">${inCompare ? "✓ 비교중" : "⚖️ 비교담기"}</button>
        </div>
      </div>
      <div class="grade-banner" style="background:${meta.bg}; color:${meta.color}">
        <span class="grade-emoji">${meta.emoji}</span>
        <div><strong>미세먼지 ${meta.label}</strong><small>${meta.tip}</small></div>
      </div>
      <div class="metrics-grid">
        <div class="metric-box"><span>미세먼지(PM10)</span><strong>${escapeHtml(item.pm10Value || "-")} ㎍/㎥</strong></div>
        <div class="metric-box"><span>초미세(PM2.5)</span><strong>${escapeHtml(item.pm25Value || "-")} ㎍/㎥</strong></div>
        <div class="metric-box"><span>오존(O₃)</span><strong>${escapeHtml(item.o3Value || "-")} ppm</strong></div>
        <div class="metric-box"><span>통합대기지수</span><strong>${escapeHtml(item.khaiValue || "-")}</strong></div>
      </div>
      ${saved?.memo ? `<div class="saved-memo-preview"><p>📝 "${escapeHtml(saved.memo)}"</p></div>` : `<div class="card-footer-hint">측정 시각: ${escapeHtml(item.dataTime || "-")} · 클릭하여 가이드 및 메모</div>`}
    `;
    card.querySelector(".fav-star-btn").onclick = (e) => {
      e.stopPropagation();
      toggleFavorite(item);
    };
    card.querySelector(".compare-toggle-btn").onclick = (e) => {
      e.stopPropagation();
      toggleCompare(item);
    };
    card.onclick = () => openModal(item);
    grid.appendChild(card);
  });
}

// ③ 측정값 없음(미측정)일 때 행동 가이드도 별도 안내
function buildActionGuide(item) {
  const hasPm10 = isValidNumber(item.pm10Value);
  const hasPm25 = isValidNumber(item.pm25Value);
  if (!hasPm10 && !hasPm25) {
    return `
      <h4>🧭 실시간 수치 기반 맞춤 행동 가이드</h4>
      <div class="guide-badges">
        <div class="guide-pill"><span>실내 환기</span><strong>⚪ 판단 보류</strong></div>
        <div class="guide-pill"><span>마스크 추천</span><strong>⚪ 판단 보류</strong></div>
        <div class="guide-pill"><span>야외 활동</span><strong>⚪ 인근 확인</strong></div>
      </div>
      <p class="guide-summary">해당 측정소의 미세먼지 수치가 현재 미측정 상태입니다. 인접 측정소의 대기질 등급을 참고해 주세요.</p>
    `;
  }

  const pm10 = hasPm10 ? Number(item.pm10Value) : 0;
  const pm25 = hasPm25 ? Number(item.pm25Value) : 0;
  const o3 = isValidNumber(item.o3Value) ? Number(item.o3Value) : 0;
  const isBad = pm10 > 80 || pm25 > 35;
  const isVeryBad = pm10 > 150 || pm25 > 75;

  const vent = isVeryBad ? "🚫 환기 자제" : isBad ? "⚠️ 10분 이내 환기" : "✅ 자연 환기 권장";
  const mask = isVeryBad ? "😷 KF94 필수" : isBad ? "😷 KF80/94 권장" : "😊 착용 불필요";
  const outdoor = o3 >= 0.09 ? "☀️ 오후 야외 주의" : isBad ? "🏃 격렬한 운동 자제" : "🌳 야외 활동 적합";
  const summary = isVeryBad
    ? "미세먼지·초미세먼지 농도가 매우 높습니다. 창문을 닫고 공기청정기를 가동하세요."
    : isBad
    ? "대기질이 나쁨 수준입니다. 외출 시 보건용 마스크를 착용하고 귀가 후 손을 씻으세요."
    : "전반적으로 쾌적한 대기 상태입니다. 실내 환기와 가벼운 야외 산책을 추천합니다.";

  return `
    <h4>🧭 실시간 수치 기반 맞춤 행동 가이드</h4>
    <div class="guide-badges">
      <div class="guide-pill"><span>실내 환기</span><strong>${vent}</strong></div>
      <div class="guide-pill"><span>마스크 추천</span><strong>${mask}</strong></div>
      <div class="guide-pill"><span>야외 활동</span><strong>${outdoor}</strong></div>
    </div>
    <p class="guide-summary">${summary}</p>
  `;
}

function openModal(item) {
  modalStation = item;
  const key = getStationKey(item);
  const saved = favorites[key];
  $("modal-sido-tag").textContent = `${item.sidoName || selectedSido} 측정소`;
  $("modal-station-title").textContent = `${item.stationName} 실시간 대기 상세`;
  $("modal-data-time").textContent = `관측 시각: ${item.dataTime || "정보 없음"}`;
  $("modal-metrics").innerHTML = `
    <div class="metric-box"><span>미세먼지 (PM10)</span><strong>${escapeHtml(item.pm10Value || "-")} ㎍/㎥</strong></div>
    <div class="metric-box"><span>초미세먼지 (PM2.5)</span><strong>${escapeHtml(item.pm25Value || "-")} ㎍/㎥</strong></div>
    <div class="metric-box"><span>오존 (O₃)</span><strong>${escapeHtml(item.o3Value || "-")} ppm</strong></div>
    <div class="metric-box"><span>통합대기환경수치</span><strong>${escapeHtml(item.khaiValue || "-")}</strong></div>
  `;
  $("modal-action-guide").innerHTML = buildActionGuide(item);
  $("memo-textarea").value = saved?.memo || "";
  $("modal-fav-btn").textContent = saved ? "🗑️ 관심 목록에서 삭제" : "⭐ 관심 측정소 등록";
  $("detail-modal").classList.remove("hidden");
}

$("modal-close-btn").onclick = () => $("detail-modal").classList.add("hidden");
$("detail-modal").onclick = (e) => { if (e.target === $("detail-modal")) $("detail-modal").classList.add("hidden"); };

$("modal-fav-btn").onclick = async () => {
  if (!modalStation) return;
  await toggleFavorite(modalStation);
  $("detail-modal").classList.add("hidden");
};

$("modal-save-memo-btn").onclick = async () => {
  if (!currentUser || !modalStation) return;
  const key = getStationKey(modalStation);
  const targetRef = ref(db, `air_users/${currentUser.uid}/favorites/${key}`);
  const memoText = $("memo-textarea").value.trim();

  if (favorites[key]) {
    await update(targetRef, { memo: memoText });
  } else {
    await set(targetRef, {
      key,
      sidoName: modalStation.sidoName || selectedSido,
      stationName: modalStation.stationName,
      memo: memoText,
      savedAt: new Date().toISOString()
    });
  }
  showToast("측정소 한줄 메모가 저장되었습니다!");
  $("detail-modal").classList.add("hidden");
};
// END
