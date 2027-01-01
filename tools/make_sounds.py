"""효과음을 gamemaker 의 합성기로 만든다.

    python tools/make_sounds.py <gamemaker 저장소> [--out assets/sounds]

모두 gamemaker/core/synth.py 가 코드로 합성한 소리다(외부 녹음이나 제3자 소리가 없다). gamemaker 저장소는 읽기만 한다.
"""
import argparse
import pathlib
import sys

# 이 게임의 이름: gamemaker 의 소리 id
SOUNDS = {
    "cursor": "snd_fx_tick",
    "click": "snd_daisy_click",
    "start": "snd_daisy_start",
    "pause": "snd_fx_back",
    "hit_1": "snd_hwatu_slap_1", "hit_2": "snd_hwatu_slap_2", "hit_3": "snd_hwatu_slap_3",
    "combo_1": "snd_daisy_combo_1", "combo_2": "snd_daisy_combo_2", "combo_3": "snd_daisy_combo_3",
    "combo_4": "snd_daisy_combo_4", "combo_5": "snd_daisy_combo_5",
    "miss": "snd_fx_error",
    "hint": "snd_daisy_star",
    "item_time": "snd_fx_powerup",
    "item_hint": "snd_fx_gem",
    "ice": "snd_aether_ice",
    "reshuffle": "snd_hwatu_collect",
    "nanhee": "snd_daisy_golden",
    "tick": "snd_daisy_tick",
    "win": "snd_daisy_win",
    "gameover": "snd_daisy_timeup",
}


def main():
    ap = argparse.ArgumentParser(description="효과음 만들기")
    ap.add_argument("gamemaker", type=pathlib.Path, help="gamemaker 저장소 폴더")
    ap.add_argument("--out", type=pathlib.Path, default=pathlib.Path(__file__).resolve().parent.parent / "assets/sounds")
    args = ap.parse_args()
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(args.gamemaker))
    from gamemaker.core import synth
    from gamemaker.core.packs import daisy, hwatu
    from gamemaker.core.packs.aether import sounds as aether

    wanted = set(SOUNDS.values())
    specs = [s for s in (*synth.GAME_SFX_SPECS, *daisy._sound_specs(), *hwatu._sound_specs(), *aether._sfx_specs()) if s[0] in wanted]
    made = {sid: data for sid, _label, _stem, data in synth.make_sounds(specs)}
    args.out.mkdir(parents=True, exist_ok=True)
    for name, sid in SOUNDS.items():
        (args.out / f"{name}.wav").write_bytes(made[sid])
    print(f"효과음 {len(SOUNDS)}개, {sum(len(made[s]) for s in SOUNDS.values()) // 1024}KB")


if __name__ == "__main__":
    main()
