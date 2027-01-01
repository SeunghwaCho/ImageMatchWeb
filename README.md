# ImageMatch Web

Android 마작 스타일 이미지 매칭 게임의 웹 버전입니다.

## 게임 방법

1. **빈 칸을 클릭**하면 4방향(상/하/좌/우)으로 가장 가까운 블록을 탐색합니다
2. 같은 종류의 블록 2개가 발견되면 **자동으로 제거**됩니다
3. 제한 시간(60초) 내에 모든 블록을 제거하면 **스테이지 클리어**
4. 힌트 버튼(💡)으로 매칭 가능한 쌍을 확인할 수 있습니다

## 조작

| 하는 일 | 마우스·터치 | 키보드 | 조이패드 |
|---|---|---|---|
| 커서 옮기기 | - | 방향키, WASD | 십자키, 왼쪽 스틱 |
| 고르기 | 누르기 | Enter, Space | A / × |
| 일시정지, 이어 하기 | 단추 | Esc, P | B / ○, Start |
| 힌트 | 단추 | H | X / □ |
| 음소거 | 단추 | M | Y / △ |

## 실행 방법

```bash
# 의존성 설치 (개발용)
npm install

# 빌드
npm run build

# index.html을 브라우저에서 열기
# (로컬 서버 권장)
npx serve .
```

## 릴리스 (배포용 빌드)

```bash
# build/ 폴더 생성 (빌드 + 필요한 파일만 복사)
./build.sh
```

`build/` 폴더를 그대로 웹 서버에 올리면 게임을 플레이할 수 있습니다.
기록은 브라우저의 IndexedDB 에 주소별로 남으므로, 같은 주소에 올려야 기존 사용자의 기록이 이어집니다.

## 개발

```bash
# 테스트 실행
npm test

# 테스트 (watch 모드)
npm run test:watch
```

## 프로젝트 구조

```
src/
├── game/               # 규칙과 진행. 화면, 소리, 저장, 입력을 모른다
│   ├── GameSession.ts      # 행동(GameAction) → 일어난 일(GameEvent)
│   ├── Mahjong.ts          # 상태 전환
│   ├── Board.ts            # 판(8x12), 짝 찾기, 막힌 판 다시 놓기
│   ├── GameInfo.ts         # 점수, 스테이지, 힌트, 시간
│   └── BoardProfile.ts     # 타일 번호와 상수
├── input/              # 입력 장치 → 명령 → 해석
│   ├── Command.ts          # 장치와 해석 사이의 말
│   ├── InputRouter.ts      # 지금 화면에 맞춰 뜻을 푼다
│   └── devices/            # 장치마다 파일 하나
├── display/Display.ts  # 그릴 곳(캔버스, 크기, 화소 배율)
├── ui/
│   ├── Layout.ts           # 판과 단추의 자리. 그리기와 누르기가 함께 쓴다
│   ├── Renderer.ts         # 그리기
│   └── AssetGenerator.ts   # 그림 불러오기(없으면 대신 그린다)
├── storage/
│   ├── GameStorage.ts      # IndexedDB
│   └── SaveKeeper.ts       # 기록 지키기
├── audio/SoundManager.ts
├── app/                # 시계와 연출의 시간
├── App.ts              # 조립
└── __tests__/
```

## 특징

- **외부 라이브러리 없음**: 런타임 의존성 제로
- **TypeScript**: strict 모드 전체 적용
- **반응형**: Galaxy Z Fold 7 펼친 화면 포함 모든 화면에서 스크롤 없이 동작
- **이어하기**: IndexedDB로 게임 상태 자동 저장, 탭 전환/브라우저 종료 후 이어하기 가능
- **테스트**: Jest 단위 테스트. 1.0.0 저장 견본이 계속 열리는지도 확인
- **원본 이미지**: Android 앱의 실제 PNG 이미지 사용 (프로시저럴 폴백 지원)
- **무지개 타이머**: 7색 무지개 그라데이션 시간 게이지
- **매칭 애니메이션**: 클릭 위치 표시 → 경로 라인 → 블록 사라짐 (450ms, 타이머 정지 + 입력 차단)

## Android 원본 대비 개선 사항

| 항목 | 변경 내용 |
|------|-----------|
| 점수 계산 | `calculatorScore()` 미구현 → `블록수×10 + 시간×5` 구현 |
| 시간 초기화 | 61초(MAX_TIME+1) → 60초(MAX_TIME)로 수정 |
| 저장 기능 | 없음 → IndexedDB 자동 저장/이어하기 |
| 반응형 | 고정 해상도 → 동적 화면 크기 대응 |

## 기술 스택

- TypeScript 5.4+
- HTML5 Canvas
- IndexedDB
- Jest (테스트)

## 원본

- Android 앱을 옮긴 것이다(원본 코드는 git 이력에 있다)
- 설계 문서: [doc/](doc/) 디렉토리 참조
