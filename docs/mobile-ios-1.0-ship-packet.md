# iOS 1.0 App Store ship packet

**Branch:** `release/ios-1.0.0-app-store-ship`  
**Feature freeze:** yes — light-mode lock; theme WIP excluded; no RevenueCat / Sentry / algorithm changes  
**ASC app ID:** `6772851211` · Bundle ID: `com.meetmehalfway.mobile`  
**Version:** `1.0.0` (EAS `autoIncrement` for build number)

Hub: [mobile-ios-release-checklist.md](mobile-ios-release-checklist.md)

---

## 1. Code freeze checklist (done in repo)

| Item | Status |
|------|--------|
| Light-mode lock (`userInterfaceStyle: 'light'` + forced `useColorScheme`) | Done |
| ThemeContext / dark-mode WIP **not** in ship binary | Done (discarded) |
| Debug HUD / boot alerts removed | Done (build 29+) |
| Stray MapTabScreen tab hidden (`href: null`) | Done |
| iOS upgrade copy informational (no URL buy CTA) | Done — `billingPolicy.ts` |
| Map/data attribution in About | Done — `MAP_DATA_ATTRIBUTION` |
| Location denied → manual address entry | Confirmed in `MapTabScreen` (early return) |
| `npm run mobile:preflight` | Pass on ship branch |
| Production API host in EAS env | `https://meetmehalfway.co` |

---

## 2. Build → TestFlight (human + CLI)

Run in a **local Mac Terminal** (Apple login may be interactive):

```bash
# From repo root, on release/ios-1.0.0-app-store-ship
npm run mobile:preflight
npm run mobile:eas-env          # refresh EAS production secrets from .env.local if needed
npm run mobile:eas-build        # production iOS
# After build succeeds:
npm run mobile:eas-submit       # or: cd MeetMeHalfwayMobile && npx eas-cli submit --platform ios --id <BUILD_ID>
```

Then install the new build on a **physical iPhone** via TestFlight.

Record build number / EAS URL here when done:

| Field | Value |
|-------|-------|
| Build number | **31** (auth UX fix; supersedes 30 for TestFlight) |
| EAS build | https://expo.dev/accounts/duhitsrandy/projects/meet-me-halfway/builds/0a10ec74-5c2b-402b-8a15-1207e8c8369e |
| IPA | https://expo.dev/artifacts/eas/MU9ULA5RBjl4fNvK7MzIkqqvQ0hb76wq0Asz6IzO_8o.ipa |
| EAS submission | https://expo.dev/accounts/duhitsrandy/projects/meet-me-halfway/submissions/7b795a83-6cb0-4963-823a-eed0cf69d226 |
| TestFlight | https://appstoreconnect.apple.com/apps/6772851211/testflight/ios |
| TestFlight processing | **Uploaded to ASC** (submission FINISHED 2026-07-29) — wait for Apple processing email, then install build **31** |

---

## 3. On-device QA (must pass — human)

Use [mobile-qa-checklist.md](mobile-qa-checklist.md). Record in [mobile-qa-results-2026-07-23-ship.md](mobile-qa-results-2026-07-23-ship.md).

**Ship blockers:**

- [ ] Cold launch OK
- [ ] Guest 2-address → map + midpoint + POIs
- [ ] Session persists; sign-out → guest
- [ ] **Delete Account** on **production** (Clerk + DB)
- [ ] Apple / Google / Waze from POI
- [ ] Saved Run Again + Delete
- [ ] Readable cards (light); exactly 3 tabs
- [ ] No PaymentSheet / no buy CTA; Manage Subscription noted
- [ ] Starter/Plus 3-origin blocked (informational notice)
- [ ] Pro demo 3+ origins works
- [ ] Location denied → can still type addresses

---

## 4. Reviewer package (manual)

### Pro demo account

Create in Clerk + set `membership` / Stripe entitlement to **Pro** (or Business):

| Field | Value |
|-------|-------|
| Email | `appstore-review@meetmehalfway.co` (or your chosen review email) |
| Password | _set securely; paste into ASC only_ |
| MFA | **Off** |
| Email verification | **Verified** (no pending) |
| Tier | **Pro** (3+ origins + matrix) |

