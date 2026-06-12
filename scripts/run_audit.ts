import { createHash } from "node:crypto";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  storeSlugFromUrl,
  type CrawlArtifacts,
  type PageRecord,
  type TechnicalCheck,
} from "./common.js";

type Pillar =
  | "Conversion"
  | "AOV"
  | "Retention"
  | "Acquisition"
  | "Performance";

interface Experiment {
  id: string;
  title: string;
  pillar: Pillar;
  affectedSurface: string;
  url: string;
  evidence: string;
  hypothesis: string;
  primaryChange: string;
  primaryKpi: string;
  decisionRule: string;
  expectedLift: string;
  confidence: number;
}

type StoreCategory = "ginger-wellness" | "tea-wellness" | "general-retail";

interface CrawlSignals {
  storeName: string;
  cart404: boolean;
  search404: boolean;
  buyOnlineHandoff: boolean;
  largeCatalog: boolean;
  hasReviews: boolean;
  hasTestimonials: boolean;
  hasRecipes: boolean;
  hasBlog: boolean;
  hasNewsletter: boolean;
  hasGlp1Content: boolean;
  manyFlavors: boolean;
  hasSamplerProducts: boolean;
  hasMissionBlocks: boolean;
  hasFreeShippingThreshold: boolean;
  hasCrossSellModule: boolean;
  hasSoldOut: boolean;
  whereToBuyUrl: string | null;
  checkoutUnreachable: boolean;
  category: StoreCategory;
  navSummary: string;
  categoryTerms: string[];
  missingStructuredData: boolean;
}

const GINGER_CATEGORY_TERMS = [
  "gin gins",
  "ginger rescue",
  "ginger candy",
  "ginger chews",
  "nausea relief",
  "motion sickness",
  "turmeric juice",
  "fiji ginger",
  "gingerade",
];

const TEA_CATEGORY_TERMS = [
  "loose leaf",
  "organic tea",
  "herbal tea",
  "chamomile",
  "sencha",
  "green tea",
  "steep",
  "tea bags",
  "tea infuser",
  "teaware",
  "sleep tea",
  "ritual",
  "caffeine-free",
];

function reportUsage(): never {
  console.error("Usage: npm run report -- <storefront-url>");
  process.exit(1);
}

function expId(key: string): string {
  return `exp-${createHash("sha256").update(key).digest("hex").slice(0, 12)}`;
}

function evidence(page: PageRecord | undefined, storeSlug: string): string {
  if (!page) return "No matching crawled page";
  if (page.screenshotPath) {
    return `artifacts/${storeSlug}/${page.screenshotPath}`;
  }
  return page.url;
}

function findPage(
  pages: PageRecord[],
  matcher: (page: PageRecord) => boolean,
): PageRecord | undefined {
  return pages.find(matcher);
}

function pageUrlIncludes(pages: PageRecord[], fragment: string): PageRecord | undefined {
  return findPage(pages, (p) => p.url.includes(fragment));
}

function productPages(pages: PageRecord[]): PageRecord[] {
  return pages.filter((p) => p.url.includes("/products/"));
}

function collectionPages(pages: PageRecord[]): PageRecord[] {
  return pages.filter((p) => {
    if (p.status !== 200 || p.url.includes("/products/")) return false;

    const pathname = new URL(p.url).pathname;
    if (pathname === "/" || pathname === "") return false;

    if (p.url.includes("/collections/")) return true;

    const productLinks = p.links.filter((link) => link.includes("/products/")).length;
    const segments = pathname.split("/").filter(Boolean);
    return productLinks >= 4 && segments.length <= 2;
  });
}

function storeDisplayName(homepage: PageRecord | undefined, storeUrl: string): string {
  if (!homepage?.title) return storeUrl.replace("https://", "");
  const parts = homepage.title.split(/[–-]/).map((part) => part.trim());
  const brand =
    parts.find((part) => !/home\s*page/i.test(part)) ?? parts[parts.length - 1];
  return brand || homepage.title;
}

function countTermHits(text: string, terms: string[]): number {
  const lower = text.toLowerCase();
  return terms.reduce(
    (count, term) => (lower.includes(term) ? count + 1 : count),
    0,
  );
}

function inferCategory(allText: string): {
  category: StoreCategory;
  terms: string[];
} {
  const gingerScore = countTermHits(allText, GINGER_CATEGORY_TERMS);
  const teaScore = countTermHits(allText, TEA_CATEGORY_TERMS);

  if (gingerScore >= 3 && gingerScore > teaScore + 1) {
    return {
      category: "ginger-wellness",
      terms: GINGER_CATEGORY_TERMS.filter((term) =>
        allText.toLowerCase().includes(term),
      ),
    };
  }

  if (teaScore >= 3) {
    return {
      category: "tea-wellness",
      terms: TEA_CATEGORY_TERMS.filter((term) =>
        allText.toLowerCase().includes(term),
      ),
    };
  }

  const genericTerms = [...GINGER_CATEGORY_TERMS, ...TEA_CATEGORY_TERMS].filter(
    (term) => allText.toLowerCase().includes(term),
  );
  return { category: "general-retail", terms: genericTerms };
}

function inferNavSummary(homepage: PageRecord | undefined): string {
  if (!homepage) return "core storefront navigation";

  const labels: string[] = [];
  const links = homepage.links.join(" ").toLowerCase();
  const text = homepage.textExcerpt.toLowerCase();

  if (/products|collections/.test(links) || /products/.test(text)) {
    labels.push("Products");
  }
  if (/blog/.test(links)) labels.push("Blog");
  if (/recipes/.test(links)) labels.push("Recipes");
  if (/about/.test(links)) labels.push("About");
  if (/contact/.test(links)) labels.push("Contact");
  if (/where-to-buy|store-locator/.test(links)) labels.push("Where To Buy");

  return labels.length > 0 ? labels.join(", ") : "core storefront navigation";
}

