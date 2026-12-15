# 🍃 AIRGUARD - 우리동네 스마트 대기질 케어

공공데이터포털의 실시간 대기오염정보를 활용하여 지역별 대기질을 모니터링하고, 로그인한 사용자별 관심 측정소 및 외출 컨디션 메모를 관리하는 웹 애플리케이션입니다.

## 🔗 배포 및 저장소 주소
- **GitHub Pages 배포 링크:** https://hansj2552.github.io/airguard-exam/
- **GitHub 레포지토리:** https://github.com/hansj2552/airguard-exam

## 📊 활용 Open API
- **한국환경공단_에어코리아_대기오염정보** (`ArpltnInforInqireSvc` / 시도별 실시간 측정정보 조회)

## ✨ 주요 구현 기능
1. **회원가입 및 로그인 (Firebase Authentication)**
   - 이메일 형식 유효성 검증, 비밀번호(6자리 이상) 검증, 사용자 표시명(`displayName`) 저장 및 상단 프로필 반영
2. **다크모드 & 대기질 상태별 다이나믹 테마 전환**
   - 상단 네비게이션에서 라이트/다크 모드 전환 지원(로컬 스토리지 상태 유지)
   - 조회 중인 시·도의 실시간 평균 미세먼지(PM10) 등급에 따라 히어로 배너 테마 색상이 자동 변경
3. **가나다순 정렬 & 한글 초성 인덱스 빠른 찾기 (`전체` ~ `ㅎ`)**
   - 측정소 목록을 한글 사전(가나다)순으로 정렬하고, 지역 내 존재하는 측정소 초성을 자동 판별해 원클릭 필터링 제공
4. **다중 측정소 나란히 비교 모드 (Compare Tray)**
   - 시·도를 넘나들며 최대 3개 측정소를 하단 트레이에 담아 `PM10`, `PM2.5`, `O₃`, `통합대기지수`를 수치와 막대그래프로 나란히 비교
5. **맞춤 행동 가이드 & 계정별 북마크·메모 (Firebase Realtime Database)**
   - 지역별 등급 분포 비율 바 시각화 및 상세 모달 내 실내 환기·마스크·야외 활동 맞춤 추천 가이드 제공
   - 사용자 UID별 기본 동네 고정, 관심 측정소 보관함, 측정소별 한줄 메모 저장·수정·삭제

## 🛠️ 기술 스택
- **Frontend:** HTML5, CSS3 (CSS Variables), Vanilla JavaScript (ES Modules)
- **Backend / Auth / DB:** Firebase Authentication, Firebase Realtime Database
- **Deployment:** GitHub Pages
