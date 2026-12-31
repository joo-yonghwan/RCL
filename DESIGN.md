# RCL (RideCrew League) — 최종 디자인 및 아키텍처 문서

> **최종 업데이트**: 2026-12-31 (`rcl-dashboard-00021-k58`)  
> **실서비스 (MVP)**: https://rcl2027.cloud.run  
> **미리보기 (가상 크루 체험)**: https://rcl-dashboard-746216542767.asia-south1.run.app/  
> **저장소**: `joo-yonghwan/RCL`

---

## 1. 서비스 개요 & 호스트 분리 전략

**RCL (RideCrew League)**은 초대·승인된 사이클링 크루원들이 **Strava 연동**으로 **2026·2027 시즌 라이딩 기록(로드 + 실내 통합)**과 **그란폰도 대회 준비·결과**를 모바일과 PC 어디서나 함께 비교·성장하는 반응형 크루 대시보드입니다.

| 구분 | 접속 주소 | 동작 방식 |
| :--- | :--- | :--- |
| **실서비스 (MVP)** | `https://rcl2027.cloud.run` | 비로그인 시 흐린 배경 + 레이어 팝업 랜딩 게이트 표시, 로그인 직후 깜빡임 방지 로딩 화면, **가상 라이더 완전 제외** |
| **미리보기 (Preview)** | `https://rcl-dashboard-746216542767.asia-south1.run.app/` | 로그인 없이 6명의 가상 크루 데이터로 전체 기능·그래프 즉시 체험 가능 |

---

## 2. 확정 기술 스택 & 클라우드 아키텍처

| 영역 | 기술 스택 | 비고 |
| :--- | :--- | :--- |
| **Frontend** | React 19 + TypeScript + Vite 6 + Tailwind CSS v4 | 모바일 우선(`390px` / `768px` / `1280px`), 라이트·다크 모드 |
| **Charts** | Apache ECharts 5 | 11종 차트 단일 라이브러리 통일, 테마 동시 전환 |
| **Backend** | Node.js 22 + Express 5 | 정적 빌드(`dist/`) 서빙 + `/api/*` 단일 서버 통합 |
| **Auth** | Firebase Auth (Google Sign-In) + Admin SDK | `verifyIdToken` 검증, Strava OAuth2 계정 연동 분리 |
| **Database** | Cloud Firestore Enterprise (`rcl-2027-db`) | 민감정보(`userPrivateSettings`, `stravaTokens`) 컬렉션 완전 격리 |
| **Hosting & Secrets** | Google Cloud Run (`asia-south1`) + Secret Manager | `strava-client-secret`, `gmail-app-password` 안전 마운트 |
| **Email** | Nodemailer (Gmail SMTP) | 셀프 초대코드 1회용 인증 메일 자동 발송 |
| **Strava Sync** | Strava API v3 + Push Webhook (`id: 406750`) | 신규 활동 등록/수정/삭제 시 자동 동기화, 2026·2027 동시 집계 |

```mermaid
flowchart TD
    User["라이더 (모바일/PC)\nReact + TS + Vite + ECharts"]
    Auth["Firebase Auth\n(Google Sign-In)"]
    API["Node.js + Express\n(Google Cloud Run)"]
    Mail["Gmail SMTP\n(1회용 셀프 초대코드)"]
    DB["Cloud Firestore\n(요약·그란폰도·피드백·토큰)"]
    Strava["Strava API v3\n(OAuth2 · 2026/2027 집계 · Webhook)"]

    User -->|"1. Google 로그인"| Auth
    User -->|"2. 셀프 초대코드 요청 · 검증 · 승인 대기"| API
    API -->|"30분 유효 코드 발송"| Mail
    User -->|"3. 크루장 승인 후 Connect with Strava"| Strava
    Strava -->|"4. OAuth Callback"| API
    API -->|"5. 2026·2027 활동 메모리 집계\n(원본 활동·GPS 비저장)"| Strava
    Strava -.->|"6. Push Webhook (신규 활동 자동 동기화)"| API
    API <-->|"7. 요약·대회·피드백·토큰 저장"| DB
```

