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
let airList = [];
let favorites = {};
let modalStation = null;

const $ = (id) => document.getElementById(id);

function showToast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 2600);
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

$("logout-btn").onclick = async () => {
  await signOut(auth);
  showToast("로그아웃 되었습니다.");
};

onAuthStateChanged(auth, (user) => {
  currentUser = user;
  if (!user) {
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

  onValue(ref(db, `air_users/${user.uid}/favorites`), (snap) => {
    favorites = snap.val() || {};
    $("fav-count").textContent = Object.keys(favorites).length;
    renderCards();
  });

  onValue(ref(db, `air_users/${user.uid}/preferences/defaultSido`), (snap) => {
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
  updatePinButton();
  fetchAirQuality(selectedSido);
};

$("grade-filter").onchange = renderCards;
$("search-input").oninput = renderCards;

$("nav-live").onclick = () => {
  activeTab = "live";
  $("nav-live").classList.add("active");
  $("nav-saved").classList.remove("active");
  $("kpi-section").classList.remove("hidden");
  $("sido-control").classList.remove("hidden");
  renderCards();
};

$("nav-saved").onclick = () => {
  activeTab = "saved";
  $("nav-saved").classList.add("active");
  $("nav-live").classList.remove("active");
  $("kpi-section").classList.add("hidden");
  $("sido-control").classList.add("hidden");
  renderCards();
};

// 1번 기능: 등급별 비율 바 업데이트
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
  $("bar-good").style.width = `${(c1 / total) * 100}%`;
  $("bar-normal").style.width = `${(c2 / total) * 100}%`;
  $("bar-bad").style.width = `${(c3 / total) * 100}%`;
  $("bar-very-bad").style.width = `${(c4 / total) * 100}%`;
  $("dist-legend").innerHTML = `
    <span><i class="dot good"></i>좋음 ${c1}곳</span>
    <span><i class="dot normal"></i>보통 ${c2}곳</span>
    <span><i class="dot bad"></i>나쁨 ${c3}곳</span>
    <span><i class="dot very-bad"></i>매우나쁨 ${c4}곳</span>
  `;
}

async function fetchAirQuality(sido) {
  $("card-grid").innerHTML = `<div class="empty-state"><h3>📡 ${sido} 실시간 측정 데이터를 불러오는 중...</h3></div>`;
  try {
    const url = `https://apis.data.go.kr/B552584/ArpltnInforInqireSvc/getCtprvnRltmMesureDnsty?serviceKey=${SERVICE_KEY}&returnType=json&numOfRows=60&pageNo=1&sidoName=${encodeURIComponent(sido)}&ver=1.0`;
    const res = await fetch(url);
    const json = await res.json();
    const items = json?.response?.body?.items || [];
    airList = Array.isArray(items) ? items : [items];

    $("kpi-sido").textContent = sido;
    $("kpi-total-stations").textContent = `총 ${airList.length}개 측정소 가동 중`;
    const valid = airList.map((i) => Number(i.pm10Value)).filter((v) => !isNaN(v) && v > 0);
    const avg = valid.length ? Math.round(valid.reduce((a, b) => a + b, 0) / valid.length) : "-";
    $("kpi-avg-pm10").textContent = `${avg} ㎍/㎥`;
    $("kpi-time").textContent = airList[0]?.dataTime || "실시간";

    updateGradeDistribution(airList);
    renderCards();
  } catch (err) {
    $("card-grid").innerHTML = `<div class="empty-state"><h3>데이터를 불러오지 못했습니다.</h3><p>${err.message}</p></div>`;
  }
}

function getStationKey(item) {
  return `${item.sidoName || selectedSido}_${item.stationName}`.replace(/[.#$/[\]]/g, "_");
}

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
      pm10Value: item.pm10Value || "-",
      pm25Value: item.pm25Value || "-",
      pm10Grade: item.pm10Grade || "2",
      o3Value: item.o3Value || "-",
      khaiValue: item.khaiValue || "-",
      dataTime: item.dataTime || "",
      memo: ""
    });
    showToast(`'${item.stationName}' 관심 측정소에 저장되었습니다!`);
  }
}

function renderCards() {
  const source = activeTab === "live" ? airList : Object.values(favorites);
  const kw = $("search-input").value.trim().toLowerCase();
  const gradeVal = $("grade-filter").value;

  const filtered = source.filter((item) => {
    const matchKw = !kw ||
      (item.stationName && item.stationName.toLowerCase().includes(kw)) ||
      (item.memo && item.memo.toLowerCase().includes(kw));
    const g = String(item.pm10Grade || "2");
    const matchGrade = gradeVal === "ALL" || (gradeVal === "GOOD" && g === "1") || (gradeVal === "BAD" && (g === "3" || g === "4"));
    return matchKw && matchGrade;
  });

  $("visible-count").textContent = filtered.length;
  const grid = $("card-grid");
  grid.innerHTML = "";

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="empty-state"><h3>표시할 측정소가 없습니다.</h3><p>검색 조건을 변경하거나 관심 측정소를 추가해 보세요.</p></div>`;
    return;
  }

  filtered.forEach((item) => {
    const key = getStationKey(item);
    const saved = favorites[key];
    const meta = GRADE_INFO[String(item.pm10Grade)] || GRADE_INFO["2"];
    const card = document.createElement("article");
    card.className = "air-card";
    card.style.borderTop = `4px solid ${meta.color}`;
    card.innerHTML = `
      <div class="air-card-top">
        <div>
          <span class="sido-chip">${item.sidoName || selectedSido}</span>
          <h3 class="station-name">${item.stationName}</h3>
        </div>
        <button type="button" class="fav-star-btn ${saved ? "active" : ""}">${saved ? "⭐ 저장됨" : "☆ 관심등록"}</button>
      </div>
      <div class="grade-banner" style="background:${meta.bg}; color:${meta.color}">
        <span class="grade-emoji">${meta.emoji}</span>
        <div><strong>미세먼지 ${meta.label}</strong><small>${meta.tip}</small></div>
      </div>
      <div class="metrics-grid">
        <div class="metric-box"><span>미세먼지(PM10)</span><strong>${item.pm10Value || "-"} ㎍/㎥</strong></div>
        <div class="metric-box"><span>초미세(PM2.5)</span><strong>${item.pm25Value || "-"} ㎍/㎥</strong></div>
        <div class="metric-box"><span>오존(O₃)</span><strong>${item.o3Value || "-"} ppm</strong></div>
        <div class="metric-box"><span>통합대기지수</span><strong>${item.khaiValue || "-"}</strong></div>
      </div>
      ${saved?.memo ? `<div class="saved-memo-preview"><p>📝 "${saved.memo}"</p></div>` : `<div class="card-footer-hint">측정 시각: ${item.dataTime || "-"} · 클릭하여 가이드 및 메모</div>`}
    `;
    card.querySelector(".fav-star-btn").onclick = (e) => {
      e.stopPropagation();
      toggleFavorite(item);
    };
    card.onclick = () => openModal(item);
    grid.appendChild(card);
  });
}

// 2번 기능: 수치 기반 맞춤 행동 가이드 계산
function buildActionGuide(item) {
  const pm10 = Number(item.pm10Value) || 0;
  const pm25 = Number(item.pm25Value) || 0;
  const o3 = Number(item.o3Value) || 0;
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
    <div class="metric-box"><span>미세먼지 (PM10)</span><strong>${item.pm10Value || "-"} ㎍/㎥</strong></div>
    <div class="metric-box"><span>초미세먼지 (PM2.5)</span><strong>${item.pm25Value || "-"} ㎍/㎥</strong></div>
    <div class="metric-box"><span>오존 (O₃)</span><strong>${item.o3Value || "-"} ppm</strong></div>
    <div class="metric-box"><span>통합대기환경수치</span><strong>${item.khaiValue || "-"}</strong></div>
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
      pm10Value: modalStation.pm10Value || "-",
      pm25Value: modalStation.pm25Value || "-",
      pm10Grade: modalStation.pm10Grade || "2",
      o3Value: modalStation.o3Value || "-",
      khaiValue: modalStation.khaiValue || "-",
      dataTime: modalStation.dataTime || "",
      memo: memoText
    });
  }
  showToast("측정소 한줄 메모가 저장되었습니다!");
  $("detail-modal").classList.add("hidden");
};
// END
