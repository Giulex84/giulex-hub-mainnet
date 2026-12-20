# Status — Arena

On December 17, 2026, the Vercel production alias resolved to READY deployment `dpl_9A2Z69yRGHH1TpNZktMkEKHAdHAu`, targeting main commit `5622e94ffc5b72b967ec47eed12736ee7ec92cad` (PR #87, 2026-12-17). This is provider metadata, not a new verification of Pi Browser sign-in, payments, production data, or Portal status.

Historical: PR #85 was released on 2026-11-27 at `e27a6b9a43ab706ba01c8a989f48f87473ce2082`; its QA details remain in the cycle record.

## Open issues
- Classic scoring is client-derived with backend bounds; requires a separate threat-model review before claiming cheat resistance.
- Historical public listing image discrepancy and wallet recovery ticket remain owner/Portal matters; never request seed phrases.
- Private report data and actual user/retention numbers not acquired.

## Cycle evidence
See CYCLE-2026-11-27.md for executed commands, actual results, candidate branch/PR and limitations. No production settings, database or wallet changes are authorized in this cycle.

## Evidence levels
- Current source/deployment: SHA-matched source and provider metadata.
- Local tests: isolated fixtures, never a claim about live identity/payment success.
- Historical: screenshots/user videos and old docs; dates matter.
- Unknown: private metrics, current Portal approval, current wallet claims, actual notification delivery and production DB health unless separately acquired.

## Deployed PvP usage measurement (PR #87)

The deployed feature adds a best-effort, owner-only daily count of authenticated accounts opening PvP. It does not replace PvP, count matches, or change ordinary attendance. The first observed day and the current UTC day are partial; earlier days are unmeasured, not zero. Duplicate views use daily-scoped pseudonyms and expire within 35 days. The report displays at most 30 days. No backfill was performed. A zero means no open was recorded, not proof that no user visited PvP; writes are best effort. Counts are per UTC day and must not be summed as unique users across the period.

Rollback: revert the feature commit; no schema migration or live data cleanup is required. Daily pseudonym sets expire automatically. Verify any separately approved rollback against the intended deployment; do not use live accounts or data to test Preview.

## Daily milestone feedback candidate

The Daily result can display one localized compliment after a confirmed finishing move. It recognizes fewer moves than the same-day saved best, a verified consecutive-day milestone, a first perfect board or a completed first attempt. It reads the existing response only and adds no requests, new records, comparative metrics, or changes to scores, payments or PvP. Restored results and ordinary replays are not treated as fresh achievements. Reverting the patch needs no data or configuration changes. This is a candidate, not a production or Portal release.
