"""Browser acceptance checks against a built site or a public Pages URL."""
from playwright.sync_api import sync_playwright
import os, pathlib, time
out=pathlib.Path("screens")
out.mkdir(exist_ok=True)
base=os.getenv("BASE_URL","http://127.0.0.1:4173/")
with sync_playwright() as p:
    browser=p.chromium.launch()
    page=browser.new_page()
    page.set_default_timeout(6000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("console",lambda msg:errors.append(msg.text) if msg.type=="error" else None)
    page.goto(base,wait_until='networkidle')
    page.locator('.hero').wait_for()
    page.evaluate('document.fonts.ready')
    for w in [1440,1280,768,390,340]:
        page.set_viewport_size({'width':w,'height':940 if w>600 else 844})
        page.screenshot(path=out/f'{w}.png')
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),w
    page.set_viewport_size({'width':1440,'height':960})
    page.locator('.hero').screenshot(path=out/'preview.png')
    page.get_by_role('button',name='Run 2',exact=True).click()
    page.locator('.node button').first.hover()
    page.locator('.node button').first.focus()
    page.keyboard.press('Enter')
    page.locator('table').first.wait_for()
    page.locator('.logo').click()
    page.locator('.tools button').first.click()
    page.locator('.tools select').last.select_option(index=1)
    page.locator('.actions a').first.click()
    page.locator('.filters select').first.select_option(index=1)
    page.locator('.filters select').nth(1).select_option(index=2)
    page.locator('.filters select').nth(2).select_option(index=1)
    page.locator('.filters select').nth(4).select_option(index=1)
    page.wait_for_function("location.hash.includes('intent=')")
    page.reload()
    page.locator('table').first.wait_for()
    assert page.locator('.filters select').first.input_value()
    with page.expect_download():
        page.get_by_text("CSV",exact=True).first.click()
    page.locator('.filters button').click()
    page.locator('.bars').first.wait_for()
    page.screenshot(path=out/'explorer.png')
    page.locator('nav a').nth(2).click()
    page.locator('.inside details').first.locator('summary').click()
    assert page.locator('pre').first.is_visible()
    assert page.locator('button:disabled').count()==1
    page.locator('nav a').nth(3).click()
    page.locator('article pre').first.wait_for()
    page.locator('nav a').nth(4).click()
    page.locator('a[download]').first.wait_for()
    for a in page.locator('a[download]').all():
        with page.expect_download() as info:
            a.click()
        assert info.value.path().stat().st_size>10
    page.set_viewport_size({'width':390,'height':844})
    page.locator('.menu').click()
    page.locator('nav a').first.click()
    page.locator('.hero').wait_for()
    page.locator('.actions a').last.click()
    page.locator('.inside').wait_for()
    page.goto(base+'#explorer?brand=missing-brand')
    page.locator('a[href="#explorer"]').last.wait_for()
    assert 'match' in page.locator('main').inner_text()
    assert not errors,errors
    print("Real replay, focus, responsive sizing, navigation, filters, deep links, raw records, empty state and downloads passed.")
    browser.close()
