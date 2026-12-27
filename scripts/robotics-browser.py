"""Run after building and serving public on localhost port 8123. Requires Python Playwright."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    engine = os.getenv("BROWSER", "chromium")
    browser = getattr(pw, engine).launch(executable_path=os.getenv("BROWSER_PATH"))
    for width in ((1024, 390) if engine == "webkit" else (1280, 390)):
        errors = []
        page = browser.new_page(viewport={"width": width, "height": 850},
                                has_touch=width == 390, reduced_motion="reduce",
                                **({"is_mobile": True, "device_scale_factor": 2}
                                   if engine == "webkit" and width == 390 else {}))
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
        page.goto("http://127.0.0.1:8123/robotics-lab.html")
        def activate(selector):
            control = page.locator(selector).first
            if width == 390:
                control.tap()
            else:
                control.click()
        def visit(route):
            activate(f'nav a[href="#{route}"]')
            expect(page.locator(f'[data-view="{route}"]')).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth") <= width, route
        visit("lab")
        activate("#partList button")
        activate("#solo")
        visit("build")
        page.select_option("#template", "Land rover")
        expect(page.locator("#checks")).to_contain_text("pass")
        visit("bench")
        activate("#scan")
        expect(page.locator("#result")).not_to_be_empty()
        visit("code")
        page.select_option("#grade", "6")
        for label in ("Set counter", "Repeat counter", "If blocked", "Add right turn",
                      "Else", "Add move", "End group", "End group"):
            button = page.get_by_role("button", name=label, exact=True)
            if width == 390:
                button.tap()
            else:
                button.press("Enter")
        visit("simulate")
        activate("#run")
        expect(page.locator("#runNote")).to_contain_text("Mission complete", timeout=60000)
        visit("missions")
        activate("#save")
        expect(page.locator("#projects img").first).to_be_visible()
        visit("teacher")
        expect(page.locator("#t-progress")).to_contain_text("First steps: completed")
        for selector in ("#t-plan", "#t-sheet"):
            with page.expect_download() as download:
                activate(selector)
            assert download.value.failure() is None
        assert not errors, errors
        print(engine, width, "passed")
        page.close()
    browser.close()
