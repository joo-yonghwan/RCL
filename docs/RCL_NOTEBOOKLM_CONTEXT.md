# RCL (RideCrew League) — 프로젝트 전체 구조 및 핵심 컨텍스트

> **문서 목적**: NotebookLM 소스 업로드 및 Gemini 프로젝트 검토·의사결정용 단일 기준 문서  
> **기준 버전**: `v0.91.9b` (`package.json` `0.91.9`, commit `9ba39d7` 기준)  
> **기준 원칙**: 실제 저장소 코드·설정·문서 기준 사실만 기록하며, 코드/설정에 명시되지 않은 항목은 `미정/미확인`으로 표기함. 민감 정보(키·토큰·시크릿·개인정보)는 제외하고 환경변수명만 기재함.

---

## 1. 프로젝트 개요

### 1.1 앱 목적 및 타깃 사용자
- **앱 명칭**: **RCL (RideCrew League)** — 크루 기반 사이클링(로드 + 실내 통합) 시즌 리그 대시보드 웹앱
- **핵심 목적**:
  - 크루원들의 **2025·2026·2027 멀티 시즌** Strava 라이딩 기록을 자동 집계·시각화
  - 단순 거리·고도 비교를 넘어 **라이딩 성향(DNA 6축)**, **꾸준함(에딩턴·스트릭·골든타임)**, **크루 시너지(합동 라이딩·추월 레이더·목표 달성률)**, **파워/심박 엔진 성장(CTL·ATL·TSB·EF·IF·VI)** 분석 제공
  - **그란폰도(Gran Fondo)** 대회 일정 관리, 참가 신청(RSVP), 목표 시간 설정 및 대회 당일 기록 자동 매칭
  - 새 Strava 라이딩 업로드 시 활동 설명에 **RCL 요약 문구 자동 추가**
- **타깃 사용자**:
  - 초대 코드 인증 및 크루장 승인을 거친 **폐쇄형 사이클링 크루원** (`role: 'member'`)
  - 크루 운영 및 가입 승인·대회 관리·앱 업데이트 정책을 담당하는 **크루장/관리자** (`role: 'admin'`)
  - 비로그인 체험자 (**미리보기 모드**: 가상 크루 목업 데이터로 전체 기능 탐색 가능)

### 1.2 주요 화면 및 라우트 구성
SPA 구조(`index.html` + Express fallback `GET /{*splat}`)이며, `activeTab` 상태로 6개 화면을 전환합니다.

| 구분 | 탭 ID (`TabId`) | 화면명 | 주요 기능 |
| --- | --- | --- | --- |
| 진입 게이트 | — | `LandingGate` | 서비스 소개, Google 로그인, **미리보기 둘러보기** 진입 |
| 온보딩 | — | `InviteOnboardingModal` / `StravaPromptModal` | 이메일 1회용 초대코드 발급/인증 → 크루장 승인 대기 → Strava 연동(또는 권한 재연동) 안내 |
| 메인 1 | `overview` | **오버뷰** | 시즌 요약 KPI 4종(내 크루 총 합산), 거리/고도 목표 진행률·연말 성공 가능성(종료 시즌은 성공/실패 배지), 개인 마일스톤 환산(서울-부산·국토종주·남산·에베레스트), 홈 화면 바로가기 배너(모바일) |
| 메인 2 | `granfondo` | **그란폰도** | 대회 목록/상세, 코스별 RSVP·목표 완주시간 등록, 대회 당일 Strava 기록 자동 매칭 결과, 관리자 대회 등록/승인 |
| 메인 3 | `compare` | **비교·리듬** | 3개 서브탭: ① `style`(라이더 DNA 6축, 월/주 볼륨, 야외 vs 실내 비중) ② `rhythm`(잔디 캘린더, 골든타임 매트릭스, 계절 전환, 최장 스트릭/모멘텀) ③ `synergy`(목표 달성률, 합동 라이딩 시너지, 추월 레이더) |
| 메인 4 | `engine` | **엔진** | 3개 서브탭: ① 파워 엔진(NP·IF·VI·W/kg·CTL/ATL/TSB) ② 심박 강도(심박존 분포·한계수) ③ 엔진 성장(파워 EF·스피드-심박 EF 추이) |
| 메인 5 | `crew` | **내 크루** | 비교 대상 크루원 선택(최대 9명, 본인 외 선택 저장), 연도별 함께 탄 횟수·Strava 연동 상태 표시, 정렬(`선택됨 우선` → `함께 탄 순` → `가입 순` 등) |
| 설정 | `myride` | **설정** (헤더 톱니바퀴) | 연도별 목표 설정, 신체·센서(FTP·최대심박·체중) 및 날짜별 변화 이력, 공유/스트라바 자동 요약 토글, Strava 연동 관리, 홈 화면 추가(모바일), 모바일 글꼴 크기(`작게`/`크게`), 공지사항 아카이브, 크루장 전용(가입 승인·크루원 관리·앱 업데이트/강제 로그아웃 정책) |
| 공용 오버레이 | — | Drawer / Modal | `GlossaryDrawer`(지표 사전), `MetricInfoModal`(지표 `(i)` 도움말), `FeedbackDrawer`(개선 제안·투표 게시판), `NoticeModal`(공지 팝업), `HomeScreenGuideModal`(모바일 PWA 설치 안내) |