---

## 3. 가입 · 셀프 초대코드 · 크루장 승인 & Strava 온보딩

1. **Google 로그인**: 실서비스(`rcl2027.cloud.run`) 접속 시 흐린 대시보드 위에 표시되는 랜딩 팝업에서 Google 계정으로 로그인합니다.
2. **셀프 초대코드 발송 & 검증**: 미가입 사용자는 화면에서 버튼을 눌러 **본인 Google 이메일로 1회용 초대코드(30분 유효)**를 직접 발송(`POST /api/invites/request-self`)하고 입력합니다.
3. **크루장 승인 (`pending_approval` → `approved`)**:
   - 코드 검증이 끝나면 `승인 대기` 상태 화면이 안내됩니다.
   - 크루장(`ADMIN_EMAILS`)은 **`내 기록` → 크루장 전용 관리**에서 승인 대기 목록을 확인하고 **승인 / 거절** 및 기존 크루원 관리를 수행합니다.
4. **최초 로그인 Strava 연동 유도 팝업**: 크루장 승인 후 처음 접속하면 작은 레이어 팝업(`StravaPromptModal`)이 표시되어 **`내 기록`으로 바로 이동해 Strava 연동**을 완료할 수 있습니다.
5. **Strava 프로필 이름 자동 반영**: Strava 연동 시 Google 계정명 대신 Strava 프로필 이름으로 자동 동기화됩니다.
6. **실시간 Webhook 자동 동기화**: Strava에 새 라이딩이 업로드되면 Push Webhook(`POST /api/strava/webhook`)이 Cloud Run에서 2026·2027 시즌 요약을 즉시 재집계합니다. (`내 기록`에서 수동 동기화도 가능)

---

## 4. 정보 구조 (IA) · 5개 메인 탭 · 상단 고정 소메뉴

### 4.1 공통 앱 셸 & 상단 고정 GNB (`Shell.tsx`)
- **좌측**: `RCL` 뱃지 + `RideCrew League` + **접속 국가 현지시간 자동 변환 동기화 시각**(`formatLocalSyncTime`) + **시즌 연도 전환 뱃지 (`2026 ⇄` / `2027 ⇄`)**
  - 2027년 1월 1일부터 자동으로 `2027` 시즌이 기본 활성화됩니다.
  - 서버는 UTC ISO 시각으로 저장하고, 클라이언트가 접속한 브라우저의 현지 시간대로 자동 변환합니다.
- **우측**: 라이트/다크 토글(`[☀ / 🌙]`), 크루 앱 개선 요청(`[💬]`), 전체 지표 사전(`[?]`), 로그인/로그아웃
- **메인 네비게이션 (5개 탭)**: 모바일 하단 고정 5탭 바 / 데스크톱 상단 고정 5탭 GNB

---

### 4.2 [탭 1] 오버뷰 (Overview)
- **다가오는 그란폰도 D-Day 카드**: 실시간 KST 기준 D-Day 계산, 코스 요약, 참석 확정 크루원 아바타·인원수, 원클릭 RSVP
- **시즌 팀 합산 KPI 4카드 + 현실 마일스톤 환산**: 총 거리 · 총 획득고도 · 총 시간 · 총 횟수 + 서울↔부산 / 국토종주 / 남산 / 에베레스트 환산
- **누적 레이스 시계열 곡선**: `[거리 / 획득고도 / 업힐보정거리]` · `[주간 / 월간(1월~12월 전체)]`
- **추월 레이더 & 최근 4주 모멘텀 뱃지**: `🔥 급상승 / ✅ 안정 / 😴 휴식`
- **다관왕 리더보드 (7개 부문)**: 거리 · 업힐 · 종합볼륨 · 에딩턴($E$) · 꾸준함 · 그란폰도 · MIP

---

