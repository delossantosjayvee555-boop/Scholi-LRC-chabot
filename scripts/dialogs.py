"""Keyboard/dialog regression check (needs the same setup as check.py and `node server.mjs` running).
Asserts: Tab never leaves an open modal dialog, Escape closes it, focus returns to the control that opened it."""
import sys
from playwright.sync_api import sync_playwright
fails=[]
def check(ok,msg):
    print(('PASS ' if ok else 'FAIL ')+msg)
    if not ok: fails.append(msg)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1366,'height':768}); pg.goto('http://localhost:8787/',wait_until='load'); pg.wait_for_timeout(600)
    # Librarian panel
    pg.focus('#admOpen'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    inside=[]
    for _ in range(25): pg.keyboard.press('Tab'); inside.append(pg.evaluate("document.querySelector('#adm').contains(document.activeElement)"))
    check(all(inside),'Librarian panel traps Tab')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    check(pg.evaluate("document.activeElement.id==='admOpen'"),'Librarian panel returns focus to its opener')
    # Find-books dialog
    pg.focus('#catBtn'); pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
    inside=[]
    for _ in range(30): pg.keyboard.press('Tab'); inside.append(pg.evaluate("document.querySelector('#fb').contains(document.activeElement)"))
    check(all(inside),'Find-books dialog traps Tab')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    check(pg.evaluate("document.activeElement.id==='catBtn'"),'Find-books dialog returns focus to its opener')
    b.close()
sys.exit(1 if fails else 0)
