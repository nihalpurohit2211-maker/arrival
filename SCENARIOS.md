# Rehearsal cards

Use [README.md](README.md) for the canonical diversion. Each exercise starts after a fresh Simulation reset. Wait for the same version in the other tab before acting. Every action uses simulated time. Waiting in real time never expires a promise.

| Exercise | Actions | Check |
|---|---|---|
| Nearest ready | A has capacity | A ranks first with the same short route. |
| No feed | No reports. On A's desk update slot to 1, then team to 1. | Initially all unverified. Only the second manual report makes A provisional. |
| All blocked | All roads closed | No qualified route. Route support action and no fabricated ETA. |
| B extends | Standard through flood. Desk B extends through 17:25. | B remains approved, +4 minutes. Same two claims with updated expiry. |
| Reconfirmation silence | Standard through flood. Advance twice by one minute. | The 90-second reply timer expires before B's commitment. No confirmed status. Holds release. |
| Initial silence | Approve B, acknowledge, advance five minutes. | Timed out. A late response cannot reserve. Review C. |
| Withdrawal | After initial B acceptance, press Withdraw. | Original approval remains visible with warning. Claims release. No automatic diversion. |
| Changed need | After B accepts, add wideBore in clinical crew, update requirements. | B cannot meet bundle. Previous acceptance is superseded. Dispatch can approve C. |
| Refusal | Standard B accepted. Drive two segments in Simulation, then Arrive in crew. Desk B refuses at door. | Same case reopens at B at 17:13. C now takes 7–9 minutes. Approve C and accept through 17:25, drive once, arrive and hand off. |
| Last slot | Last-slot race. Approve B separately in aw01 and aw02 before accepting either. Open each case's B desk from Dispatch. Accept both. | One assignment obtains both resources. The second requires review. Use the worker test for simultaneous writes. |
| Late superseded reply | Run npm run replay. | The old B reply with a current case version gets 409 after C accepts. Dispatcher state remains unchanged. Browser buttons for old replies disappear. |
| Offline checkpoint | Follow OFFLINE.md or run npm run e2e. | A driver update persists, survives reload and applies once when connected. |
| Capacity correction | Accept B, change B's team count to 0 in the desk. | Immediate reconfirmation. An extension without restored team fails. |
| Peak | Standard, start peak hour. | Both longer routes can exceed reported coverage. Contact the desks. Do not infer a new reservation. |
| Access | Create and open a family link. Click Revoke links. | Family view clears on the next poll. Expiry also occurs at 30 simulated minutes by default. |

The clock-only advance simulates elapsed time **without** a new checkpoint. Drive one segment advances both clock and position. Manual crew reports assert a location or arrival, independent of simulated travel. A wrong manual report can contradict the roads. For a reproducible physical trip, use the drive control. A driver always follows trained staff.
