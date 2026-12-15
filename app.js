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
  "4": { label: "매우나쁨", emoji: "🚨", color: "#ef4444", bg: "#fef2f2", tip: "실내에 머물고 환기를 자제하세요." },
  "NONE": { label: "측정 정보 없음", emoji: "⚪", color: "#64748b", bg: "#f1f5f9", tip: "현재 측정소 점검 또는 통신 지연으로 대기질을 판단할 수 없습니다." }
};

let currentUser = null;
let authSessionId = 0;
let authMode = "login";
let selectedSido = "서울";
let defaultSido = "서울";
let activeTab = "live";
let selectedChosung = "전체";
let airList = [];
let latestAirMap = {};
let failedSidoSet = new Set();
let favorites = {};
let compareList = [];
let modalStation = null;
let unsubFavorites = null;
let unsubPrefs = null;
let currentRequestId = 0;
let isApiErrorState = false;

const $ = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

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

function getLatestDataTime(items) {
  const times = items.map((i) => i.dataTime).filter((t) => t && typeof t === "string" && !t.includes("예비"));
  if (times.length === 0) return "실시간";
  return times.sort((a, b) => b.localeCompare(a))[0];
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
  setTimeout(() => el.classList.add("hidden"), 2800);
}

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

function applyDynamicHeroTheme(sido, avgPm10, statusOverride = null) {
  const hero = $("hero-section");
  const pill = $("dynamic-status-pill");
  hero.classList.remove("theme-good", "theme-normal", "theme-bad", "theme-very-bad");

  if (statusOverride) {
    hero.classList.add("theme-normal");
    pill.textContent = statusOverride;
    return;
  }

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

function resetDashboardIndicators(sido, statusText) {
  $("kpi-sido").textContent = sido;
  $("kpi-total-stations").textContent = statusText;
  $("kpi-avg-pm10").textContent = "- ㎍/㎥";
  $("kpi-time").textContent = "-";
  $("visible-count").textContent = "0";
  $("bar-good").style.width = "0%";
  $("bar-normal").style.width = "0%";
  $("bar-bad").style.width = "0%";
  $("bar-very-bad").style.width = "0%";
  $("dist-legend").innerHTML = `
    <span><i class="dot good"></i>좋음 0곳</span>
    <span><i class="dot normal"></i>보통 0곳</span>
    <span><i class="dot bad"></i>나쁨 0곳</span>
    <span><i class="dot very-bad"></i>매우나쁨 0곳</span>
  `;
  renderChosungButtons([]);
  applyDynamicHeroTheme(sido, null, `🌤️ ${sido} ${statusText}`);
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
      try {
        await set(ref(db, `air_users/${cred.user.uid}/profile`), { name, email, createdAt: new Date().toISOString() });
      } catch {
        showToast("계정은 생성되었으나 프로필 DB 저장 중 일시 오류가 발생했습니다.");
      }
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

function resetUserSessionState() {
  authSessionId++;
  currentRequestId++;
  if (unsubFavorites) { unsubFavorites(); unsubFavorites = null; }
  if (unsubPrefs) { unsubPrefs(); unsubPrefs = null; }
  airList = [];
  latestAirMap = {};
  failedSidoSet.clear();
  favorites = {};
  compareList = [];
  modalStation = null;
  isApiErrorState = false;
  selectedSido = "서울";
  defaultSido = "서울";
  activeTab = "live";
  selectedChosung = "전체";
  $("sido-select").value = "서울";
  $("default-sido-label").textContent = "서울";
  $("grade-filter").value = "ALL";
  $("search-input").value = "";
  $("fav-count").textContent = "0";
  $("memo-textarea").value = "";
  $("detail-modal").classList.add("hidden");
  $("compare-modal").classList.add("hidden");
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

  authSessionId++;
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
    if (activeTab === "saved") {
      refreshSavedStationsLiveData();
    } else if (!isApiErrorState) {
      renderCards();
    }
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
  try {
    await set(ref(db, `air_users/${currentUser.uid}/preferences/defaultSido`), selectedSido);
    defaultSido = selectedSido;
    $("default-sido-label").textContent = selectedSido;
    updatePinButton();
    showToast(`'${selectedSido}' 지역이 내 기본 동네로 고정되었습니다!`);
  } catch (err) {
    showToast(`기본 동네 저장 실패: ${err.message}`);
  }
};

$("sido-select").onchange = (e) => {
  selectedSido = e.target.value;
  selectedChosung = "전체";
  updatePinButton();
  fetchAirQuality(selectedSido);
};

$("grade-filter").onchange = () => {
  if (activeTab === "live" && isApiErrorState) return;
  renderCards();
};

$("search-input").oninput = () => {
  if (activeTab === "live" && isApiErrorState) return;
  renderCards();
};

$("nav-live").onclick = () => {
  activeTab = "live";
  selectedChosung = "전체";
  $("nav-live").classList.add("active");
  $("nav-saved").classList.remove("active");
  $("kpi-section").classList.remove("hidden");
  $("sido-control").classList.remove("hidden");
  if (isApiErrorState) {
    fetchAirQuality(selectedSido);
  } else {
    renderCards();
  }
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
      if (activeTab === "live" && isApiErrorState) return;
      selectedChosung = ch;
      renderCards();
    };
    container.appendChild(btn);
  });
}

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

