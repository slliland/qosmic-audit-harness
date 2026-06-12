# The Ginger People audit — proof is strong; the buy path is the constraint

## Executive summary

**The Ginger People has merchandising proof, but the buy path still has avoidable leaks.** The live storefront at `gingerpeople.com` loads with Products, Blog, Recipes, Contact, Where To Buy (artifacts/gingerpeople/screenshots/homepage.png). Captured PDPs include strong proof (for example, GIN GINS® Original Ginger Chews with review counts in the crawl text). The crawl points to product pages ask shoppers to “Buy online or find it” without a visible purchase module; `/cart` returns a branded 404.

**Utility URLs are failing high-intent sessions.** the crawled `/cart` URL returned HTTP 404 (artifacts/gingerpeople/screenshots/cart.png); site search returned 404; checkout/cart utility paths were not reachable. Together these dead ends mean returning users, partner links, and on-site discovery paths can fail after intent is already formed.

**Content surfaces (blog, recipes, newsletter capture) can better feed acquisition and retention.** The recipes hub (`artifacts/gingerpeople/screenshots/content-1-our-recipes.png`) and health blog give credible entry points that can link to product routines. The first tests should focus on add a choose-how-to-buy box on product pages, launch a multi-flavor gin gins sampler, turn newsletter signup into a ginger wellness routine program, then tighten the Where To Buy handoff.

## Proposed experiments

### exp-c950275ac42c — Add a choose-how-to-buy box on product pages

**Pillar:** Conversion
**Affected surface:** Product detail page purchase module
**URL:** https://gingerpeople.com/products/gin-gins-original-ginger-chews/
**Evidence:** artifacts/gingerpeople/screenshots/product-2-products-gin-gins-original-ginger-chews.png
**Hypothesis:** Outbound retailer clicks rise when PDPs replace ambiguous “Buy online or find it” copy with explicit buy-online, find-near-me, and routine CTAs.
**Primary change:** Add a persistent purchase box under the product title with “Buy online,” “Find near me,” and retailer logos.
**Primary KPI:** Outbound retailer click rate
**Decision rule:** Ship if retailer click rate improves without increasing PDP bounce rate.
**Expected lift:** +12–20%
**Confidence:** 78%

### exp-eb0d559730af — Launch a multi-flavor GIN GINS sampler

**Pillar:** AOV
**Affected surface:** GIN GINS category and new sampler PDP
**URL:** https://gingerpeople.com/gin-gins/
**Evidence:** artifacts/gingerpeople/screenshots/collection-2-gin-gins.png
**Hypothesis:** First-time candy shoppers spend more when they can trial multiple flavors instead of committing to one SKU from a long list.
**Primary change:** Merchandise a “Flavor Tour” sampler bundling Original, Mandarin, Lemon, Spicy Apple, and Spice Drops with buy/find choices.
**Primary KPI:** AOV among first-time candy shoppers
**Decision rule:** Ship if first-time AOV rises by at least $4 without lowering candy category conversion.
**Expected lift:** +7–12%
**Confidence:** 72%

### exp-27d646ef56db — Turn newsletter signup into a ginger wellness routine program

**Pillar:** Retention
**Affected surface:** Footer and post-visit capture
**URL:** https://gingerpeople.com/
**Evidence:** artifacts/gingerpeople/screenshots/homepage.png
**Hypothesis:** Repeat purchase rate improves when newsletter capture promises a ginger wellness routine with product pairings instead of generic promotions only.
**Primary change:** Replace generic subscribe copy with a 4-week routine that pairs hero products discovered in the crawl and includes reorder links in welcome emails.
**Primary KPI:** 30-day repeat purchase rate (newsletter signups)
**Decision rule:** Ship if 30-day repeat rate among new subscribers beats the sitewide baseline.
**Expected lift:** +6–12%
**Confidence:** 68%

### exp-a35a1dd44964 — Add shoppable product modules to recipe pages

