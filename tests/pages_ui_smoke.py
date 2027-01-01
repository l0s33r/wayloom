"""Test actual local graph and map on a purely static project-Pages URL."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
base=os.environ.get("WAYLOOM_PAGES_TEST_URL","http://127.0.0.1:8081/wayloom/")
Path("test-results").mkdir(exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path=os.environ.get("WAYLOOM_CHROMIUM") or None,args=["--no-sandbox","--disable-dev-shm-usage","--enable-unsafe-swiftshader","--use-angle=swiftshader"])
    for viewport in ({"width":1440,"height":1000},{"width":390,"height":844}):
        context=browser.new_context(viewport=viewport,locale="ru-RU",reduced_motion="reduce",accept_downloads=True)
        page=context.new_page()
        errors=[]; requests=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.on("console",lambda m:print("BROWSER",m.type,m.text[:400]) if m.type in ("error","warning") else None)
        context.on("request",lambda r:requests.append(r.url))
        page.goto(base,wait_until="domcontentloaded")
        page.locator("#citySelect option[value=saratov]").wait_for(state="attached",timeout=60000)
        page.locator("#map[data-basemap-rendered=true]").wait_for(timeout=30000)
        assert page.locator("#citySelect").input_value()=="saratov"
        page.locator("#departure").fill("2026-12-30T10:00")
        page.locator("#buildBtn").click()
        page.locator("#results:not([hidden])").wait_for(timeout=15000)
        assert page.locator(".stop-num").count()>=2
        assert page.locator("#routeChoices button").count()==4
        primary=page.locator("#itinerary h3").all_text_contents()
        page.locator("#routeChoices button").nth(1).click()
        assert page.locator("#routeChoices button").nth(1).get_attribute("aria-pressed")=="true"
        assert set(page.locator("#itinerary h3").all_text_contents())!=set(primary)
        page.locator(".marker").first.wait_for(timeout=15000)
        assert page.locator(".marker").count()>=3
        assert page.locator("body").evaluate("(el)=>el.scrollWidth <= window.innerWidth+2")
        assert not errors,errors
        assert not any("/packs/moscow/" in u or "/packs/andorra/" in u for u in requests),requests
        assert not any("/api/" in u or (u.startswith(("http://","https://")) and not u.startswith(base)) for u in requests),requests
        with page.expect_download() as downloaded:page.locator("#exportRoute").click()
        assert "<trkpt " in Path(downloaded.value.path()).read_text()
        page.locator("#toast").wait_for(state="hidden",timeout=8000)
        page.locator("#map").scroll_into_view_if_needed()
        page.screenshot(path=f"test-results/pages-{viewport['width']}.png",full_page=True)
        if viewport["width"]==1440:
            page.locator("#citySelect").select_option("moscow")
            page.wait_for_function("document.querySelector('#citySelect').value==='moscow' && !document.querySelector('#citySelect').disabled",timeout=60000)
            page.locator("#map[data-basemap-rendered=true]").wait_for(timeout=30000)
            page.locator("#departure").fill("2026-12-30T10:00")
            page.locator("#buildBtn").click()
            page.locator("#results:not([hidden])").wait_for(timeout=20000)
            assert page.locator(".stop-num").count()>=2
            assert not errors,errors
            # The catalog's real Saint Petersburg coverage must be discoverable in Russian.
            page.locator("#citySearch").fill("Петербург")
            assert page.locator("#citySelect option[value=saint-petersburg]").count()==1
            assert page.locator("#citySelect option[value=istanbul]").count()==0
            page.locator("#citySelect").select_option("saint-petersburg")
            page.wait_for_function("document.querySelector('#citySelect').value==='saint-petersburg' && !document.querySelector('#citySelect').disabled",timeout=60000)
            page.locator("#map[data-basemap-rendered=true]").wait_for(timeout=60000)
            page.locator("#departure").fill("2027-01-02T10:00")
            page.locator("#buildBtn").click()
            page.locator("#results:not([hidden])").wait_for(timeout=20000)
            assert page.locator(".stop-num").count()>=2
            # Explicit offline download. Wait for actual graph, complete map and shared map labels.
            page.locator("#offlinePanel:not([hidden])").wait_for(timeout=30000)
            page.wait_for_function("!!navigator.serviceWorker.controller",timeout=30000)
            page.locator("#offlineToggle").click()
            page.locator("#offlineToggle[data-ready=true]").wait_for(timeout=120000)
            page.locator("#saveRoute").click()
            context.set_offline(True)
            page.reload(wait_until="domcontentloaded")
            page.locator("#citySelect option[value=saint-petersburg]").wait_for(state="attached",timeout=60000)
            assert page.locator("#citySelect").input_value()=="saint-petersburg"
            page.locator("#map[data-basemap-rendered=true]").wait_for(timeout=60000)
            page.locator("#departure").fill("2027-01-02T10:00")
            page.locator("#buildBtn").click()
            page.locator("#results:not([hidden])").wait_for(timeout=30000)
            assert page.locator(".stop-num").count()>=2
            with page.expect_download() as downloaded:page.locator("#exportRoute").click()
            assert "<trkpt " in Path(downloaded.value.path()).read_text()
            page.locator("#citySelect").select_option("istanbul")
            page.wait_for_function("document.querySelector('#citySelect').value==='saint-petersburg' && !document.querySelector('#citySelect').disabled",timeout=10000)
            context.set_offline(False)
            page.locator("#citySelect").select_option("istanbul")
            page.wait_for_function("document.querySelector('#citySelect').value==='istanbul' && !document.querySelector('#citySelect').disabled",timeout=60000)
            page.locator("#map[data-basemap-rendered=true]").wait_for(timeout=60000)
            page.locator("#departure").fill("2027-01-02T10:00")
            page.locator("#buildBtn").click()
            page.locator("#results:not([hidden])").wait_for(timeout=30000)
            assert page.locator(".stop-num").count()>=2
            page.screenshot(path="test-results/pages-istanbul.png",full_page=True)
            page.locator("#worldPicker summary").click()
            page.locator("#worldCountry option[value=JP]").wait_for(state="attached",timeout=20000)
            page.locator("#worldCountry").select_option("JP")
            page.locator("#worldQuery").fill("Tokyo")
            page.wait_for_function("Array.from(document.querySelectorAll('#worldResults button')).some(x=>!x.disabled && (x.innerText.includes('Токио')||x.innerText.includes('Tokyo')))",timeout=20000)
            page.locator("#worldResults button:not([disabled])").first.click()
            page.wait_for_function("document.querySelector('#citySelect').value==='tokyo' && !document.querySelector('#citySelect').disabled",timeout=60000)
            page.locator("#map[data-basemap-rendered=true]").wait_for(timeout=60000)
            page.locator("#departure").fill("2027-01-02T10:00")
            page.locator("#buildBtn").click()
            page.locator("#results:not([hidden])").wait_for(timeout=30000)
            assert page.locator("#routeChoices button").count()==4
            assert not errors,errors
            assert not any("/api/" in u or (u.startswith(("http://","https://")) and not u.startswith(base)) for u in requests),requests
        print(viewport,"PASS",page.locator("#metrics").inner_text().replace("\n"," | "))
        context.close()
    browser.close()
