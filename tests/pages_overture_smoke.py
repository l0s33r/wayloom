"""Cold city in an actual browser, no API interception or own backend."""
import os
from playwright.sync_api import sync_playwright
base=os.environ.get("WAYLOOM_PAGES_TEST_URL","http://127.0.0.1:8081/wayloom/")
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,args=["--no-sandbox","--disable-dev-shm-usage","--enable-unsafe-swiftshader","--use-angle=swiftshader"])
    context=browser.new_context(viewport={"width":390,"height":844},locale="en-US",reduced_motion="reduce",service_workers="block")
    page=context.new_page()
    errors=[];paths=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.on("console",lambda m:print("BROWSER",m.type,m.text[:200]) if m.type=="error" else None)
    context.on("request",lambda r:paths.append(r.url))
    page.goto(base,wait_until="domcontentloaded")
    page.locator("#citySelect option[value=saratov]").wait_for(state="attached",timeout=60000)
    page.locator("#worldPicker summary").click()
    page.locator("#worldCountry option[value=IS]").wait_for(state="attached",timeout=30000)
    page.locator("#worldCountry").select_option("IS")
    page.locator("#worldQuery").fill("Reykjavik")
    page.locator("#worldResults button").first.click(timeout=30000)
    page.wait_for_function("document.querySelector('#citySelect').value.startsWith('live-is-') && !document.querySelector('#citySelect').disabled",timeout=175000)
    page.locator("#map[data-basemap-rendered=true]").wait_for(timeout=60000)
    page.locator("#departure").fill("2027-01-02T10:00")
    page.locator("#buildBtn").click()
    page.locator("#results:not([hidden])").wait_for(timeout=45000)
    assert page.locator("#routeChoices button").count()>=2
    assert page.locator(".stop-num").count()>=1
    assert any("overturemaps-us-west-2.s3.us-west-2.amazonaws.com" in x for x in paths)
    assert not errors,errors
    print("COLD MOBILE PAGE PASS",page.locator("#metrics").inner_text())
    context.close();browser.close()
