"""Static browser integration: replay licensed OSM data at the public API boundary.
No live-provider uptime assumption. Production Pages bundle is never modified.
"""
import json,os
from pathlib import Path
from playwright.sync_api import sync_playwright
base=os.environ.get("WAYLOOM_PAGES_TEST_URL","http://127.0.0.1:8081/wayloom/")
fixture=Path(os.environ["WAYLOOM_LIVE_FIXTURE"]).read_text()
providers=["https://overpass.private.coffee/api/interpreter","https://maps.mail.ru/osm/tools/overpass/api/interpreter"]
Path("test-results").mkdir(exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path=os.environ.get("WAYLOOM_CHROMIUM") or None,args=["--no-sandbox","--disable-dev-shm-usage","--enable-unsafe-swiftshader","--use-angle=swiftshader"])
    for viewport in ({"width":1440,"height":1000},{"width":390,"height":844}):
        context=browser.new_context(viewport=viewport,locale="en-US",reduced_motion="reduce",service_workers="block",accept_downloads=True)
        page=context.new_page()
        errors=[];requests=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        # Simulate a genuinely cold city by hiding Andorra's fast-start pack
        # only in this test context; actual roads/places are replayed from PBF.
        def manifest(route):
            response=route.fetch()
            obj=response.json()
            obj["cities"]=[c for c in obj["cities"] if c["id"]!="andorra"]
            route.fulfill(json=obj)
        context.route("**/packs/index.json",manifest)
        def provider(route):
            requests.append((route.request.method,route.request.url))
            assert route.request.method=="POST"
            assert "data=" in (route.request.post_data or "")
            if len(requests)==1:
                route.fulfill(status=504,headers={"access-control-allow-origin":"*"},body="busy")
            else:
                route.fulfill(status=200,headers={"access-control-allow-origin":"*","content-type":"application/json"},body=fixture)
        for url in providers:context.route(url,provider)
        page.goto(base,wait_until="domcontentloaded")
        page.locator("#citySelect option[value=saratov]").wait_for(state="attached",timeout=60000)
        page.locator("#worldPicker summary").click()
        page.locator("#worldCountry option[value=AD]").wait_for(state="attached",timeout=20000)
        page.locator("#worldCountry").select_option("AD")
        page.locator("#worldQuery").fill("Andorra la Vella")
        button=page.locator("#worldResults button").first
        button.wait_for(timeout=20000)
        page.locator("#worldProvider").select_option("coffee")
        button.click()
        page.wait_for_function("document.querySelector('#worldInfo').textContent.includes('could not be loaded')",timeout=90000)
        assert page.locator("#citySelect").input_value()=="saratov"
        page.locator("#worldProvider").select_option("vk")
        button.click()
        page.wait_for_function("document.querySelector('#citySelect').value.startsWith('live-ad-') && !document.querySelector('#citySelect').disabled",timeout=90000)
        page.locator("#map[data-basemap-rendered=true]").wait_for(timeout=60000)
        page.locator("#departure").fill("2027-01-02T10:00")
        page.locator("#buildBtn").click()
        page.locator("#results:not([hidden])").wait_for(timeout=45000)
        assert page.locator("#routeChoices button").count()>=2
        assert page.locator(".stop-num").count()>=1
        assert page.locator("body").evaluate("(el)=>el.scrollWidth <= window.innerWidth+2")
        assert requests==[("POST",providers[0]),("POST",providers[1])],requests
        assert not errors,errors
        with page.expect_download() as downloaded:page.locator("#exportRoute").click()
        assert "<trkpt " in Path(downloaded.value.path()).read_text()
        page.screenshot(path=f"test-results/live-{viewport['width']}.png",full_page=True)
        page.reload(wait_until="domcontentloaded")
        page.wait_for_function("document.querySelector('#citySelect').value.startsWith('live-ad-')",timeout=60000)
        assert len(requests)==2,"cached city should not re-query the provider"
        print("PASS",viewport,"new city / provider failure / cache / real graph")
        context.close()
    browser.close()
