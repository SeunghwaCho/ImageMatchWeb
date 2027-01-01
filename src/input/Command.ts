// 입력의 말. 장치(devices/)는 저마다의 사건을 InputCommand 로 바꿔 내보낼 뿐 게임을 모르고,
// 그 뜻을 푸는 일은 InputRouter 혼자 한다. 새 장치는 devices/ 에 파일 하나를 더하면 된다.
import { GameAction } from '../game/GameSession';

export type InputCommand =
  // 가리키는 장치
  | { t: 'down'; x: number; y: number }
  | { t: 'up'; x: number; y: number }
  | { t: 'cancel' }
  // 커서를 옮기는 장치
  | { t: 'move'; dx: number; dy: number }
  /** 커서가 있는 것을 누른다. */
  | { t: 'press' }
  /** 일시정지하거나 이어 한다. */
  | { t: 'pause' }
  | { t: 'hint' }
  | { t: 'mute' }
  /** 도움말을 펴거나 덮는다. */
  | { t: 'help' }
  /** 장치가 알리는 말(조이패드가 이어졌다). */
  | { t: 'notice'; text: string };

export interface Sink { emit(command: InputCommand): void }

export interface Device {
  /** 듣기 시작한다. */
  bind(sink: Sink): void;
}

/** 입력이 앱에 시키는 일. */
export type AppCommand = GameAction | { type: 'MUTE_TOGGLE' } | { type: 'NOTICE'; text: string } | { type: 'CURSOR_MOVED' }
  | { type: 'HELP'; to: 'open' | 'close' | 'next' | 'prev' | 'contents' | number }
  | { type: 'CHARACTER'; to: 'open' | 'close' }
  | { type: 'CHARACTER'; to: 'pick'; id: string }
  /** 스테이지를 고르는 화면. 고르는 일은 GameAction 의 STAGE 다. */
  | { type: 'STAGES'; to: 'open' | 'close' | 'next' | 'prev' }
  /** 오늘의 퍼즐로 간다. */
  | { type: 'DAILY' }
  /** 첫 화면으로 간다. 하던 스테이지는 멈춘 채 남고, 오늘의 퍼즐은 그만둔다. */
  | { type: 'HOME' }
  | { type: 'SETTINGS'; to: 'open' | 'close' }
  /** 설정에서 여는 개인정보 처리방침. */
  | { type: 'POLICY'; to: 'open' | 'close' | 'next' | 'prev' }
  /** 설정 하나를 켜고 끈다. 소리는 MUTE_TOGGLE 이다. */
  | { type: 'TOGGLE'; what: 'buzz' | 'logo' }
  /** 켤 때의 로고를 넘긴다. */
  | { type: 'SKIP_LOGO' }
  /** 앱을 닫을지 묻는다(문 단추). stay 와 leave 는 그 답이다. */
  | { type: 'EXIT'; to: 'ask' | 'stay' | 'leave' };
