# hp1 audit: feature parity and plan completion

Repo `/home/yasen/Documents/GitHub/hp1` at `f786e8c` (main, clean). Read-only audit. All paths below are relative to the repo root.
Method: legacy actions from `apps/legacy-vite/src/App.tsx` (prop wiring of all 28 `useAppStore` actions) plus every `onClick`/`onSubmit` in `apps/legacy-vite/src/components/*.tsx`; web side traced UI component -> `apps/web/hooks/api/*.ts` -> `apps/web/app/api/**/route.ts`.
Every client fetch path in `apps/web` has a matching route handler (no UI calls a missing endpoint). All JSX text in `apps/web` is Bulgarian; the English leaks come from server error strings shown in toasts (see bugs).

## (a) Feature parity

| Feature | Legacy file | Web status | Evidence |
|---|---|---|---|
| 18+ age gate (confirmAge) | components/AgeGateModal.tsx, store confirmAge | done | apps/web/components/AgeGate.tsx -> POST /api/me/age-confirmation; `requireAdultUser()` in lib/auth/current-user.ts:39 |
| App shell, tab nav, mobile bar | components/AppShell.tsx | done | components/shell/AppShell.tsx, nav.ts, app/(app)/layout.tsx; one route per tab |
| Notifications panel, mark read, open event | AppShell.tsx (markNotificationsRead) | done | components/shell/NotificationsPanel.tsx:61,95-98; /api/notifications, /api/notifications/read; 30 s poll |
| Toasts | store showToast | done | components/ui/toast.tsx |
| Feed list, city/neighbourhood/date/time/venue/visibility/theme/seats filters, search | components/FeedView.tsx | done | components/feed/FeedView.tsx, filters.ts; GET /api/events?scope=feed |
| Daily toast / secret agenda rotators | FeedView.tsx:161,174 | done | components/feed/FeedView.tsx:107,120 |
| Quick RSVP from card (Идвам / Ще видим) | FeedView.tsx:466,486 | done | components/events/EventCard.tsx:140-179 -> useRsvp |
| Radar map + district distances | components/RadarMapView.tsx | done | components/radar/RadarView.tsx, RadarMap.tsx (district `coords` only) |
| Radar on/off, radius, message (toggleRadar) | RadarMapView.tsx:172,201 | done | RadarView.tsx:84-102 -> PATCH /api/me/profile |
| Create event (createEvent) | components/CreateEventView.tsx | done | components/create-event/CreateEventView.tsx (Sofia TZ via sofiaLocalToIso) -> POST /api/events; adds group + friends-only |
| Event detail header, seats, quorum stamp | EventDetailView.tsx:230-300 | done | components/event-detail/Header.tsx |
| Copy invite link | EventDetailView.tsx:159,211 | done | components/event-detail/SharePanel.tsx:15 (`/events/<id>?invite=<code>`, random 12-char code) |
| RSVP confirm / maybe / decline with excuse (setRSVP) | EventDetailView.tsx:318-456 | done | components/event-detail/RsvpPanel.tsx -> POST /api/events/[id]/rsvp (capacity in txn) |
| Late 15 min / non-alcoholic toggles | EventDetailView.tsx:373,393 | done | RsvpPanel.tsx:115-135 (no chat line on same-status update; legacy posted one) |
| Approve / reject pending (approveAttendee) | EventDetailView.tsx:626,633 | done | OrganizerTools.tsx:47,55 -> POST /api/events/[id]/attendees/[userId] |
| "Симулирай одобрение" demo buttons | EventDetailView.tsx:544,751 | n/a (dropped on purpose) | demo-only, replaced by real approval |
| Change venue (changeEventVenue) | EventDetailView.tsx:515-585 | done | OrganizerTools.tsx EditForm -> PATCH /api/events/[id] (also time, description; pinned system msg + notify) |
| Cancel event (cancelEvent) | EventDetailView.tsx:650 | done | OrganizerTools.tsx:19 -> POST /api/events/[id]/cancel |
| Exact address hidden for non-approved | EventDetailView.tsx canAccessPrivateContent | done (server) | lib/events/serialize.ts:90 `privateOk` gate; components/event-detail/VenueBlock.tsx |
| Attendee roster, maybe list, excuses | EventDetailView.tsx:660-740 | done | components/event-detail/Attendees.tsx |
| Block user from roster (blockUser) | EventDetailView.tsx:696 | missing (dead button) | Attendees.tsx:56 toasts "Скоро: блокирането..."; no /api/blocks route |
| Report event modal (reportTarget) | EventDetailView.tsx:221,1237-1290 | missing (dead button) | SharePanel.tsx:63 toasts "Скоро: сигналите..."; no `reports` table, no /api/reports |
| Chat send (sendMessage) | EventDetailView.tsx:887 | done | components/event-detail/Chat.tsx -> /api/events/[id]/messages; optimistic append; 4 s poll only while Chat mounted |
| Stickers | EventDetailView.tsx:892,873 | done | Chat.tsx sticker bar |
| Share meeting-point location card | EventDetailView.tsx:899 | done | Chat.tsx `locationCard: true` |
| Reactions (toggleReaction) | EventDetailView.tsx:839,853 | done | Chat.tsx -> /messages/[id]/reactions (optimistic) |
| Pin message (togglePinMessage) | EventDetailView.tsx:797 | done (organiser only) | Chat.tsx -> /messages/[id]/pin. Legacy let anyone pin |
| Polls create / vote (addPoll, votePoll) | EventDetailView.tsx:944-1043 | done | components/event-detail/Polls.tsx -> /polls, /polls/[id]/vote; official court organiser-only |
| Meze contributions add / cycle | EventDetailView.tsx:1157-1211 | done | components/event-detail/Contributions.tsx -> /contributions, PATCH /contributions/[id] |
| Groups list, create group (createGroup) | components/GroupsView.tsx:161-205 | done | components/groups/groups-view.tsx -> POST /api/groups |
| Join / leave group (toggleGroupMembership) | GroupsView.tsx:230 | done | group-card.tsx:30 -> /api/groups/[id]/membership (optimistic) |
| Quorum vote (voteQuorumSlot) | GroupsView.tsx:257 | done | group-card.tsx:36 -> /quorum-slots/[slotId]/vote; plus propose slot (new) |
| Group detail page | (none) | done (new) | app/(app)/groups/[id]/page.tsx |
| Chronicle list + create (addChronicle) | GroupsView.tsx:293-355 | done | components/chronicle/chronicle-view.tsx, create-chronicle-form.tsx -> /api/chronicles; tag consent added |
| Chronicle photo | GroupsView (preset image) | partial | create-chronicle-form.tsx:167-180 takes a pasted https URL; "Качване на снимки от телефона — скоро." (no R2) |
| Chronicle like (toggleChronicleLike) | GroupsView.tsx:402 | done | chronicle-card.tsx:77 -> /api/chronicles/[id]/like |
| Table wisdom add (addWisdom) | GroupsView.tsx:419-437 | done | components/chronicle/wisdom-panel.tsx -> /api/wisdom, /api/wisdom/[id]/consent |
| Profile edit (updateProfile) | components/ProfileView.tsx:114-280 | done | components/profile/profile-view.tsx:97 -> PATCH /api/me/profile |
| Honour badges display | ProfileView.tsx badges | partial | profile-view.tsx:325 renders `earnedBadges`; nothing on the server awards badges (legacy didn't either) |
| Blocked list + unblock (unblockUser) | ProfileView.tsx:330 | missing (dead button) | profile-view.tsx:378 `soon` |
| Sent reports list | ProfileView.tsx reports | missing | no reports table/API |
| GDPR export (exportPersonalData) | ProfileView.tsx:353 | missing (dead button) | profile-view.tsx:388 `soon`; no GET /api/me/export |
| GDPR delete (deleteAllPersonalData) | ProfileView.tsx:361-371 | missing (dead button) | profile-view.tsx:396 `soon`; no DELETE /api/me |
| Offline indicator | components/OfflineIndicator.tsx | done | components/pwa/OfflineIndicator.tsx |
| PWA install button | components/PWAInstallButton.tsx, hooks/usePWAInstall.ts | done | components/pwa/PWAInstallButton.tsx, hooks/usePWAInstall.ts |
| Invite deep link | App.tsx `?invite=<eventId>` | partial | `/events/[id]?invite=CODE` works for signed-in users; public `/i/[code]` landing missing (proxy.ts:22 whitelists `/i`, no page) |

Parity summary: 38 rows done, 4 partial (photo, badges, invite landing, plus pin semantics changed), 6 missing, all in the safety/GDPR group (block, unblock list, report, sent reports, export, delete).

## (b) Plan checklist (RECOMMENDATIONS.md sections 3 and 5, AGENTS.md)

| Item | Status | Evidence |
|---|---|---|
| Phase 0: unused deps removed, package renamed, assets to public, TS ^5 | done | apps/legacy-vite/package.json (no genai/express/dotenv, TS ^5.9.3); no DISABLE_HMR/copy plugin in vite.config.ts; apps/web/public/images |
| .env.example has real vars | done | .env.example (adds OPENROUTER_MODEL, CRON_SECRET) |
| AGENTS.md written | done | AGENTS.md; drift: says `npm run lint` is `tsc --noEmit`, it is `eslint .` (apps/web/package.json) |
| CODING_PLAN.md (2.1 agent docs) | missing | not in repo |
| Turborepo + Next 16 + Tailwind v4 + packages/shared | done | turbo.json, apps/web/package.json (next 16.4.6, @tailwindcss/postcss 4), packages/shared |
| CI workflow, no secrets | done | .github/workflows/ci.yml: typecheck, lint, test, build, no secrets |
| Clerk ported, bg localisation, themed sign-in | done | components/auth/auth-provider.tsx:39-40 (bgBG, appearance), app/sign-in, app/sign-up, user-menu.tsx |
| API fails closed (503 without Clerk) | done | lib/auth/current-user.ts:24-27 |
| Every handler calls requireUser itself | done | all 29 non-public routes call requireUser/requireAdultUser/guardEventSocial; proxy.ts leaves /api public |
| users keyed by clerk_user_id; lazy upsert + webhook | done | lib/db/users.ts getOrCreateUser; app/api/webhooks/clerk/route.ts (verifyWebhook) |
| Admin from Clerk metadata / ADMIN_USER_IDS | done | lib/auth/admin.ts |
| Age confirmation server-side, checked on join/create/post | done | requireAdultUser on events POST, rsvp, groups, chronicles, wisdom, social writes (guard.ts:22) |
| Drizzle migrations from 0000, no push | done | apps/web/drizzle/0000_init.sql, 0001_social_domain.sql; scripts have generate/migrate only |
| toPublicEvent strips exact_address, unit-tested | done | lib/events/serialize.ts:90; tests/serialize.test.ts |
| Coordinates snapped to district on server | done | app/api/events/route.ts:37, app/api/events/[id]/route.ts:76 (districtPoint) |
| Blocks applied in queries, both directions | partial | lib/social/blocks.ts notBlockedBy used in events, messages, polls, chronicles, wisdom, groups; but no way to create a block (no API, dead UI) |
| Private/friends-only out of feed/radar | done | lib/events/service.ts:131-139 |
| Random invite codes, rate-limited lookup | done | lib/events/invite.ts (12 chars), lib/events/invite-limit.ts (per IP + per user) |
| /i/[code] public invite landing | missing | no app/i route; proxy.ts:22 whitelists it |
| Reports reach admin queue / /admin/reports | missing | no `reports` table in lib/db/schema.ts, no /api/reports, no app/admin |
| Blocks UI + API | missing | Attendees.tsx:56, profile-view.tsx:378 dead; no route |
| GDPR export + delete (server + Clerk) | missing | profile-view.tsx:388,396 dead; webhook user.deleted only hard-deletes the row (lib/db/users.ts:80); no clerkClient.users.deleteUser call |
| Rate limits on every write route | partial | all write routes limited except POST /api/me/age-confirmation (app/api/me/age-confirmation/route.ts:8) |
| Web Push (VAPID, push_subscriptions) | missing | no table, no dependency, no SW push handler; lib/notifications/notify.ts:9 says phase 3 |
| Resend email fallback | missing | no lib/email, no dependency |
| R2 uploads (chronicle photos, avatars) | missing | no lib/storage, no /api/upload; LIMITS.upload defined but unused |
| Production tile provider via env | partial | components/radar/RadarMap.tsx:11 reads NEXT_PUBLIC_MAP_TILE_URL, falls back to tile.openstreetmap.org; NEXT_PUBLIC_MAP_TILE_KEY unused; NEXT_PUBLIC_MAP_TILE_ATTRIBUTION used but not in .env.example or turbo env |
| Separate production Clerk instance | not verifiable | dashboard config, nothing in repo |
| Playwright e2e (Clerk smoke + two-user flow) | missing | no playwright config, no @clerk/testing, no e2e dir |
| Privacy policy + terms in Bulgarian, linked from age gate/sign-up | missing | no pages; AgeGateModal.tsx has no links |
| Snyk scan | missing | no workflow |
| Seed script from seedData.ts | missing | only apps/legacy-vite/src/data/seedData.ts |
| manifest.ts | done | app/manifest.ts |
| Serwist SW never caches /api, /sign-in, /sign-up, /__clerk | done | app/sw.ts:24-32 NetworkOnly for those plus Clerk hosts; catch-all NetworkOnly for pages (app/sw.ts:48-51); defaultCache not used; layout.tsx:52 cacheOnNavigation=false; precache globs js/css/fonts/images + /offline only (app/serwist/[path]/route.ts:15) |
| Offline read-only, writes not queued | partial / broken | SW side fine, but TanStack `networkMode: "online"` queues offline mutations and replays them on reconnect (bug 1) |
| AI via lib/ai/openrouter.ts (Gemini) | missing | no apps/web/lib/ai; only ai_settings/ai_telemetry tables (drizzle/0000_init.sql) and env vars; health route reports key presence |
| Never import schema / secrets in client | done | no "use client" file imports lib/db or non-NEXT_PUBLIC env |
| Daily cleanup cron | done | app/api/cron/cleanup/route.ts, vercel.json `crons` (plan asked for Vercel Schedules; legacy `crons` used) |

### Client-side concerns

| Concern | Status | Evidence |
|---|---|---|
| 401 -> SessionExpiredError | partial | lib/api/client.ts:35 maps 401; providers.tsx:19 skips retry; but the only handling is a toast with the message (components/ui/toast.tsx:29). No sign-in link, no redirect, no modal. Plan 2.3 asked for a sign-in prompt mid-chat |
| 403 not treated as session error | done | lib/api/client.ts:34 |
| Optimistic updates | done | RSVP (hooks/api/events.ts:92), chat send/reactions, poll vote, contribution cycle (hooks/api/social.ts), membership, quorum vote, like, notifications read (hooks/api/community.ts); all roll back on error |
| Chat polling only while open | done | hooks/api/social.ts:48-58 refetchInterval 4 s, not in background; Chat mounted only on the chat tab and only with access (EventDetail.tsx:100) |
| Query error toasts | partial | Feed, radar, create use useErrorToast; groups/chronicle/profile queries rely on inline states |

## (c) Bugs

| # | Severity | Where | Bug |
|---|---|---|---|
| 1 | medium | apps/web/app/providers.tsx:24 | `mutations: { networkMode: "online" }` is TanStack's default and it pauses offline mutations, then `resumePausedMutations()` replays them on reconnect (verified in node_modules/@tanstack/query-core/build/modern/queryClient.js:57-59, v5.108.4). The comment says "never queue writes"; the code does the opposite, breaking AGENTS.md rule 11 / plan 2.2 (offline read-only). A chat message or RSVP made offline fires minutes later. Fix: `networkMode: "always"` so it fails immediately, or disable write buttons when offline. |
| 2 | medium | apps/web/components/event-detail/SharePanel.tsx:63; Attendees.tsx:56; profile-view.tsx:361-396 | Five dead buttons (report, block, manage blocks, GDPR export, GDPR delete) that only toast "Скоро". Legacy had working (local) versions, so this is a parity regression and blocks deleting apps/legacy-vite. |
| 3 | medium | apps/web/lib/auth/current-user.ts:46; lib/rate-limit.ts:59; lib/api/route.ts:16-19,29; packages/shared/src/schemas/community.ts:152,216 | English error text reaches users through `showError` toasts: "Age confirmation required", "Too many requests — please try again later.", default "Not found"/"Forbidden"/"Invalid body", and raw zod messages as `path: message` (e.g. "nickname: 2–40 characters", "startsAt: must be in the future"). Bulgarian-UI regression. |
| 4 | medium | apps/web/components/event-detail/OrganizerTools.tsx:104 with helpers.ts:142 | Edit form reads and writes `datetime-local` in the browser's timezone (`new Date(startsAt)`, `getHours()`), while create uses Europe/Sofia (create-event/sofiaLocalToIso.ts). An organiser whose device is not on Sofia time shifts the event when editing. Use sofiaLocalToIso and a Sofia formatter. |
| 5 | low-medium | apps/web/app/api/events/[id]/route.ts:26-29 with hooks/api/events.ts:47-55 | Every GET with `?invite=` counts against the 60/h per-IP invite limit, including focus refetches and refetches after the user already RSVP'd (the URL keeps the code). Users behind shared mobile CGNAT or office Wi-Fi can hit 429 on a legit invite page. Count only lookups that grant access via the code, or drop the code from the query once `myStatus` is set. |
| 6 | low-medium | apps/web/components/ui/toast.tsx:29 | SessionExpiredError shows a 3.5 s toast only. No sign-in link or redirect, so a user whose session expires mid-chat loses the message (Chat clears input first, bug 8) and has no path back. |
| 7 | low | packages/shared/src/schemas/community.ts:138; components/chronicle/chronicle-card.tsx:26 | Chronicle `photoUrl` accepts any https host and every viewer's browser loads it. That works as a tracking pixel (viewer IP leaked to the author's server) and bypasses the planned R2 consent flow. Restrict to R2_PUBLIC_URL once uploads exist. |
| 8 | low | apps/web/components/event-detail/Chat.tsx:50 | Input is cleared before the send succeeds; on 4xx/429/offline the optimistic message rolls back and the typed text is gone. Restore text in onError. |
| 9 | low | apps/web/components/AgeGate.tsx:17 | Age confirmation mutation has no onError and no pending state: on failure the modal just stays with no feedback. |
| 10 | low | apps/web/app/api/me/age-confirmation/route.ts:8 | Only write route without a rate limit (AGENTS.md rule 9). |
| 11 | low | apps/web/lib/events/rules.ts:18,59-61 | A rejected request becomes `declined`, and the user can request again (`declined` -> `pending_approval`), notifying the organiser each time, limited only by the RSVP rate limit. Consider a sticky rejection. |
| 12 | low | apps/web/hooks/api/social.ts:55 with lib/social/messages.ts:63 | Chat poll refetches up to 200 messages plus reactions every 4 s per open client; the API already supports `after` for incremental polling. Cost, not correctness. |
| 13 | low | apps/web/lib/db/users.ts:80 | `user.deleted` hard-deletes the row. FKs set author to null, so the user's chronicles, photos and wisdom quotes stay published anonymously. Plan 2.3 asked for delete-or-anonymise in one transaction. |
| 14 | low | apps/web/components/radar/RadarMap.tsx:11-12; turbo.json; .env.example | NEXT_PUBLIC_MAP_TILE_ATTRIBUTION is read but not declared in turbo env or .env.example; NEXT_PUBLIC_MAP_TILE_KEY is declared but never read. Production falls back to OSM tiles silently. |
| 15 | low (parity) | apps/web/lib/events/service.ts:238 | Toggling "late 15 min" while already confirmed posts no chat line (status unchanged), legacy posted "X пак е на 15 минути." |
| 16 | doc | AGENTS.md "Commands" | Says `npm run lint` is `tsc --noEmit`; it runs `turbo lint` -> `eslint .`. Typecheck is `npm run typecheck`. |
