# RCL 2.0 통합 기획안 — 퍼블릭 멀티 크루 · RunCrew League · 네이티브 앱

- **기준 버전**: v0.91.9b (RideCrew League 단일 폐쇄형 웹앱 기반 확장)
- **목표 비전**: 하나의 RCL 계정과 Strava 연동으로 **🚴 RideCrew League**와 **🏃 RunCrew League**를 모두 지원하며, 누구나 크루를 개설·참여할 수 있는 **퍼블릭 멀티 크루 · 듀얼 스포츠 네이티브 플랫폼**으로 진화

---

## 1. 확정된 핵심 정책 (Decisions)

기획 검토를 통해 확정된 4가지 핵심 운영 정책입니다.

| 항목 | 확정 정책 | 구현 및 UX 반영 기준 |
| :--- | :--- | :--- |
| **크루 소속 방식** | **다중 크루 동시 소속 허용** | 1명의 사용자가 여러 개의 사이클링 크루·러닝 크루에 동시에 소속 가능 (예: 사이클 크루 A + 러닝 크루 B + 사내 러닝 크루 C) |
| **비교 크루원 선택** | **종목별(및 크루별) 분리 저장** | 라이딩 비교 크루원 목록과 러닝 비교 크루원 목록을 독립적으로 저장 (`selectedPeersByCrew[crewId][sport]`) |
| **앱 진입 시 종목 선택** | **매번 종목 선택 카드 노출** | Ride·Run 두 종목 모두 ON인 사용자는 앱 실행 시마다 `[🚴 RideCrew | 🏃 RunCrew]` 선택 카드를 먼저 노출 (진입 후 헤더 토글로도 언제든 전환 가능) |
| **러닝 장거리(LSD) 기준** | **10km 이상** | 입문·데일리 러너까지 폭넓게 포괄하도록 10km 이상 러닝을 LSD로 집계 (풀 42.2km / 하프 21.1km / 10K 카운트와 연계) |

---

## 2. 브랜드 & 컬러 시스템 (Ride vs Run)

기존 RideCrew League의 레이아웃·정보 밀도·인터랙션을 유지하면서 종목 전환 시 CSS 토큰(`--brand`, `--brand-soft`, 차트 팔레트)만 스위칭합니다.

| 항목 | 🚴 RideCrew League (기존) | 🏃 RunCrew League (신규) |
| :--- | :--- | :--- |
| **영문 풀네임** | RideCrew League | **RunCrew League** |
| **메인 브랜드 컬러 (Light)** | `#FC4C02` (Strava Orange) | **`#2563EB` (Cobalt Blue)** |
| **메인 브랜드 컬러 (Dark)** | `#FF5A1F` (Bright Orange) | **`#3B82F6` (Electric Blue)** |
| **보조 포인트 / 소프트 배경** | `rgba(252, 76, 2, 0.10)` | **`rgba(37, 99, 235, 0.12)`** · 보조 Cyan `#0EA5E9` |
| **잔디 캘린더 히트맵** | 오렌지 5단계 그라데이션 | **스카이 → 코발트 → 딥블루 5단계 그라데이션** |
| **헤더 브랜딩** | 통합 RCL 아이콘 + `RIDE` 뱃지 | 통합 RCL 아이콘 + `RUN` 블루 뱃지 / `[🚴 ⇄ 🏃]` 원클릭 전환 |

---

## 3. 사용자 여정 및 종목 활성화 플로우

### 3.1 퍼블릭 오픈 온보딩 & 진입 흐름
1. **로그인 / 미리보기**: Google Sign-In, Apple Sign-In(iOS 필수), 또는 비로그인 미리보기(가상 라이더 + 가상 러너 8명) 진입
2. **크루 온보딩 (퍼블릭 대응)**: 로그인 직후 `[공개 크루 둘러보기 / 초대코드 입력 / 새 크루 만들기 / 개인 모드로 시작]` 중 선택 가능
3. **Strava 공통 연동 (1회)**: 기존 OAuth Scope(`read,profile:read_all,activity:read_all,activity:write`)로 Ride + Run 동시 집계 (추가 API 쿼터 소모 0회)
4. **앱 실행 시 종목 선택**:
   - `hasRideRecords` 및 `hasRunRecords`를 `GET /api/v3/athletes/{id}/stats`와 `activities` 응답으로 자동 판별
   - 기록이 0건인 종목은 카드 비활성화(잠금) 및 안내 문구 표시
   - **두 종목 모두 ON인 경우 앱을 열 때마다 항상 종목 선택 카드 노출** (1개만 ON인 경우 해당 종목으로 즉시 직행)