### 4.3 [탭 2] 그란폰도 (Gran Fondo)
- **시즌별 대회 관리**:
  - **2027 시즌**: `설악 그란폰도 2027` (`2027-05-29`, 그란폰도 208km / 메디오폰도 105km) 기본 등록 + 크루장 전용 `[+ 새 대회 추가]`
  - **2026 시즌**: 등록된 대회가 없으면 **`2026년 그란폰도 없음`** 상태 표시
- **대회 전 — 준비상태 비교**: 4축(장거리 내성 30% · 업힐 적응도 30% · 볼륨 일관성 20% · 컨디션 20%) 종합 점수(0~100) + 레이더 차트 + 개인별 보완 코멘트
- **대회 후 — 결과 비교**: Strava 동기화 시 대회 당일 기록 자동 매칭, 이동시간 vs 보급/휴식시간 비교, NP/IF/kJ/심박 비교 및 특별 뱃지

---

### 4.4 [탭 3] 비교·리듬 (Compare & Rhythm)
> **상단 고정(`sticky top-14`) 3개 소메뉴**: `[라이딩 스타일 | 리듬·꾸준함 | 크루 시너지]` (스크롤 중 전환 시 상단으로 부드럽게 이동)

1. **라이딩 스타일**
   - 비교 크루원 선택 칩 (최초 진입 시 **본인만 선택**, 이후 마지막 선택 `localStorage` 유지, 최대 4명)
   - 월별(1~12월) · 최근 12주 볼륨 그룹 막대 차트 (`거리 / 획득고도 / 횟수`)
   - 거리 × 획득고도 4분면 버블 맵 & 라이더 DNA 6축 레이더
   - **라이딩 스타일 지표별 순위 (6개 반응형 카드 그리드)**: 업힐밀도 · 업힐보정 거리 · 1회 평균(거리·고도) · 100km↑ 장거리 비중 · 커피비율 · 고도보정 평속 *(모바일 가로 스크롤 제거)*

2. **리듬·꾸준함**
   - 365일 시즌 잔디 캘린더 (크루 합산 정모 하이라이트 / 멤버별 전환)
   - **요일 × 시간대 골든타임 히트맵 (12개월 서울 실제 일출·일몰 시각 기준)**
     - 새벽(`04:00 ~ 일출`), 주간(`일출 ~ 일몰 1시간 전`), 야라(`일몰 1시간 전 ~ 04:00`)를 월별 실제 일출·일몰 시각(분 단위)으로 자동 분류 + 한 줄 안내 문구 표시
   - **내가 강한 계절 & 계절별 골든타임 (봄·여름·가을·겨울)**
     - 4계절별 누적 거리·획득고도·비중을 계산해 **🏆 최강 계절**을 강조하고, 각 계절의 새벽·주간·야라 비중 바를 표시
   - 에딩턴 수($E$) & $E+1$ 미션 보드, 꾸준함 지표(출석일수 · 연속 스트릭 · 최장 공백일 · 주말 편중도)

3. **크루 시너지**
   - **나와 크루원 합동 라이딩 (클릭 없이 자동 집계)**: 로그인한 **'나' 기준**으로 전체 크루 합동 라이딩 횟수, 내 합동 참여 횟수·비율, 그리고 각 크루원별 함께 탄 횟수 및 전체 합동 대비 비율(%) 표시
   - 크루 합산 마일스톤 환산
   - 시즌 목표 달성률 & 연말 완주 페이스 (**100% 초과 달성 시 실제 수치 정상 표기**, 게이지 바는 100% 상한)
   - 추월 레이더 (최근 4주 주간 페이스 기준) & 솔로 vs 팩(그룹) 라이딩 비율

---

### 4.5 [탭 4] 엔진 (Engine)
> **상단 고정(`sticky top-14`) 3개 소메뉴**: `[파워 엔진 | 심박 강도 | 엔진 성장]`