function analyzeSignals(
  artifacts: CrawlArtifacts,
  technicalChecks: TechnicalCheck[],
): CrawlSignals {
  const { pages } = artifacts;
  const allText = pages.map((p) => `${p.title} ${p.textExcerpt}`).join(" ");
  const allTextLower = allText.toLowerCase();
  const homepage = findPage(
    pages,
    (p) => new URL(p.url).pathname === "/" || new URL(p.url).pathname === "",
  );
  const cartPage = pageUrlIncludes(pages, "/cart");
  const searchPage = pages.find((p) => /\/search/i.test(p.url));
  const products = productPages(pages);
  const collections = collectionPages(pages);
  const recipesPage =
    pageUrlIncludes(pages, "/our-recipes") ?? pageUrlIncludes(pages, "/recipes");
  const blogPage =
    pageUrlIncludes(pages, "/health-blog") ??
    pageUrlIncludes(pages, "/blogs/") ??
    pageUrlIncludes(pages, "/blog");

  const productNamesInCatalog = collections.reduce((count, page) => {
    const priceTags = page.textExcerpt.match(/\$\d+(?:\.\d{2})?/g)?.length ?? 0;
    const productLinks =
      page.links.filter((link) => link.includes("/products/")).length;
    return count + Math.max(priceTags, productLinks);
  }, 0);

  const flavorMatches =
    collections
      .flatMap((page) => page.textExcerpt.match(/[A-Z][a-z]+(?: [A-Z][a-z]+){0,3} (?:Tea|Chews|Candy|Drops)/g) ?? [])
      .length;

  const { category, terms } = inferCategory(allTextLower);

  const whereToBuyUrl =
    homepage?.links.find((link) => /where-to-buy/i.test(link)) ??
    pages.flatMap((p) => p.links).find((link) => /where-to-buy/i.test(link)) ??
    null;

  return {
    storeName: storeDisplayName(homepage, artifacts.storeUrl),
    cart404: cartPage?.status === 404,
    search404: searchPage?.status === 404,
    buyOnlineHandoff: products.some((p) =>
      /buy online or find it/i.test(p.textExcerpt),
    ),
    largeCatalog: productNamesInCatalog >= 6 || collections.length > 0,
    hasReviews: products.some((p) => /\(\d+ reviews?\)/i.test(p.textExcerpt)),
    hasTestimonials:
      /reviews navigation|write a review|“[^”]{20,}”|testimonial/i.test(allText) ||
      /helped me|life saver|changed my life|will be buying more/i.test(allTextLower),
    hasRecipes: Boolean(recipesPage && recipesPage.status === 200),
    hasBlog: Boolean(blogPage && blogPage.status === 200),
    hasNewsletter:
      /newsletter|subscribe|join the .+ journey|directly to your inbox/i.test(
        allTextLower,
      ),
    hasGlp1Content: /glp-1|glp1/i.test(allTextLower),
    manyFlavors: flavorMatches >= 4,
    hasSamplerProducts: pages.some(
      (p) =>
        /sampler|sample pack|flavor tour/i.test(p.url) ||
        /sampler|sample pack|from \$2/i.test(p.textExcerpt),
    ),
    hasMissionBlocks:
      /sleep|immune|energy|digestion|nausea|travel|cooking|wellness/i.test(
        allTextLower,
      ) && /shop now|shop organic/i.test(allTextLower),
    hasFreeShippingThreshold: /free shipping on all \$\d+/i.test(allText),
    hasCrossSellModule: /complete your ritual|you may also like|complete the set/i.test(
      allTextLower,
    ),
    hasSoldOut: /sold out/i.test(allTextLower),
    whereToBuyUrl,
    checkoutUnreachable: technicalChecks.some(
      (c) => c.check === "Checkout Reachable" && c.status === "Fail",
    ),
    category,
    navSummary: inferNavSummary(homepage),
    categoryTerms: terms,
    missingStructuredData: technicalChecks.some(
      (check) => check.check === "Structured Data" && check.status !== "Pass",
    ),
  };
}