5. **크루 스위처**: 대시보드 상단에서 현재 종목에 해당하는 소속 크루를 자유롭게 전환 (예: 러닝 모드에서 소속 러닝 크루 A ⇄ B 전환)

---

## 4. RunCrew League (🏃) 도메인 설계

### 4.1 집계 범위 및 기존 v0.91.9b 코드 정합성 통일
- **대상 활동 타입**: `Run` (로드 러닝), `TrailRun` (트레일 러닝), `VirtualRun` (트레드밀·실내 러닝)
- **시즌 범위 통일**: 기존 Ride와 동일하게 **2025·2026·2027 3개 시즌**(`run_2025_{uid}` ~ `run_2027_{uid}`, `runGoalsByYear`) 동시 지원
- **합동 러닝 판정 분기 (`coRiding.ts`)**: 러닝 속도와 이동 반경을 반영해 출발지 Haversine 반경 **500m~1km**, 시작 시각 **±15분**, 겹침 **≥15분** 등 러닝 전용 시공간 지문 기준 적용
- **Strava 활동 설명 자동 추가 (`stravaDescription.js`)**: 신규 러닝 업로드 웹훅 시 기존 설명 하단에 RCL 러닝 요약(평균 페이스, GAP, 양발 케이던스, 보폭, Pace-HR EF 상태, 모멘텀, 국밥·치킨 환산) 자동 추가 (**체중·원본 생체정보 절대 미포함**)
- **지표 사전 & 미리보기 동기화**: `metricsGlossary.ts`에 러닝 전용 지표 추가 및 가상 러너 8명 목업 데이터 구축

### 4.2 러닝 전용 핵심 지표
- **Tier 1 (기본 볼륨 & 마일스톤)**: 시즌 누적 거리(km), 획득고도(m), 실제 달린 시간, 총 러닝 횟수, 평균 페이스(`5'18"/km`), 최고 순간 페이스, 최장 러닝, 1회 평균 거리, 풀코스(42.2km)/하프(21.1km) 환산, 남산/삼막사/에베레스트 고도 환산
- **Tier 2 (스타일 · 리듬 · 시너지)**: 업힐 밀도(m/km), 업힐 보정 거리, 고도 보정 페이스(GAP 근사), **장거리(LSD 10km↑) 비중**, 풀/하프/10K 완주 카운트, 휴식·신호 대기 비율, 러닝 에딩턴 수(E), 출석일수·스트릭·4주 모멘텀·주말 편중도, 골든타임(새벽/주간/야간런), 합동 러닝 & 추월 레이더
- **Tier 3 (엔진 & 장비)**: 평균 케이던스(양발 `average_cadence × 2` spm), 평균 보폭 추정(m), 심박 Zone(Z2/Z3/Z4+) 및 한계 세션, Relative Effort(`suffer_score`), 유산소 효율 지수(Pace-HR EF & MIP), 소모 에너지 환산(국밥 650kcal / 치킨 1,800kcal), 러닝 파워(선택), **주력 러닝화 마일리지(`athlete.shoes[]`) 및 600~800km 교체 알림**

### 4.3 러너 클래스 6축 레이더 (개인 절대 기준)
1. ⛰️ **트레일러너 (TRL)** — 업힐 밀도 · 획득고도 · 산악 내성
2. 🏅 **마라토너 (MRTH)** — 장거리(LSD 10km↑/하프/풀) 비중 · 최장 러닝 · 꾸준한 주간 볼륨
3. 🧭 **올라운더 (ALLR)** — 업힐 보정 거리 · 출석일수 · GAP 균형
4. ⏱️ **템포 크루저 (TMPO)** — 일정한 고속 항속 · 낮은 휴식 비율 · Z3 심박 지속력
5. 🚀 **스피드스터 (SPDR)** — 평균/최고 페이스 · 높은 케이던스 & 보폭 효율
6. 🔥 **인터벌 파이터 (INTV)** — 단거리 고강도 · Z4+ 한계 세션 · 높은 노력도 밀도

