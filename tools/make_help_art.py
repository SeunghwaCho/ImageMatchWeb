"""도움말의 그림을 만든다: 지희와 보희의 여덟 모습(assets/help)과 도움말 단추(assets/buttons/help.png).

    python tools/make_help_art.py <gamemaker 저장소>

두 사람의 원화는 gamemaker/core/packs/ultrapdf_art_src 에 있다(AI 로 그린 것이라 도움말에 밝힌다). Pillow 가 필요하다.
gamemaker 저장소는 읽기만 한다.
"""
import argparse
import pathlib

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
POSES = {"bohee": ("book", "tip", "happy", "think"), "jihee": ("ask", "pad", "wow", "good")}  # 원화에서 왼쪽 위부터


def cut(im):
    """바깥의 흰 바탕만 지우고 둘레를 잘라 낸다(mahjong 의 tools/bake-art.py 와 같은 방법). 흰 옷과 눈은 남는다."""
    pad = Image.new("RGB", (im.width + 2, im.height + 1), "white")
    pad.paste(im, (1, 1))
    ImageDraw.floodfill(pad, (0, 0), (255, 0, 255), thresh=40)
    gone = pad.crop((1, 1, im.width + 1, im.height + 1))
    mask = ImageChops.difference(gone, Image.new("RGB", im.size, (255, 0, 255))).convert("L").point(lambda v: 255 if v else 0)
    mask = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    im = im.copy()
    im.putalpha(mask)
    return im.crop(mask.point(lambda v: 255 if v > 128 else 0).getbbox())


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
    src = ap.parse_args().gamemaker / "gamemaker/core/packs/ultrapdf_art_src"
    out = ROOT / "assets/help"
    out.mkdir(parents=True, exist_ok=True)
    for who, poses in POSES.items():
        sheet = Image.open(src / f"{who}_help.jpg").convert("RGB")
        half = sheet.width // 2
        for i, pose in enumerate(poses):
            im = cut(sheet.crop((i % 2 * half, i // 2 * half, (i % 2 + 1) * half, (i // 2 + 1) * half)))
            im.resize((round(im.width * 300 / im.height), 300), Image.LANCZOS).save(out / f"{who}_{pose}.webp", quality=86, method=6)
    help_button().save(ROOT / "assets/buttons/help.png")
    print("도움말 그림 8장과 단추")


if __name__ == "__main__":
    main()