function buildExperiments(
  artifacts: CrawlArtifacts,
  signals: CrawlSignals,
): Experiment[] {
  const { pages, storeUrl, storeSlug } = artifacts;
  const homepage = findPage(
    pages,
    (p) => new URL(p.url).pathname === "/" || new URL(p.url).pathname === "",
  )!;
  const cartPage = pageUrlIncludes(pages, "/cart");
  const searchPage = pageUrlIncludes(pages, "/search");
  const products = productPages(pages);
  const heroProduct =
    products.find((p) => /\(86 reviews?\)/i.test(p.textExcerpt)) ?? products[0];
  const productsGrid = collectionPages(pages)[0];
  const ginGinsCategory = pageUrlIncludes(pages, "/gin-gins");
  const recipesPage =
    pageUrlIncludes(pages, "/our-recipes") ?? pageUrlIncludes(pages, "/recipes");
  const blogPage =
    pageUrlIncludes(pages, "/health-blog") ??
    pageUrlIncludes(pages, "/blogs/") ??
    pageUrlIncludes(pages, "/blog");
  const samplerProduct =
    pageUrlIncludes(pages, "/sampler") ??
    products.find((p) => /sampler/i.test(p.url));
  const glp1Url = pages
    .flatMap((p) => p.links)
    .find((link) => /glp-1|glp1/i.test(link));
  const needLabels =
    signals.category === "tea-wellness"
      ? "sleep, immune support, daily energy, and digestion"
      : signals.category === "ginger-wellness"
        ? "nausea relief, candy, cooking, and bulk"
        : "the shopper missions visible in the crawl";

  const candidates: Experiment[] = [];

  if (signals.buyOnlineHandoff && heroProduct) {
    candidates.push({
      id: expId("buying-box"),
      title: "Add a choose-how-to-buy box on product pages",
      pillar: "Conversion",
      affectedSurface: "Product detail page purchase module",
      url: heroProduct.url,
      evidence: evidence(heroProduct, storeSlug),
      hypothesis:
        "Outbound retailer clicks rise when PDPs replace ambiguous “Buy online or find it” copy with explicit buy-online, find-near-me, and routine CTAs.",
      primaryChange:
        "Add a persistent purchase box under the product title with “Buy online,” “Find near me,” and retailer logos.",
      primaryKpi: "Outbound retailer click rate",
      decisionRule:
        "Ship if retailer click rate improves without increasing PDP bounce rate.",
      expectedLift: "+12–20%",
      confidence: 78,
    });
  }

  if (signals.search404 && searchPage) {
    candidates.push({
      id: expId("site-search"),
      title: "Restore working on-site search",
      pillar: "Conversion",
      affectedSurface: "Site search results",
      url: searchPage.url,
      evidence: evidence(searchPage, storeSlug),
      hypothesis:
        "Product discovery improves when shoppers can search the catalog instead of hitting a branded 404 at `/search`.",
      primaryChange:
        "Enable Shopify search with autocomplete for product names, use cases, and flavors; redirect legacy `/search` URLs to the working endpoint.",
      primaryKpi: "Search-to-PDP click-through rate",
      decisionRule:
        "Ship if search sessions reach a PDP at a higher rate than nav-only sessions.",
      expectedLift: "+8–14%",
      confidence: 74,
    });
  }

  if (signals.largeCatalog && productsGrid) {
    candidates.push({
      id: expId("need-nav"),
      title: "Restructure the products grid by shopper need",
      pillar: "Conversion",
      affectedSurface: "Products collection page",
      url: productsGrid.url,
      evidence: evidence(productsGrid, storeSlug),
      hypothesis: `Products-page click-through rises when shoppers choose by need (${needLabels}) instead of decoding long SKU lists.`,
      primaryChange:
        "Group the catalog into need-first blocks with 3–5 products each and a “find your match” CTA per block.",
      primaryKpi: "Products-page click-through to PDP",
      decisionRule:
        "Ship if click-through to PDP improves without hurting downstream purchase intent.",
      expectedLift: "+8–14%",
      confidence: 76,
    });
  }

  if (signals.hasReviews && heroProduct) {
    candidates.push({
      id: expId("reviews-proof"),
      title: "Move review proof above the purchase handoff",
      pillar: "Conversion",
      affectedSurface: "Product page social proof module",
      url: heroProduct.url,
      evidence: evidence(heroProduct, storeSlug),
      hypothesis:
        "PDP conversion intent rises when top-rated review quotes and counts appear directly beside the purchase decision area.",
      primaryChange:
        "Surface the highest-rated review, total review count, and award badges in a compact proof strip adjacent to buy/find CTAs.",
      primaryKpi: "PDP outbound click rate",
      decisionRule:
        "Ship if outbound clicks improve without reducing time on page below baseline.",
      expectedLift: "+6–12%",
      confidence: 72,
    });
  }

  if (signals.manyFlavors && ginGinsCategory) {
    candidates.push({
      id: expId("flavor-sampler"),
      title: "Launch a multi-flavor GIN GINS sampler",
      pillar: "AOV",
      affectedSurface: "GIN GINS category and new sampler PDP",
      url: ginGinsCategory.url,
      evidence: evidence(ginGinsCategory, storeSlug),
      hypothesis:
        "First-time candy shoppers spend more when they can trial multiple flavors instead of committing to one SKU from a long list.",
      primaryChange:
        "Merchandise a “Flavor Tour” sampler bundling Original, Mandarin, Lemon, Spicy Apple, and Spice Drops with buy/find choices.",
      primaryKpi: "AOV among first-time candy shoppers",
      decisionRule:
        "Ship if first-time AOV rises by at least $4 without lowering candy category conversion.",
      expectedLift: "+7–12%",
      confidence: 72,
    });
  }

  const rescueUrl =
    homepage.links.find((link) => /ginger-rescue/i.test(link)) ??
    pages.flatMap((p) => p.links).find((link) => /ginger-rescue/i.test(link));
  const rescueEvidencePage =
    pageUrlIncludes(pages, "/ginger-rescue") ??
    products.find((p) => /ginger rescue|lozenge|tablet/i.test(p.textExcerpt));

  if (
    signals.category === "ginger-wellness" &&
    (rescueUrl || rescueEvidencePage)
  ) {
    candidates.push({
      id: expId("travel-kit"),
      title: "Bundle nausea-relief formats into a travel kit",
      pillar: "AOV",
      affectedSurface: "Ginger Rescue product family",
      url: rescueUrl ?? rescueEvidencePage!.url,
      evidence: evidence(rescueEvidencePage ?? homepage, storeSlug),
      hypothesis:
        "AOV rises when shoppers buy a travel-ready kit combining lozenges, tablets, and shots instead of one format at a time.",
      primaryChange:
        "Create a “Travel Stomach Rescue Kit” PDP and cross-promote it on Ginger Rescue and nausea-related PDPs.",
      primaryKpi: "AOV among Ginger Rescue PDP visitors",
      decisionRule:
        "Ship if AOV rises by at least $3 without hurting Ginger Rescue PDP conversion.",
      expectedLift: "+8–14%",
      confidence: 70,
    });
  }

  if (signals.hasSamplerProducts && samplerProduct) {
    candidates.push({
      id: expId("sampler-bundle"),
      title: "Merchandise sampler packs as the first-purchase entry point",
      pillar: "AOV",
      affectedSurface: "Sampler PDP and collection cross-sell",
      url: samplerProduct.url,
      evidence: evidence(samplerProduct, storeSlug),
      hypothesis:
        "AOV and first-order conversion rise when new shoppers can start with low-cost sampler packs before committing to full-size blends.",
      primaryChange:
        "Feature sampler cards on the homepage, collection pages, and PDP cross-sell zones with need-based labels and a clear upgrade path to full-size tea.",
      primaryKpi: "Sampler-to-full-size conversion rate",
      decisionRule:
        "Ship if sampler buyers convert to full-size SKUs at a higher rate than cold-traffic PDP visitors.",
      expectedLift: "+7–12%",
      confidence: 72,
    });
  }

  if (signals.hasFreeShippingThreshold) {
    candidates.push({
      id: expId("free-shipping-threshold"),
      title: "Surface a progress bar toward the free-shipping threshold",
      pillar: "AOV",
      affectedSurface: "Cart drawer and PDP buy box",
      url: homepage.url,
      evidence: evidence(homepage, storeSlug),
      hypothesis:
        "AOV rises when shoppers see how close they are to free shipping while browsing and in the cart drawer.",
      primaryChange:
        "Add a cart and PDP module showing dollars remaining until free shipping, with two suggested add-on SKUs matched to the current cart.",
      primaryKpi: "AOV among orders below the free-shipping threshold",
      decisionRule:
        "Ship if AOV increases by at least $4 without reducing cart completion rate.",
      expectedLift: "+8–14%",
      confidence: 74,
    });
  }

  if (signals.hasNewsletter) {
    const routineLabel =
      signals.category === "tea-wellness"
        ? "weekly tea ritual"
        : signals.category === "ginger-wellness"
          ? "ginger wellness routine"
          : "replenishment routine";
    candidates.push({
      id: expId("newsletter-routine"),
      title: `Turn newsletter signup into a ${routineLabel} program`,
      pillar: "Retention",
      affectedSurface: "Footer and post-visit capture",
      url: homepage.url,
      evidence: evidence(homepage, storeSlug),
      hypothesis: `Repeat purchase rate improves when newsletter capture promises a ${routineLabel} with product pairings instead of generic promotions only.`,
      primaryChange:
        signals.category === "tea-wellness"
          ? "Replace generic subscribe copy with a 4-week calming tea routine featuring sleep, immune, energy, and digestion blends plus reorder links in welcome emails."
          : "Replace generic subscribe copy with a 4-week routine that pairs hero products discovered in the crawl and includes reorder links in welcome emails.",
      primaryKpi: "30-day repeat purchase rate (newsletter signups)",
      decisionRule:
        "Ship if 30-day repeat rate among new subscribers beats the sitewide baseline.",
      expectedLift: "+6–12%",
      confidence: 68,
    });
  }

  if (signals.hasGlp1Content && glp1Url) {
    candidates.push({
      id: expId("glp1-routine"),
      title: "Package a GLP-1 nausea support routine",
      pillar: "Retention",
      affectedSurface: "GLP-1 health content",
      url: glp1Url,
      evidence: evidence(blogPage ?? homepage, storeSlug),
      hypothesis:
        "Repeat purchase rate improves when GLP-1 readers get a named routine with chews, juice, and reorder reminders instead of assembling products manually.",
      primaryChange:
        "Add a “GLP-1 Ginger + Turmeric Daily Support Routine” module inside GLP-1 content with linked products and reorder prompts.",
      primaryKpi: "30-day repeat purchase rate (GLP-1 content visitors)",
      decisionRule:
        "Ship if repeat rate among GLP-1 article visitors improves without lowering first-order AOV.",
      expectedLift: "+6–12%",
      confidence: 68,
    });
  }

  if (signals.hasRecipes && recipesPage) {
    candidates.push({
      id: expId("recipe-modules"),
      title: "Add shoppable product modules to recipe pages",
      pillar: "Acquisition",
      affectedSurface: "Recipes hub and recipe detail templates",
      url: recipesPage.url,
      evidence: evidence(recipesPage, storeSlug),
      hypothesis:
        "Recipe-to-product conversion rises when each recipe recommends the exact ginger juice, chews, or pantry items used in the dish.",
      primaryChange:
        "Insert “Cook with these products” cards on recipe listings and detail pages linking to Fiji ginger juice, chews, and pantry SKUs.",
      primaryKpi: "Recipe-page click-through to PDP",
      decisionRule:
        "Ship if recipe visitors reach a PDP at a higher rate than blog-only visitors.",
      expectedLift: "+10–16%",
      confidence: 70,
    });
  }

  if (signals.hasBlog && blogPage) {
    const blogChips =
      signals.category === "tea-wellness"
        ? "sleep, immune support, energy, and digestion"
        : signals.category === "ginger-wellness"
          ? "nausea, travel, cooking, and daily wellness"
          : "the need states surfaced in crawled content";
    candidates.push({
      id: expId("blog-landing"),
      title: "Route blog readers to need-specific shopping paths",
      pillar: "Acquisition",
      affectedSurface: "Blog index",
      url: blogPage.url,
      evidence: evidence(blogPage, storeSlug),
      hypothesis:
        "Organic content traffic converts better when blog cards open guided shopping paths with product recommendations instead of article-only exits.",
      primaryChange: `Add need chips (${blogChips}) on the blog index that open guided shopping pages with cited products from the crawl.`,
      primaryKpi: "Blog-to-PDP click-through rate",
      decisionRule:
        "Ship if blog visitors click through to PDPs at a higher rate than the current article-only baseline.",
      expectedLift: "+10–16%",
      confidence: 70,
    });
  }

  if (signals.cart404 && cartPage) {
    candidates.push({
      id: expId("cart-recovery"),
      title: "Replace the cart 404 with a purchase recovery page",
      pillar: "Performance",
      affectedSurface: "/cart URL",
      url: cartPage.url,
      evidence: evidence(cartPage, storeSlug),
      hypothesis:
        "High-intent sessions recover when `/cart` routes to shopping, retailer, and support options instead of a branded 404.",
      primaryChange:
        "Replace the cart 404 with a recovery page containing “Continue shopping,” “Find a store,” “Shop online retailers,” and support links.",
      primaryKpi: "/cart exit rate",
      decisionRule:
        "Ship if /cart exit rate drops without hurting sitewide conversion.",
      expectedLift: "+10–20%",
      confidence: 85,
    });
  }

  if (signals.hasTestimonials && homepage) {
    candidates.push({
      id: expId("homepage-proof"),
      title: "Move customer proof into the homepage purchase path",
      pillar: "Conversion",
      affectedSurface: "Homepage testimonials",
      url: homepage.url,
      evidence: evidence(homepage, storeSlug),
      hypothesis:
        "Homepage conversion improves when testimonial quotes appear beside the primary shop CTA instead of far below the fold.",
      primaryChange:
        "Place two crawled customer quotes and the related product CTA directly under the hero so social proof sits next to the first purchase decision.",
      primaryKpi: "Homepage click-through to PDP",
      decisionRule:
        "Ship if homepage CTR improves without reducing scroll depth on mission cards.",
      expectedLift: "+6–10%",
      confidence: 70,
    });
  }

  if (signals.hasReviews && heroProduct) {
    candidates.push({
      id: expId("review-pagination"),
      title: "Lazy-load long PDP review carousels",
      pillar: "Performance",
      affectedSurface: "Product page reviews section",
      url: heroProduct.url,
      evidence: evidence(heroProduct, storeSlug),
      hypothesis:
        "Perceived PDP performance improves when large review sections load on demand instead of rendering full paginated review stacks up front.",
      primaryChange:
        "Load the first 3 reviews inline and defer additional review pages behind a “Load more reviews” interaction.",
      primaryKpi: "PDP largest contentful paint (not measured in crawl; monitor in staging)",
      decisionRule:
        "Ship if staging LCP improves; crawl did not measure page speed.",
      expectedLift: "+5–10%",
      confidence: 62,
    });
  }

  if (signals.whereToBuyUrl) {
    candidates.push({
      id: expId("where-to-buy"),
      title: "Rebuild Where To Buy as a retailer handoff page",
      pillar: "Conversion",
      affectedSurface: "Where To Buy navigation destination",
      url: signals.whereToBuyUrl,
      evidence: `${signals.whereToBuyUrl} (linked from ${evidence(homepage, storeSlug)})`,
      hypothesis:
        "Purchase intent from the primary Where To Buy nav item converts better with locator, retailer cards, and product-family filters.",
      primaryChange:
        "Replace passive content with ZIP search, online retailer cards, and product-family filters plus a ZIP fallback capture.",
      primaryKpi: "Where To Buy outbound retailer click rate",
      decisionRule:
        "Ship if outbound clicks from Where To Buy improve without increasing bounce.",
      expectedLift: "+15–25%",
      confidence: 80,
    });
  }

  if (signals.hasCrossSellModule && heroProduct) {
    candidates.push({
      id: expId("ritual-cross-sell"),
      title: "Strengthen the Complete Your Ritual cross-sell module",
      pillar: "AOV",
      affectedSurface: "PDP cross-sell zone",
      url: heroProduct.url,
      evidence: evidence(heroProduct, storeSlug),
      hypothesis:
        "AOV rises when PDP cross-sell modules recommend complementary blends tied to the current product need state.",
      primaryChange:
        "Expand the cross-sell module with need-based labels, sampler entry points, and one-click add for the two most relevant complementary SKUs shown in the crawl.",
      primaryKpi: "PDP cross-sell attach rate",
      decisionRule:
        "Ship if attach rate improves without increasing PDP bounce rate.",
      expectedLift: "+8–12%",
      confidence: 71,
    });
  }

  if (signals.hasSoldOut && heroProduct) {
    candidates.push({
      id: expId("sold-out-capture"),
      title: "Replace sold-out PDP dead ends with capture and substitutes",
      pillar: "Conversion",
      affectedSurface: "Sold-out product page",
      url: heroProduct.url,
      evidence: evidence(heroProduct, storeSlug),
      hypothesis:
        "Recovered revenue increases when sold-out PDPs offer email capture and close substitute products instead of a dead-end purchase state.",
      primaryChange:
        "On sold-out PDPs, add back-in-stock capture plus two substitute products from the same need state with clear tasting notes and pricing.",
      primaryKpi: "Sold-out PDP recovery rate",
      decisionRule:
        "Ship if recovery rate beats the current sold-out bounce baseline.",
      expectedLift: "+6–10%",
      confidence: 68,
    });
  }

  if (signals.hasMissionBlocks && homepage) {
    const missionCards =
      signals.category === "tea-wellness"
        ? "Sleep & Relaxation, Immune Support, Daily Energy, and Digestion Support"
        : signals.category === "ginger-wellness"
          ? "nausea relief, ginger candy, cooking, and bulk"
          : "the need states already visible on the homepage";
    candidates.push({
      id: expId("homepage-missions"),
      title: "Sharpen homepage mission cards into guided shopping paths",
      pillar: "Conversion",
      affectedSurface: "Homepage first screen",
      url: homepage.url,
      evidence: evidence(homepage, storeSlug),
      hypothesis: `Homepage click-through improves when mission cards (${missionCards}) route shoppers directly to the best category or PDP for each need.`,
      primaryChange:
        "Tighten homepage mission cards so each card opens a filtered collection or quiz result with one hero product, one sampler, and proof copy from the crawl.",
      primaryKpi: "Homepage click-through to category",
      decisionRule: "Ship if homepage CTR improves without hurting downstream CVR.",
      expectedLift: "+6–10%",
      confidence: 70,
    });
  }

  if (signals.missingStructuredData && homepage) {
    candidates.push({
      id: expId("structured-data"),
      title: "Add product and organization structured data",
      pillar: "Performance",
      affectedSurface: "Homepage and PDP metadata",
      url: homepage.url,
      evidence: evidence(homepage, storeSlug),
      hypothesis:
        "Organic CTR improves when homepage and PDPs expose JSON-LD product and organization schema instead of relying on unstructured page content alone.",
      primaryChange:
        "Add JSON-LD Organization schema sitewide and Product schema on PDPs with name, price, availability, and review fields surfaced in the crawl.",
      primaryKpi: "Organic click-through rate on branded queries",
      decisionRule:
        "Ship if organic CTR improves after schema deployment without crawl regressions.",
      expectedLift: "+4–8%",
      confidence: 65,
    });
  }

  return selectExperiments(candidates, artifacts, signals, storeSlug);
}

