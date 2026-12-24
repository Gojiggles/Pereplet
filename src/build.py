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
config = (
    "const FORMAT="
    + encode(fmt)
    + ",LICENSE="
    + encode(read("vendor/LICENSE") + "\n" + read("vendor/NOTICES"))
    + ",GAME_CSS="
    + encode(read("game.css") + "\n" + read("panels.css"))
    + ",GAME_EN="
    + encode(json.loads(read("en-game.json")))
    + ",UI_EN="
    + encode(json.loads(read("en-editor.json")))
    + ";"
)
out = Path(sys.argv[1] if len(sys.argv) > 1 else base / "dist")
out.mkdir(parents=True, exist_ok=True)
js = "\n".join(
    read(x + ".js")
    for x in "i18n panels model schema sha core assets archive check player compiler".split()
)
app = (
        read("index.html")
        .replace("/*CSS*/", read("editor.css") + "\n" + read("panels.css"))
        .replace(
            "/*JS*/",
            config
            + "\n"
            + js + "\n"
            + "\n".join(
                read(x + ".js")
                for x in "icons forms editor20 arguments appearance library-ui graph catalog editor".split()
            ),
        )
    )
(out / "Pereplet-2.1.2.html").write_text(app, encoding="utf8")
