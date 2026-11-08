# Terraslice — brand strategy

Research date: 9 November 2026. Domain checks used the registries' RDAP services (Verisign for .com, Google Registry for .app); `.io` could not be checked automatically. Trademark checks could only use Trademarkia, a mirror of US (USPTO) records; EUIPO, WIPO and Sakpatenti (Georgia) could not be queried automatically, so **non-US trademark status is unverified for every name**. "No record" for a domain means the registry returned nothing; it is a strong hint, not proof, that the name is free. Social handles were not verifiable (no accounts found in search; that is not proof they are free).

**Nothing has been renamed.** The app, packages, database, cookies and URLs keep the name Terraslice until the owner decides.

## 1. Current name: Terraslice

| Criterion | Assessment |
| --- | --- |
| Memorability | Good. Two familiar parts, one image (a slice through the earth) |
| Pronunciation and spelling | Easy in English, Georgian and Russian; some will write "Terra Slice" |
| Relevance | Strong: terrain plus sections, the product's origin. Less obviously covers analysis and the plan editor, which is fine for a brand |
| International meaning | No known problem meanings |
| Search competition | No exact product match, but the "Terra" prefix is crowded in GIS (TerraExplorer, TerraSync, Terrasolid, TerraVision, Terravista) |
| Similar names | "Terra Slicer", a Unity asset store terrain tool for games ([assetstore.unity.com](https://assetstore.unity.com/packages/tools/terrain/terra-slicer-232573)) |
| Trademark (US) | 0 results for "terraslice" on Trademarkia. "SLICE" alone has live marks in software (class 9). EU and Georgia unverified |
| terraslice.com | **Registered** (21 Aug 2025, Porkbun, expires 21 Aug 2027). Shows a password-protected Shopify store titled "TerraSlice"; what it sells is unknown |
| terraslice.app | No registry record (probably unregistered) |
| terraslice.io | Not checked (registry refused automated lookups) |

The .com belonging to an unrelated "TerraSlice" store is the main weakness: it splits search results and email deliverability expectations, and a trademark conflict is possible if that business is in a related class.

## 2. Names from the brief

| Name | .com | Other findings | Verdict |
| --- | --- | --- | --- |
| Siteora | Registered 2018 (site could not be fetched) | No US marks; unclear stress ("site-OR-a" or "si-TEE-o-ra") | Weak: domain gone, pronunciation unclear |
| Plotiva | Registered 2026, **for sale on GoDaddy at $995** | Close to "Plotivy" (a plotting tool); sounds like Russian "плотва" (a river fish) | Possible but costs money and has a mild connotation in a key market |
| Terravio | Registered 2020, **for sale at $2,695** | Easily confused with TerrAvion (aerial imagery and mapping, adjacent field; its US mark is dead since 2022) and TerraVia | Not recommended: confusion in the same field |
| Siteform | Registered since 1997 (an e-commerce agency); .app also registered | Used by two landscape architecture firms (Ottawa, Vermont); descriptive and weak as a trademark | Rejected |

## 3. Original alternatives (checked the same way)

| Name | Idea | .com | .app | US marks | Notes |
| --- | --- | --- | --- | --- | --- |
| **Orthoplot** | orthographic / orthophoto + plot | No record | No record | 0 | Clear meaning for architects; "ortho-" also suggests medicine. Best alternative |
| Sitelith | site + -lith (stone) | No record | No record | 0 | Distinctive; may be heard as "site-list" |
| Topoquill | topography + quill (drafting pen) | No record | No record | 0 | Memorable, a little whimsical |
| Mitsamap | Georgian მიწა (mitsa, "land") + map | No record | Not checked | 0 | Good local story; foreigners may spell "mitza" |
| Plinthmap | plinth + map | No record | Not checked | 0 exact, but a live US mark "PLINTH" in class 42 | Conflict risk; awkward sound |

Coined names are being registered quickly: about twenty other candidates tried during the research were already taken in 2025–2026. Whatever is chosen should be registered the same day.

## 4. Top five ranked

1. **Terraslice** (keep) — strongest meaning and existing identity; weakness: .com taken by an unrelated store.
2. **Orthoplot** — clean domains, no US marks, clear to architects.
3. **Sitelith** — distinctive, clean domains.
4. **Topoquill** — memorable, clean domains, less serious in tone.
5. **Plotiva** — usable if the $995 .com is acceptable; mild Russian connotation.

## 5. Recommendation

Keep **Terraslice** through the beta and, before paid launch:

1. Register `terraslice.app` (and `.io` if free) now, and use it as the primary domain.
2. Find out what the TerraSlice Shopify store sells. If it is food, retail or anything outside software and design services, coexistence is normal; if it is software, maps or design, switch to the backup name.
3. Have a trademark attorney run a clearance search in classes 9 and 42 for the US, EU (EUIPO) and Georgia (Sakpatenti), then file in the markets you sell to first.
4. Backup name: **Orthoplot** (register `orthoplot.com` and `orthoplot.app` now as a cheap hedge, if they are still free).

Positioning: *Terraslice is the site-analysis and site-plan workspace for architects, landscape designers and planners: from any place on Earth to scaled drawings, analysis boards and CAD files in one browser tab.*

Tagline options: "From any site to a scaled drawing" · "Know the site. Draw the plan." · keep the current "Site context for any place on Earth".

Voice: precise, plain and honest about data limits (no "survey-grade" claims), which suits professional users.

## 6. Payment provider (related decision)

Research summary for a seller based in Georgia (legal entity country to be confirmed by the owner):

| Provider | Georgia-based seller | Seller of record (handles VAT/sales tax) | Notes |
| --- | --- | --- | --- |
| **Paddle** | Supported (Georgia is not on its excluded list; the list may change) | Yes | 5% + 50¢ per transaction; subscriptions, signed webhooks (HMAC-SHA256, `Paddle-Signature`), customer portal; monthly payouts by wire or Payoneer, $100 minimum ([paddle.com/pricing](https://www.paddle.com/pricing), [supported countries](https://www.paddle.com/help/start/account-verification/which-countries-are-supported-by-paddle)) |
| FastSpring | Not excluded | Yes | Quote-based pricing |
| Stripe (direct) | **Not supported** in Georgia ([stripe.com/global](https://stripe.com/global)) | No | Possible through a US company (Stripe Atlas, $500 + $100/year) — accountant advice needed |
| Lemon Squeezy | No bank payouts to Georgia; platform moving to Stripe | Yes | Not recommended now |
| Polar.sh | Not supported (Stripe Connect) | Yes | — |
| PayPal | Georgian accounts reportedly can only send money (unverified) | No | — |
| TBC, Bank of Georgia, Flitt | Yes (local) | No | For customers paying in GEL; BOG signs callbacks, Flitt has built-in subscriptions |

Recommendation: **Paddle** as the main processor (the only well-known option that accepts a Georgian seller and handles international tax), FastSpring as a backup, a local gateway later for GEL payments. The code includes a Paddle webhook handler with signature verification and idempotency, switched off until the owner configures it (`PRODUCTION-DEPLOYMENT.md` §8). Tax treatment (for example individual entrepreneur status or Virtual Zone) should be confirmed with an accountant.

## 7. Safe migration plan (only if a rename is approved)

1. Register the new domains and social handles; keep the old domain.
2. Change display strings only: `SITE.name` and tagline in `src/lib/site.ts`, the logo component, the Open Graph image, email templates (`src/lib/server/mail.ts` uses `SITE.name`), page copy and docs.
3. Keep internal identifiers unchanged: package name, database name and tables, the `ts_session` cookie, local storage keys, file names in exports can switch to the new slug safely.
4. Point the new domain at the app, set `NEXT_PUBLIC_SITE_URL` to it, rebuild; 301-redirect every old URL to the same path on the new domain.
5. In Google Search Console use "Change of address"; update the sitemap.
6. Tell existing users by email; keep the redirects for at least a year.