### 1.3 현재 배포 상태
- **프로덕션 URL**: `https://rcl2027.cloud.run` (커스텀 도메인 매핑)
- **Cloud Run 기본 URL**: `https://rcl-dashboard-746216542767.asia-south1.run.app`
- **Cloud Run 리비전**: `rcl-dashboard-00072-kvb` (`v0.91.9b`, 트래픽 100%, `asia-south1`)
- **GitHub 저장소**: `main` 브랜치 최신 커밋 `9ba39d7` 동기화 완료
- **PWA 지원**: `public/manifest.webmanifest` + `public/sw.js` (`Cache-Control: no-store` 서빙)

---

## 2. 기술 스택 및 아키텍처

### 2.1 프레임워크 및 라이브러리
| 영역 | 기술 스택 | 비고 |
| --- | --- | --- |
| 프론트엔드 | React `19`, TypeScript `5.7+`, Vite `6`, Tailwind CSS `4` (`@tailwindcss/vite`) | SPA, `dist/` 정적 번들 빌드 |
| 시각화 / 아이콘 | Apache ECharts `5.6` (`echarts` 별도 청크 분리), `lucide-react` | `EChartBox.tsx` 래퍼 컴포넌트 |
| 백엔드 | Node.js `22` (ESM), Express `5` (`server.js`) | 정적 파일 서빙 + REST API + Strava OAuth/Webhook 단일 서버 |
| 패키지/빌드 도구 | Bun (`bun install`, `bun run build`) | 배포 시 프로덕션 의존성(`express`, `firebase-admin`, `nodemailer`)만 포함 |
| 인증 | Firebase Authentication (Google Sign-In) | 클라이언트는 ID Token 발급, 서버는 `firebase-admin/auth`로 매 요청 검증 |
| 데이터베이스 | Cloud Firestore (Enterprise/Named DB: `rcl-2027-db`) | 클라이언트는 실시간 구독/읽기 위주, 주요 쓰기는 Express Admin SDK 경유 |
| 이메일 발송 | Nodemailer (`server/emailInvite.js`) | Gmail App Password 기반 초대코드·관리자 승인 요청 메일 발송 |

### 2.2 상태 관리 및 클라이언트 영속성
- 별도 외부 상태 라이브러리(Redux/Zustand 등) 없이 **`src/App.tsx` 중심 React State + Firestore 실시간/조회 동기화** 구조 사용
- `localStorage` 키 용도:
  - 사용자 UI 설정(유지 대상): 테마(`light`/`dark`), 모바일 글꼴 크기(`small`/`large`), 공지 닫기 상태, 홈 화면 설치 배너 닫기 상태
  - 임시 선택 캐시(`clearEphemeralClientState`로 정리 가능): `rcl.compare.selectedUids.*`, `rcl.engine.focusUid.*`, `rcl.preview.crewSelection`
  - 버전/세션 정책: `rcl.storageSchemaVersion`, `rcl.lastLoginAt.{uid}`