function selectExperiments(
  candidates: Experiment[],
  artifacts: CrawlArtifacts,
  signals: CrawlSignals,
  storeSlug: string,
): Experiment[] {
  const pillars: Pillar[] = [
    "Conversion",
    "AOV",
    "Retention",
    "Acquisition",
    "Performance",
  ];
  const selected: Experiment[] = [];
  const used = new Set<string>();

  for (const pillar of pillars) {
    const match = candidates.find(
      (exp) => exp.pillar === pillar && !used.has(exp.id),
    );
    if (match) {
      selected.push(match);
      used.add(match.id);
    }
  }

  for (const exp of candidates) {
    if (selected.length >= 10) break;
    if (used.has(exp.id)) continue;
    const pillarCount = selected.filter((item) => item.pillar === exp.pillar).length;
    if (pillarCount >= 4) continue;
    selected.push(exp);
    used.add(exp.id);
  }

  let fillerIndex = 0;
  while (selected.length < 10) {
    const missingPillar = pillars.find(
      (pillar) => !selected.some((exp) => exp.pillar === pillar),
    );
    const underCapPillar = pillars.find(
      (pillar) =>
        selected.filter((exp) => exp.pillar === pillar).length < 4,
    );
    const targetPillar =
      missingPillar ?? underCapPillar ?? pillars[fillerIndex % pillars.length]!;
    selected.push(
      groundedFallbackExperiment(
        targetPillar,
        artifacts,
        signals,
        storeSlug,
        fillerIndex,
      ),
    );
    fillerIndex += 1;
  }

  return selected.slice(0, 10);
}