async function fetchAllSidoStations(sido) {
  const firstBody = await requestSidoPage(sido, 1, 100);
  const totalCount = Number(firstBody.totalCount) || 0;
  let rawItems = firstBody.items ? (Array.isArray(firstBody.items) ? firstBody.items : [firstBody.items]) : [];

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
  return rawItems;
}

async function fetchAirQuality(sido, retryCount = 0, reqId = ++currentRequestId, sessionId = authSessionId) {
  isApiErrorState = false;
  airList = [];
  resetDashboardIndicators(sido, "측정소 조회 중...");

  if (activeTab === "live") {
    $("card-grid").innerHTML = `<div class="empty-state"><h3>📡 ${escapeHtml(sido)} 실시간 측정 데이터를 불러오는 중...</h3><p>${retryCount > 0 ? "서버 응답 지연으로 자동 재시도 중입니다..." : "잠시만 기다려 주세요."}</p></div>`;
  }

  try {
    const rawItems = await fetchAllSidoStations(sido);
    if (reqId !== currentRequestId || sessionId !== authSessionId) return;

    airList = rawItems.sort((a, b) => (a.stationName || "").localeCompare(b.stationName || "", "ko"));
    failedSidoSet.delete(sido);
    airList.forEach((item) => {
      latestAirMap[getStationKey(item)] = item;
    });

    $("kpi-sido").textContent = sido;
    $("kpi-total-stations").textContent = `총 ${airList.length}개 측정소 가동 중`;
    const valid = airList.map((i) => i.pm10Value).filter(isValidNumber).map(Number);
    const avg = valid.length ? Math.round(valid.reduce((a, b) => a + b, 0) / valid.length) : "-";
    $("kpi-avg-pm10").textContent = `${avg} ㎍/㎥`;
    $("kpi-time").textContent = getLatestDataTime(airList);

    applyDynamicHeroTheme(sido, avg);
    updateGradeDistribution(airList);
    renderCards();
  } catch (err) {
    if (reqId !== currentRequestId || sessionId !== authSessionId) return;
    if (retryCount < 1) {
      return fetchAirQuality(sido, retryCount + 1, reqId, sessionId);
    }
    isApiErrorState = true;
    failedSidoSet.add(sido);
    resetDashboardIndicators(sido, "데이터 조회 실패");

    if (activeTab === "live") {
      $("card-grid").innerHTML = `
        <div class="empty-state">
          <h3>⚠️ 실시간 데이터를 불러오지 못했습니다</h3>
          <p style="margin: 8px 0 16px; color:#dc2626; font-weight:600;">원인: ${escapeHtml(err.message)}</p>
          <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
            <button type="button" id="retry-api-btn" class="primary-btn small-btn">🔄 실시간 다시 불러오기</button>
            <button type="button" id="load-fallback-btn" class="secondary-btn small-btn">📋 [오프라인 테스트용 샘플] 보기 (저장·비교 비활성)</button>
          </div>
        </div>`;
      $("retry-api-btn").onclick = () => fetchAirQuality(sido, 0);
      $("load-fallback-btn").onclick = () => loadFallbackData(sido);
    }
  }
}

