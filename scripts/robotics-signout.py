"""Ensure delayed classroom responses cannot restore a signed-out teacher's data."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("BROWSER_PATH"))
    page = browser.new_page()
    page.route("**/api/robotics/account/verify", lambda r: r.fulfill(json={"token":"test-session"}))
    pending = []
    page.route("**/api/robotics/gallery", lambda r: pending.append(r))
    page.goto("http://127.0.0.1:8123/robotics-lab.html#missions")
    with page.expect_request("**/api/robotics/gallery"):
        page.get_by_role("button", name="Sign in", exact=True).click()
    page.get_by_role("button", name="Sign out").click()
    with page.expect_request_finished(lambda req: req.url.endswith("/api/robotics/gallery")):
        pending[0].fulfill(json={"teacher":True,"projects":[{"id":"test-id","project":{"name":"Private"}}]})
    page.evaluate("()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))")
    expect(page.locator("#gallery")).to_be_empty(timeout=1000)
    expect(page.locator("#review")).to_be_empty(timeout=1000)
    expect(page.locator("#class-note")).to_have_text("Signed out.")
    browser.close()
