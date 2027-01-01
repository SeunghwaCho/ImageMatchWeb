"""캐릭터의 얼굴(assets/characters)과 시작 화면의 로고(assets/logo)를 gamemaker 에서 가져온다.

    python tools/make_character_art.py <gamemaker 저장소>

얼굴은 마작판 묶음(mahjong_assets/art)의 열 사람, 표정 셋씩이고(원카드 묶음의 얼굴은 카드를 들고 있다), 로고는 imagematch_art_baked 의 것이다.
둘 다 AI 로 그린 것이라 도움말에 밝힌다. 구운 파일을 그대로 베끼므로 Pillow 는 필요 없다. gamemaker 저장소는 읽기만 한다.
"""
import argparse
import pathlib
import shutil

ROOT = pathlib.Path(__file__).resolve().parent.parent
WHO = ("bohee", "jihee", "younghee", "cheolsu", "dongsu", "seunghwa", "chaewon", "doyun", "jia", "seojun")  # src/character/roster.ts 의 BUILT_IN
MOODS = ("normal", "happy", "sad")


def main():
    ap = argparse.ArgumentParser(description="캐릭터와 로고 가져오기")
    ap.add_argument("gamemaker", type=pathlib.Path, help="gamemaker 저장소 폴더")
    packs = ap.parse_args().gamemaker / "gamemaker/core/packs"
    faces, logo = ROOT / "assets/characters", ROOT / "assets/logo"
    faces.mkdir(parents=True, exist_ok=True)
    logo.mkdir(parents=True, exist_ok=True)
    for who in WHO:
        for mood in MOODS:
            shutil.copyfile(packs / f"mahjong_assets/art/mahjong_face_{who}_{mood}.webp", faces / f"{who}_{mood}.webp")
    shutil.copyfile(packs / "imagematch_art_baked/imagematch_logo.webp", logo / "imagematch_logo.webp")
    print(f"얼굴 {len(WHO) * len(MOODS)}장과 로고")


if __name__ == "__main__":
    main()
