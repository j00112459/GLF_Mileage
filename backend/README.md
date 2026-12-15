# 라운드 적립 API

## 로컬 실행

Node.js 22.13 이상에서 프로젝트 루트 기준 두 터미널로 실행합니다.

```sh
npm --prefix backend run dev
npm --prefix frontend ci
npm --prefix frontend run dev
```

기본값은 API 포트 4100과 가상 데이터입니다. 손님은 `주말골퍼 / round1234`, 관리자는 `admin / admin1234`로 확인할 수 있습니다. 서버를 재시작했을 때 상태를 유지하려면 `GLF_DB_FILE`에 로컬 SQLite 파일 경로를 설정합니다. 빈 DB에서 운영 모드를 검증하려면 `GLF_MOCK_DATA=false`와 별도의 `GLF_ADMIN_PASSWORD`를 설정합니다. 기존 DB의 관리자 정보는 실행 환경 변수를 바꿔도 초기화되지 않습니다.

## 매장 PC에서 저장하고 확인하기

Windows PowerShell에서 프로젝트 루트를 연 뒤 첫 번째 터미널에서 SQLite 경로를 지정하고 API를 실행합니다.

```powershell
New-Item -ItemType Directory -Force .\backend\data | Out-Null
$env:GLF_DB_FILE = Join-Path (Get-Location) 'backend\data\rewards.sqlite'
npm --prefix backend start
```

두 번째 터미널에서 아래와 같이 프런트를 빌드하고 실행합니다. 관리자 계정으로 로그인한 뒤 **조회 → 닉네임 검색**에서 잔액과 거래 내역을, **처리 → 경기 수집 결과**에서 수집 상태를 확인할 수 있습니다.

```powershell
npm --prefix frontend ci
npm --prefix frontend run build
npm --prefix frontend run preview -- --host 127.0.0.1
```

DB 파일은 위에서 지정한 `backend/data/rewards.sqlite`입니다. `GLF_DB_FILE`을 생략하면 데이터가 메모리에만 남습니다. 파일을 직접 확인할 때는 SQLite 뷰어에서 `app_state`를 읽기 전용으로 엽니다. 적립 거래는 `payload`의 `games[].credits`에 저장되며, 잔액은 거래를 합산해 계산합니다. 가상 데이터를 검증한 DB와 매장에서 실제 사용할 DB는 별도 파일로 운용합니다.

위 설정은 같은 PC의 브라우저에서 접속합니다. Windows 작업 스케줄러에서 골프존 브라우저 수집기를 실행할 때는 전용 Chrome 프로필로 로그인한 것과 같은 Windows 사용자 세션을 사용합니다. 경기 JSON 생성과 적립 반영은 각각 수집기와 `submit.mjs`가 수행합니다.

## 경기와 코스 기록 제출

API 서버와 수집 실행 환경에 동일한 `GLF_COLLECTOR_KEY`를 설정합니다. 수집 환경에는 `GLF_API_ORIGIN`도 설정합니다. 실제 계정, 토큰, 실제 경기 JSON은 저장소에 커밋하지 않습니다.

```sh
node collector/submit.mjs collector/fixtures/courses.json
node collector/submit.mjs collector/fixtures/games.json
```

코스 최초 등록은 `bootstrap: true`로 실행합니다. 이후 화요일 코스 갱신은 직전 월요일 경기 작업이 완료된 뒤 수행합니다. 주간 난이도는 확인 수와 반영 건수가 일치해 수집 작업이 완료되면 적용됩니다. 경기 시각은 한국 시간의 시작일로 판단하고, 정상 종료한 18홀 중 코스·그린 난이도 모두 4 이상인 경기만 적립합니다. 게임 원본 ID를 우선 제출하고, 없을 때는 룸과 경기 시작 시각을 사용합니다. 한 경기·한 회원 조합은 한 번만 적립합니다. 제출된 게스트와 미완주 참가자는 제외합니다. 마지막 한 글자만 가려진 닉네임은 해당 시점 후보가 한 명인 경우에만 연결합니다.

이글 기본값 300원은 현재 Notion 명세를 따릅니다. 향후 들어오는 경기의 이글 금액을 바꾸려면 `GLF_EAGLE_REWARD`를 설정합니다. 이미 적립한 거래는 변경하지 않습니다.

[골프존 예약창 수집기](../collector/golfzon/README.md)는 전날 예약창과 스코어카드를 읽어 JSON을 생성합니다. `submit.mjs`로 수집 결과를 백엔드에 전달할 수 있습니다. 같은 안내에서 코스 난이도 수집 방법을 확인할 수 있습니다. 매장 PC 예약 작업은 설치 시 별도로 등록합니다.

## Cloudflare 준비

`wrangler.jsonc`의 D1 ID는 개발용 자리표시자입니다. 실제 대상이 결정된 뒤 해당 ID를 설정하고, 첫 기동 전에 `backend/db/migrations`를 적용합니다. 운영에서는 새 DB를 사용하고 시험 데이터를 끄며 관리자 비밀번호와 수집기 키는 Worker 비밀값으로 설정합니다. Worker의 D1 저장은 버전 확인 후 변경하는 단일 스냅샷 방식입니다. 약 1.8 MB의 저장 한도가 있어 정식 운영 전에 정규화된 테이블로 분리해야 합니다.

```sh
npm --prefix backend test
npm --prefix frontend run build
```