**Pillar:** Acquisition
**Affected surface:** Recipes hub and recipe detail templates
**URL:** https://gingerpeople.com/our-recipes/
**Evidence:** artifacts/gingerpeople/screenshots/content-1-our-recipes.png
**Hypothesis:** Recipe-to-product conversion rises when each recipe recommends the exact ginger juice, chews, or pantry items used in the dish.
**Primary change:** Insert “Cook with these products” cards on recipe listings and detail pages linking to Fiji ginger juice, chews, and pantry SKUs.
**Primary KPI:** Recipe-page click-through to PDP
**Decision rule:** Ship if recipe visitors reach a PDP at a higher rate than blog-only visitors.
**Expected lift:** +10–16%
**Confidence:** 70%

### exp-7bc15172d125 — Replace the cart 404 with a purchase recovery page

**Pillar:** Performance
**Affected surface:** /cart URL
**URL:** https://gingerpeople.com/cart
**Evidence:** artifacts/gingerpeople/screenshots/cart.png
**Hypothesis:** High-intent sessions recover when `/cart` routes to shopping, retailer, and support options instead of a branded 404.
**Primary change:** Replace the cart 404 with a recovery page containing “Continue shopping,” “Find a store,” “Shop online retailers,” and support links.
**Primary KPI:** /cart exit rate
**Decision rule:** Ship if /cart exit rate drops without hurting sitewide conversion.
**Expected lift:** +10–20%
**Confidence:** 85%

### exp-a2c7b775ae05 — Restore working on-site search

**Pillar:** Conversion
**Affected surface:** Site search results
**URL:** https://gingerpeople.com/search?q=store
**Evidence:** artifacts/gingerpeople/screenshots/search.png
**Hypothesis:** Product discovery improves when shoppers can search the catalog instead of hitting a branded 404 at `/search`.
**Primary change:** Enable Shopify search with autocomplete for product names, use cases, and flavors; redirect legacy `/search` URLs to the working endpoint.
**Primary KPI:** Search-to-PDP click-through rate
**Decision rule:** Ship if search sessions reach a PDP at a higher rate than nav-only sessions.
**Expected lift:** +8–14%
**Confidence:** 74%

### exp-a99ef3c1e76e — Restructure the products grid by shopper need

**Pillar:** Conversion
**Affected surface:** Products collection page
**URL:** https://gingerpeople.com/the-ginger-people-products/
**Evidence:** artifacts/gingerpeople/screenshots/collection-1-the-ginger-people-products.png
**Hypothesis:** Products-page click-through rises when shoppers choose by need (nausea relief, candy, cooking, and bulk) instead of decoding long SKU lists.
**Primary change:** Group the catalog into need-first blocks with 3–5 products each and a “find your match” CTA per block.
**Primary KPI:** Products-page click-through to PDP
**Decision rule:** Ship if click-through to PDP improves without hurting downstream purchase intent.
**Expected lift:** +8–14%
**Confidence:** 76%

### exp-19eb59a6806d — Move review proof above the purchase handoff

**Pillar:** Conversion
**Affected surface:** Product page social proof module
**URL:** https://gingerpeople.com/products/gin-gins-ginger-spice-drops/
**Evidence:** artifacts/gingerpeople/screenshots/product-3-products-gin-gins-ginger-spice-drops.png
**Hypothesis:** PDP conversion intent rises when top-rated review quotes and counts appear directly beside the purchase decision area.
**Primary change:** Surface the highest-rated review, total review count, and award badges in a compact proof strip adjacent to buy/find CTAs.
**Primary KPI:** PDP outbound click rate
**Decision rule:** Ship if outbound clicks improve without reducing time on page below baseline.
**Expected lift:** +6–12%
**Confidence:** 72%

### exp-1c98af0af036 — Bundle nausea-relief formats into a travel kit

