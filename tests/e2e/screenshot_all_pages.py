"""
Screenshot every page of the CRM + extract rendered HTML.
No AI needed — just Playwright automation.
"""

import asyncio
import os
import sys
from datetime import datetime

TARGET_URL = sys.argv[1] if len(sys.argv) > 1 else "https://sperm-kissing-sheet-throwing.trycloudflare.com"

OUTPUT_DIR = os.path.join(os.path.dirname(__file__), '..', 'reports', 'screenshots')
HTML_DIR = os.path.join(os.path.dirname(__file__), '..', 'reports', 'html')
os.makedirs(OUTPUT_DIR, exist_ok=True)
os.makedirs(HTML_DIR, exist_ok=True)

PAGES = [
    ("dashboard", "/dashboard"),
    ("calendar", "/calendar"),
    ("inventar", "/inventar"),
    ("clienti", "/clienti"),
    ("leaduri", "/leaduri"),
    ("test-drive", "/test-drive"),
    ("vanzari", "/vanzari"),
    ("service", "/service"),
    ("documente", "/documente"),
    ("rapoarte", "/rapoarte"),
    ("setari", "/setari"),
]


async def run():
    from playwright.async_api import async_playwright

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            viewport={"width": 1920, "height": 1080},
            locale="ro-RO",
        )
        page = await context.new_page()

        for name, path in PAGES:
            url = f"{TARGET_URL}{path}"
            print(f"  📸 {name}: {url}")

            try:
                await page.goto(url, wait_until="networkidle", timeout=30000)
                # Wait extra for React to render
                await page.wait_for_timeout(2000)

                # Screenshot full page
                screenshot_path = os.path.join(OUTPUT_DIR, f"{name}.png")
                await page.screenshot(path=screenshot_path, full_page=True)

                # Also scroll down and take another screenshot if page is long
                page_height = await page.evaluate("document.body.scrollHeight")
                if page_height > 1200:
                    await page.evaluate("window.scrollTo(0, document.body.scrollHeight / 2)")
                    await page.wait_for_timeout(500)
                    screenshot_path2 = os.path.join(OUTPUT_DIR, f"{name}_scrolled.png")
                    await page.screenshot(path=screenshot_path2, full_page=False)

                # Extract rendered HTML (inner text for analysis)
                text_content = await page.evaluate("document.body.innerText")
                html_content = await page.evaluate("document.body.innerHTML")

                # Save both
                with open(os.path.join(HTML_DIR, f"{name}.txt"), "w", encoding="utf-8") as f:
                    f.write(f"=== {name.upper()} — {url} ===\n\n")
                    f.write("--- VISIBLE TEXT ---\n")
                    f.write(text_content)
                    f.write("\n\n--- HTML STRUCTURE (first 50000 chars) ---\n")
                    f.write(html_content[:50000])

                print(f"    ✅ Screenshot + HTML saved ({len(text_content)} chars text)")

            except Exception as e:
                print(f"    ❌ Error: {e}")

        # Also do dark mode screenshots of dashboard
        print(f"\n  🌙 Dark mode screenshots...")
        await page.goto(f"{TARGET_URL}/dashboard", wait_until="networkidle", timeout=30000)
        await page.wait_for_timeout(2000)

        # Try to click dark mode toggle
        try:
            dark_btn = page.locator("text=Mod intunecat").first
            if await dark_btn.is_visible():
                await dark_btn.click()
                await page.wait_for_timeout(1000)
                await page.screenshot(
                    path=os.path.join(OUTPUT_DIR, "dashboard_dark.png"),
                    full_page=True
                )
                print(f"    ✅ Dark mode screenshot saved")
        except Exception as e:
            print(f"    ⚠️ Dark mode toggle not found: {e}")

        await browser.close()

    print(f"\n{'='*50}")
    print(f"  ✅ All screenshots saved to: {OUTPUT_DIR}")
    print(f"  ✅ All HTML saved to: {HTML_DIR}")
    print(f"{'='*50}")


if __name__ == "__main__":
    asyncio.run(run())
