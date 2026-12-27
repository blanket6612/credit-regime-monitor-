# 크레딧 레짐 사전 게이트키퍼 (Credit Regime Pre-Trade Monitor)

신용 스프레드(미국 하이일드 OAS, 등급 간 양극화), 변동성(VIX 및 선물 기간구조), 한국 외평채 5Y CDS 지표를 기반으로 **매수 버튼을 누르기 전 거시 신용 국면을 판정하고 뇌동매매를 억제**하는 서버리스 정적 웹 터미널입니다.

> **자동주문 배제(Zero Order Execution) · 서버리스(BYOK)**  
> 별도 백엔드나 데이터베이스 없이 브라우저에서 즉시 동작하며, 입력한 FRED API Key·프록시 URL·관심종목 메모는 모두 브라우저 `localStorage`에만 로컬 저장됩니다.

---

## 주요 기능

### 1. 4단계 신호등 레짐 판정 엔진 (`js/regime-engine.js`)
| 신호등 | 레짐명 | 핵심 판정 조건 | 행동 가이드 |
| :---: | :--- | :--- | :--- |
| 🔵 **청색** | **역발상 분할매수 격발** | `HY OAS ≥ 800 bps` **AND** `5D 변화폭 ≤ 0 bps` (피크아웃) | 대기 시드(T-Bill·단기채)를 우량 현물·대표 지수로 3~5회 분할 전환 |
| 🔴 **적색** | **신규 매수 잠금 (Action Lock)** | `HY OAS 450~799 bps` **OR** `HY OAS ≥ 800 & 5D > 0` **OR** `20D RoC ≥ +80 bps` **OR** `한국 5Y CDS ≥ 45 bps` | 기술적 과매도에도 신규 매수·물타기 전면 금지, 현금·단기국채·달러 버퍼 유지 |
| 🟢 **녹색** | **기술적 눌림목 허용** | `HY OAS < 450 bps` **AND** `20D RoC < +80 bps` **AND** `VIX ≥ 25` | 신용 훼손 없는 단기 수급 발작 구간 — 사전 검증된 우량주 눌림목 분할 매수 |
| 🟡 **황색** | **선별 확장 / 과열·양극화 경계** | `HY OAS < 450 bps` **AND** `20D RoC < +80 bps` **AND** `VIX < 25` | 기본 안정 국면 (`< 320 bps` 과열 추격 억제, `CCC−BB ≥ 1,100 bps` 한계기업 배제) |

### 2. 6대 핵심 신용 · 변동성 KPI 계기판
- **미국 하이일드 전체 OAS** (`BAMLH0A0HYM2`): 20거래일 스파크라인 및 구간 게이지 (200~1,100+ bps)
- **등급 간 양극화 격차 (`CCC − BB`)**: `BAMLH0A3HYC − BAMLH0A1HYBB` 산출 및 1,100 bps 침체 경계선 경보
- **20거래일 스프레드 변화 속도 (`20D RoC`)**: 20일 저점 대비 급등폭 추적 (+80 bps 조기잠금 / +100 bps 강제방어)
- **Cboe VIX & 선물 기간구조 (`VIXCLS`)**: 콘탱고/백워데이션 수동 토글 및 원클릭 시장 구조 자동 반영
- **한국 외평채 5Y 주권 CDS & 환노출 가이드**: 내재 부도확률(PD) 추정 및 비헤지 달러 버퍼 비중 권고
- **대기 시드 파킹 금리 참고판**: 미국 3M T-Bill · 미국채 10Y · 한국 국고채 1Y 원클릭 동기화 및 직접 수정

### 3. 4국면 위치 레이더 맵 & 시나리오 시뮬레이터
- 가로축(전체 HY OAS) × 세로축(20D RoC) 2D SVG 레이더 차트 실시간 표시
- **5종 역사적 시나리오 원클릭 프리셋**: 2026.12 양극화 선별 / 2024.08 엔캐리 발작 / 신용경색 초입 / 2020.03 팬데믹 피크아웃 / 과열 안주장
- **6개 핵심 변수 스트레스 테스트 슬라이더**: 조작 즉시 상단 신호등과 행동 가이드 재계산

### 4. 장중 프록시(`HYG`/`IEF`) 듀레이션 보정 & T+1 이중 확인 (`js/proxy-engine.js`)
- FRED 공식 OAS의 T+1 시차를 보완하기 위해 `HYG`(유효듀레이션 3.13년)와 `IEF`(6.90년)의 최근 5일 등락률을 원클릭으로 불러옵니다.
- 순수 신용 잔차 공식을 적용해 단순 국채 금리 하락에 따른 **듀레이션 금리 착시**를 필터링합니다.
  $$\text{Duration-Adjusted Credit Residual} = \Delta\%\text{HYG} - \frac{3.13}{6.90} \times \Delta\%\text{IEF}$$