### 2.3 Firestore 컬렉션 구조 및 데이터 저장 원칙
| 컬렉션 | 문서 ID | 접근/쓰기 주체 | 저장 내용 |
| --- | --- | --- | --- |
| `users` | `{uid}` | 읽기: 승인 크루원 / 쓰기: **서버 전용** | PII 제외 프로필, 역할, 목표(`goals2027`, `goalsByYear`), 공유 설정(`shareInCrew`, `shareWkg`, `autoPostStravaDescription`), 선택 크루(`selectedCrewUids`), Strava 연동 메타 |
| `userPrivateSettings` | `{uid}` | 읽기: **본인 전용** / 쓰기: 서버(주로) 및 규칙상 본인 | 비공개 신체·센서 파라미터(`weightKg`, `ftpWatts`, `maxHr`, `history[]`, `stravaProfileWeightKg`, `stravaProfileFtpWatts`) |
| `stravaTokens` | `{uid}` | **서버 전용** (클라이언트 전면 차단) | Strava OAuth2 `accessToken`, `refreshToken`, `expiresAt`, `scope`, `athleteId`, `needsReauth` |
| `crewInvites` | `{code}` | **서버 전용** | 1회용 이메일 초대코드, 만료시각, 사용 여부 |
| `seasonSummaries` | `{year}_{uid}` (`2025_`, `2026_`, `2027_`) | 읽기: 승인 크루원 / 쓰기: **서버 전용** | 서버 메모리 집계 결과(`totals`, `rhythm`, `sensor`, `indoorOutdoor`, `monthly`, `weekly`, `daily`, `rideSessions` 경량 지문) — **원본 GPS 경로 비저장** |
| `granFondos` | `{eventId}` | 읽기: 승인 크루원 / 쓰기: 서버(관리자) | 대회 정보 및 코스 목록 |
| `granFondoRsvps` | `{eventId}_{uid}` | 읽기: 승인 크루원 / 쓰기: 본인 | 참가 여부, 선택 코스, 목표 완주시간 |
| `granFondoResults` | `{eventId}_{uid}` | 읽기: 승인 크루원 / 쓰기: 서버 | 대회 당일 매칭된 라이딩 결과 요약 |
| `featureRequests` | `{requestId}` | 읽기: 승인 크루원 / 쓰기: 서버 | 개선 제안 게시판 항목, 추천(`upvoterUids`), 관리자 상태/메모 |
| `appConfig` | `runtime` | 읽기: 서버 `/api/app-meta` / 쓰기: 서버(관리자) | 최소 지원 버전(`minSupportedVersion`), 강제 로그아웃 기준시각(`forceLogoutBefore`), 업데이트 안내 문구 |

> **원본 비저장 원칙**: Strava 활동 원본 리스트와 상세 GPS 폴리라인은 DB에 저장하지 않으며, `syncStravaForUid` 수행 시 서버 메모리에서 2025·2026·2027 시즌 요약만 집계한 뒤 폐기합니다.

### 2.4 외부 API 및 웹훅 연동
- **Strava API v3**:
  - OAuth Scope: `read,profile:read_all,activity:read_all,activity:write`
  - 주요 호출 엔드포인트:
    - `POST /oauth/token` (토큰 발급/갱신)
    - `GET /api/v3/athlete` (프로필·자전거·체중·**FTP** 추출)
    - `GET /api/v3/athletes/{id}/stats` (통산 라이딩 통계)
    - `GET /api/v3/athlete/activities` (페이지네이션, 2025-01-01 이후 활동 집계)
    - `GET /api/v3/activities/{id}` 및 `PUT /api/v3/activities/{id}` (신규 활동 상세 조회 및 RCL 요약 설명 자동 추가)
- **Strava Push Webhook**:
  - 검증 엔드포인트: `GET /api/strava/webhook` (`hub.challenge` 응답)
  - 수신 엔드포인트: `POST /api/strava/webhook` (즉시 `200 OK` 반환 후 비동기 처리)
    - `athlete` 권한 해제(`authorized === 'false'`) → `purgeUserStravaData(uid)` 즉시 삭제
    - `activity` `create`/`update`/`delete` → `syncStravaForUid(uid)` 실행
    - `activity` `create` 시 → `maybeAppendRclDescriptionToActivity(uid, object_id)`로 RCL 요약 자동 추가
  - 현재 운영 구독 상태: **활성** (Subscription ID `406750`, Callback `https://rcl2027.cloud.run/api/strava/webhook`)