**Pillar:** AOV
**Affected surface:** Ginger Rescue product family
**URL:** https://gingerpeople.com/ginger-rescue-tablets-lozenges
**Evidence:** artifacts/gingerpeople/screenshots/product-1-products-ginger-soother-turmeric-gingerade.png
**Hypothesis:** AOV rises when shoppers buy a travel-ready kit combining lozenges, tablets, and shots instead of one format at a time.
**Primary change:** Create a “Travel Stomach Rescue Kit” PDP and cross-promote it on Ginger Rescue and nausea-related PDPs.
**Primary KPI:** AOV among Ginger Rescue PDP visitors
**Decision rule:** Ship if AOV rises by at least $3 without hurting Ginger Rescue PDP conversion.
**Expected lift:** +8–14%
**Confidence:** 70%

### exp-23480b347e26 — Package a GLP-1 nausea support routine

**Pillar:** Retention
**Affected surface:** GLP-1 health content
**URL:** https://gingerpeople.com/boost-your-glp-1-naturally-the-power-of-ginger-turmeric
**Evidence:** artifacts/gingerpeople/screenshots/content-3-health-blog.png
**Hypothesis:** Repeat purchase rate improves when GLP-1 readers get a named routine with chews, juice, and reorder reminders instead of assembling products manually.
**Primary change:** Add a “GLP-1 Ginger + Turmeric Daily Support Routine” module inside GLP-1 content with linked products and reorder prompts.
**Primary KPI:** 30-day repeat purchase rate (GLP-1 content visitors)
**Decision rule:** Ship if repeat rate among GLP-1 article visitors improves without lowering first-order AOV.
**Expected lift:** +6–12%
**Confidence:** 68%

## Competitor analysis

Competitors in nausea relief and ginger candy make the shopping job easier through symptom-led navigation, retailer handoffs, and flavor-led merchandising.

| Competitor | Domain | Positioning | What they make easier | Store edge | Pattern to adapt |
|---|---|---|---|---|---|
| Dramamine | dramamine.com | OTC motion sickness relief | Immediate use-case clarity | Deeper ginger specialization, reviews, recipes, and broader formats visible in the crawl | Dedicated nausea/travel pages with product-choice modules |
| Tummydrops | tummydrops.com | Ginger/peppermint drops for nausea | Symptom-specific shopping | Deeper ginger specialization, reviews, recipes, and broader formats visible in the crawl | Symptom-led navigation and format comparisons |
| Reed's | drinkreeds.com | Ginger beverages and ginger candy | Beverage-led discovery and retail familiarity | Deeper ginger specialization, reviews, recipes, and broader formats visible in the crawl | Stronger retailer handoff per product family |
| Chimes Gourmet | chimesgourmet.com | Ginger chews and candy variety | Simple flavor-led candy shopping | Deeper ginger specialization, reviews, recipes, and broader formats visible in the crawl | Flavor sampler and heat/flavor comparison |

## Technical checks

| Check | Status | Detail |
|---|---|---|
| SSL Certificate | Pass | Store URL uses HTTPS |
| HTTPS Redirect | Warn | HTTP version returned 403 during crawler check; HTTPS storefront loaded successfully |
| Sitemap | Warn | sitemap.xml returned HTTP 403 |
| Robots.txt | Pass | robots.txt returned HTTP 200 |
| Critical Pages Loading | Warn | Utility page 404: https://gingerpeople.com/cart, https://gingerpeople.com/search?q=store |
| Meta Tags | Pass | Homepage has title and meta description |
| Structured Data | Pass | JSON-LD structured data found on homepage |
| Favicon | Pass | Favicon link found on homepage |
| Mobile-Friendly | Pass | Mobile viewport homepage screenshot captured |
| Page Speed Mobile | Warn | Not measured during crawl |
| Page Speed Desktop | Warn | Not measured during crawl |
| Broken Links | Fail | 404 on https://gingerpeople.com/cart, https://gingerpeople.com/search?q=store |
| Image Optimization | Warn | Not measured during crawl |
| Cookie/Privacy | Pass | Privacy link found in crawled pages |
| Checkout Reachable | Fail | Cart URL returned 404; checkout not reachable |
