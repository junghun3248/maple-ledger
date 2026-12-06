# 파일 정리 기준

새 파일을 어디에 둘지, 어떤 이름을 붙일지, 무엇을 저장소에 넣지 않을지 정리한 문서입니다.
작업 규칙 전체는 [AGENTS.md](../AGENTS.md)에 있고, 이 문서는 그중 파일 정리 부분을 예시와 함께 모은 것입니다.

## 1. 어디에 두나

| 무엇                                         | 위치                      | 예                                             |
| -------------------------------------------- | ------------------------- | ---------------------------------------------- |
| 페이지·레이아웃·사이트맵                     | `app/<경로>/page.tsx`     | `app/boss/page.tsx`                            |
| HTTP API                                     | `app/api/<이름>/route.ts` | `app/api/visitors/route.ts`                    |
| 기능 화면·상태·훅·클라이언트 로직            | `features/<기능>/`        | `features/boss/`, `features/hunting/live/`     |
| 여러 기능이 같이 쓰는 UI                     | `components/ledger/`      | `Dialog.tsx`, `SiteFooter.tsx`                 |
| 서버 전용 로직·DB 접근·외부 API              | `server/<영역>/`          | `server/ledger/nexon-client.ts`                |
| 클라이언트와 서버가 같이 쓰는 요청·응답·검증 | `contracts/<영역>/`       | `contracts/boss/schema.ts`                     |
| DB 스키마와 연결                             | `db/`                     | `db/schema.ts`                                 |
| DB 마이그레이션                              | `drizzle/`                | `drizzle/0004_feedback-posts.sql`              |
| 기능에 묶이지 않는 유틸                      | `lib/`                    | `lib/ledger/format.ts`, `lib/page-metadata.ts` |
| 이미지·음성·공개 데이터                      | `public/`                 | `public/voice/buff.wav`, `public/bosses.json`  |
| Cloudflare Worker 진입점                     | `worker/`                 | `worker/index.ts`                              |
| 빌드·배포·수집 스크립트                      | `scripts/`                | `scripts/build-cloudflare.mjs`                 |
| 테스트                                       | `tests/`                  | `tests/boss-revenue.test.mjs`                  |
| 설계·운영 문서와 개발일지                    | `docs/`                   | `docs/database.md`, `docs/devlog/`             |
| 외부에서 가져온 파일과 라이선스              | `vendor/`                 | `vendor/shadcn-tailwind-*.css`                 |

판단이 애매하면 다음 순서로 고릅니다.

1. 한 기능에서만 쓰면 그 기능 폴더(`features/<기능>/`)에 둡니다.
2. 두 기능 이상이 쓰는 화면 조각이면 `components/`, 화면이 아닌 함수면 `lib/`로 옮깁니다.
3. 브라우저에 보내면 안 되는 코드(키, DB, 외부 API 호출)는 반드시 `server/`에 둡니다.
4. 요청·응답 모양이 클라이언트와 서버 양쪽에 필요하면 `contracts/`에 한 번만 정의합니다.

## 2. 기능 폴더 안 정리

- 화면 컴포넌트는 `PascalCase.tsx`로 씁니다. 예: `BossPage.tsx`, `RosterDialog.tsx`.
- 훅은 `useXxx.ts`로 씁니다. 예: `useBossSync.ts`.
- 계산·상태 로직은 `kebab-case.ts`로 쓰고, 기능의 핵심 계산은 `model.ts`에 둡니다. 예: `auto-sync.ts`, `model.ts`.
- 스타일은 기능 이름의 CSS로 씁니다. 예: `boss.css`, `live.css`. 다른 화면과 겹치지 않게 기능 루트 클래스 아래에서만 씁니다.
- 한 기능 안에서 덩어리가 커지면 하위 폴더로 나눕니다.
  - 예: `hunting/live/capture/`(화면 공유·숫자 읽기), `hunting/live/detectors/`(아이콘·경험치 판정).
- 화면에서 테스트하기 어려운 계산은 컴포넌트 밖 함수로 빼서 테스트합니다. 예: `rosterRun`, `crystalIfAllCleared`.