- **백엔드 주요 API 라우트 (`server.js`)**:
  - 상태/정책: `GET /api/health`, `GET /api/app-meta`, `POST /api/admin/app-policy`
  - 인증/온보딩/관리자: `POST /api/auth/bootstrap`, `POST /api/invites/request-self`, `POST /api/invites/redeem`, `GET /api/admin/pending-users`, `POST /api/admin/users/:uid/(approve|reject)`, `DELETE /api/admin/users/:uid`
  - 개인 설정: `PUT /api/me/profile`, `PUT /api/me/private-settings`
  - 그란폰도/게시판: `POST/DELETE /api/granfondos`, `POST /api/granfondos/:id/(approve|reject)`, `POST /api/feedback`, `POST /api/feedback/:id/vote`, `PATCH /api/feedback/:id`
  - Strava: `GET /api/strava/connect-url`, `GET /api/strava/callback`, `POST /api/strava/sync`, `POST /api/strava/auto-refresh`, `POST /api/strava/disconnect`, `GET/POST /api/strava/webhook`

### 2.5 배포 환경 및 환경변수 목록 (값 제외)
- **호스팅**: Google Cloud Run (`--no-build --base-image=nodejs22 --run-upload`, region `asia-south1`, public unauthenticated HTTP 진입 + API 레벨 Firebase ID Token 인증)
- **서버 환경변수명**:
  - 런타임/일반: `PORT`, `K_SERVICE`, `APP_PUBLIC_URL`, `ADMIN_EMAILS`, `FIREBASE_SERVICE_ACCOUNT_JSON` (Cloud Run에서는 ADC 자동 사용)
  - Strava 연동: `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` (Secret Manager 참조), `STRAVA_STATE_SECRET`, `STRAVA_WEBHOOK_VERIFY_TOKEN`
  - 메일 발송: `GMAIL_USER`, `GMAIL_APP_PASSWORD` (Secret Manager 참조)

---

## 3. 핵심 도메인 로직