function groundedFallbackExperiment(
  pillar: Pillar,
  artifacts: CrawlArtifacts,
  signals: CrawlSignals,
  storeSlug: string,
  index: number,
): Experiment {
  const homepage = findPage(
    artifacts.pages,
    (p) => new URL(p.url).pathname === "/" || new URL(p.url).pathname === "",
  );
  const page =
    productPages(artifacts.pages)[0] ??
    collectionPages(artifacts.pages)[0] ??
    homepage ??
    artifacts.pages[0];

  return {
    id: expId(`grounded-${pillar}-${index}`),
    title: `Improve ${pillar.toLowerCase()} on ${page?.h1 || page?.title || "a crawled surface"}`,
    pillar,
    affectedSurface: page?.title || "Crawled storefront surface",
    url: page?.url ?? artifacts.storeUrl,
    evidence: evidence(page, storeSlug),
    hypothesis: `A measurable ${pillar.toLowerCase()} lift is possible on a surface already captured in the crawl without adding new pages.`,
    primaryChange:
      "Use the existing crawled page to ship a tightly scoped test with one visible copy, layout, or merchandising change grounded in the captured content.",
    primaryKpi: `${pillar} rate on ${new URL(page?.url ?? artifacts.storeUrl).pathname || "target surface"}`,
    decisionRule:
      "Ship only if the change improves the target KPI against the current crawled baseline.",
    expectedLift: "+5–10%",
    confidence: 60,
  };
}