function loadFallbackData(sido) {
  isApiErrorState = false;
  const sample = [
    { sidoName: sido, stationName: `${sido} 샘플측정소 A`, pm10Value: "28", pm25Value: "14", pm10Grade: "1", o3Value: "0.032", khaiValue: "52", dataTime: "[예비 샘플] 실제 측정값 아님", isSample: true },
    { sidoName: sido, stationName: `${sido} 샘플측정소 B`, pm10Value: "45", pm25Value: "22", pm10Grade: "2", o3Value: "0.041", khaiValue: "68", dataTime: "[예비 샘플] 실제 측정값 아님", isSample: true },
    { sidoName: sido, stationName: `${sido} 샘플측정소 C`, pm10Value: "88", pm25Value: "41", pm10Grade: "3", o3Value: "0.055", khaiValue: "112", dataTime: "[예비 샘플] 실제 측정값 아님", isSample: true }
  ];
  airList = sample;
  $("kpi-sido").textContent = `${sido} [샘플 모드]`;
  $("kpi-total-stations").textContent = `테스트용 샘플 ${airList.length}개 (실시간 아님)`;
  $("kpi-avg-pm10").textContent = "54 ㎍/㎥ (샘플)";
  $("kpi-time").textContent = "[예비 샘플 데이터]";
  applyDynamicHeroTheme(sido, null, `⚠️ [${sido}] 오프라인 테스트용 샘플 모드 (실시간 데이터 아님)`);
  updateGradeDistribution(airList);
  renderCards();
}

// ④ 로그아웃 및 계정 전환 시 이전 요청 캐시 오염 차단
async function refreshSavedStationsLiveData() {
  const favItems = Object.values(favorites);
  if (favItems.length === 0 || !currentUser) return;

  const reqUserUid = currentUser.uid;
  const reqSessionId = authSessionId;
  const sidosToFetch = [...new Set(favItems.map((f) => f.sidoName).filter(Boolean))];

  for (const s of sidosToFetch) {
    if (!currentUser || currentUser.uid !== reqUserUid || reqSessionId !== authSessionId) return;
    try {
      const items = await fetchAllSidoStations(s);
      if (!currentUser || currentUser.uid !== reqUserUid || reqSessionId !== authSessionId) return;
      failedSidoSet.delete(s);
      items.forEach((item) => {
        latestAirMap[getStationKey(item)] = item;
      });
    } catch {
      if (!currentUser || currentUser.uid !== reqUserUid || reqSessionId !== authSessionId) return;
      failedSidoSet.add(s);
    }
  }
  if (currentUser && currentUser.uid === reqUserUid && reqSessionId === authSessionId && activeTab === "saved") {
    renderCards();
  }
}

