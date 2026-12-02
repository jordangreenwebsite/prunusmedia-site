# DataForSEO connection for the Prunus Media SEO platform

Status: optional integration. All paid requests remain **disabled** until an agency owner explicitly approves the current month's research budget in the private portal.

## What is available

Owner-only Search Insights -> DataForSEO Research:

- Keyword overview: Google-market monthly search-volume estimates, provider keyword difficulty, CPC and search intent.
- Keyword ideas: 20 suggested long-tail queries from one seed phrase.
- Google organic SERP: inspect the top 10 for one keyword, a selected country or validated town/city, desktop or mobile. This is an independent SERP observation, **not** a daily rank tracker or Google Search Console average position.
- Competitor research: the top 20 ranked keywords for a selected competitor domain from DataForSEO's own database.
- Backlinks: profile summary, indexed referring domains, broken backlinks and provider spam score.
- Free access checks and free supported Google town/city lookup. Saved reports can be reopened without paying twice.
- Per-business report isolation. No integration into unrelated client website code or personal Certificates systems.

## One-time owner setup

1. Sign up at https://app.dataforseo.com/ . Provider currently advertises a $50 minimum **prepaid top-up**, no subscription and credits that do not expire. Check the live provider dashboard before paying.
2. Under API Access, obtain the generated **API login and API password**. This is not necessarily the password used to sign in to the provider dashboard.
3. In Cloudflare Workers & Pages, select `prunus-website-clients` > Settings > Variables and Secrets.
4. Configure `DATAFORSEO_LOGIN` (login) and `DATAFORSEO_PASSWORD` (encrypted Secret). The owner-configured pair takes precedence. Never paste credentials in chat, source or logs.
5. Deploy the Worker settings. The existing Wrangler configuration uses `keep_vars: true` to retain dashboard variables, and Wrangler retains existing secrets by default. The older GitHub `portal-production` secret pair remains a backwards-compatible fallback (not required). Verify bindings after future deployments.
6. Sign in to https://portal.prunusmedia.com/ > select a business > Search insights > DataForSEO Research. Click **Test API credentials (free)**. This is the provider's no-cost `GET /v3/appendix/user_data` endpoint.
7. Paid research starts with a **$0 monthly limit**. Set an explicit cap for the current UTC month ($0–$60 in this first iteration). The cap resets to $0 at the beginning of a new month, requiring renewed approval. Set a matching account-wide spending limit in the DataForSEO dashboard.
8. Each paid lookup requires a separate explicit browser confirmation. No scheduled paid calls, autobilling or bulk paid processing.

## Accounting and limitations

- A conservative allowance is reserved atomically before every approved call; the actual cost reported by DataForSEO is saved to the ledger and displayed with fractional-cent precision. The allowance is then released.
- A failed or timed-out remote API call might already have been charged. Its reservation remains held as an uncertainty until manually reconciled, instead of silently opening the budget for more spending.
- The portal cap protects **requests through this portal** only. It cannot prevent independent spending through other apps using the same provider credentials, nor guarantee the provider's actual per-task charges cannot exceed the reservation. Set the provider's own spending limit and check its account usage.
- Provider results depend on its database, geography and collection date. Search volume and difficulty are **provider estimates** and not Google Search Console measurements. `No position in the top 10` is not a claim that a site has no rankings.
- This does not yet implement automated paid daily rank monitoring, neighbourhood grid rankings, backlink alerts, full competitor keyword-gap charts, SEO PDF client reports, technical crawls or conversion-to-revenue attribution. These require separate tracked deliveries and explicit authorisation where billed.

## Code

- Worker routes: `client-portal/src/dataforseo.js` under `/api/seo/external/*`.
- Credentials: `client-portal/scripts/prepare-deploy.mjs` / `.github/workflows/prunus-portal-deploy.yml`.
- UI: `client-portal/public/seo-external-ui.js`.
- D1: `client-portal/migrations/0099_dataforseo_optional_provider.sql`.
- Tests: `client-portal/tests/editorial.test.mjs`.
- Official docs: https://docs.dataforseo.com/v3/auth/ and https://dataforseo.com/pricing .