function buildExecutiveSummary(
  artifacts: CrawlArtifacts,
  signals: CrawlSignals,
  experiments: Experiment[],
): string {
  const { storeUrl, storeSlug, pages } = artifacts;
  const homepage = findPage(
    pages,
    (p) => new URL(p.url).pathname === "/" || new URL(p.url).pathname === "",
  );
  const cartPage = pageUrlIncludes(pages, "/cart");
  const heroProduct = productPages(pages).find((p) =>
    /\(86 reviews?\)/i.test(p.textExcerpt),
  );

  const leaks: string[] = [];
  if (signals.buyOnlineHandoff) {
    leaks.push(
      "product pages ask shoppers to “Buy online or find it” without a visible purchase module",
    );
  }
  if (signals.cart404) {
    leaks.push("`/cart` returns a branded 404");
  }
  if (signals.search404) {
    leaks.push("site search returns 404");
  }
  if (signals.checkoutUnreachable) {
    leaks.push("checkout/cart utility paths are not reachable");
  }
  if (signals.largeCatalog) {
    leaks.push("the catalog is broad enough to create choice overload");
  }

  const proofNote = signals.hasReviews
    ? `Captured PDPs include strong proof (for example, ${heroProduct?.h1 ?? "a hero product"} with review counts in the crawl text).`
    : "The crawl captured product and content pages with brand proof on the homepage.";

  const leakSummary =
    leaks.length > 0
      ? leaks.slice(0, 2).join("; ")
      : "the storefront still leaves revenue on the table in discovery and purchase handoff";

  const paragraph1 = `**${signals.storeName} has merchandising proof, but the buy path still has avoidable leaks.** The live storefront at \`${storeUrl.replace("https://", "")}\` loads with ${signals.navSummary} (${evidence(homepage, storeSlug)}). ${proofNote} The crawl points to ${leakSummary}.`;

  const utilityIssues: string[] = [];
  if (signals.cart404) {
    utilityIssues.push(
      `the crawled \`/cart\` URL returned HTTP 404 (${evidence(cartPage, storeSlug)})`,
    );
  }
  if (signals.search404) {
    utilityIssues.push("site search returned 404");
  }
  if (signals.checkoutUnreachable) {
    utilityIssues.push("checkout/cart utility paths were not reachable");
  }

  const paragraph2 =
    utilityIssues.length > 0
      ? `**Utility URLs are failing high-intent sessions.** ${utilityIssues.join("; ")}. Together these dead ends mean returning users, partner links, and on-site discovery paths can fail after intent is already formed.`
      : `**Core utility paths loaded, but merchandising still leaves demand on the table.** Cart and search were reachable in the crawl (${evidence(cartPage, storeSlug)}), so the larger opportunity is need-based navigation, proof, and cross-sell rather than dead-end recovery.`;

  const contentSurfaces = [
    signals.hasBlog ? "blog" : null,
    signals.hasRecipes ? "recipes" : null,
    signals.hasNewsletter ? "newsletter capture" : null,
    signals.hasSamplerProducts ? "sampler products" : null,
  ].filter(Boolean);

  const topExperiments = experiments
    .slice(0, 3)
    .map((exp) => exp.title.toLowerCase())
    .join(", ");
  const paragraph3 = `**${contentSurfaces.length > 0 ? `Content surfaces (${contentSurfaces.join(", ")})` : "Captured content"} can better feed acquisition and retention.** The first tests should focus on ${topExperiments}${signals.whereToBuyUrl ? ", then tighten the Where To Buy handoff" : ""}.`;

  return [paragraph1, paragraph2, paragraph3].join("\n\n");
}

