"""Optional offline smoke test. Run with a Python environment containing Playwright."""
from pathlib import Path
import zipfile
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "website"
OUT = ROOT / "build" / "screenshots"
OUT.mkdir(parents=True, exist_ok=True)
PIXELS = """c => {
    const tmp = document.createElement('canvas')
    tmp.width = c.width
    tmp.height = c.height
    const ctx = tmp.getContext('2d')
    ctx.drawImage(c, 0, 0)
    const rgba = ctx.getImageData(0, 0, c.width, c.height).data
    let count = 0, sum = 0, margin = Math.max(c.width, c.height)
    for (let n=0; n<rgba.length; n+=4) {
        if (rgba[n+3] === 0) continue
        const x=(n/4)%c.width, y=Math.floor(n/4/c.width)
        margin=Math.min(margin,x,y,c.width-x-1,c.height-y-1)
        sum+=rgba[n] * (x+1)
        count++
    }
    return [count, sum, margin]
}"""


def verify(browser, width, height):
    page = browser.new_page(viewport=dict(width=width, height=height))
    page.set_default_timeout(6000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto((SITE / "index.html").as_uri() + "#make_box_rsolid")
    canvas = page.locator("#cad")
    canvas.wait_for()
    page.screenshot(path=OUT / f"atlas-{width}.png")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.locator("h1").first.inner_text().startswith("make_box_rsolid")
    for side in ("source", "fc", "sw", "fu"):
        page.locator(f'[data-side="{side}"]').click()
        count, value, margin = canvas.evaluate(PIXELS)
        print(width, side, count, margin)
        assert count > 800 and margin > 0
    rect = canvas.bounding_box()
    page.mouse.move(rect["x"] + rect["width"]/2, rect["y"] + rect["height"]/2)
    page.mouse.down()
    page.mouse.move(rect["x"] + rect["width"]*0.7, rect["y"] + rect["height"]*0.57, steps=4)
    page.mouse.up()
    assert value != canvas.evaluate(PIXELS)[1]
    if width > 800:
        page.locator("#script").select_option("fu")
        assert "CADIR_ROOT" in page.locator("#code").inner_text()
        page.locator("#script").select_option("code")
        with page.expect_download() as event:
            page.locator("#download").click()
        with zipfile.ZipFile(event.value.path()) as z:
            assert "source.scadpkg" in z.namelist()
        page.locator("#overview").click()
        assert page.locator("#matrix tbody tr").count() >= 199
        page.locator("#benchmark").click()
        assert page.locator("#benchReport").is_visible()
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", args=["--enable-unsafe-swiftshader"])
        verify(browser, 1440, 960)
        verify(browser, 390, 844)
        browser.close()
