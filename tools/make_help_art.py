"""도움말의 그림을 만든다: 지희와 보희의 여덟 모습(assets/help)과 도움말 단추(assets/buttons/help.png).

    python tools/make_help_art.py <gamemaker 저장소>

두 사람의 원화와 오리는 법은 gamemaker/core/packs/helpers.py 가 안다: 머리카락 사이의 흰 바탕은 거기 한 곳에서만 고친다.
AI 로 그린 것이라 도움말에 밝힌다. Pillow 가 필요하다. gamemaker 저장소는 읽기만 한다.
"""
import argparse
import pathlib
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent


def help_button():
    """다른 단추(새게임, 도전)와 같은 모양."""
    im = Image.new("RGB", (200, 100), (255, 201, 14))
    d = ImageDraw.Draw(im)
    d.text((8, 4), "도움말", (63, 72, 204), ImageFont.truetype("malgunbd.ttf", 34))
    d.text((192, 94), "Help", (0, 0, 0), ImageFont.truetype("malgunbd.ttf", 32), anchor="rs")
    return im


def main():
    ap = argparse.ArgumentParser(description="도움말 그림 만들기")
    ap.add_argument("gamemaker", type=pathlib.Path, help="gamemaker 저장소 폴더")
    gm = ap.parse_args().gamemaker.resolve()
    sys.dont_write_bytecode = True  # gamemaker 저장소에 __pycache__ 를 남기지 않는다
    sys.path.insert(0, str(gm))
    from gamemaker.core.packs import helpers
    out = ROOT / "assets/help"
    out.mkdir(parents=True, exist_ok=True)
    for who in ("bohee", "jihee"):
        for pose, im in helpers.poses_of(who).items():
            im.save(out / f"{who}_{pose}.webp", quality=86, method=6)
    help_button().save(ROOT / "assets/buttons/help.png")
    print("도움말 그림 8장과 단추")


if __name__ == "__main__":
    main()
