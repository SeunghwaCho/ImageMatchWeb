"""앱에서 쓰는 나가기 단추의 그림(assets/icons/exit.png)을 만든다. 고스톱, 원카드와 같은 문 그림이다.

    python tools/make_exit_icon.py <gamemaker 저장소>

그리는 법은 gamemaker/core/packs/hwatu_exit.py 에 있다. gamemaker 저장소는 읽기만 한다.
"""
import argparse
import pathlib
import sys

OUT = pathlib.Path(__file__).resolve().parent.parent / "assets/icons/exit.png"
SIZE = 192  # 화소가 촘촘한 전화기에서도 흐리지 않게, 고스톱의 것(128)보다 크게 굽는다


def main():
    ap = argparse.ArgumentParser(description="나가기 단추의 그림 만들기")
    ap.add_argument("gamemaker", type=pathlib.Path, help="gamemaker 저장소 폴더")
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(ap.parse_args().gamemaker.resolve()))
    from gamemaker.core.packs import hwatu_exit
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_bytes(hwatu_exit.exit_png(SIZE))
    print(OUT.name, OUT.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