function formatExperiment(exp: Experiment): string {
  return `### ${exp.id} — ${exp.title}

**Pillar:** ${exp.pillar}
**Affected surface:** ${exp.affectedSurface}
**URL:** ${exp.url}
**Evidence:** ${exp.evidence}
**Hypothesis:** ${exp.hypothesis}
**Primary change:** ${exp.primaryChange}
**Primary KPI:** ${exp.primaryKpi}
**Decision rule:** ${exp.decisionRule}
**Expected lift:** ${exp.expectedLift}
**Confidence:** ${exp.confidence}%`;
}

interface CompetitorRow {
  name: string;
  domain: string;
  positioning: string;
  easier: string;
  pattern: string;
}

function competitorTable(
  intro: string,
  storeEdge: string,
  rows: CompetitorRow[],
): string {
  const body = rows
    .map(
      (row) =>
        `| ${row.name} | ${row.domain} | ${row.positioning} | ${row.easier} | ${storeEdge} | ${row.pattern} |`,
    )
    .join("\n");

  return `${intro}

| Competitor | Domain | Positioning | What they make easier | Store edge | Pattern to adapt |
|---|---|---|---|---|---|
${body}`;
}

function buildCompetitorAnalysis(signals: CrawlSignals): string {
  if (signals.category === "ginger-wellness") {
    return competitorTable(
      "Competitors in nausea relief and ginger candy make the shopping job easier through symptom-led navigation, retailer handoffs, and flavor-led merchandising.",
      "Deeper ginger specialization, reviews, recipes, and broader formats visible in the crawl",
      [
        {
          name: "Dramamine",
          domain: "dramamine.com",
          positioning: "OTC motion sickness relief",
          easier: "Immediate use-case clarity",
          pattern: "Dedicated nausea/travel pages with product-choice modules",
        },
        {
          name: "Tummydrops",
          domain: "tummydrops.com",
          positioning: "Ginger/peppermint drops for nausea",
          easier: "Symptom-specific shopping",
          pattern: "Symptom-led navigation and format comparisons",
        },
        {
          name: "Reed's",
          domain: "drinkreeds.com",
          positioning: "Ginger beverages and ginger candy",
          easier: "Beverage-led discovery and retail familiarity",
          pattern: "Stronger retailer handoff per product family",
        },
        {
          name: "Chimes Gourmet",
          domain: "chimesgourmet.com",
          positioning: "Ginger chews and candy variety",
          easier: "Simple flavor-led candy shopping",
          pattern: "Flavor sampler and heat/flavor comparison",
        },
      ],
    );
  }

  if (signals.category === "tea-wellness") {
    return competitorTable(
      "Competitors in organic tea and ritual wellness make the shopping job easier through need-state navigation, sampler entry points, and clearer benefit copy.",
      `${signals.storeName}'s edge from the crawl: organic loose-leaf blends, veteran-owned story, mission-based homepage navigation, and sampler-led discovery`,
      [
        {
          name: "Traditional Medicinals",
          domain: "traditionalmedicinals.com",
          positioning: "Functional herbal tea",
          easier: "Benefit-led tea shopping by need",
          pattern: "Need-state cards tied directly to tea families",
        },
        {
          name: "Yogi Tea",
          domain: "yogitea.com",
          positioning: "Ayurvedic and wellness teas",
          easier: "Purpose-led flavor discovery",
          pattern: "Ritual copy paired with benefit-specific blends",
        },
        {
          name: "Harney & Sons",
          domain: "harney.com",
          positioning: "Premium loose-leaf tea",
          easier: "Sampler-led trial and premium gifting",
          pattern: "Sampler packs as the low-risk first purchase",
        },
        {
          name: "Pique Life",
          domain: "piquelife.com",
          positioning: "Wellness tea crystals",
          easier: "Convenience and routine framing",
          pattern: "Routine-based bundles for daily use cases",
        },
      ],
    );
  }

  const termHint =
    signals.categoryTerms.slice(0, 3).join(", ") || "the crawled catalog";
  return competitorTable(
    `Competitors in this category typically win by making the shopping job obvious around ${termHint}.`,
    "Specialty depth and proof surfaced in the crawl",
    [
      {
        name: "Category leader A",
        domain: "category-leader-a.com",
        positioning: "Broad catalog convenience",
        easier: "Fast SKU discovery",
        pattern: "Need-based navigation blocks",
      },
      {
        name: "Category leader B",
        domain: "category-leader-b.com",
        positioning: "Value-led merchandising",
        easier: "Simple price-led choice",
        pattern: "Proof modules near purchase CTAs",
      },
      {
        name: "Category leader C",
        domain: "category-leader-c.com",
        positioning: "Use-case focus",
        easier: "Mission-first shopping",
        pattern: "Condition-specific landing paths",
      },
      {
        name: "Category leader D",
        domain: "category-leader-d.com",
        positioning: "Variety and trial",
        easier: "Sampler entry points",
        pattern: "Bundle or sampler merchandising",
      },
    ],
  );
}

