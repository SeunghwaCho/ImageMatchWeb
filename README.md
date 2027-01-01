# ImageMatch Web

Android 마작 스타일 이미지 매칭 게임의 웹 버전입니다.

## 게임 방법

1. **빈 칸을 클릭**하면 4방향(상/하/좌/우)으로 가장 가까운 블록을 탐색합니다
2. 같은 종류의 블록 2개가 발견되면 **자동으로 제거**됩니다
3. 제한 시간(60초) 내에 모든 블록을 제거하면 **스테이지 클리어**
4. 힌트 버튼으로 매칭 가능한 쌍을 확인할 수 있습니다

자세한 규칙은 게임 안의 **도움말**(시작·일시정지·게임 오버 화면의 단추, F1, 조이패드 Back)에 있습니다.

## 스테이지, 별, 오늘의 퍼즐

- **스테이지**: 열 스테이지마다 새로운 것이 나옵니다. 11부터 돌(지울 수 없고 길을 막는다), 21부터 얼음(누를 수 없고 옆에서 짝을 지우면 깨진다), 31부터 40초, 41부터 돌과 얼음이 함께 나옵니다. 같은 스테이지는 언제나 같은 판입니다
- **별**: 판을 비우면 하나, 시간이 40% 넘게 남으면 둘, 70% 넘게 남으면 셋입니다. 지나온 스테이지는 **스테이지** 화면에서 골라 다시 할 수 있습니다
- **오늘의 퍼즐**: 날짜로 정해지는 판이라 그날은 누구에게나 같습니다. 월요일이 가장 쉽고 일요일이 가장 어렵습니다. 날마다 이기면 며칠째인지 셉니다. 하던 스테이지는 그대로 남고, 하던 오늘의 퍼즐은 저장하지 않습니다

## 내 캐릭터

켤 때의 로고는 누르면 넘어가고, 시작 화면의 **설정**에서 끌 수 있습니다. 소리와 진동도 거기서 따로 끄고, 개인정보 처리방침도 거기서 봅니다.

시작 화면의 **캐릭터**에서 열 명 가운데 한 명을 고릅니다.

## 조작

| 하는 일 | 마우스·터치 | 키보드 | 조이패드 |
|---|---|---|---|
| 커서 옮기기 | - | 방향키, WASD | 십자키, 왼쪽 스틱 |
| 고르기 | 누르기 | Enter, Space | A / × |
| 일시정지, 이어 하기 | 단추 | Esc, P | B / ○, Start |
| 힌트 | 단추 | H | X / □ |
| 음소거 | 단추 | M | Y / △ |
| 도움말 | 단추 | F1 | Back / Select |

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
# macOS, Linux, Git Bash
./build.sh

# Windows
.\build.bat
```

`release/index.html` 파일 하나가 만들어집니다. 그림과 소리가 모두 들어 있어, 이 파일만 웹 서버에 올리면 됩니다.
기록은 브라우저의 IndexedDB 에 주소별로 남으므로, 같은 주소에 올려야 기존 사용자의 기록이 이어집니다.

## 안드로이드 앱

[ImageMatch](https://github.com/chobocho/ImageMatch) 가 빌드할 때 이 저장소의 main 을 받아 `build.sh` 로 빌드하고 `release/index.html` 을 앱에 넣습니다.
앱 안에서는 오른쪽 위 끝에 나가기(문) 단추가 있습니다. 누르면 시계를 멈추고 계속할지, 첫 화면으로 갈지, 종료할지 묻습니다. 웹에는 없습니다.
앱과 주고받는 약속(뒤로 가기, 종료, 옛 앱의 기록)은 `src/app/native.ts` 에 적혀 있습니다.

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
│   ├── levels.ts           # 스테이지와 오늘의 퍼즐의 설계, 별의 기준
│   ├── deal.ts             # 판 깔기(언제나 풀리는 판), 돌과 얼음
│   ├── random.ts           # 씨앗이 있는 난수
│   ├── Records.ts          # 별과 오늘의 퍼즐 기록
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
│   ├── StageScreen.ts      # 스테이지 고르기
│   ├── paint.ts            # 탁자의 모양: 색, 패, 단추, 아이콘
│   └── AssetGenerator.ts   # 그림 불러오기(없으면 대신 그린다)
├── storage/
│   ├── GameStorage.ts      # IndexedDB
│   └── SaveKeeper.ts       # 기록 지키기
├── fx/                 # 연출: 날아가는 짝, 파편, 콤보, 타격 순간의 멈춤
├── help/
│   ├── pages.ts            # 도움말의 글과 그림(데이터)
│   └── HelpBook.ts         # 화면 크기에 맞춘 배치와 그리기
├── audio/SoundManager.ts   # 효과음(파일을 못 읽으면 합성음)
├── app/                # 시계와 진동
├── App.ts              # 조립
└── __tests__/
```

## 그림과 소리

`gamemaker` 저장소에서 만든다(Python, 도움말 그림은 Pillow 도 필요). 결과는 저장소에 들어 있어 평소에는 돌릴 일이 없다.

```bash
python tools/make_tile_art.py <gamemaker>   # assets/tiles/*.webp
python tools/make_sounds.py <gamemaker>     # assets/sounds/*.wav
python tools/make_help_art.py <gamemaker>   # assets/help/*.webp, assets/buttons/help.png
python tools/make_exit_icon.py <gamemaker>  # assets/icons/exit.png
```

- 타일 번호의 뜻은 바꾸지 않는다: 기존 사용자의 저장에 들어 있다. 그림은 `assets/tiles/<번호>.webp` 가 있으면 그것을, 없으면 처음부터 있던 `assets/blocks` 의 것을 쓴다. 새 타일은 끝 번호 뒤에만 더한다.
- 200번은 돌이다. `block99.png` 은 67번(난희)의 그림이다.
- 새 타일, 로고, 캐릭터와 도움말의 두 사람은 AI 로 그린 그림이다. 원화와 주문 문장은 gamemaker 에 있다.

## 특징

- **외부 라이브러리 없음**: 런타임 의존성 제로
- **TypeScript**: strict 모드 전체 적용
- **반응형**: Galaxy Z Fold 7 펼친 화면 포함 모든 화면에서 스크롤 없이 동작
- **이어하기**: IndexedDB로 게임 상태 자동 저장, 탭 전환/브라우저 종료 후 이어하기 가능
- **테스트**: Jest 단위 테스트. 1.0.0 저장 견본이 계속 열리는지도 확인
- **타일 100종**: 한 화풍으로 그린 75종과 아이템 3종에, 처음부터 있던 사진과 이름 타일을 더했다. 막힌 판에서만 나오는 특별한 타일이 따로 있다
- **무지개 타이머**: 7색 무지개 그라데이션 시간 게이지
- **손맛**: 짝이 날아와 부딪히고 파편, 흔들림, 진동, 콤보가 이어진다. '움직임 줄이기' 설정을 따른다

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