### 4.4 5대 메인 탭 1:1 매핑
| 탭 | 🚴 RideCrew League | 🏃 RunCrew League |
| :--- | :--- | :--- |
| **1. 오버뷰** | 크루/내 KPI 4종, 목표 성공 가능성, 마일스톤, 리더보드 | 대표 마라톤 D-Day 배너, 러닝 KPI 4종, 누적 시계열, **7관왕 리더보드** (거리·업힐·종합볼륨·에딩턴·꾸준함·**마라톤/LSD(10km↑)**·엔진성장 MIP) |
| **2. 대회** | **그란폰도** (코스별 RSVP, 목표시간, 당일 자동 매칭) | **마라톤** (풀/하프/10K RSVP, 8주 준비도 채점, 완주 기록 자동 매칭, 공식 대회 vs 크루 자체 대회 지원) |
| **3. 비교·리듬** | 라이더 DNA 6축, 잔디·골든타임, 합동 라이딩·추월 레이더 | 러너 DNA 6축, 블루 잔디·골든타임, 합동 러닝·마일스톤·목표 달성률·추월 레이더 |
| **4. 엔진** | 파워 엔진(NP/IF/VI/W/kg/CTL), 심박 강도, 파워·스피드 EF | **주법·페이스**(케이던스·보폭·GAP·에너지), **심박 강도**(Relative Effort·심박존), **엔진 성장**(Pace-HR EF·MIP) |
| **5. 내 크루** | 소속 사이클 크루원 비교 선택(최대 9명), 자전거·구력 | 소속 러닝 크루원 비교 선택(**종목·크루별 분리 저장**), 주력 러닝화·구력·러닝 9칸 지표 |

---

## 5. 퍼블릭 멀티 크루 아키텍처 & Firestore 스키마

단일 크루 전제 구조에서 **멀티 테넌시(Multi-Tenancy)** 구조로 무손실 확장합니다.

| 컬렉션 | 문서 ID | 핵심 필드 및 변경 사항 |
| :--- | :--- | :--- |
| **`crews`** *(신규)* | `{crewId}` | `name`, `sportType` (`'ride' \| 'run' \| 'both'`), `visibility` (`'public' \| 'invite_only'`), `region`, `ownerUid`, `invitePolicy`, `allowZeroCoRideCompare` |
| **`crewMemberships`** *(신규)* | `{crewId}_{uid}` | `crewId`, `uid`, `role` (`'owner' \| 'manager' \| 'member'`), `status` (`'pending' \| 'approved'`), `joinedAt` — **1인 다중 크루 동시 소속 지원** |
| **`users`** *(확장)* | `{uid}` | 개인 전역 정보 유지 + `availableSports`, `enabledSports`, `activeCrewIdBySport`, `selectedPeersByCrew` (종목·크루별 분리), `runGoalsByYear`, `stravaShoes`, `stravaShoesKm`, `stravaFirstRunAt`, `stravaAllTimeRuns`, `stravaAllTimeRunDistanceKm` |
| **`userPrivateSettings`** *(동기화)* | `{uid}` | `weightKg`, `ftpWatts`, `maxHr`, `history[]`, `stravaProfileWeightKg`, `stravaProfileFtpWatts` — **`firestore.rules` 허용 필드 동기화 필수** |
| **`seasonSummaries`** *(확장)* | `{year}_{uid}`, `run_{year}_{uid}` | 개인 종목별 집계는 1회만 저장해 중복 방지. Firestore Rules에서 **같은 승인 크루 멤버에게만 읽기 허용** |
| **`events`** (`granFondos` 확장) | `{eventId}` | `sport` (`'ride' \| 'run'`), `scope` (`'global' \| 'crew'`), `crewId` 추가 (공식 대회 vs 크루 자체 대회 분리) |
| **`fcmTokens`** *(신규)* | `{uid}_{deviceId}` | 네이티브 앱 푸시 알림용 디바이스 토큰 및 알림 수신 설정 |
| **`reports`** *(신규)* | `{reportId}` | 퍼블릭 앱 심사(UGC) 대응용 크루/게시글/사용자 신고 및 차단 기록 |

---

## 6. 인프라 · 기술 부채 · 네이티브 앱 제작 요건