### 3.1 주요 계산식 및 비즈니스 규칙
| 도메인 | 구현 위치 | 핵심 공식 및 규칙 |
| --- | --- | --- |
| **시즌 목표 성공 가능성** | `src/utils/goalProbability.ts`, `server/stravaDescription.js` | 진행 중 시즌(KST 기준 1월 1일~오늘 `d`일, 총 `D`일)에 대해 **14일 베이지안 평활 일평균 페이스** `v_adj = (A + G*(14/D)) / (d + 14)` → 연말 예상 `P_adj = A + v_adj*(D - d)`, `R = P_adj / G`, 불확실성 `sigma = 0.15 + 0.35*(1 - d/D)`, `Prob = clamp(1, 99, round(100 / (1 + exp(-1.7*(R - 1)/sigma))))`. 달성 시 100%, 실적 0은 0%(UI '알수없음'), 종료 시즌은 성공/실패로 판정 |
| **라이더 성향/역량 (DNA 6축)** | `src/utils/riderClass.ts` | 6개 클래스: `CLMB`, `PCH`, `ALLR`, `TTST`, `RSPT`, `TSPT`. **크루 비교와 무관한 개인 절대 기준치** 사용(연간 보정거리 `6,000km`, 획득고도 `60,000m`, 활동일 `120일` × 시즌 경과율 `getSeasonProgressFactor`). `ability` 6축 평균 대비 편차로 `tendency = clamp(58 + (v - mean)*2.1, 18, 100)` 산출 |
| **합동 라이딩 판정** | `src/utils/coRiding.ts` | 단순 같은 날 라이딩 배제. `rideSessions` 시공간 지문 기반: ① 실내/야외 일치 ② 최소 10분 이상 겹침 ③ 실내는 시작 ±5분·겹침 ≥20분·거리비 ≥85% ④ 야외는 겹침 ≥20분(또는 짧은 라이딩 45%↑) + 출발지 Haversine ≤5km(±45분) 또는 ≤20km(겹침 ≥40분 & Strava `athleteCount > 1` & 거리비 ≥45%). 위치 미제공 시 `athleteCount > 1` + ±15분 + 겹침 ≥30분 + 거리비 ≥75% |
| **크루 선택 제한 규칙** | `src/views/MyCrewTab.tsx`, `src/App.tsx` | 2025년 이후 누적 합동 라이딩 횟수가 0회인 Strava 연동 크루원은 비교 선택 불가(토스트 안내). Strava 미연동 크루원은 선택 가능하나, 추후 연동 후 합동 0회로 판명되면 자동 선택 해제(단, `liveSummariesLoaded` + `rideSessions` 확인 후 안전 실행) |
| **날짜별 신체·센서 이력 & FTP 자동 추출** | `server/stravaAggregator.js`, `server.js` | 과거 활동 날짜 이하 가장 최신 이력의 `weightKg`, `ftpWatts`, `maxHr`를 적용해 W/kg·IF·심박존 왜곡 방지. 동기화 시 `GET /api/v3/athlete`의 `ftp`를 자동 추출해 수동 FTP가 비어 있으면 즉시 채우고 집계에 반영(수동 입력값 우선 보존) |
| **Strava 활동 설명 자동 추가** | `server/stravaDescription.js`, `server.js` | 신규 활동 생성 웹훅 시 기존 설명 보존 + 하단에 RCL 요약 추가. **민감 수치(`체중`, `W/kg`, `원본 FTP`) 절대 미포함**, 미보유 센서 항목 생략, `rcl2027.cloud.run`/`[RCL`/`RCL · RideCrew League` 포함 시 중복 방지. 상태 기준: `VI`(≤1.05 항속·TT형 / ≤1.14 밸런스형 / 초과 공격형), `IF`(<0.65 리커버리 / <0.75 지구력 / <0.85 템포 / <0.95 역치·스위트스팟 / 이상 한계 돌파), `EF`(평균 대비 ±3% 기준 효율 상승 ▲ / 평소 수준 / 피로 주의 ▼), `모멘텀`(≥1.2 급상승 / ≥0.8 안정 / 미만 휴식), 에너지 환산(`국밥 = kcal/650`, `치킨 = kcal/1800`) |
| **3단계 앱 업데이트 정책** | `src/utils/appPolicy.ts`, `server.js` | `GET /api/app-meta` 기반: ① 신규 버전 감지 시 새로고침 배너 ② `minSupportedVersion` 미만 시 필수 업데이트 안내 ③ `forceLogoutBefore` 이전 로그인 세션은 강제 로그아웃 + 임시 캐시 정리 |

### 3.2 핵심 데이터 흐름
1. **인증·초기화**: Google Sign-In → `POST /api/auth/bootstrap` (권한/승인 상태·Strava 재연동 필요 여부 확인) → 승인 크루원은 Firestore `users`, `seasonSummaries`, `userPrivateSettings`, `granFondos` 등 로드
2. **자동 새로고침**: 앱 진입 시 `POST /api/strava/auto-refresh` (15분 쿨다운, 1회 최대 3명: 본인 우선 + 가장 오래된 크루원 순)로 백그라운드 동기화
3. **실시간 업로드 흐름**: 라이더가 Strava에 라이딩 업로드 → Strava Push Webhook (`POST /api/strava/webhook`) → 즉시 `200 OK` 응답 → 비동기로 `syncStravaForUid` (프로필 체중/FTP 추출 → 2025·2026·2027 메모리 집계 → `seasonSummaries` 갱신) → `maybeAppendRclDescriptionToActivity` (상세 조회 → 요약 포맷 → `PUT /api/v3/activities/{id}`)

### 3.3 핵심 파일 및 컴포넌트 목록
- **서버 (`server.js`, `server/`)**:
  - `server.js`: Express 앱, Auth/Crew/Admin 미들웨어, 전체 REST API 및 Webhook 오케스트레이션
  - `server/stravaAggregator.js`: 2025~2027 시즌 통계·월/주/일 버킷·골든타임·파워/심박/CTL·ATL·TSB·그란폰도 매칭 집계 엔진
  - `server/stravaDescription.js`: Strava 활동 설명 자동 요약 포맷터 및 중복 방지 로직
  - `server/emailInvite.js`: 초대코드 및 크루장 승인 요청 이메일 발송 모듈