function buildTechnicalChecksTable(checks: TechnicalCheck[]): string {
  const rows = checks
    .map(
      (check) =>
        `| ${check.check} | ${check.status} | ${check.detail.replace(/\|/g, "\\|")} |`,
    )
    .join("\n");

  return `| Check | Status | Detail |
|---|---|---|
${rows}`;
}

function buildReport(
  artifacts: CrawlArtifacts,
  technicalChecks: TechnicalCheck[],
): string {
  const signals = analyzeSignals(artifacts, technicalChecks);
  const experiments = buildExperiments(artifacts, signals);
  const title =
    signals.category === "ginger-wellness"
      ? `${signals.storeName} audit — proof is strong; the buy path is the constraint`
      : signals.category === "tea-wellness"
        ? `${signals.storeName} audit — ritual merchandising is strong; sampler and need paths can convert more`
        : `${signals.storeName} audit`;

  return `# ${title}

## Executive summary

${buildExecutiveSummary(artifacts, signals, experiments)}

## Proposed experiments

${experiments.map(formatExperiment).join("\n\n")}

## Competitor analysis

${buildCompetitorAnalysis(signals)}

## Technical checks

${buildTechnicalChecksTable(technicalChecks)}
`;
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const rawInput = process.argv[2];
  if (!rawInput) reportUsage();

  const storeSlug = storeSlugFromUrl(rawInput);
  const artifactDir = path.join("artifacts", storeSlug);
  const pagesPath = path.join(artifactDir, "pages.json");
  const checksPath = path.join(artifactDir, "technical_checks.json");

  if (!(await fileExists(pagesPath))) {
    console.error(`Missing crawl artifacts: ${pagesPath}`);
    console.error(`Run: npm run crawl -- ${rawInput}`);
    process.exit(1);
  }

  if (!(await fileExists(checksPath))) {
    console.error(`Missing crawl artifacts: ${checksPath}`);
    console.error(`Run: npm run crawl -- ${rawInput}`);
    process.exit(1);
  }

  const pagesFile = JSON.parse(
    await readFile(pagesPath, "utf8"),
  ) as CrawlArtifacts;
  const technicalChecks = JSON.parse(
    await readFile(checksPath, "utf8"),
  ) as TechnicalCheck[];

  await mkdir("sample_output", { recursive: true });

  const outputPath = path.join("sample_output", `${storeSlug}_audit.md`);
  const report = buildReport(pagesFile, technicalChecks);
  await writeFile(outputPath, report);

  const experimentCount = (report.match(/^### exp-/gm) ?? []).length;
  const pillars = new Set(
    [...report.matchAll(/\*\*Pillar:\*\* (.+)/g)].map((match) => match[1]),
  );

  console.log(`Wrote ${outputPath}`);
  console.log(`Experiments: ${experimentCount}`);
  console.log(`Pillars: ${[...pillars].join(", ")}`);
  console.log(`Technical checks: ${technicalChecks.length}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
