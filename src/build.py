"""Build the single-file app from this directory with Python 3 (standard library only)."""

import json, sys
from pathlib import Path

base = Path(__file__).resolve().parent


def read(x):
    return (base / x).read_text(encoding="utf8")


def encode(obj):
    return json.dumps(obj, ensure_ascii=False).replace("<", "\\u003c")


fmt = read("vendor/format.js")
fmt = json.JSONDecoder().raw_decode(fmt[fmt.index("{") :])[0]
import base64

runes = read("Runes.js")
for original, translation in [
    ("Луна", "Moon"),
    ("Звезда", "Star"),
    ("Солнце", "Sun"),
    ("Замок смотрителя", "Keeper’s lock"),
    (
        "Поверни диски в порядке, указанном на крышке.",
        "Match the dials to the symbols on the lid.",
    ),
    ("Открыть ларец", "Open chest"),
    ("Нажимай на диски, чтобы сменить знак.", "Click a dial to change its symbol."),
    ("Диск ", "Dial "),
    ("Поворотов — ", "Turns — "),
]:
    runes = runes.replace(original, translation)
encoded = runes.encode("utf-8")
english_runes = {
    "bytes": len(encoded),
    "data": "data:text/javascript;base64," + base64.b64encode(encoded).decode("ascii"),
}
config = (
    "const FORMAT="
    + encode(fmt)
    + ",LICENSE="
    + encode(read("vendor/LICENSE") + "\n" + read("vendor/NOTICES"))
    + ",GAME_CSS="
    + encode(read("game.css"))
    + ",GAME_EN="
    + encode(json.loads(read("en-game.json")))
    + ",UI_EN="
    + encode(json.loads(read("en-editor.json")))
    + ",DEMO_EN="
    + encode(json.loads(read("demo-en.json")))
    + ",EN_RUNES="
    + encode(english_runes)
    + ";"
)
out = Path(sys.argv[1] if len(sys.argv) > 1 else base / "dist")
out.mkdir(parents=True, exist_ok=True)
js = "\n".join(
    read(x + ".js")
    for x in "i18n model core assets archive check player compiler".split()
)
if "--demo" in sys.argv:
    (out / "generate.html").write_text(
        "<!doctype html><meta charset=utf-8><script>"
        + config
        + js
        + read("art.js")
        + read("demo.js")
        + "\nconst D=demo();</script>"
    )
else:
    app = (
        read("index.html")
        .replace("/*CSS*/", read("editor.css"))
        .replace(
            "/*JS*/",
            config
            + "\n"
            + js
            + "\nconst DEMO="
            + encode(json.loads(read("example.json")))
            + ";\n"
            + "\n".join(
                read(x + ".js")
                for x in "icons forms training arguments appearance library-ui graph editor".split()
            ),
        )
    )
    (out / "Pereplet.html").write_text(app, encoding="utf8")
