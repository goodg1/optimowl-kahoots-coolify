# Build status — Stride

All 8 phases shipped. Production polish complete.

## Shipped

- **Phase 1** — Workspaces, auth, accounts, settings shell
- **Phase 2** — Pillars (graph, balance, picker, brand voice)
- **Phase 3** — Composer, queue, calendar, AI generation, scheduled publishing pipeline
- **Phase 4** — Recurring templates + Evergreen library + autofill cron
- **Phase 5a** — OAuth wiring scaffold for LinkedIn + X (encryption, callbacks, PKCE)
- **Phase 6** — Approvals queue, threaded comments, mentions, notification triggers
- **Phase 7** — Analytics dashboard, performance feedback into recommender
- **Phase 8** — Onboarding wizard, marketing landing page, empty states + skeletons, mobile polish

## What's intentionally deferred

- **Live OAuth credentials** (LinkedIn / X / Meta / Threads / TikTok) — wiring is ready; needs developer-portal app creation and secrets. Walk-through available on request.
- **Phase 5b/5c** — Meta + Threads + TikTok publishers. Same pattern as 5a.
- **Webhook receivers for delivery confirmations** — placeholder routes exist; provider-specific verification to add when each platform is live.
- **Stripe / Paddle billing** — explicitly deferred per user request. Free for everyone for now. Pricing teaser on landing reflects this.
- **Custom domain + transactional email** — handled when going live.
- **Conditional recurring rules** — original Phase 7 carry-over, low priority until users ask.

## Next sensible move

When ready to take payment: pick provider (Paddle or Stripe), define gates (post volume, connected accounts, seats), wire `subscriptions` table + checkout/webhook routes.
When ready to publish for real: provision OAuth apps with each platform, add client IDs/secrets, swap publisher stubs in `src/server/publishers/index.server.ts` for real API calls.
