# 라운드 적립 목 API

별도 데이터베이스 없이 프런트엔드와 연동하는 로컬 개발 서버입니다. 예시 계정, 경기, 적립 내역은 [목 데이터 파일](src/mocks/rewards.fixtures.js)에서 관리합니다. 회원가입과 거래 처리 결과는 서버가 실행되는 동안 유지되며 재시작하면 목 데이터로 초기화됩니다.

## 실행

프로젝트 루트에서 API와 프런트엔드를 각각 실행합니다.

```sh
npm --prefix backend run dev
npm --prefix frontend ci
npm --prefix frontend run dev
```

프런트엔드는 Vite가 터미널에 표시하는 URL에서 엽니다. API 기본 포트는 4100이며 Vite가 `/api` 요청을 전달합니다. 이미 설치한 프런트엔드 의존성은 다시 설치하지 않아도 됩니다.

| 역할 | 아이디 또는 닉네임 | 비밀번호 |
| --- | --- | --- |
| 손님 | 주말골퍼 | round1234 |
| 관리자 | admin | admin1234 |

위 계정은 로컬 검증에 사용하는 예시입니다. 이 서버는 실제 운영 설정, 영속 DB, 골프존 수집 연결을 포함하지 않습니다.

```sh
npm --prefix backend test
npm --prefix frontend run build
```