## 3. 이름 규칙

| 대상        | 규칙                                       | 예                                          |
| ----------- | ------------------------------------------ | ------------------------------------------- |
| 테스트      | `tests/<기능>-<주제>.test.ts`(또는 `.mjs`) | `live-detector.test.ts`                     |
| 공개 이미지 | 영어 kebab-case, 큰 해상도는 `-hd`         | `wealth-potion.png`, `wealth-potion-hd.png` |
| 음성 파일   | `public/voice/<알림 종류>.wav`             | `runeReady.wav`                             |
| 개발일지    | `docs/devlog/YYYY-MM-DD-<주제>.md`(KST)    | `2026-12-03-live-silent-mode.md`            |
| 브랜치      | `claude/<작업>`, `codex/<작업>`            | `claude/live-silent-mode`                   |
| 커밋 메시지 | 영어 명령형 한 줄                          | `Add a silent mode that shows ...`          |

## 4. 저장소에 넣지 않는 것

`.gitignore`가 막고 있는 것과, 막혀 있지 않아도 넣으면 안 되는 것을 구분합니다.

- **Git이 자동으로 빼는 것:** `node_modules/`, `dist/` 같은 빌드 결과, `.env*`·`.dev.vars*` 같은 비밀 설정, `.wrangler/` 같은 도구 상태, `work/`·`outputs/` 같은 작업 폴더.
- **직접 조심해야 하는 것:** API 키·토큰·쿠키·비밀번호, 사용자 기록과 실제 API 응답, 개인 스크린샷, 로컬 경로, Cloudflare 배포 메타데이터.
- **저장소 안 `work/`:** 이 체크아웃에서만 쓰는 수집 결과와 키 파일 자리입니다. Git에 올라가지 않습니다.
- **임시 스크립트·캡처·빌드 로그:** 저장소 밖 작업 폴더에 둡니다. 정리가 끝나면 지웁니다.
- **새 의존성·빌드 파일:** 시스템 드라이브가 아니라 작업용 드라이브에 둡니다.

## 5. 새 파일을 만들기 전에

1. 같은 역할의 파일이 이미 있는지 찾습니다. 있으면 그 파일을 고칩니다.
2. 비슷한 유틸·컴포넌트가 다른 기능에 있으면 옮겨서 같이 씁니다. 복사하지 않습니다.
3. 빈 폴더나 "나중에 쓸" 파일은 만들지 않습니다.
4. 같은 타입을 두 곳에 선언하지 않습니다. 계약은 `contracts/`, DB 모델은 `db/`에 둡니다.

## 6. 파일을 지우거나 옮기기 전에

1. 정적 참조와 동적 참조를 모두 찾습니다. 동적 `import()`, `public/` 경로 문자열, 설정 파일, 빌드 스크립트까지 확인합니다.
2. 옮길 때는 import 경로, 라우팅, 정적 리소스 경로, 배포 설정이 같이 바뀌는지 확인합니다.
3. 대체 구현이 검증되기 전에는 예전 코드를 지우지 않습니다. 예: `public/`의 예전 HTML·JS.
4. 지워도 되는지 확실하지 않으면 지우지 않고 검토 대상으로 남깁니다.
5. 지운 뒤에는 타입 검사, 테스트, Cloudflare 빌드를 다시 돌립니다.

## 7. 문서 정리

- 주요 폴더에는 그 폴더의 역할과 하위 문서를 안내하는 `README.md`를 둡니다.
  - 예: `app/`, `features/`, `server/`, `contracts/`, `db/`.
- 길게 설명할 내용은 `docs/`에 따로 쓰고 README에서 링크합니다. 문서 하나는 200줄 아래로 씁니다.
- 코드 구조, 데이터 계약, 주요 동작이 바뀌면 관련 README와 문서를 같이 고칩니다.
- 사용자 요청으로 사이트가 바뀌면 개발일지를 쓰고 `docs/devlog/README.md` 맨 위에 링크합니다.
  - 개발일지에는 변경 내용, DB 마이그레이션 여부, 검증 결과를 씁니다.
