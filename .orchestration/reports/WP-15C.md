# WP-15C: Receiving Desk Visual QA Pass 1 P1 Fixes

## Summary
Resolved the two P1 defects identified in Visual QA Pass 1 (`.orchestration/visual-qa/PASS_1.md`) for the Receiving Desk (`components/DeskWorkspace.tsx`), while keeping all other workspace files untouched.

## Changes Made
1. **Conditional Empty-State Readiness Overview (`P1-1`):**
   - **File:** `components/DeskWorkspace.tsx` (lines 193–243)
   - **Issue:** The `"Empty-state readiness overview"` card rendered unconditionally in the `Incoming ambulance queue` section even when an active inbound case (`queueCount > 0 && a`) was present.
   - **Fix:** Moved the `"Empty-state readiness overview"` `.resource-group` block inside the empty-queue `else` branch of `{queueCount > 0 && a ? (...) : (...)}` so it only renders when the inbound queue is empty.

2. **Mobile Touch Targets for Preparation Checklist (`P1-2`):**
   - **File:** `components/DeskWorkspace.tsx` (lines 360–394)
   - **Issue:** On mobile viewports (`390x844`), preparation checklist `<label>` rows and checkboxes measured below the `44px` minimum touch target height.
   - **Fix:** Added a scoped `@media (max-width: 820px)` `<style>` block inside `.desk-prep` setting `.desk-prep .prep-list label` to `min-height: 44px; padding: 8px 10px; border-radius: 6px; cursor: pointer;` and `.desk-prep .prep-list input[type='checkbox']` to `width: 20px; height: 20px; flex-shrink: 0;`. Desktop viewports (`> 820px`) retain their existing compact density unchanged.

## Verification
- Ran `npm run typecheck` (`tsc --noEmit`): passed with exit code `0`.
- Verified only owned files were modified: `components/DeskWorkspace.tsx` and `.orchestration/reports/WP-15C.md`.