Confirm in [Clerk Dashboard](https://dashboard.clerk.com/) → Native API enabled for bundle `com.meetmehalfway.mobile`.

### Review notes (paste into App Store Connect)

```
Meet Me Halfway helps users find fair meeting points between two or more starting locations.

Core review flow:
1. Open the app (guest mode is sufficient for the free 2-location flow).
2. Optional: sign in with the demo account below to test 3+ locations and saved data.
3. Enter two test addresses:
   - 1 Apple Park Way, Cupertino, CA
   - San Francisco Ferry Building, San Francisco, CA
4. Tap Find Midpoint.
5. View map, routes, travel times, and nearby POIs.
6. Tap a POI to open navigation in Apple Maps or Google Maps.

Demo account (Pro — for 3+ locations and premium features):
Email: [FILL]
Password: [FILL]

Notes:
- Location permission is optional; users can enter addresses manually if denied.
- Network access is required for geocoding, routing, and POIs.
- Saved locations and searches sync when signed in.

iOS billing:
Meet Me Halfway supports multiplatform accounts. Some users may have subscriptions purchased outside the iOS app. For review, we provided a Pro demo account so paid features can be tested without purchase. The iOS app does not process new Stripe payments for digital subscriptions. Upgrade messaging is informational only. Existing subscribers may use Manage Subscription where applicable.

Account deletion:
Account menu (user icon, Map tab) → Delete Account, or About (info icon) → Delete Account. Confirmation screen; type DELETE to confirm. Removes profile, saved locations, saved searches, and Clerk account.

Map / data attribution:
Visible in About (info icon).

Technical:
No executable code is downloaded after review to change app functionality.
```

---

## 5. App Store Connect listing (copy ready)

**Name:** Meet Me Halfway  
**Subtitle:** Fair meeting points between locations  

**Description:**

```
Meet Me Halfway helps you compare fair meeting points between multiple starting locations, view relative travel times, and choose nearby places to meet.

• Enter two or more addresses
• See midpoint / meeting area on the map
• Browse nearby points of interest with travel times
• Open directions in Apple Maps, Google Maps, or Waze
• Sign in to save locations and search history

Some features (more starting points, traffic-aware times) depend on your plan. Paid plans may be managed as multiplatform subscriptions; the iOS app does not sell new digital subscriptions in-app.
```

**Support URL:** `https://meetmehalfway.co` (or support page)  
**Privacy Policy URL:** `https://meetmehalfway.co/privacy`  
**Category:** Navigation or Lifestyle (pick honestly)  
**Keywords:** meeting point, midpoint, meetup, travel time, places to meet  

**Screenshots:** capture from the **same** TestFlight build under review — Map (2 locations), POIs list, Saved (optional). No PaymentSheet. No “coming soon.”

### App Privacy inventory (fill Connect from this)

| SDK / service | Data | Linked to user? | Tracking? | Purpose |
|---------------|------|-----------------|-----------|---------|
| Clerk | Email, auth identifiers | Yes | No | App functionality |
| Supabase | Saved locations/searches, profile | Yes | No | App functionality |
| Stripe (iOS gated) | Subscription status / portal if used | Yes (if signed in) | No | App functionality |
| react-native-maps / Apple Maps | Map display; location if permitted | May link if signed in | No | App functionality |
| Server geo (LocationIQ, OSRM, ORS, HERE) | Addresses / coordinates via our API | Yes if signed in | No | App functionality |
| PostHog | — | — | — | **Not in mobile build** |
| Sentry | — | — | — | **Not in mobile build** |

Likely Connect categories: Contact Info, Location, Identifiers, Purchases (subscription status), User Content (saved places). Usage Data / Diagnostics: **No** until mobile analytics/crash SDKs ship.

**Age rating:** complete questionnaire (location + accounts).  
**Export compliance:** uses standard encryption only (`ITSAppUsesNonExemptEncryption: false` in plist).

---

## 6. Submit

1. Select the QA-signed TestFlight build in App Store Connect  
2. Paste review notes + demo credentials  
3. Submit for Review  
4. Keep `https://meetmehalfway.co` and demo account healthy during review  

---

## 7. Post-approval backlog (do not block 1.0)

See [mobile-ios-1.0-post-ship-backlog.md](mobile-ios-1.0-post-ship-backlog.md).
