# 골프존파크 예약창 수집

매장 PC의 Chrome에서 한국 시간 기준 전날 예약창으로 이동합니다. 시간표를 09시부터 다음 날 00시까지 살펴보고 게임완료 카드를 경기 번호별로 한 번씩 엽니다. 상세의 실제 시작일과 시각으로 09:00 이상, 다음 날 00:00 미만인 경기를 선택합니다. 종료가 자정을 넘으면 종료일을 다음 날로 기록합니다.

Chrome을 설치한 Windows PC에서 이 디렉터리로 이동해 실행합니다.

```powershell
npm ci
node bookings.mjs --login
node bookings.mjs
```

첫 실행은 전용 Chrome에서 직접 로그인한 뒤 터미널에서 Enter를 누릅니다. 일반 실행은 날짜·경기 수·코스 수를 출력합니다. 예약창 접근 세션이 만료되면 다시 로그인합니다.

`node bookings.mjs --save`는 확인된 경기를 `%LOCALAPPDATA%\GLF-Mileage\golfzon\exports` 아래 날짜별 JSON으로 저장합니다. 지정된 경로에 같은 날짜의 파일이 있으면 기존 파일을 보존합니다. 경기별 상세를 확인할 수 없으면 파일이 생성되지 않습니다. 출력에는 닉네임과 스코어 집계가 들어가므로 매장 PC에서 관리합니다. 이 파일은 기존 `collector/submit.mjs`에서 읽을 수 있습니다. 예약 정보의 연락처는 수집하지 않습니다.

코스 난이도는 별도의 코스 목록 수집에서 채웁니다. 백엔드는 수집일 기준 난이도를 찾을 수 없는 경기를 관리자 확인 대상으로 표시합니다.


## 코스 목록과 반점 난이도 수집

`courses.mjs`는 골프존 코스소개에서 전체 목록을 첫 페이지부터 읽습니다. 페이지 번호와 첫 카드가 바뀐 뒤 다음 묶음을 읽습니다. 코스 ID, 코스명, 코스·그린 별점만 가져옵니다. 별점 반 칸을 0.5로 기록하고, 두 값이 각각 4 이상일 때 적립 대상으로 판단합니다.

아래 예시는 프로젝트 루트에서 실행합니다. 최초 적재에서만 `--bootstrap`을 추가합니다. 이후에는 월요일 경기 수집을 마친 뒤 화요일에 갱신합니다.

```powershell
npm --prefix collector/golfzon ci
node collector/golfzon/courses.mjs --save
```

`--expected-pages 53`은 목록이 53페이지인 날처럼 페이지 수를 알고 있을 때 추가로 검증하는 옵션입니다. 평상시에는 생략해도 마지막 페이지까지 탐색합니다. 결과는 `%LOCALAPPDATA%\GLF-Mileage\golfzon\exports`에 저장하며 `--output 경로`로 다른 저장 위치를 지정할 수 있습니다. 확인이 필요한 경우 `--save`와 `--output`을 생략하면 요약만 표시합니다. 실제 저장 작업은 생성된 JSON을 기존 `collector/submit.mjs`에 전달합니다.

브라우저가 먼저 읽어둔 페이지 파일이 있다면 `--from-pages 폴더 --expected-pages 숫자`로 확인할 수 있습니다. 이 모드에서는 `1.json`부터 마지막 번호까지 모두 있어야 하며, 각 파일은 `[코스명, 상세 페이지 경로, 코스 별점 클래스, 그린 별점 클래스]` 배열의 목록입니다. 페이지 누락, 불완전한 중간 페이지, 난이도 누락 또는 ID 중복이 있으면 저장을 중단합니다.

```powershell
node collector/golfzon/courses.mjs --from-pages backend/data/course-audit/pages --expected-pages 53 --bootstrap --output backend/data/course-audit/courses.json
node collector/submit.mjs backend/data/course-audit/courses.json
```
