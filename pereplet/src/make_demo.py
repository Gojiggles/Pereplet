"""Optional example authoring. Requires Playwright Chromium and FFmpeg."""

import base64, os, json, subprocess, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

src = Path(__file__).resolve().parent
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    out = Path(tmp)
    subprocess.run(["python3", str(src / "build.py"), tmp, "--demo"], check=True)
    b = pw.chromium.launch(executable_path=os.environ.get("CHROME"))
    page = b.new_page(offline=True)
    page.on("pageerror", lambda e: print(e))
    page.goto((out / "generate.html").as_uri())

    def ff(*args):
        subprocess.run(
            ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *args],
            cwd=tmp,
            check=True,
        )

    for n, count, file, options in [
        (1, 30, "Camp.webp", ["-c:v", "libwebp_anim", "-q:v", "81", "-loop", "0"]),
        (
            4,
            90,
            "Beacon.webm",
            [
                "-c:v",
                "libvpx-vp9",
                "-pix_fmt",
                "yuv420p",
                "-threads",
                "2",
                "-b:v",
                "0",
                "-crf",
                "30",
            ],
        ),
    ]:
        with tempfile.TemporaryDirectory(dir=tmp) as frames:
            for i in range(count):
                data = page.evaluate(f"vista({n},{i/count})")
                Path(frames, f"{i:03}.png").write_bytes(
                    base64.b64decode(data.split(",")[1])
                )
            ff("-framerate", "15", "-i", str(Path(frames, "%03d.png")), *options, file)
    ff(
        "-f",
        "lavfi",
        "-i",
        "aevalsrc=0.14*(sin(2*PI*440*t)+sin(2*PI*554.365*t)+sin(2*PI*659.25*t))*exp(-1.8*t):s=44100:d=3",
        "-af",
        "afade=t=in:d=0.03,afade=t=out:st=2:d=1",
        "-codec:a",
        "libvorbis",
        "Chime.ogg",
    )
    p = page.evaluate(
        """async()=>{const {p,cache}=unpack(D);for(const a of p.assets){a.data=await dataURL(cache.get(a.key).blob);delete a.key}return p}"""
    )
    for a, name in zip(p["assets"], ["Тракт", "Лагерь", "Страж", "Ворота", "Маяк"]):
        a.update(name=name + ".png", cat="Локации")

    def register(id, file, kind, mime):
        data = file.read_bytes()
        p["assets"].append(
            dict(
                id=id,
                name=file.name,
                kind=kind,
                mime=mime,
                cat="Пример",
                bytes=len(data),
                data="data:" + mime + ";base64," + base64.b64encode(data).decode(),
            )
        )

    register("rcamp", out / "Camp.webp", "animation", "image/webp")
    register("rbeacon", out / "Beacon.webm", "video", "video/webm")
    register("rchime", out / "Chime.ogg", "audio", "audio/ogg")
    register("rrunes", src / "Runes.js", "game", "text/javascript")
    g = dict(kind="group", mode="all", children=[], **{"not": False})

    def media(kind, id):
        return dict(
            kind=kind,
            src=id,
            size="100",
            align="center",
            when=g,
            loop=False,
            muted=False,
            controls=True,
            autoplay=False,
        )

    road, camp, trail, gate, fire, journal = p["scenes"]
    camp["blocks"][0] = media("animation", "rcamp")
    journal["blocks"].extend(
        [
            dict(
                kind="text",
                text="Зарисовка сигнальной башни и перезвон её колоколов.",
                when=g,
            ),
            media("video", "rbeacon"),
            media("audio", "rchime"),
        ]
    )
    fire["blocks"][0] = media("video", "rbeacon")
    p["assets"] = [
        a for a in p["assets"] if a["name"] not in ["Лагерь.png", "Маяк.png"]
    ]
    p["params"].extend(
        [
            dict(p["params"][7], id="points", name="Очки за замок", initial=0),
            dict(p["params"][6], id="opened", name="Ларец открыт", initial=False),
        ]
    )

    def test(v):
        return dict(
            g,
            children=[
                dict(
                    kind="rule",
                    left=dict(kind="ref", id="opened"),
                    op="eq",
                    right=dict(kind="val", v=v),
                )
            ],
        )

    def say(text):
        return dict(kind="say", text=text)

    p["actions"].append(
        dict(
            id="prize",
            name="Награда из ларца",
            desc="",
            when=test(False),
            ops=[
                dict(
                    kind="param",
                    id="opened",
                    mode="set",
                    value=dict(kind="val", v=True),
                ),
                dict(kind="item", id="flask", mode="add", value=dict(kind="val", v=1)),
                say(
                    "Замок щёлкнул. Внутри лежит склянка алого зелья. Очки — ⟦points⟧."
                ),
            ],
        )
    )
    p["actions"].append(
        dict(
            id="locked",
            name="Неверный узор",
            desc="",
            when=g,
            ops=[say("Диски вернулись на место. Можно попробовать снова.")],
        )
    )
    road["blocks"].extend(
        [
            dict(
                kind="game",
                src="rrunes",
                label="Осмотреть ларец у развилки",
                score="points",
                height=320,
                win=["prize"],
                lose=["locked"],
                winTo="",
                loseTo="",
                when=test(False),
            ),
            dict(kind="text", text="Пустой ларец остался у дороги.", when=test(True)),
        ]
    )
    p = page.evaluate(
        "p=>{" + (src / "demo13.js").read_text() + ";return extendExample(p)}", p
    )
    p = page.evaluate(
        "p=>{" + (src / "demo14.js").read_text() + ";return addSubscenes(p)}", p
    )
    p = page.evaluate(
        "p=>{" + (src / "demo15.js").read_text() + ";return addInventory(p)}", p
    )
    b.close()
    (src / "example.json").write_text(json.dumps(p, ensure_ascii=False, indent=2))
