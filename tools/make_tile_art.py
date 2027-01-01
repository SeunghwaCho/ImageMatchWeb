"""그림 타일(assets/tiles)을 gamemaker 에서 가져와 게임의 번호를 붙인다.

    python tools/make_tile_art.py <gamemaker 저장소>

그림은 gamemaker/core/packs/imagematch_tiles_baked 에 있다(AI 로 그린 것이라 도움말에 밝힌다). 구운 파일을 그대로 베끼므로
Pillow 는 필요 없다. gamemaker 저장소는 읽기만 한다.

번호는 저장된 판에 들어간다: 이미 있는 번호의 그림은 비슷한 것으로만 바꾸고, 새 타일은 68번부터의 끝에만 더한다.
여기 없는 번호(사람과 풍경의 사진, 이름, 태극기)는 처음부터 있던 assets/blocks 의 그림을 그대로 쓴다.
"""
import argparse
import pathlib
import shutil

OUT = pathlib.Path(__file__).resolve().parent.parent / "assets/tiles"

# 처음부터 있던 번호. 같은 뜻의 그림이 있으면 그것으로 바꿨다(전화, 번개, 책, 구름, 배, 사과…)
OLD = {
    3: "gamepad", 4: "cheese", 5: "whale", 6: "palette", 8: "pig", 9: "teddy_bear", 10: "anchor", 11: "fox", 13: "sun",
    14: "hot_air_balloon", 16: "panda", 17: "telephone", 18: "heart", 20: "lightning", 22: "emerald", 23: "guitar", 25: "train",
    26: "basketball", 27: "music_notes", 29: "headphones", 30: "airplane", 32: "clover", 34: "crystals", 35: "book", 41: "star",
    44: "camera", 46: "diamond", 47: "trophy", 48: "bell", 49: "tulip", 50: "bee", 51: "lighthouse", 53: "hamburger", 56: "cloud",
    57: "pear", 59: "rainbow", 60: "soccer_ball", 61: "apple", 62: "suitcase", 64: "balloon",
    7: "item_hint", 24: "item_plus15", 43: "item_plus30",
}
ADDED_FIRST = 68
ADDED = ("watermelon", "strawberry", "bananas", "grapes", "cherries", "carrot", "mushroom", "donut", "ice_cream", "cupcake",
         "onigiri", "fried_egg", "cat", "puppy", "rabbit", "chick", "penguin", "frog", "fish", "butterfly", "ladybug", "turtle",
         "octopus", "sunflower", "cactus", "christmas_tree", "snowman", "umbrella", "house", "key", "gift", "crown", "rocket",
         "car", "sailboat")


def main():
    ap = argparse.ArgumentParser(description="타일 그림 가져오기")
    ap.add_argument("gamemaker", type=pathlib.Path, help="gamemaker 저장소 폴더")
    src = ap.parse_args().gamemaker / "gamemaker/core/packs/imagematch_tiles_baked"
    OUT.mkdir(parents=True, exist_ok=True)
    tiles = {**OLD, **{ADDED_FIRST + i: name for i, name in enumerate(ADDED)}}
    for number, name in tiles.items():
        shutil.copyfile(src / f"{name}.webp", OUT / f"{number}.webp")
    print(f"타일 그림 {len(tiles)}장")


if __name__ == "__main__":
    main()
