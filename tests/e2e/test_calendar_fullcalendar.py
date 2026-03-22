"""
E2E Test: Calendar Test (FullCalendar) page
Tests: navigation, view switching, sidebar, event display, links, date headers
"""
import asyncio
import os
from browser_use import Agent, Browser, BrowserProfile
from langchain_openai import ChatOpenAI

llm = ChatOpenAI(model="gpt-4o-mini")
browser = Browser(config=BrowserProfile(headless=False))

TASK = """
You are testing a dealership CRM calendar page. Follow these steps exactly and report results.

## Step 1: Login
1. Go to http://localhost:8080/login
2. Enter email: test.onboarding@test.com
3. Enter password: TestOnboard2026
4. Click the login button
5. Wait for redirect to dashboard

## Step 2: Navigate to Calendar Test
1. In the left sidebar, find and click "Calendar Test" menu item
2. Verify the page loads with title "Calendar Test (FullCalendar)"
3. Verify you can see the calendar grid
4. Report: Does the page title show? Does the calendar render?

## Step 3: Check Week View
1. Click the "Săpt." (week) tab in the view toggle
2. Verify the week view loads with time slots
3. CHECK IMPORTANT: Do the day headers show BOTH the weekday name AND the date number? (e.g. "lun. 9" or "LUN. 9" not just "LUN.")
4. CHECK IMPORTANT: Does the time grid start at 06:00?
5. CHECK IMPORTANT: Can you scroll down to see times past 18:00, up to 23:00?
6. Report: Day headers format, time range visible

## Step 4: Check Day View
1. Click the "Zi" (day) tab
2. Verify day view loads with time slots
3. Check the time range starts at 06:00 and ends at 23:00
4. Report: Does day view render correctly?

## Step 5: Check Month View
1. Click the "Lună" (month) tab
2. Verify the month grid shows
3. Try clicking on a day cell - does it switch to day view?
4. Report: Month view working?

## Step 6: Check Sidebar
1. Go back to week or month view
2. On the right side, verify "Sumar Perioadă" card is visible with event type counts
3. Verify "Următoarele Evenimente" section is visible
4. Report: Is sidebar showing correctly?

## Step 7: Check Navigation
1. Click the "<" (previous) button to go to previous period
2. Verify the calendar navigates backward
3. Click the ">" (next) button twice to advance forward
4. Click "Azi" button to return to today
5. Report: Navigation buttons working?

## Step 8: Check Filter Badges
1. Find the colored filter badges (Test Drive, Service, Vânzare, Task, Follow-up)
2. Click one filter badge to toggle it off
3. Verify events of that type are hidden
4. Click it again to re-enable
5. Report: Filters working?

## Step 9: Check Event Click
1. Find any event on the calendar (if visible)
2. Click on it
3. Does a dialog/popup appear with event details?
4. If dialog appears, check if it has: type badge, date/time, customer name, "Deschide pagina" button
5. Report: Event click dialog working?

## Step 10: Check sidebar links
1. In the sidebar, look for the quick action buttons at the bottom ("Test Drive Nou", "Task Nou")
2. Report: Are they visible?

## FINAL SUMMARY
Report a summary of all checks:
- Page loads: YES/NO
- Calendar renders: YES/NO
- Week view day headers show date: YES/NO (and what format you see)
- Time range 06:00-23:00: YES/NO
- Day view works: YES/NO
- Month view works: YES/NO
- Day click -> day view: YES/NO
- Sidebar visible: YES/NO
- Navigation works: YES/NO
- Filters work: YES/NO
- Event click dialog: YES/NO or N/A if no events
- Quick action buttons: YES/NO
"""

async def main():
    agent = Agent(task=TASK, llm=llm, browser=browser)
    result = await agent.run(max_steps=40)
    print("\n" + "="*60)
    print("E2E TEST RESULT")
    print("="*60)
    print(result)
    await browser.close()

if __name__ == "__main__":
    asyncio.run(main())