### 6.1 선행 기술 부채 및 인프라 정비
- **대형 파일 분리 & 테스트**: `src/App.tsx`, `server.js`, `src/views/MyRideTab.tsx` 도메인별 라우터·훅 분리 및 핵심 유틸(`goalProbability`, `riderClass`, `coRiding`, `stravaDescription`, `stravaAggregator`) 단위 테스트 구축
- **번들 최적화**: 탭 단위 `React.lazy` 코드 스플리팅 + ECharts 트리셰이킹으로 500kB 청크 경고 해소
- **Strava API 쿼터 증설**: 퍼블릭 오픈 전 Strava Developer Support에 Rate Limit 증설 신청 + `auto-refresh` 비중 축소 및 **Webhook 중심 동기화** 전환
- **이메일 & 리전 개선**: Gmail App Password(Nodemailer) → 트랜잭션 메일 API(Resend/SES 등) 교체, Cloud Run 리전 `asia-northeast3`(서울) 이전 검토

### 6.2 네이티브 앱 전략 (Capacitor 기반 iOS / Android 정식 출시)
기존 React 19 + Tailwind 4 + ECharts 5.6 코드를 90% 이상 재사용하면서 네이티브 레이어만 연결합니다.
- **인증 & 딥링크**:
  - Google 네이티브 로그인 플러그인 전환 (WebView OAuth 차단 대응)
  - **Sign in with Apple 추가** (iOS App Store 필수 요건)
  - Strava OAuth 시스템 브라우저(`ASWebAuthenticationSession` / Chrome Custom Tabs) + Universal Links / App Links 딥링크 복귀
- **API & 계정 삭제**:
  - 프론트엔드 API Base URL 절대 경로 분리 및 `server.js` 앱 오리진 CORS 허용
  - **본인 자진 회원 탈퇴 API(`DELETE /api/me`)** 구현 (모든 크루 탈퇴, Strava 파기, Firestore·Firebase Auth 계정 일괄 삭제)
- **네이티브 전용 기능 & 스토어 심사 대응**:
  - **FCM 푸시 알림**: 라이딩/러닝 웹훅 동기화 완료, 추월 레이더, 마라톤/그란폰도 D-day, **러닝화 600~800km 교체 알림**, 크루 가입 승인
  - **모바일 UX**: Safe Area(`env(safe-area-inset-*)`), Pull-to-Refresh 충돌 방지, 햅틱 피드백, 스토어 강제 업데이트 링크 연동
  - **UGC 안전장치**: 퍼블릭 크루명·공지·대회·게시판 신고/차단 기능, 이용약관·개인정보처리방침 URL, `Powered by Strava` 브랜드 가이드라인 준수

---

## 7. 통합 실행 로드맵

| 단계 | 목표 | 주요 마일스톤 |
| :--- | :--- | :--- |
| **Phase 1. 코어 정비 & 멀티 크루 기반** | 대형 파일 분리 + 멀티 테넌시 전환 | `server.js`/`App.tsx` 분리, 핵심 계산 단위 테스트, `crews`·`crewMemberships` 스키마 및 `firestore.rules` 재설계, 기존 크루 데이터 무손실 마이그레이션, `DELETE /api/me` 구현 |
| **Phase 2. RunCrew 듀얼 모드 완성** | Ride + Run 동시 집계 & 블루 테마 | `stravaAggregator.js` 2025~2027 러닝 동시 집계(LSD 10km 기준), `stravaDescription.js` 러닝 요약, **매번 노출되는 종목 선택 카드**·헤더 전환·블루 테마, RunCrew 5대 탭 & 가상 러너 8명 미리보기 완성 |
| **Phase 3. 퍼블릭 크루 오픈 & 쿼터 확보** | 오픈 크루 플랫폼 운영 체계 구축 | 크루 개설·탐색·초대링크·다중 크루 스위처·크루장 관리 UI, 공식 vs 크루 대회 분리, 트랜잭션 메일 교체, **Strava API Rate Limit 증설 신청**, Webhook 중심 동기화 전환 |
| **Phase 4. 네이티브 앱 패키징 & 출시** | Capacitor iOS/Android 정식 출시 | API/CORS 분리, Google/Apple 네이티브 로그인, Strava 딥링크, FCM 푸시 알림(웹훅·추월·러닝화·대회), UGC 신고/차단, App Store & Google Play 심사 및 정식 출시 |