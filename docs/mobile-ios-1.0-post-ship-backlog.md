# iOS 1.0 — post-approval backlog

Do **not** block App Store 1.0 on these. Order after approval:

1. **Theme / dark mode** — finish `ThemeContext` WIP with contrast QA on POIs + Saved (ISSUE-1).
2. **Mobile Sentry** — crash reporting + EAS source maps (~0.5 day).
3. **Authenticate POI search** — `/api/mobile/pois` (or Bearer on `/api/pois/search`).
4. **Plus vs Pro origins** — align marketing (`TIER_MAX_LOCATIONS` Plus=3) with `requiresProForOriginCount` (Pro-only for >2).
5. **Copy accuracy** — soften “optimal / minimizes travel time” until algorithm matches.
6. **RevenueCat / IAP** — only if iOS conversion warrants it (multiplatform path is intentional for 1.0).

Related: [POTENTIAL_FUTURE_FEATURES.md](POTENTIAL_FUTURE_FEATURES.md), [mobile-gap-audit.md](mobile-gap-audit.md).
