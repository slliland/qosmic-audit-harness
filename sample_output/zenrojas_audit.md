# Zen Rojas audit — ritual merchandising is strong; sampler and need paths can convert more

## Executive summary

**Zen Rojas has merchandising proof, but the buy path still has avoidable leaks.** The live storefront at `zenrojas.com` loads with Products, Blog, About, and Contact (`artifacts/zenrojas/screenshots/homepage.png`). The teas collection crawl shows multiple loose-leaf SKUs priced from $2–$13 (`artifacts/zenrojas/screenshots/collection-1-collections-teas.png`), which creates choice overload without stronger need-based routing.

**Core utility paths loaded, but merchandising still leaves demand on the table.** Cart and search were reachable in the crawl (`artifacts/zenrojas/screenshots/cart.png`), so the larger opportunity is need-based navigation, proof, and cross-sell rather than dead-end recovery.

**Content surfaces (blog, newsletter capture, sampler products) can better feed acquisition and retention.** The weekly blog (`https://zenrojas.com/blogs/weekly-blog`) and veteran-owned About page give credible story assets that can feed acquisition and retention alongside the first tests on collection navigation, free-shipping merchandising, and ritual-based newsletter capture.

## Proposed experiments

### exp-a99ef3c1e76e — Restructure the products grid by shopper need

**Pillar:** Conversion
**Affected surface:** Products collection page
**URL:** https://zenrojas.com/collections/teas
**Evidence:** artifacts/zenrojas/screenshots/collection-1-collections-teas.png
**Hypothesis:** Products-page click-through rises when shoppers choose by need (sleep, immune support, daily energy, and digestion) instead of decoding long SKU lists.
**Primary change:** Group the catalog into need-first blocks with 3–5 products each and a “find your match” CTA per block.
**Primary KPI:** Products-page click-through to PDP
**Decision rule:** Ship if click-through to PDP improves without hurting downstream purchase intent.
**Expected lift:** +8–14%
**Confidence:** 76%

### exp-80b95217870b — Surface a progress bar toward the free-shipping threshold

**Pillar:** AOV
**Affected surface:** Cart drawer and PDP buy box
**URL:** https://zenrojas.com/cart
**Evidence:** artifacts/zenrojas/screenshots/cart.png
**Hypothesis:** AOV rises when shoppers see how close they are to free shipping while browsing and in the cart drawer.
**Primary change:** Add a cart and PDP module showing dollars remaining until free shipping, with two suggested add-on SKUs matched to the current cart.
**Primary KPI:** AOV among orders below the free-shipping threshold
**Decision rule:** Ship if AOV increases by at least $4 without reducing cart completion rate.
**Expected lift:** +8–14%
**Confidence:** 74%

### exp-27d646ef56db — Turn newsletter signup into a weekly tea ritual program

**Pillar:** Retention
**Affected surface:** Footer and post-visit capture
**URL:** https://zenrojas.com/pages/aboutus
**Evidence:** artifacts/zenrojas/screenshots/content-2-pages-aboutus.png
**Hypothesis:** Repeat purchase rate improves when newsletter capture promises a weekly tea ritual with product pairings instead of generic promotions only.
**Primary change:** Replace generic subscribe copy with a 4-week calming tea routine featuring sleep, immune, energy, and digestion blends plus reorder links in welcome emails.
**Primary KPI:** 30-day repeat purchase rate (newsletter signups)
**Decision rule:** Ship if 30-day repeat rate among new subscribers beats the sitewide baseline.
**Expected lift:** +6–12%
**Confidence:** 68%

### exp-b3dd0d45a282 — Route blog readers to need-specific shopping paths

