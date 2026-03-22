"""
Competitor CRM Analysis — Full UX/UI/Feature audit via browser-use AI agent.

Explores every page, button, feature, and layout of the target CRM.
Analyzes from 3 perspectives:
  1. Auto dealership sales agent (daily user)
  2. UI/UX design expert
  3. Senior developer

Prerequisites:
  - pip install browser-use langchain-openai
  - python -m playwright install chromium
  - Set OPENAI_API_KEY in environment

Usage:
  python tests/e2e/analyze_competitor_crm.py
"""

import asyncio
import os
import sys
import json
from datetime import datetime
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), '..', '..', '.env'))

from browser_use import Agent, ChatOpenAI, BrowserProfile, BrowserSession

# Target CRM URL
TARGET_URL = sys.argv[1] if len(sys.argv) > 1 else "https://sperm-kissing-sheet-throwing.trycloudflare.com"
LLM_MODEL = os.getenv("E2E_LLM_MODEL", "gpt-4o-mini")

# Output file
OUTPUT_DIR = os.path.join(os.path.dirname(__file__), '..', 'reports')
os.makedirs(OUTPUT_DIR, exist_ok=True)
REPORT_FILE = os.path.join(OUTPUT_DIR, f"competitor_analysis_{datetime.now().strftime('%Y%m%d_%H%M%S')}.md")


async def analyze_section(section_name: str, instructions: str, llm, browser_session=None) -> str:
    """Run a focused analysis on one section of the CRM."""
    agent = Agent(
        task=instructions,
        llm=llm,
        browser_session=browser_session,
    )
    print(f"\n{'─'*50}")
    print(f"  Analyzing: {section_name}")
    print(f"{'─'*50}")

    try:
        result = await agent.run(max_steps=30)
        result_text = str(result)
        print(f"  ✅ {section_name} done ({len(result_text)} chars)")
        return result_text
    except Exception as e:
        error_msg = f"ERROR analyzing {section_name}: {str(e)}"
        print(f"  ❌ {error_msg}")
        return error_msg


