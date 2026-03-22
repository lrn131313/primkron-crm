"""
Full CRM Analysis — Single agent session, explores ALL pages.
One agent, one browser, navigates everything sequentially.
Uses Claude Sonnet via claude-code-proxy (MAX subscription, zero API cost).

Usage:
  python tests/e2e/analyze_crm_full.py "https://your-crm-url.com"
"""

import asyncio
import os
import sys
from datetime import datetime
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), '..', '..', '.env'))

from browser_use import Agent, BrowserProfile, BrowserSession
from browser_use.llm.anthropic.chat import ChatAnthropic

TARGET_URL = sys.argv[1] if len(sys.argv) > 1 else "https://sperm-kissing-sheet-throwing.trycloudflare.com"

OUTPUT_DIR = os.path.join(os.path.dirname(__file__), '..', 'reports')
os.makedirs(OUTPUT_DIR, exist_ok=True)
REPORT_FILE = os.path.join(OUTPUT_DIR, f"crm_full_analysis_{datetime.now().strftime('%Y%m%d_%H%M%S')}.md")


async def run_analysis():
    # Claude Sonnet via claude-code-proxy (localhost:42069)
    llm = ChatAnthropic(
        model="claude-sonnet-4-20250514",
        base_url="http://localhost:42069/v1",
        api_key="proxy-no-key-needed",
        max_tokens=8096,
    )

    url = TARGET_URL

    browser_profile = BrowserProfile(headless=False)
    browser_session = BrowserSession(browser_profile=browser_profile)

    print(f"\n{'='*60}")
    print(f"  FULL CRM ANALYSIS — Claude Sonnet via Proxy")
    print(f"  Target: {url}")
    print(f"  LLM:    claude-sonnet-4-20250514 (via proxy)")
    print(f"  Report: {REPORT_FILE}")
    print(f"{'='*60}\n")

    agent = Agent(
        task=f"""You are a senior CRM analyst reviewing a Romanian auto dealership CRM called VeloDesk.
You must explore EVERY page of this application and document what you find.
Be EXTREMELY thorough — click on everything, scroll through everything, open every form.

The app is at: {url}
There is NO login required — you go directly to the dashboard.

You MUST visit ALL of these pages IN ORDER. For each page, document what you see:

═══════════════════════════════════════════
PAGE 1: DASHBOARD ({url}/dashboard)
═══════════════════════════════════════════
- List ALL KPI cards (label, value, subtitle)
- Describe ALL charts/graphs (type, data, colors)
- List recent sales entries (client, car, price, date)
- List recent service entries (client, car, type, status)
- Describe the sidebar navigation (every menu item)
- Note the header bar (search, notifications, user menu)
- Test dark mode toggle
- Document color scheme, layout, spacing

═══════════════════════════════════════════
PAGE 2: CALENDAR ({url}/calendar)
═══════════════════════════════════════════
Click "Calendar" in sidebar.
- What views are available? (Month, Week, Day?)
- Are events color-coded? What colors for what?
- Click on different views if available
- Is there a sidebar with summary?
- Can you add events? How?
- Click on any event — what shows?

═══════════════════════════════════════════
PAGE 3: INVENTAR ({url}/inventar)
═══════════════════════════════════════════
Click "Inventar" in sidebar.
- How are cars displayed? Grid or List? Can you toggle?
- How many cars total?
- What columns/fields per car? (brand, model, year, price, status, VIN?)
- What filters exist? (brand, status, price, fuel type?)
- Click on ONE car — describe the detail page (every section, every field)
- Is there an "Add car" button? Click it — describe the form fields
- Are there ITP/RCA alerts?
- How are images shown?

═══════════════════════════════════════════
PAGE 4: CLIENTI ({url}/clienti)
═══════════════════════════════════════════
Click "Clienti" in sidebar.
- Describe the client table (columns, badges, search)
- Is there PF/PJ distinction? How shown?
- How many clients total?
- Click on ONE client — what detail page shows?
- Click "+ Adauga Client" — describe ALL form fields
- Are there action buttons per row? What do they do?
- Is there GDPR consent?

═══════════════════════════════════════════
PAGE 5: LEAD-URI ({url}/leaduri)
═══════════════════════════════════════════
Click "Lead-uri" in sidebar.
- Is it Kanban board? What columns/stages?
- What does each lead card show?
- Can you drag and drop?
- Counter per column?
- How to add a new lead? Describe the form
- Click on a lead — what details show?

═══════════════════════════════════════════
PAGE 6: TEST DRIVE ({url}/test-drive)
═══════════════════════════════════════════
Click "Test Drive" in sidebar.
- What's the layout? Agenda? Cards? Table?
- How to schedule a test drive?
- What statuses exist?
- Are there KPI counters?
- Documents needed checklist?
- Click on any test drive for details

═══════════════════════════════════════════
PAGE 7: VANZARI ({url}/vanzari)
═══════════════════════════════════════════
Click "Vanzari" in sidebar.
- Describe KPI cards
- Describe the sales table (columns, data)
- Contract numbering system?
- Payment types available?
- Click on one sale — describe detail page
- Click "+ Vanzare Noua" — describe the form
- Is there a price/TVA calculator?

═══════════════════════════════════════════
PAGE 8: SERVICE ({url}/service)
═══════════════════════════════════════════
Click "Service" in sidebar.
- Describe KPI cards
- Describe the service table (columns, statuses)
- Click on a service order — detail page
- Click "+ Comanda Noua" — describe the form
- What statuses exist? How are they shown?

═══════════════════════════════════════════
PAGE 9: DOCUMENTE ({url}/documente)
═══════════════════════════════════════════
Click "Documente" in sidebar.
- What categories exist?
- How many document types total?
- Is there a template system?
- Can you generate/preview documents?
- Describe the layout (sidebar categories + preview?)

═══════════════════════════════════════════
PAGE 10: RAPOARTE ({url}/rapoarte)
═══════════════════════════════════════════
Click "Rapoarte" in sidebar.
- What reports are available?
- What charts/data?
- Can you filter by date range?
- Export options?

═══════════════════════════════════════════
PAGE 11: SETARI ({url}/setari)
═══════════════════════════════════════════
Click "Setari" in sidebar.
- What tabs/sections exist?
- Company info form fields?
- Agent management?
- Document series config?
- Branding/logo?

═══════════════════════════════════════════
FINAL SUMMARY
═══════════════════════════════════════════
After visiting ALL pages, write a comprehensive report with:

1. **FEATURES FOUND** — bullet list of every feature/capability
2. **UX ASSESSMENT** — layout quality, navigation, responsiveness, dark mode, animations
3. **DESIGN ASSESSMENT** — colors, typography, spacing, icons, visual hierarchy
4. **WHAT WORKS WELL** — top 10 things this CRM does great
5. **WHAT'S MISSING OR WEAK** — top 10 gaps or issues
6. **COMPARISON NOTES** — things a competing CRM should definitely copy vs. avoid

Format your final report in clean Markdown.
""",
        llm=llm,
        browser_session=browser_session,
        max_actions_per_step=10,
    )

    result = await agent.run(max_steps=150)

    result_text = str(result)

    with open(REPORT_FILE, 'w', encoding='utf-8') as f:
        f.write(f"# VeloDesk CRM — Full Analysis Report\n")
        f.write(f"**Date:** {datetime.now().strftime('%Y-%m-%d %H:%M')}\n")
        f.write(f"**Target:** {url}\n")
        f.write(f"**Analyzer:** browser-use (claude-sonnet-4 via proxy)\n\n---\n\n")
        f.write(result_text)

    print(f"\n{'='*60}")
    print(f"  REPORT SAVED: {REPORT_FILE}")
    print(f"{'='*60}\n")

    try:
        await browser_session.close()
    except Exception:
        pass
    return REPORT_FILE


if __name__ == "__main__":
    report_path = asyncio.run(run_analysis())
    print(f"\nDone! Report at: {report_path}")
