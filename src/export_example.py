"""Compile all distribution formats using the actual offline editor."""

from pathlib import Path
import os, sys
from playwright.sync_api import sync_playwright

out = Path(sys.argv[1]).resolve()
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.getenv("CHROME"))
    page = b.new_page(offline=True)
    page.on("pageerror", lambda e: print("ERROR", e, e.stack))
    page.goto((out / "Pereplet.html").as_uri())
    page.wait_for_function('!!window.document.querySelector("#canvas")')
    assert page.evaluate("check(P).length===0")
    for mode, suffix in [
        ("html", ".html"),
        ("json", ".json"),
        ("twee", ".twee"),
        ("folder", "-game.zip"),
        ("project", "-project.zip"),
    ]:
        with page.expect_download(timeout=10000) as dl:
            page.evaluate("mode=>run(mode)", mode)
        dl.value.save_as(out / ("Ogni" + suffix))
    for lang, stem in [("ru", "Training"), ("en", "Training-en")]:
        page.evaluate(
            "lang=>{setLanguage(lang);loadProject(trainingProject(),false)}", lang
        )
        assert page.evaluate("!check(P).length"), page.evaluate("check(P)")
        for mode in ("html", "json", "twee"):
            with page.expect_download(timeout=15000) as dl:
                page.evaluate("mode=>run(mode)", mode)
            dl.value.save_as(out / (stem + "." + mode))
    page.evaluate("setLanguage('en');loadProject(exampleProject(),false)")
    assert page.evaluate("!check(P).length && P.language==='en'")
    for mode, suffix in [("html", ".html"), ("json", ".json")]:
        with page.expect_download(timeout=15000) as dl:
            page.evaluate("mode=>run(mode)", mode)
        dl.value.save_as(out / ("Lights-of-the-Pass" + suffix))
    b.close()