- **파워 엔진**: `W/kg`(Opt-in), 가변성 지수(VI), 체력·피로·폼(`CTL/ATL/TSB`), 펀치력, 총 일량(`kJ` & 음식 환산)
- **심박 강도**: 상대적 노력도(`Relative Effort`), 심박 Zone 2~4 강도 분포, 한계 심박(90%↑) 세션 수
- **엔진 성장**: 유산소 효율(`EF`: 파워 EF ↔ 스피드-심박 EF) 시계열 & 엔진 성장률(`MIP`) 뱃지

---

### 4.6 [탭 5] 내 기록 (My Ride)
- **연간 목표 & 미션**: 거리/고도 목표 설정, 달성률(**100% 초과 정상 표기**), 연말 예상치, $E+1$ 미션
- **개인 신체·센서 설정**: `FTP`, `최대심박(HRmax)`, `체중(비공개 저장)`, 크루 공유 / `W/kg` 공유 Opt-in 토글
- **Strava 연동 관리**: `Connect with Strava`, 수동 동기화, 최근 동기화 현지시간 표시, 연동 해제 및 데이터 즉시 삭제
- **크루장 전용 관리 (`admin`)**: 승인 대기 크루원 승인/거절, 현재 등록 크루원 목록 및 삭제, 파일럿 연결 인원(`N / 10명`) 현황

---

## 5. Firestore 컬렉션 스키마 (민감정보 격리)

| 컬렉션 | 읽기 권한 | 쓰기 권한 | 주요 필드 |
| :--- | :--- | :--- | :--- |
| `users/{uid}` | 승인된 크루원 | 본인(프로필/목표) · 서버(승인/연동) | `displayName`, `role`, `crewMember`, `approvalStatus`, `stravaConnected`, `stravaAthleteId`, `shareInCrew`, `shareWkg`, `goals2027`, `lastSyncedAt` |
| `userPrivateSettings/{uid}` | **본인 + 서버만** | 본인 | `weightKg`, `ftpWatts`, `maxHr` |
| `stravaTokens/{uid}` | **서버 전용** | **서버 전용** | `athleteId`, `accessToken`, `refreshToken`, `expiresAt`, `scope` |
| `crewInvites/{code}` | **서버 전용** | **서버 전용** | `email`, `code`, `type` (`self_signup`), `expiresAt`, `usedBy`, `status` |
| `seasonSummaries/{year}_{uid}` | 승인된 크루원 | **서버 전용** | `season` (`2026`/`2027`), `totals`, `rhythm` (`seasonalGoldenTime` 포함), `sensor`, `monthly[1..12]`, `weekly`, `daily`, `syncedAt`(UTC ISO) |
| `granFondos/{eventId}` | 승인된 크루원 | **서버 전용** (Admin API) | `title`, `eventDate`, `location`, `courses[]`, `isFeatured` |
| `granFondoRsvps/{eventId}_{uid}` | 승인된 크루원 | 본인 / 서버 | `eventId`, `uid`, `courseId`, `attending`, `targetTimeMin` |
| `granFondoResults/{eventId}_{uid}` | 승인된 크루원 | **서버 전용** | `movingTimeS`, `elapsedTimeS`, `avgSpeedKmh`, `np`, `ifVal`, `kj`, `avgHr`, `ef` |
| `featureRequests/{requestId}` | 승인된 크루원 | 서버 API 경유 | `category`, `title`, `description`, `status`, `upvoterUids[]`, `adminNote` |

---

## 6. Strava API 정책 준수 체크리스트
- [x] 공식 `Connect with Strava` 버튼 & `Powered by Strava` 표기
- [x] 최소 Scope(`read,activity:read`) 요청, 개별 활동 원본·GPS 경로 DB 비저장
- [x] 7일 캐시 TTL 관리 및 수동/Webhook 자동 재동기화
- [x] 연동 해제 버튼 + Webhook `authorized: false` 수신 시 해당 멤버 데이터 즉시 삭제
- [x] AI 학습/추론 데이터 미사용 명시 및 개인 공유 Opt-in 토글 제공
