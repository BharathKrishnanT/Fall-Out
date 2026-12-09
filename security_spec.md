# SECTOR 4: BLACKOUT — Firestore Security Spec

## Collections
1. `/users/{userId}` (`UserCareer`)
   - **Access**: Private owner-only (`request.auth.uid == userId`). No listing, no cross-user reads or writes.
   - **Validation**: Enforces exact key allowlist, bounded numeric counters, bounded string lengths, valid enum values (`escapeMode`, `playMode`, `difficulty`, `operatorClass`), and exact Pripyat Lore ID allowlist matching `src/game/lore.ts`.
   - **Immutability**: `uid` must always equal `userId` and cannot change on update.

2. `/leaderboard_runs/{runId}` (`LeaderboardRun`)
   - **Access**: Publicly readable (`isPublic == true`, capped query limit) so signed-out and signed-in players can browse Daily Run and All-Time Speedruns.
   - **Create**: Authenticated users only (`request.auth.uid == request.resource.data.uid`), strict key allowlist, valid route/difficulty/class/mutators, bounded `escapeTimeSec` (15..7200), `isPublic == true`.
   - **Update / Delete**: Denied (immutable speedrun records).