- **프론트엔드 핵심 (`src/`)**:
  - `src/App.tsx`: 전역 상태, 인증/온보딩/정책 체크, 라이브 vs 미리보기 데이터 병합, 탭 라우팅
  - `src/components/Shell.tsx`: 상단 헤더(시즌 전환·알림/게시판·지표사전·설정), 모바일 하단 네비게이션, 당겨서 새로고침(Pull-to-Refresh)
  - `src/views/`: `OverviewTab.tsx`, `GranFondoTab.tsx`, `CompareRhythmTab.tsx`, `EngineTab.tsx`, `MyCrewTab.tsx`, `MyRideTab.tsx`
  - `src/utils/`: `goalProbability.ts`, `riderClass.ts`, `coRiding.ts`, `appPolicy.ts`, `formatTime.ts`, `riderColors.ts`
  - `src/data/`: `metricsGlossary.ts`(지표 사전), `notices.ts`(공지사항), `mock2027Data.ts`(미리보기 가상 크루 데이터)

---

## 4. 확정된 결정 사항(Decisions)과 제약 조건

### 4.1 보안 및 개인정보 원칙
- **민감 생체정보 격리**: `weightKg`, `ftpWatts`, `maxHr`, `history`, `stravaProfileWeightKg`, `stravaProfileFtpWatts`는 본인만 읽을 수 있는 `userPrivateSettings/{uid}`에만 저장하며, 공개 `users/{uid}` 문서에는 절대 저장하지 않음.
- **W/kg 선택 공유(Opt-in)**: `shareWkg`가 `true`일 때만 계산 결과인 `W/kg`를 크루 요약에 노출하며 체중 원본은 비공개 유지.
- **Strava 공개 설명 보호**: 자동 추가되는 Strava 활동 설명에는 `체중`, `W/kg`, `원본 FTP`를 절대 기재하지 않음.
- **Strava 토큰·초대코드 격리**: `stravaTokens`, `crewInvites`는 Firestore Rules에서 클라이언트 읽기/쓰기를 전면 차단하고 서버 Admin SDK만 접근.
- **원본 활동·GPS 비저장 & 연동 해제 시 즉시 삭제**: 원본 GPS 경로는 저장하지 않으며, 연동 해제 또는 Strava Deauth 웹훅 수신 시 `purgeUserStravaData`로 토큰·요약·결과를 즉시 삭제.
- **관리자 권한 제어**: `users`, `seasonSummaries`, `granFondos`, `granFondoResults`, `featureRequests`의 모든 쓰기는 클라이언트 직접 쓰기를 차단하고 Express 서버에서 Firebase ID Token + 역할(`requireCrew`, `requireAdmin`) 검증 후 수행.

### 4.2 과금 및 요금제 스펙
- **GCP 프로젝트 유형**: Customer-Owned Project (`BYOP`, 표준 유료 결제 연결 프로젝트) — Cloud Run, Cloud Firestore(`rcl-2027-db`), Secret Manager 사용
- **세부 과금/예산 한도 및 Strava API 쿼터 증설 여부**: **미정/미확인** (코드/설정에 명시된 예산 상한이나 Strava 상용 쿼터 계약 정보 없음. Strava 기본 API 한도는 15분 200회 / 일 2,000회 기준으로 `auto-refresh` 쿨다운 15분·회당 최대 3명 안전장치 적용)
- **서비스 요금제(사용자 과금)**: 개인 개발자가 운영하는 **무료 크루 서비스** (공지사항 및 UI 기준)