### 5. 매수 전 5초 강제 점검 브레이크 & 관심종목 차환 리스크 메모장
- 4개 사전 점검 체크리스트 완료 시 통과 배지 점등
- 관심종목별 순현금·2년 내 차환벽 메모, 목표 진입 레짐, 차환 리스크(`LOW` / `MID` / `HIGH`) 관리
- 전체 상태 및 관심종목 **JSON 백업 / 복원** 및 **다크 / 라이트 테마** 전환 지원

---

## 프로젝트 구조

```text
.
├── index.html                  # 메인 단일 페이지 터미널 UI
├── css/
│   └── styles.css              # 테마(다크/라이트) 및 커스텀 스타일
├── js/
│   ├── tailwind.config.js      # Tailwind CDN 설정
│   ├── constants.js            # 초기 검증 스냅샷, 시나리오 프리셋, 기본 관심종목
│   ├── state.js                # localStorage 상태 관리 및 JSON 백업/복원
│   ├── regime-engine.js        # 4단계 신호등 레짐 판정 엔진
│   ├── charts.js               # Pure SVG 스파크라인 및 4국면 레이더 렌더러
│   ├── proxy-engine.js         # HYG/IEF 듀레이션 보정 및 T+1 이중 확인 엔진
│   ├── ui-renderer.js          # 전체 DOM 동기화 및 토스트 알림
│   ├── data-service.js         # 로컬 CSV 파서, FRED API, ETF/국채금리/VIX 동기화
│   └── main.js                 # 이벤트 바인딩 및 앱 초기화
└── worker/
    └── fred-cors-proxy.js      # Cloudflare Worker CORS 프록시 (FRED · Yahoo ETF · Naver 채권)
```

---

## 데이터 연동 방법

화면 우측 상단 **`데이터/API`** 버튼에서 두 가지 방식 중 선택할 수 있습니다.

### 방법 A · API 키 없이 로컬 FRED CSV 드래그 앤 드롭 (권장)
FRED 웹사이트에서 아래 CSV 파일을 내려받아 드롭존에 끌어다 놓으면 최근 20거래일 스파크라인·20D RoC·5일 변화폭이 자동 재계산됩니다.
- `BAMLH0A0HYM2.csv` (미국 하이일드 전체 OAS)
- `BAMLH0A3HYC.csv` (CCC 이하 등급 OAS)
- `BAMLH0A1HYBB.csv` (BB 등급 OAS)
- `VIXCLS.csv` (Cboe VIX)

### 방법 B · FRED API Key + Cloudflare Worker CORS 프록시
1. `worker/fred-cors-proxy.js` 코드를 별도의 Cloudflare Worker로 배포합니다.
   - `?series_id=...&api_key=...&limit=35` → FRED API 프록시
   - `?symbol=HYG` → Yahoo Finance ETF/지수 차트 프록시
   - `?market=naver_bond` → 네이버 금융 채권 금리 프록시
2. 대시보드의 **`데이터/API`** 모달에 본인 **FRED API Key**와 배포한 **Worker URL**을 입력해 로컬 저장 후 동기화합니다.

---

## 실행 및 배포 (GitHub + Cloudflare Workers)

### 로컬 실행
별도 빌드 과정이 필요 없습니다. `index.html`을 브라우저로 열거나 간단한 정적 서버로 실행할 수 있습니다.

```bash
# Python 내장 서버 예시
python -m http.server 8080
```

### Cloudflare Workers로 정적 호스팅 (GitHub 연동)
1. 본 저장소를 GitHub에 업로드합니다. (로컬 작업용 백업 폴더 등은 `.gitignore`로 제외 권장)
2. **Cloudflare Dashboard** → **Workers & Pages** → **Create** → **Import a repository**에서 GitHub 저장소를 연결합니다.
3. 정적 파일 전용이므로 빌드 명령은 비워 두고, 배포 디렉터리(Assets directory)를 루트(`.`)로 지정해 배포합니다.
4. (선택) 실시간 FRED/ETF/채권 프록시가 필요하면 `worker/fred-cors-proxy.js`를 별도 Worker로 배포한 뒤 앱 설정에 URL을 등록합니다.

---

## 기술 스택

- **Frontend**: Vanilla JavaScript (IIFE 모듈 패턴), HTML5, CSS3, Tailwind CSS (CDN), Pure SVG Charts
- **Storage**: Browser `localStorage` + JSON Export/Import
- **Edge Proxy (Optional)**: Cloudflare Workers (`worker/fred-cors-proxy.js`)

---

## 면책 조항

> 본 대시보드는 개인 매크로 리스크 모니터링 및 뇌동매매 억제를 위한 참고 도구이며, 특정 자산의 매수·매도를 권유하지 않습니다. 최종 투자 결정과 책임은 투자자 본인에게 있습니다.
