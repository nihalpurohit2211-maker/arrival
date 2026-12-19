# ARCHITECTURE_DECISIONS.md — Arrival Window

- **ADR-001 (Integration Ownership):** Per `AGENTS.md`, `src/domain.ts`, `src/view.ts`, `src/api.ts`, database migration numbers, package versions, and final builds are controlled by a single integration owner (the orchestrator or a designated integration task). Subagents must not modify shared contracts without orchestrator approval.
- **ADR-002 (Authoritative Spec):** `ARRIVAL_WINDOW_FINAL_EXECUTION.txt` supersedes earlier conservative frontend styling instructions. Existing backend/domain invariants (five role contracts, family allowlist, human-approved operations, Node 24, explicit `.ts` imports, webpack production build) remain binding.
- **ADR-003 (Test Isolation):** All automated tests must use isolated temporary SQLite/DB instances and never clear the user's demo DB.