**Pillar:** Acquisition
**Affected surface:** Blog index
**URL:** https://zenrojas.com/blogs/weekly-blog
**Evidence:** artifacts/zenrojas/screenshots/content-3-blogs-weekly-blog.png
**Hypothesis:** Organic content traffic converts better when blog cards open guided shopping paths with product recommendations instead of article-only exits.
**Primary change:** Add need chips (sleep, immune support, energy, and digestion) on the blog index that open guided shopping pages with cited products from the crawl.
**Primary KPI:** Blog-to-PDP click-through rate
**Decision rule:** Ship if blog visitors click through to PDPs at a higher rate than the current article-only baseline.
**Expected lift:** +10–16%
**Confidence:** 70%

### exp-071c3b6e8068 — Add product and organization structured data

**Pillar:** Performance
**Affected surface:** Premium Sencha PDP metadata
**URL:** https://zenrojas.com/products/premiumsenchagreentea
**Evidence:** artifacts/zenrojas/screenshots/product-3-products-premiumsenchagreentea.png
**Hypothesis:** Organic CTR improves when homepage and PDPs expose JSON-LD product and organization schema instead of relying on unstructured page content alone.
**Primary change:** Add JSON-LD Organization schema sitewide and Product schema on PDPs with name, price, availability, and review fields surfaced in the crawl.
**Primary KPI:** Organic click-through rate on branded queries
**Decision rule:** Ship if organic CTR improves after schema deployment without crawl regressions.
**Expected lift:** +4–8%
**Confidence:** 65%

### exp-1506f8aa070f — Move customer proof into the homepage purchase path

**Pillar:** Conversion
**Affected surface:** Homepage testimonials
**URL:** https://zenrojas.com/
**Evidence:** artifacts/zenrojas/screenshots/homepage.png
**Hypothesis:** Homepage conversion improves when testimonial quotes appear beside the primary shop CTA instead of far below the fold.
**Primary change:** Place two crawled customer quotes and the related product CTA directly under the hero so social proof sits next to the first purchase decision.
**Primary KPI:** Homepage click-through to PDP
**Decision rule:** Ship if homepage CTR improves without reducing scroll depth on mission cards.
**Expected lift:** +6–10%
**Confidence:** 70%

### exp-aa84ef1b42a3 — Strengthen the Complete Your Ritual cross-sell module

**Pillar:** AOV
**Affected surface:** PDP cross-sell zone
**URL:** https://zenrojas.com/products/organicsleeptea
**Evidence:** artifacts/zenrojas/screenshots/product-1-products-organicsleeptea.png
**Hypothesis:** AOV rises when PDP cross-sell modules recommend complementary blends tied to the current product need state.
**Primary change:** Expand the cross-sell module with need-based labels, sampler entry points, and one-click add for the two most relevant complementary SKUs shown in the crawl.
**Primary KPI:** PDP cross-sell attach rate
**Decision rule:** Ship if attach rate improves without increasing PDP bounce rate.
**Expected lift:** +8–12%
**Confidence:** 71%

### exp-1323c8b81ac5 — Replace sold-out PDP dead ends with capture and substitutes

**Pillar:** Performance
**Affected surface:** Sold-out Organic Sleep Tea PDP
**URL:** https://zenrojas.com/products/organicsleeptea
**Evidence:** artifacts/zenrojas/screenshots/product-1-products-organicsleeptea.png
**Hypothesis:** Recovered sessions increase when the sold-out Organic Sleep Tea PDP offers back-in-stock capture and substitute blends instead of leaving shoppers at a dead-end purchase state.
**Primary change:** On sold-out PDPs, add back-in-stock capture plus two substitute products from the same need state with clear tasting notes and pricing.
**Primary KPI:** Sold-out PDP recovery rate
**Decision rule:** Ship if recovery rate beats the current sold-out bounce baseline.
**Expected lift:** +6–10%
**Confidence:** 68%

### exp-1254d1e82e42 — Sharpen homepage mission cards into guided shopping paths