async def run_full_analysis():
    llm = ChatOpenAI(model=LLM_MODEL)
    url = TARGET_URL

    print(f"\n{'='*60}")
    print(f"  COMPETITOR CRM FULL ANALYSIS")
    print(f"  Target: {url}")
    print(f"  LLM:    {LLM_MODEL}")
    print(f"  Report: {REPORT_FILE}")
    print(f"{'='*60}\n")

    # Visible browser — reused across all sections so login persists
    browser_profile = BrowserProfile(headless=False)
    browser_session = BrowserSession(browser_profile=browser_profile)

    sections = {}

    # ─── PHASE 1: Login/Landing page ───
    sections['landing'] = await analyze_section(
        "Landing & Login Page",
        f"""Go to {url}

You are analyzing a CRM web application for auto dealerships.
Your job is to document EVERYTHING you see. Take your time and be thorough.

ANALYZE THE LANDING/LOGIN PAGE:
1. What is the first thing you see? Describe the full page layout.
2. Is there a login form? What fields does it have?
3. Is there a registration/signup option?
4. Look at: colors, fonts, spacing, logo, branding
5. Is there any hero text, tagline, or feature highlights?
6. Check if the page is responsive — does it look good?
7. Are there any links in the header/footer?

Try to log in with these test credentials (they may or may not work):
- Email: demo@velodesk.ro
- Password: demo123

If login doesn't work, try:
- Email: admin@velodesk.ro
- Password: admin123

If neither works, try clicking any "demo" or "test" button if visible.

REPORT FORMAT:
- Page layout description (detailed)
- Login form analysis
- Visual design assessment (colors, typography, spacing)
- What works well
- What could be improved
- Screenshot description of what you see
""",
        llm,
        browser_session=browser_session
    )

    # ─── PHASE 2: Dashboard ───
    sections['dashboard'] = await analyze_section(
        "Dashboard",
        f"""Go to {url}
If there's a login page, try: demo@velodesk.ro / demo123, or admin@velodesk.ro / admin123, or look for a demo/test access button.

Once logged in (or if already on dashboard), ANALYZE THE DASHBOARD:
1. What KPI cards are shown? List each one with: label, value, icon, trend indicator
2. What charts/graphs exist? Describe type (bar, line, pie), data shown, colors
3. Is there an activity feed or recent items section?
4. Are there any alerts or notifications visible?
5. What's in the sidebar/navigation menu? List ALL menu items with icons
6. Is there a header bar? What's in it? (search, notifications, profile, dark mode toggle?)
7. Check for: Ctrl+K search, notification bell, user avatar/menu
8. Overall layout: how many columns? Card sizes? Spacing?

REPORT everything in detail. Be specific about colors (hex if possible), sizes, spacing.
Include: what's great about this dashboard, what's missing, what could be better.
""",
        llm,
        browser_session=browser_session
    )

    # ─── PHASE 3: Inventory/Cars ───
    sections['inventory'] = await analyze_section(
        "Inventory (Cars)",
        f"""Go to {url}
Log in if needed (demo@velodesk.ro / demo123 or admin@velodesk.ro / admin123).

Navigate to the INVENTORY or CARS section (look in sidebar for "Inventar", "Mașini", "Stoc", "Cars").

ANALYZE:
1. How are cars displayed? List view, grid view, or both? Can you toggle?
2. What columns/fields are shown per car? (brand, model, year, price, status, VIN, etc.)
3. What filters are available? (brand, status, price range, year, fuel type?)
4. Is there a search bar? What's the placeholder text?
5. How many cars are in the system? Is there a counter?
6. Click on a car — what details page shows? What sections exist?
7. Is there an "Add car" button? What does the form look like?
8. Are there ITP/RCA expiration alerts on cars?
9. How are images handled? Gallery? Thumbnails?
10. What statuses exist for cars? (in stock, sold, reserved?)
11. Check the car detail page thoroughly — every tab, every field

REPORT everything. Include layout, colors, UX flow, what's good, what's missing.
""",
        llm,
        browser_session=browser_session
    )

    # ─── PHASE 4: Clients/Customers ───
    sections['clients'] = await analyze_section(
        "Clients/Customers",
        f"""Go to {url}
Log in if needed (demo@velodesk.ro / demo123 or admin@velodesk.ro / admin123).

Navigate to CLIENTS section (look for "Clienți", "Customers" in sidebar).

ANALYZE:
1. How is the client list displayed? Table? Cards?
2. What columns exist? (name, type PF/PJ, phone, email, city, CNP/CUI?)
3. Is there PF (individual) vs PJ (company) distinction? How is it shown?
4. What actions are available per client? (edit, delete, view, reserve car, add task?)
5. Click on a client — what detail page shows?
6. Is there a client history? (purchases, test drives, leads, documents?)
7. "Add client" form — what fields? Is there GDPR consent checkbox?
8. Search functionality — what can you search by?
9. How does the client detail page look? Full page or sidebar?

REPORT everything with layout details, UX assessment, design quality.
""",
        llm,
        browser_session=browser_session
    )

    # ─── PHASE 5: Leads ───
    sections['leads'] = await analyze_section(
        "Leads Pipeline",
        f"""Go to {url}
Log in if needed (demo@velodesk.ro / demo123 or admin@velodesk.ro / admin123).

Navigate to LEADS section (look for "Lead-uri", "Leads", "Pipeline" in sidebar).

ANALYZE:
1. Is it Kanban board or table view? Or both?
2. If Kanban: what columns/stages exist? (New, Contacted, Interested, Offer Sent, Won, Lost?)
3. What does each lead card show? (client name, car, price, agent, date?)
4. Can you drag and drop between columns?
5. Is there a counter per column?
6. How do you add a new lead? What fields?
7. Are there filters? (agent, date range, status?)
8. Click on a lead — what detail shows?

REPORT the full pipeline experience, drag-and-drop quality, visual design.
""",
        llm,
        browser_session=browser_session
    )

    # ─── PHASE 6: Test Drive ───
    sections['test_drive'] = await analyze_section(
        "Test Drive",
        f"""Go to {url}
Log in if needed (demo@velodesk.ro / demo123 or admin@velodesk.ro / admin123).

Navigate to TEST DRIVE section (look for "Test Drive" in sidebar).

ANALYZE:
1. What's the page layout? Is there an agenda/calendar view?
2. How do you schedule a test drive? What form fields exist?
3. Is there a list of upcoming test drives?
4. What statuses exist? (Scheduled, In Progress, Completed, Cancelled?)
5. Are there KPI counters?
6. Is there a "documents needed" checklist? (driver's license, ID, agreement?)
7. Can you track km at departure/return?
8. Is there route tracking?
9. Is there an "interested" checkbox for conversion tracking?

REPORT the full test drive management experience.
""",
        llm,
        browser_session=browser_session
    )

    # ─── PHASE 7: Sales & Contracts ───
    sections['sales'] = await analyze_section(
        "Sales & Contracts",
        f"""Go to {url}
Log in if needed (demo@velodesk.ro / demo123 or admin@velodesk.ro / admin123).

Navigate to SALES or CONTRACTS section (look for "Vânzări", "Contracte", "Sales" in sidebar).

ANALYZE:
1. What's the sales page layout? KPIs? Table?
2. What fields per sale? (contract number, client, car, agent, value, date, status?)
3. How do you create a new sale? What's the form?
4. Is there a price calculator with TVA (VAT)?
5. What payment types? (Cash, Installments, Leasing, Bank Credit?)
6. Can you generate documents from a sale?
7. Contract numbering system?
8. Status tracking?

REPORT everything about the sales workflow.
""",
        llm,
        browser_session=browser_session
    )

    # ─── PHASE 8: Calendar ───
    sections['calendar'] = await analyze_section(
        "Calendar",
        f"""Go to {url}
Log in if needed (demo@velodesk.ro / demo123 or admin@velodesk.ro / admin123).

Navigate to CALENDAR section (look for "Calendar" in sidebar).

ANALYZE:
1. What views exist? (Month, Week, Day?)
2. Are events color-coded? What colors for what types?
3. Can you add events?
4. What types of events? (Test drive, Service, Sale, Task, Follow-up?)
5. Is there a sidebar with summary?
6. Click on an event — what details show?
7. Overall UX of the calendar

REPORT the calendar functionality and visual design.
""",
        llm,
        browser_session=browser_session
    )

    # ─── PHASE 9: Service ───
    sections['service'] = await analyze_section(
        "Service Module",
        f"""Go to {url}
Log in if needed (demo@velodesk.ro / demo123 or admin@velodesk.ro / admin123).

Navigate to SERVICE section (look for "Service" in sidebar).

ANALYZE:
1. What's the service page layout?
2. How are service orders displayed?
3. What fields per order? (reception number, client, car, work description, mechanic, total, status?)
4. How do you create a new service order?
5. What statuses exist?
6. Is there parts/labor tracking?
7. KPI cards?

REPORT the service management experience.
""",
        llm,
        browser_session=browser_session
    )

    # ─── PHASE 10: Documents ───
    sections['documents'] = await analyze_section(
        "Documents",
        f"""Go to {url}
Log in if needed (demo@velodesk.ro / demo123 or admin@velodesk.ro / admin123).

Navigate to DOCUMENTS section (look for "Documente", "Documents" in sidebar).

ANALYZE:
1. What document types are available?
2. Is there a template system?
3. Can you generate documents? How?
4. Is there a preview before printing?
5. Categories? (Sales, Service, Test Drive, General?)
6. How many document templates total?

REPORT the document management system.
""",
        llm,
        browser_session=browser_session
    )

    # ─── PHASE 11: Settings ───
    sections['settings'] = await analyze_section(
        "Settings",
        f"""Go to {url}
Log in if needed (demo@velodesk.ro / demo123 or admin@velodesk.ro / admin123).

Navigate to SETTINGS (look for "Setări", "Settings" in sidebar).

ANALYZE:
1. What tabs/sections exist?
2. Company info form — what fields?
3. Agent management — can you add/edit agents?
4. Document series configuration?
5. Branding/logo upload?
6. Dark mode toggle?
7. Any other settings?

REPORT the settings experience.
""",
        llm,
        browser_session=browser_session
    )

    # ─── PHASE 12: Overall UX patterns ───
    sections['ux_patterns'] = await analyze_section(
        "Global UX Patterns",
        f"""Go to {url}
Log in if needed (demo@velodesk.ro / demo123 or admin@velodesk.ro / admin123).

ANALYZE GLOBAL UX PATTERNS across the entire app:
1. Try Ctrl+K — does a command palette / global search open?
2. Check the notification bell — what notifications exist?
3. Try dark mode toggle if available
4. How does the sidebar behave? Collapsible? Fixed? Responsive?
5. What happens on mobile viewport? (resize browser to 375px width)
6. Are there loading states? Skeleton screens? Spinners?
7. Error handling — what happens with invalid inputs?
8. Are there tooltips on icons/buttons?
9. Breadcrumbs? Page titles?
10. Keyboard navigation — can you tab through elements?
11. How fast does the app feel? Any lag?
12. Overall color palette — what colors are used?
13. Typography — font family, sizes, weights
14. Spacing and padding consistency
15. Icons — what icon set? (Lucide, FontAwesome, Material?)
16. Animations/transitions — any micro-interactions?

REPORT a comprehensive UX audit.
""",
        llm,
        browser_session=browser_session
    )

    # ─── COMPILE REPORT ───
    print(f"\n{'='*60}")
    print(f"  COMPILING REPORT...")
    print(f"{'='*60}\n")

    report = f"""# Competitor CRM Analysis Report
**Target:** {url}
**Date:** {datetime.now().strftime('%Y-%m-%d %H:%M')}
**Analyzer:** browser-use AI agent ({LLM_MODEL})

---

## 1. Landing & Login Page
{sections.get('landing', 'Not analyzed')}

---

## 2. Dashboard
{sections.get('dashboard', 'Not analyzed')}

---

## 3. Inventory (Cars)
{sections.get('inventory', 'Not analyzed')}

---

## 4. Clients/Customers
{sections.get('clients', 'Not analyzed')}

---

## 5. Leads Pipeline
{sections.get('leads', 'Not analyzed')}

---

## 6. Test Drive
{sections.get('test_drive', 'Not analyzed')}

---

## 7. Sales & Contracts
{sections.get('sales', 'Not analyzed')}

---

## 8. Calendar
{sections.get('calendar', 'Not analyzed')}

---

## 9. Service Module
{sections.get('service', 'Not analyzed')}

---

## 10. Documents
{sections.get('documents', 'Not analyzed')}

---

## 11. Settings
{sections.get('settings', 'Not analyzed')}

---

## 12. Global UX Patterns
{sections.get('ux_patterns', 'Not analyzed')}

---

## Summary

### Analyzed Sections: {len([v for v in sections.values() if 'ERROR' not in v])}/{len(sections)}
### Failed Sections: {len([v for v in sections.values() if 'ERROR' in v])}

"""

    with open(REPORT_FILE, 'w', encoding='utf-8') as f:
        f.write(report)

    print(f"\n{'='*60}")
    print(f"  ✅ REPORT SAVED: {REPORT_FILE}")
    print(f"  Sections analyzed: {len(sections)}")
    print(f"{'='*60}\n")

    return REPORT_FILE


if __name__ == "__main__":
    report_path = asyncio.run(run_full_analysis())
    print(f"\nDone! Report at: {report_path}")
