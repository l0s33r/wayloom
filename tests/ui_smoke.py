"""Browser smoke test against an already-running real regional deployment."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
BASE=os.environ.get("WAYLOOM_TEST_URL","http://127.0.0.1:8000")
CITY=os.environ.get("WAYLOOM_TEST_CITY","Andorra la Vella")
Path("test-results").mkdir(exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,args=["--no-sandbox","--disable-dev-shm-usage","--enable-unsafe-swiftshader","--use-angle=swiftshader"])
    for viewport in ({"width":1440,"height":1000},{"width":390,"height":844}):
        context=browser.new_context(viewport=viewport,locale="en-US",reduced_motion="reduce",accept_downloads=True)
        page=context.new_page()
        errors=[]; external=[]; map_ranges=[]
        page.on("request", lambda r: external.append(r.url) if r.url.startswith(("http://","https://")) and not r.url.startswith(BASE+"/") else None)
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.on("console", lambda m: print("BROWSER",m.type,m.text[:500]) if m.type in ("error","warning") else None)
        page.on("requestfailed",lambda r: print("FAILED",r.url,r.failure))
        page.on("response",lambda r: map_ranges.append(r.status) if "/maps/base.pmtiles" in r.url else None)
        page.goto(BASE,wait_until="networkidle")
        page.locator("#coverage").wait_for()
        page.locator("#search").fill(CITY)
        page.locator("#suggestions button").first.wait_for(timeout=10000)
        page.locator("#suggestions button").first.click()
        page.locator("[data-time='180']").click()
        page.locator("#buildBtn").click()
        page.locator("#results:not([hidden])").wait_for(timeout=30000)
        assert page.locator(".stop").count()>1
        assert page.locator("body").evaluate("(el)=>el.scrollWidth <= window.innerWidth+2")
        assert page.locator(".maplibregl-canvas").count()==1
        page.locator(".marker").first.wait_for(timeout=15000)
        assert page.locator(".marker").count()>=len(page.locator(".stop-num").all())+1
        assert 206 in map_ranges,map_ranges
        page.locator("#map[data-basemap-rendered=true]").wait_for(timeout=20000)
        assert not errors,errors
        page.locator("#saveRoute").click()
        page.locator("#savedBtn").click()
        assert page.locator("#savedList .saved-item").count()==1
        page.locator("#closeSaved").click()
        with page.expect_download() as downloaded:page.locator("#exportRoute").click()
        xml=Path(downloaded.value.path()).read_text()
        assert "<gpx " in xml and "<trkpt " in xml
        # The public app must not make any cross-origin API/tile requests.
        assert not external,external
        page.locator("#toast").wait_for(state="hidden",timeout=8000)
        page.locator("#map").scroll_into_view_if_needed()
        page.screenshot(path=f"test-results/wayloom-{viewport['width']}.png",full_page=True)
        print(viewport,"PASS",page.locator("#metrics").inner_text().replace("\n"," | "))
        context.close()
    browser.close()
