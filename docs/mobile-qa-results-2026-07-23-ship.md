# Mobile QA Results — 2026-07-23 (iOS 1.0 ship)

**App:** MeetMeHalfway `com.meetmehalfway.mobile` · **Version:** 1.0.0  
**Branch:** `release/ios-1.0.0-app-store-ship`  
**Checklist:** [mobile-qa-checklist.md](mobile-qa-checklist.md)  
**Ship packet:** [mobile-ios-1.0-ship-packet.md](mobile-ios-1.0-ship-packet.md)  
**Prior:** [mobile-qa-results-2026-06-13.md](mobile-qa-results-2026-06-13.md) (builds 28–29)

**Build under test:** **30** · [EAS](https://expo.dev/accounts/duhitsrandy/projects/meet-me-halfway/builds/82fe5c5f-64d5-4e93-9b89-43e60c3a010b) · [TestFlight](https://appstoreconnect.apple.com/apps/6772851211/testflight/ios)  
**Device:** physical iPhone · TestFlight  

---

## Code-side verification (before device)

| Item | Result | Notes |
|------|--------|-------|
| Light-mode lock | **PASS** | `userInterfaceStyle: 'light'`; `useColorScheme` → `'light'` |
| Theme WIP excluded | **PASS** | `ThemeContext` discarded; not on ship branch |
| Attribution in About | **PASS** | `MAP_DATA_ATTRIBUTION` |
| iOS upgrade copy (no URL CTA) | **PASS** | `billingPolicy.ts` informational |
| Location denied → manual entry | **PASS (code)** | Permission fail returns early; form still usable |
| `npm run mobile:preflight` | **PASS** | env + expo-doctor + tsc |
| Production API in `.env.eas-production` | **PASS** | `https://meetmehalfway.co` |

---

## On-device results (human — fill on TestFlight build)

### Startup

| Item | Result | Notes |
|------|--------|-------|
| Cold launch reaches app UI | ☐ | |
| No crash / no splash hang | ☐ | |
| Exactly 3 tabs (Map, POIs, Saved) | ☐ | |

### Auth

| Item | Result | Notes |
|------|--------|-------|
| Sign in | ☐ | |
| Session persists after reload | ☐ | |
| Sign out → guest | ☐ | |
| Delete Account on **production** | ☐ | Must verify Clerk + cascade |

### Core search

| Item | Result | Notes |
|------|--------|-------|
| Guest 2-location midpoint + POIs | ☐ | |
| Signed-in 2-location | ☐ | |
| Route polyline (2-loc) | ☐ | |
| Location denied → type addresses | ☐ | Settings → deny location, retest |
| Pro demo 3+ origins | ☐ | Watch empty-POI flake (ISSUE-2) |
| Starter/Plus 3-origin blocked | ☐ | Informational notice only |

### POI + Saved

| Item | Result | Notes |
|------|--------|-------|
| Readable POI/Saved cards (light) | ☐ | |
| Apple / Google / Waze open | ☐ | |
| Run Again | ☐ | |
| Delete refreshes list | ☐ | |

### Billing (3.1.1)

| Item | Result | Notes |
|------|--------|-------|
| No PaymentSheet / Buy CTA | ☐ | |
| Upgrade notice informational | ☐ | |
| Manage Subscription (if shown) | ☐ | Document in review notes |

---

## Ship verdict

| Gate | Status |
|------|--------|
| Code freeze + preflight | **Ready** |
| On-device QA | **Pending human** |
| App Store submit | **After on-device PASS** |
