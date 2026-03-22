"""
E2E Test: Full Onboarding Flow (Signup → Step 1 → Step 2 → Dashboard)
Uses browser-use AI agent to test like a real user.

Prerequisites:
  - pip install browser-use playwright langchain-openai
  - python -m playwright install chromium
  - Set OPENAI_API_KEY in environment or .env
  - App running at localhost:8080 (npm run dev)

Usage:
  python tests/e2e/test_onboarding.py
"""

import asyncio
import os
import sys
import random
import string
from dotenv import load_dotenv

# Load .env from project root
load_dotenv(os.path.join(os.path.dirname(__file__), '..', '..', '.env'))

from browser_use import Agent
from langchain_openai import ChatOpenAI

# Config
APP_URL = os.getenv("E2E_APP_URL", "http://localhost:8080")
LLM_MODEL = os.getenv("E2E_LLM_MODEL", "gpt-4o-mini")

# Generate unique test email to avoid conflicts
random_suffix = ''.join(random.choices(string.ascii_lowercase + string.digits, k=6))
TEST_EMAIL = f"e2e.test.{random_suffix}@test.com"
TEST_PASSWORD = "E2eTest2026!"


async def test_signup_and_onboarding():
    """Test the full signup → onboarding → dashboard flow."""

    llm = ChatOpenAI(model=LLM_MODEL)

    agent = Agent(
        task=f"""
You are testing a Romanian CRM web application. Follow these steps EXACTLY:

STEP 1 — SIGNUP:
1. Go to {APP_URL}
2. Look for a "Înregistrare" or "Creează cont" or "Sign Up" link/button and click it
3. Fill in the registration form:
   - Email: {TEST_EMAIL}
   - Password: {TEST_PASSWORD}
   - Confirm password (if asked): {TEST_PASSWORD}
4. Click the submit/register button
5. You may see a payment/access required page — if so, STOP and report: "BLOCKED: Payment access required — test account needs step_payment_method enabled"

STEP 2 — ONBOARDING (if you reach it):
6. You should see "Configurare Cont" or an onboarding page with Step 1: Company info
7. Find the CUI input field and type: 16882549
8. Click "Verifică" or the search button next to CUI
9. Wait for auto-fill (company name should appear: something with the word in it)
10. Fill in any EMPTY required fields:
    - Telefon companie: 0740123456
    - Email companie: {TEST_EMAIL}
11. Click "Continuă" or "Next" button

STEP 3 — PROFILE:
12. You should now be on Step 2: Profile
13. Fill in:
    - Prenume (First name): Robot
    - Nume (Last name): E2E
    - Funcție/Poziție (Position): QA Tester
14. Click "Finalizare" or "Complete" button

STEP 4 — VERIFY:
15. You should see either:
    a) A success screen saying "Configurare finalizată" — then click "Mergi la Dashboard"
    b) Or be redirected directly to a dashboard page
16. Verify the dashboard loaded (look for navigation menu, sidebar, or dashboard content)

REPORTING:
- After each step, note what you see
- If ANY step fails, report the exact error message or what went wrong
- At the end, report: "TEST PASSED" if you reached the dashboard, or "TEST FAILED: <reason>"
""",
        llm=llm,
    )

    print(f"\n{'='*60}")
    print(f"  E2E TEST: Full Onboarding Flow")
    print(f"  App URL:    {APP_URL}")
    print(f"  Test Email: {TEST_EMAIL}")
    print(f"  LLM:        {LLM_MODEL}")
    print(f"{'='*60}\n")

    result = await agent.run()

    print(f"\n{'='*60}")
    print(f"  TEST RESULT")
    print(f"{'='*60}")
    print(result)

    # Return pass/fail for CI integration
    result_str = str(result).upper()
    if "TEST PASSED" in result_str:
        print("\n✅ E2E Test PASSED")
        return True
    else:
        print("\n❌ E2E Test FAILED")
        return False


async def test_cui_lookup():
    """Test CUI lookup independently (faster, cheaper test)."""

    llm = ChatOpenAI(model=LLM_MODEL)

    agent = Agent(
        task=f"""
You are testing a CUI lookup feature on a Romanian CRM.

1. Go to {APP_URL}
2. If you need to log in, use: {TEST_EMAIL} / {TEST_PASSWORD}
3. Find the onboarding page or any page with a CUI input field
4. Enter CUI: 16882549
5. Click the search/verify button
6. Wait for results to load (up to 10 seconds)
7. Check if company data was auto-filled:
   - Company name should NOT be empty
   - Address should have some content
8. Now clear the CUI field and try: 50035013
9. Click search again and verify data loads

REPORT:
- For each CUI, report: company name found, source (if visible), time it took
- Report "TEST PASSED" if both CUIs returned data
- Report "TEST FAILED: <reason>" if any lookup failed
""",
        llm=llm,
    )

    print(f"\n{'='*60}")
    print(f"  E2E TEST: CUI Lookup")
    print(f"{'='*60}\n")

    result = await agent.run()
    print(result)

    result_str = str(result).upper()
    if "TEST PASSED" in result_str:
        print("\n✅ CUI Lookup Test PASSED")
        return True
    else:
        print("\n❌ CUI Lookup Test FAILED")
        return False


if __name__ == "__main__":
    test_name = sys.argv[1] if len(sys.argv) > 1 else "onboarding"

    if test_name == "onboarding":
        success = asyncio.run(test_signup_and_onboarding())
    elif test_name == "cui":
        success = asyncio.run(test_cui_lookup())
    elif test_name == "all":
        r1 = asyncio.run(test_signup_and_onboarding())
        r2 = asyncio.run(test_cui_lookup())
        success = r1 and r2
    else:
        print(f"Unknown test: {test_name}")
        print("Usage: python test_onboarding.py [onboarding|cui|all]")
        sys.exit(1)

    sys.exit(0 if success else 1)