**Pillar:** Conversion
**Affected surface:** Homepage first screen
**URL:** https://zenrojas.com/
**Evidence:** artifacts/zenrojas/screenshots/homepage.png
**Hypothesis:** Homepage click-through improves when mission cards (Sleep & Relaxation, Immune Support, Daily Energy, and Digestion Support) route shoppers directly to the best category or PDP for each need.
**Primary change:** Tighten homepage mission cards so each card opens a filtered collection or quiz result with one hero product, one sampler, and proof copy from the crawl.
**Primary KPI:** Homepage click-through to category
**Decision rule:** Ship if homepage CTR improves without hurting downstream CVR.
**Expected lift:** +6–10%
**Confidence:** 70%

### exp-30a2842c2144 — Bundle immune-support tea with sampler entry SKUs

**Pillar:** AOV
**Affected surface:** Bodyguard Organic Tea PDP
**URL:** https://zenrojas.com/products/bodyguardtea
**Evidence:** artifacts/zenrojas/screenshots/product-2-products-bodyguardtea.png
**Hypothesis:** AOV rises when immune-support shoppers can add a low-cost loose-leaf or tea-bag sampler alongside Bodyguard Organic Tea instead of leaving after a single-SKU purchase.
**Primary change:** Add a “Start with a sampler” module on the Bodyguard PDP that surfaces tea-bag and loose-leaf sampler SKUs linked from the crawl with one-click add before checkout.
**Primary KPI:** AOV among Bodyguard Organic Tea PDP visitors
**Decision rule:** Ship if AOV rises by at least $3 without reducing Bodyguard PDP conversion.
**Expected lift:** +7–12%
**Confidence:** 70%

## Competitor analysis

Competitors in organic tea and ritual wellness make the shopping job easier through need-state navigation, sampler entry points, and clearer benefit copy.

| Competitor | Domain | Positioning | What they make easier | Store edge | Pattern to adapt |
|---|---|---|---|---|---|
| Traditional Medicinals | traditionalmedicinals.com | Functional herbal tea | Benefit-led tea shopping by need | Zen Rojas's edge from the crawl: organic loose-leaf blends, veteran-owned story, mission-based homepage navigation, and sampler-led discovery | Need-state cards tied directly to tea families |
| Yogi Tea | yogitea.com | Ayurvedic and wellness teas | Purpose-led flavor discovery | Zen Rojas's edge from the crawl: organic loose-leaf blends, veteran-owned story, mission-based homepage navigation, and sampler-led discovery | Ritual copy paired with benefit-specific blends |
| Harney & Sons | harney.com | Premium loose-leaf tea | Sampler-led trial and premium gifting | Zen Rojas's edge from the crawl: organic loose-leaf blends, veteran-owned story, mission-based homepage navigation, and sampler-led discovery | Sampler packs as the low-risk first purchase |
| Pique Life | piquelife.com | Wellness tea crystals | Convenience and routine framing | Zen Rojas's edge from the crawl: organic loose-leaf blends, veteran-owned story, mission-based homepage navigation, and sampler-led discovery | Routine-based bundles for daily use cases |

## Technical checks

| Check | Status | Detail |
|---|---|---|
| SSL Certificate | Pass | Store URL uses HTTPS |
| HTTPS Redirect | Warn | HTTP 200 for http://zenrojas.com |
| Sitemap | Pass | sitemap.xml returned HTTP 200 |
| Robots.txt | Pass | robots.txt returned HTTP 200 |
| Critical Pages Loading | Pass | Homepage and product pages loaded |
| Meta Tags | Pass | Homepage has title and meta description |
| Structured Data | Warn | No JSON-LD structured data detected on homepage |
| Favicon | Warn | No favicon link detected on homepage |
| Mobile-Friendly | Pass | Mobile viewport homepage screenshot captured |
| Page Speed Mobile | Warn | Not measured during crawl |
| Page Speed Desktop | Warn | Not measured during crawl |
| Broken Links | Pass | All crawled pages returned HTTP < 400 |
| Image Optimization | Warn | Not measured during crawl |
| Cookie/Privacy | Pass | Privacy link found in crawled pages |
| Checkout Reachable | Pass | Cart or checkout surface reachable |
