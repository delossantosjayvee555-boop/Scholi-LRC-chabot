"""Firefox ESR check with Selenium and a local build served on port 8123."""
import os
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.support.ui import Select, WebDriverWait

options = webdriver.FirefoxOptions()
if os.getenv("FIREFOX_BIN"):
    options.binary_location = os.environ["FIREFOX_BIN"]
options.set_preference("webgl.force-enabled", True)
with webdriver.Firefox(options=options, service=Service(os.getenv("GECKODRIVER"))) as driver:
    print(driver.capabilities["browserVersion"])
    driver.implicitly_wait(10)
    driver.get("http://127.0.0.1:8123/robotics-lab.html")

    def element(selector):
        return driver.find_element(By.CSS_SELECTOR, selector)

    def visit(route):
        element(f'nav a[href="#{route}"]').click()
        WebDriverWait(driver, 15).until(lambda _: element(f'[data-view="{route}"]').is_displayed())
        print(route)

    visit("lab")
    element("#calm").click()
    element("#partList button").click()
    element("#solo").click()
    visit("build")
    Select(element("#template")).select_by_visible_text("Land rover")
    assert "pass" in element("#checks").text
    visit("bench")
    element("#scan").click()
    assert element("#result").text
    visit("code")
    Select(element("#grade")).select_by_value("6")
    element("#quick button")
    for name in ("Set counter", "Repeat counter", "If blocked", "Add right turn",
                 "Else", "Add move", "End group", "End group"):
        driver.find_element(By.XPATH, f"//button[text()='{name}']").send_keys(Keys.ENTER)
    visit("simulate")
    element("#run").click()
    WebDriverWait(driver, 45).until(lambda _: "Mission complete" in element("#runNote").text)
    visit("missions")
    element("#save").click()
    WebDriverWait(driver, 10).until(lambda _: element("#projects img").is_displayed())
    visit("teacher")
    assert "First steps: completed" in element("#t-progress").text
    element("#t-sheet").click()
    element("#t-plan").click()
    print("passed")