### 4.3 주요 기술적 트레이드오프 및 정책 결정
- **버전 규칙**: 2자리 마이너·패치(앞자리 0 생략) + 말미 알파벳(`b`) 형식 유지 (`v0.91.3b` → … → `v0.91.9b`, 배포마다 패치 +1, 최대 `.99`까지).
- **미리보기 동기화 원칙**: 실서비스에 반영되는 UI·지표·사전 변경사항은 비로그인 **미리보기 모드**에도 동일하게 동작하도록 유지.
- **Strava 이미지 업로드 불가 대응**: Strava 공개 API는 활동 사진/카드 이미지 업로드를 지원하지 않으므로, 모바일 줄바꿈에 최적화한 텍스트 요약(`B안 확장형`)을 활동 설명 하단에 추가하는 방식으로 확정.
- **Strava 자동 요약 기본값 ON**: 신규·기존 사용자 모두 `autoPostStravaDescription !== false`를 기본 ON으로 처리하며, 기존 연동자는 1회 `activity:write` 권한 재연동 후 즉시 적용.
- **FTP 자동 추출 1단계(A안) 우선 적용**: API 쿼터 부담이 0인 `GET /api/v3/athlete` 프로필 `ftp` 추출을 우선 적용하고, 스트림 기반 eFTP 추정(B안)은 보류.
- **개인 기준 vs 크루 기준 분리**: 오버뷰의 마일스톤 환산 및 `riderClass.ts`의 성향·역량(DNA 6축)은 크루 구성 변화에 흔들리지 않도록 **개인 기록 절대 기준**으로 계산.
- **모바일 UX 불변식**: 모바일 글꼴 크기 토글(`작게` 기본 / `크게`)은 모바일 뷰포트에만 적용, Pull-to-Refresh는 `overscroll-behavior-y: none` + `touchmove passive: false`로 제어, `sw.js`는 `no-store` 헤더로 캐시 고착 방지.

---

## 5. 현재 이슈 및 다음 작업 (Backlog)

### 5.1 확인된 기술 부채 / 잠재 이슈
1. **`firestore.rules` 및 `firebase-blueprint.json` 스키마 동기화 필요**:
   - `firestore.rules`의 `isValidUserPrivateSettings` 허용 필드는 `['ownerId', 'weightKg', 'ftpWatts', 'maxHr', 'updatedAt']`만 정의되어 있으나, 서버(`server.js` Admin SDK)는 `history`, `stravaProfileWeightKg`, `stravaProfileFtpWatts`도 함께 저장 중. 현재는 서버 Admin SDK 경유라 정상 동작하지만, 문서/규칙 정합성 유지를 위해 규칙·블루프린트(`appConfig/runtime`, `autoPostStravaDescription` 등 포함) 동기화 권장.
2. **프론트엔드 번들 청크 크기 경고**:
   - `vite build` 시 `index-*.js` (~1.12 MB) 및 `echarts-*.js` (~1.04 MB)가 500 kB 경고를 발생시킴. 탭 단위 `React.lazy` 코드 스플리팅 및 ECharts 트리셰이킹(사용 차트 모듈만 import) 검토 필요.
3. **대형 단일 파일 리팩토링 대상**:
   - `src/App.tsx` (약 2,390줄), `server.js` (약 1,860줄), `src/views/MyRideTab.tsx` (약 1,780줄)에 다수 책임이 집중되어 있어 도메인별 라우터/훅/서브컴포넌트 분리 권장.
4. **자동화 테스트 스위트 부재**:
   - `package.json`에 단위/통합 테스트 스크립트가 없어 현재 `tsc --noEmit`, `vite build`, 일회성 스모크 스크립트, 브라우저 수동 검증에 의존 중. 핵심 도메인 유틸(`goalProbability`, `riderClass`, `coRiding`, `stravaDescription`, `stravaAggregator`) 회귀 테스트 구축 권장.

### 5.2 운영 및 제품 백로그 (추가 검토 가설)
- **기존 크루원 Strava 재연동 완료율 확인**: `v0.91.8b`에서 추가된 `activity:write` 권한 확보를 위해 기존 연동자의 1회 재연동 전환 여부 모니터링 필요.
- **eFTP 자동 추정(B안) 도입 검토**: Strava 프로필에 FTP가 비어 있는(`null`) 파워미터 라이더 비중이 높을 경우, 최근 90일 고강도 라이딩 스트림(20분 최고 파워 × 0.95) 기반 추정 FTP 자동 제안 기능 검토.
- **크루 규모 확대 시 Strava API 쿼터 및 Cloud Run 스케일링**: 현재 `auto-refresh`는 회당 최대 3명·15분 쿨다운으로 보호 중이나, 활성 크루원 증가 시 Webhook 의존도 강화 및 Cloud Run `min-instances`/동시성 튜닝 검토 필요 (`미정/미확인`: 목표 크루원 상한).
- **비교/엔진 지표 사전(`metricsGlossary.ts`) 지속 동기화**: 향후 Strava 자동 요약 지표(`VI`/`IF`/`EF` 상태 기준, `국밥·치킨` 에너지 환산 등)를 앱 내 지표 사전에도 노출할지 여부 검토.
