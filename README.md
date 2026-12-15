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
2. **시·도별 실시간 대기질 대시보드**
   - 17개 시·도 선택 시 측정소별 미세먼지(PM10), 초미세먼지(PM2.5), 오존(O₃), 통합대기환경수치 및 등급별 행동 요령 안내
   - 조회 지역 평균 PM10 농도 및 가동 측정소 수 KPI 요약 제공
3. **계정별 맞춤 설정 및 북마크·메모 (Firebase Realtime Database)**
   - **기본 동네 고정:** 자주 확인하는 시·도를 계정별로 저장하여 재접속 시 자동 불러오기
   - **내 관심 측정소 보관함:** 사용자 UID별 관심 측정소 등록·조회·삭제 및 등급·키워드 필터링
   - **측정소별 한줄 메모:** 상세 모달에서 동네 공기질 및 외출 준비 한줄 메모 작성·수정

## 🛠️ 기술 스택
- **Frontend:** HTML5, CSS3, Vanilla JavaScript (ES Modules)
- **Backend / Auth / DB:** Firebase Authentication, Firebase Realtime Database
- **Deployment:** GitHub Pages
