/** 진동. 조이패드가 이어져 있으면 패드를, 아니면 전화기를 떤다. 지원하지 않으면 아무 일도 없다. */
export function buzz(ms: number): void {
  try {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(p => p?.connected) : [];
    if (pads.length > 0) {
      const strong = Math.min(1, ms / 60);
      for (const p of pads) p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms * 2, strongMagnitude: strong, weakMagnitude: strong })?.catch(() => undefined);
    } else {
      navigator.vibrate?.(ms);
    }
  } catch {
    // not allowed here
  }
}