function getStationKey(item) {
  return `${item.sidoName || selectedSido}_${item.stationName}`.replace(/[.#$/[\]]/g, "_");
}

// ① 개별 측정소의 isSample만 기준으로 샘플 여부 판별
function toggleCompare(item) {
  if (item.isSample) {
    showToast("샘플 데이터는 비교 기능에서 제외됩니다.");
    return;
  }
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

async function toggleFavorite(item) {
  if (!currentUser) return;
  if (item.isSample) {
    showToast("테스트용 샘플 측정소는 관심 목록에 저장할 수 없습니다.");
    return;
  }
  const key = getStationKey(item);
  const targetRef = ref(db, `air_users/${currentUser.uid}/favorites/${key}`);
  try {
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
  } catch (err) {
    showToast(`관심 측정소 처리 실패: ${err.message}`);
  }
}

function renderCards() {
  if (activeTab === "live" && isApiErrorState) return;

  let rawSource = [];
  if (activeTab === "live") {
    rawSource = airList;
  } else {
    rawSource = Object.values(favorites).map((fav) => {
      const live = latestAirMap[fav.key];
      const hasFailed = failedSidoSet.has(fav.sidoName);
      if (live && !hasFailed) {
        return { ...live, memo: fav.memo, isStaleData: false };
      }
      if (live && hasFailed) {
        return { ...live, memo: fav.memo, isStaleData: true, dataTime: `이전 관측값 (${live.dataTime || "-"}) · 최신 정보 조회 실패` };
      }
      return {
        ...fav,
        pm10Value: "-",
        pm25Value: "-",
        o3Value: "-",
        khaiValue: "-",
        isStaleData: hasFailed,
        dataTime: hasFailed ? "최신 정보 조회 실패" : "실시간 수치 불러오는 중..."
      };
    });
  }

  const source = [...rawSource].sort((a, b) => (a.stationName || "").localeCompare(b.stationName || "", "ko"));
  renderChosungButtons(source);

  const kw = $("search-input").value.trim().toLowerCase();
  const gradeVal = $("grade-filter").value;

  const filtered = source.filter((item) => {
    const key = getStationKey(item);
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
    const isSampleItem = Boolean(item.isSample);
    const gradeCode = resolveGrade(item);
    const meta = GRADE_INFO[gradeCode] || GRADE_INFO["NONE"];

    const card = document.createElement("article");
    card.className = "air-card";
    card.style.borderTop = `4px solid ${meta.color}`;
    // ③ 메모와 관측 시각·갱신 실패 안내를 별도 영역으로 함께 표시
    card.innerHTML = `
      <div class="air-card-top">
        <div>
          <span class="sido-chip">${escapeHtml(item.sidoName || selectedSido)}${isSampleItem ? " · 샘플" : ""}</span>
          <h3 class="station-name">${escapeHtml(item.stationName)}</h3>
        </div>
        <div class="card-action-btns">
          <button type="button" class="fav-star-btn ${saved ? "active" : ""}" ${isSampleItem ? "disabled title='샘플 데이터 저장 불가'" : ""}>${saved ? "⭐ 저장됨" : "☆ 관심등록"}</button>
          <button type="button" class="compare-toggle-btn ${inCompare ? "active" : ""}" ${isSampleItem ? "disabled title='샘플 데이터 비교 불가'" : ""}>${inCompare ? "✓ 비교중" : "⚖️ 비교담기"}</button>
        </div>
      </div>
      <div class="grade-banner" style="background:${meta.bg}; color:${meta.color}">
        <span class="grade-emoji">${meta.emoji}</span>
        <div><strong>${isSampleItem ? "[샘플] " : ""}미세먼지 ${meta.label}</strong><small>${isSampleItem ? "오프라인 테스트용 샘플 수치입니다." : meta.tip}</small></div>
      </div>
      <div class="metrics-grid">
        <div class="metric-box"><span>미세먼지(PM10)</span><strong>${escapeHtml(item.pm10Value || "-")} ㎍/㎥</strong></div>
        <div class="metric-box"><span>초미세(PM2.5)</span><strong>${escapeHtml(item.pm25Value || "-")} ㎍/㎥</strong></div>
        <div class="metric-box"><span>오존(O₃)</span><strong>${escapeHtml(item.o3Value || "-")} ppm</strong></div>
        <div class="metric-box"><span>통합대기지수</span><strong>${escapeHtml(item.khaiValue || "-")}</strong></div>
      </div>
      ${saved?.memo ? `<div class="saved-memo-preview"><p>📝 "${escapeHtml(saved.memo)}"</p></div>` : ""}
      <div class="card-footer-hint" style="${item.isStaleData ? "color:#dc2626; font-weight:600;" : ""}">측정 시각: ${escapeHtml(item.dataTime || "-")} · 클릭하여 상세 보기</div>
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

// ② & ③ 부분 미측정 보수적 추천 + 오래된(갱신 실패) 수치 행동 가이드 제한
function buildActionGuide(item) {
  if (item.isSample) {
    return `
      <h4>🧭 맞춤 행동 가이드 (비활성)</h4>
      <p class="guide-summary">⚠️ 현재 오프라인 테스트용 샘플 데이터 표시 중이므로 실제 행동 가이드는 제공되지 않습니다.</p>
    `;
  }

  if (item.isStaleData) {
    return `
      <h4>🧭 맞춤 행동 가이드 (갱신 지연으로 제한됨)</h4>
      <div class="guide-badges">
        <div class="guide-pill"><span>실내 환기</span><strong>⚪ 최신 확인 필요</strong></div>
        <div class="guide-pill"><span>마스크 추천</span><strong>⚪ 최신 확인 필요</strong></div>
        <div class="guide-pill"><span>야외 활동</span><strong>⚪ 최신 확인 필요</strong></div>
      </div>
      <p class="guide-summary">⚠️ 최신 대기질 조회에 실패하여 이전 관측값만 표시 중입니다. 정확한 외출 가이드를 위해 실시간 시·도 탭에서 다시 조회해 주세요.</p>
    `;
  }

  const hasPm10 = isValidNumber(item.pm10Value);
  const hasPm25 = isValidNumber(item.pm25Value);
  const hasO3 = isValidNumber(item.o3Value);

  if (!hasPm10 && !hasPm25 && !hasO3) {
    return `
      <h4>🧭 실시간 수치 기반 맞춤 행동 가이드</h4>
      <div class="guide-badges">
        <div class="guide-pill"><span>실내 환기</span><strong>⚪ 판단 보류</strong></div>
        <div class="guide-pill"><span>마스크 추천</span><strong>⚪ 판단 보류</strong></div>
        <div class="guide-pill"><span>야외 활동</span><strong>⚪ 인근 확인</strong></div>
      </div>
      <p class="guide-summary">해당 측정소의 대기질 수치가 현재 미측정 상태입니다. 인접 측정소의 등급을 참고해 주세요.</p>
    `;
  }

  const pm10 = hasPm10 ? Number(item.pm10Value) : null;
  const pm25 = hasPm25 ? Number(item.pm25Value) : null;
  const o3 = hasO3 ? Number(item.o3Value) : null;

  const isVeryBad = (pm10 !== null && pm10 > 150) || (pm25 !== null && pm25 > 75);
  const isBad = (pm10 !== null && pm10 > 80) || (pm25 !== null && pm25 > 35);
  const isO3High = o3 !== null && o3 >= 0.09;
  const hasPartialMissing = !hasPm10 || !hasPm25 || !hasO3;

  // 위험 수치가 확인되면 즉시 경고 우선, 위험 수치가 없어도 일부 누락이 있으면 안전 단정 대신 '판단 제한' 표시
  const vent = isVeryBad ? "🚫 환기 자제"
    : isBad ? "⚠️ 10분 이내 환기"
    : hasPartialMissing ? "⚪ 판단 제한 (미측정)"
    : "✅ 자연 환기 권장";

  const mask = isVeryBad ? "😷 KF94 필수"
    : isBad ? "😷 KF80/94 권장"
    : hasPartialMissing ? "⚪ 판단 제한 (미측정)"
    : "😊 착용 불필요";

  const outdoor = isO3High ? "☀️ 오존 주의(야외 자제)"
    : isVeryBad ? "🚫 야외 활동 중단"
    : isBad ? "🏃 격렬한 운동 자제"
    : hasPartialMissing ? "⚪ 판단 제한 (미측정)"
    : "🌳 야외 활동 적합";

  const missingLabels = [
    !hasPm10 ? "PM10" : null,
    !hasPm25 ? "PM2.5" : null,
    !hasO3 ? "O₃" : null
  ].filter(Boolean).join(", ");

  let summary = "";
  if (isVeryBad) {
    summary = "미세먼지·초미세먼지 농도가 매우 높습니다. 창문을 닫고 공기청정기를 가동하세요.";
  } else if (isBad) {
    summary = "대기질이 나쁨 수준입니다. 외출 시 보건용 마스크를 착용하고 귀가 후 손을 씻으세요.";
  } else if (isO3High) {
    summary = "오존 농도가 높습니다. 햇볕이 강한 오후 시간대 야외 활동을 자제하세요.";
  } else if (hasPartialMissing) {
    summary = `확인된 항목은 양호하나 ${missingLabels} 수치가 미측정 상태이므로 안전 여부를 단정할 수 없습니다. 인접 측정소 정보를 함께 확인하세요.`;
  } else {
    summary = "모든 주요 대기질 지표가 양호합니다. 실내 환기와 가벼운 야외 활동을 추천합니다.";
  }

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
  const isSampleItem = Boolean(item.isSample);

  $("modal-sido-tag").textContent = `${item.sidoName || selectedSido} 측정소${isSampleItem ? " (샘플)" : ""}`;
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
  $("memo-textarea").disabled = isSampleItem;
  $("modal-fav-btn").disabled = isSampleItem;
  $("modal-save-memo-btn").disabled = isSampleItem;
  $("modal-fav-btn").textContent = isSampleItem ? "샘플 저장 불가" : (saved ? "🗑️ 관심 목록에서 삭제" : "⭐ 관심 측정소 등록");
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
  if (modalStation.isSample) {
    showToast("샘플 데이터에는 메모를 저장할 수 없습니다.");
    return;
  }
  const key = getStationKey(modalStation);
  const targetRef = ref(db, `air_users/${currentUser.uid}/favorites/${key}`);
  const memoText = $("memo-textarea").value.trim();

  try {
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
  } catch (err) {
    showToast(`메모 저장 실패: ${err.message}`);
  }
};
// END
