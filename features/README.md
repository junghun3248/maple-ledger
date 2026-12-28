# 기능별 화면

- `boss/`: 캐릭터 모아보기, API 일괄 가져오기, 클리어 자동 동기화(`auto-sync.ts`, `useBossSync.ts`), 지난 2주 보스 기록 찾기(`BossRecoveryDialog.tsx`, `boss-recovery.ts`), 보스 구성, 드롭 선택, 판매가 없는 물욕템 한꺼번에 입력(`UnsoldDialog.tsx`, `unsold.ts`), 수익 계산, 기록장 동기화
- `dashboard/`: 홈 바로가기와 수입·목표·최근 활동. 상단 메뉴와 강화 탭, 홈은 [공통 메뉴 목록](../components/ledger/navigation-groups.ts)을 함께 사용한다.
- `income/`: 사냥·보스 누적 수입 그래프와 목표 ([구성](income/README.md))
- `hexa/`: 헥사 계산기. 코어 비용표(`costs.ts`), 필요 재료·도달 레벨 계산(`model.ts`), HEXA 매트릭스 판(`HexaBoard.tsx`), 화면(`HexaPage.tsx`)
- `starforce/`: 스타포스 기대 비용 계산기. 확률·1회 비용·파괴 복구·기댓값과 시뮬레이션(`model.ts`), 화면과 목표 등록(`StarforcePage.tsx`)
- `potential/`: 잠재능력·에디셔널 재설정 기대 비용 계산기. 공식 확률 표(`pools.json`), 확률·기댓값 계산(`model.ts`), 화면과 목표 등록(`PotentialPage.tsx`). [근거와 계산](../docs/potential-calculator.md)
- `feedback/`: 건의·제보 게시판 화면과 운영자 답글·삭제
- `privacy/`: 개인정보 안내 글. 저장 항목이나 보관 기간이 바뀌면 함께 고친다.
- `hunting/`: 사냥 기록 화면, 직전 기록 이어 쓰기와 확인이 필요한 숫자 판단(`model.ts`), 기록 입력, 사냥 전·후 스크린샷 입력(`ScreenshotReader.tsx`, 파일·끌어 놓기·Ctrl+V)과 찍는 법 안내(`CaptureGuide.tsx`), 여러 장 한꺼번에 등록(`BatchDialog.tsx`)과 사진 시각·짝짓기 규칙(`batch-model.ts`), 사진 한 장 읽기(`batch-photo.ts`), 스크린샷 폴더 연결(`FolderWatch.tsx` 화면, `useScreenshotFolder.ts` 감지, `folder-model.ts` 새 사진 판단, `folder-store.ts` IndexedDB), 캘린더, 월 합계, 사냥 기록 동기화
- `hunting/live/`: 재획 타이머 페이지(`/hunting/live`, PC 전용). 메소·조각 기록은 하지 않는다. 세션 시간과 저장값(`session.ts`), 알림 대사(`public/voice/*.wav`, Supertonic 3 AI 음성) 재생·브라우저 알림·Worker 틱(`notify.ts`), 타이머 화면(`LivePanel.tsx`), 처음 들어올 때 뜨는 사용 안내(`LiveGuide.tsx`). 버프·야누스·룬·동꼽 알림은 화면 공유로 감지한다(`ScreenWatch.tsx`, `capture/`: 공유·프레임·숫자 읽기(`timeReader.ts`), `detectors/`: 아이콘 찾기(창 모드·전체 화면 배율)·시간 글자 마스크(`template.ts`), 10초 전 알림 판단(`countdown.ts`), 동꼽 방지 경험치 바(`exp.ts`), 시간 기준 판정(`state.ts`)). 프레임은 브라우저 안에서만 처리한다.
- `hunting/ocr/`: 메소·조각 칸 탐지·숫자 판독 엔진. 조각 수량은 1배 화면에서 게임 숫자 모양으로 바로 읽는다(`fragment-digits.js`). 스크린샷 입력과 타이머의 남은 시간 읽기에서 지연 로드한다.

페이지 진입점은 `app/`, 공통 기록장 모달은 `components/ledger/`, 날짜·금액 및 API 호출은 `lib/ledger/`에 있다. 각 화면 CSS는 기능 루트에 한정해 화면 전환 시 충돌을 방지한다.
