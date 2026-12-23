"""Recreate the five-step example in Start.md using only visible controls."""

import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright


def tutorial(browser):
    page = browser.new_page(offline=True, viewport={"width": 1280, "height": 800})
    page.set_default_timeout(4000)
    page.on("dialog", lambda d: d.accept())
    page.goto((Path(sys.argv[1]).resolve() / "Pereplet.html").as_uri())
    find = page.locator

    def click(label):
        page.get_by_text(label, exact=True).first.click()

    def create(module, name):
        find("nav").get_by_text(module, exact=True).click()
        find(".list .accent").click()
        find(".pad input").first.fill(name)

    click("Огни перевала")
    click("Новый проект")
    create("Параметры", "Сила")
    find(".pad input[type=number]").first.fill("1")
    create("Действия", "Тренировка")
    click("Операция")
    click("Изменить параметр")
    find(".pad details[open] select").nth(1).select_option(label="Прибавить")
    find(".pad input[type=number]").first.fill("1")
    click("История")
    find(".prose").fill("Ваша сила — ")
    click("Вставить параметр")
    find("#popup button").first.click()
    click("Выборы · 0")
    click("Новый выбор")
    find(".inner input").first.fill("Тренироваться")
    click("Добавить действие")
    find(".graphbar .accent").click()
    find(".pad input").first.fill("За дверью")
    page.get_by_title("Показать все сцены").click()
    find(".node").first.click()
    find(".tabs button").nth(1).click()
    click("Новый выбор")
    find(".pad > details").nth(1).locator("input").first.fill("Выломать дверь")
    find(".pad > details").nth(1).locator(".routeEditor select").first.select_option(
        "story"
    )
    find(".pad > details").nth(1).locator(".routeEditor select").nth(1).select_option(
        label="За дверью"
    )
    find(".pad > details").nth(1).get_by_text(
        "Доступность · всегда", exact=True
    ).click()
    find("details[open] details[open] button.add").first.click()
    find("details[open] details[open] .nested select").nth(1).select_option(value="ge")
    find("details[open] details[open] input").first.fill("3")
    click("Тест")
    game = page.frame_locator("iframe")
    button = game.get_by_text("Тренироваться", exact=True)
    button.wait_for()
    assert game.locator("article button").last.is_disabled()
    button.click()
    button.click()
    game.get_by_text("Ваша сила — 3", exact=True).wait_for()
    game.get_by_text("Выломать дверь", exact=True).click()
    game.get_by_text("За дверью", exact=True).wait_for()
    print(browser.version, "tutorial passed")
    browser.close()


with sync_playwright() as pw:
    tutorial(pw.chromium.launch(executable_path=os.getenv("CHROME")))
    tutorial(pw.firefox.launch())
