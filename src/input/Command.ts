// 입력의 말. 장치(devices/)는 저마다의 사건을 InputCommand 로 바꿔 내보낼 뿐 게임을 모르고,
// 그 뜻을 푸는 일은 InputRouter 혼자 한다. 새 장치는 devices/ 에 파일 하나를 더하면 된다.
import { GameAction } from '../game/GameSession';

export type InputCommand =
  // 가리키는 장치
  | { t: 'down'; x: number; y: number }
  | { t: 'up'; x: number; y: number }
  | { t: 'cancel' };

export interface Sink { emit(command: InputCommand): void }

export interface Device {
  /** 듣기 시작한다. */
  bind(sink: Sink): void;
}

/** 입력이 앱에 시키는 일. */
export type AppCommand = GameAction | { type: 'MUTE_TOGGLE' };
