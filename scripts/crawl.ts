import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  artifactPaths,
  BETWEEN_PAGES_MS,
  buildTechnicalChecks,
  classifyUrl,
  DESKTOP_VIEWPORT,
  isBlockedContent,
  MOBILE_VIEWPORT,
  NAV_TIMEOUT,
  normalizeStoreUrl,
  normalizeUrl,
  screenshotFileName,
  selectCrawlTargets,
  sleep,
  storeSlugFromUrl,
  TEXT_EXCERPT_LIMIT,
  toPageRecord,
  usage,
  type CheckStatus,
  type CrawlPageState,
} from "./common.js";

async function createBrowserContext(): Promise<{
  browser: Browser;
  context: BrowserContext;
}> {
  const launchOptions: Parameters<typeof chromium.launch>[0] = {
    headless: true,
    args: ["--disable-blink-features=AutomationControlled"],
  };

  let browser: Browser;
  try {
    browser = await chromium.launch({ ...launchOptions, channel: "chrome" });
  } catch {
    browser = await chromium.launch(launchOptions);
  }

  const context = await browser.newContext({
    viewport: DESKTOP_VIEWPORT,
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    locale: "en-US",
    extraHTTPHeaders: { "Accept-Language": "en-US,en;q=0.9" },
  });

  await context.addInitScript(() => {
    Object.defineProperty(navigator, "webdriver", { get: () => undefined });
  });

  return { browser, context };
}

async function extractPageData(page: Page, origin: string) {
  return page.evaluate(
    ({ storeOrigin, excerptLimit }) => {
      const links = [...document.querySelectorAll("a[href]")]
        .map((anchor) => {
          try {
            const href = anchor.getAttribute("href");
            if (!href) return null;
            const url = new URL(href, storeOrigin);
            if (url.origin !== storeOrigin) return null;
            url.hash = "";
            return url.toString().replace(/\/$/, "") || storeOrigin;
          } catch {
            return null;
          }
        })
        .filter((href): href is string => Boolean(href));

      const bodyText =
        document.body?.innerText?.replace(/\s+/g, " ").trim() ?? "";

      return {
        title: document.title,
        metaDescription:
          document
            .querySelector('meta[name="description"]')
            ?.getAttribute("content") ?? "",
        h1: document.querySelector("h1")?.textContent?.trim() ?? "",
        textExcerpt: bodyText.slice(0, excerptLimit),
        links: [...new Set(links)],
        hasStructuredData: Boolean(
          document.querySelector('script[type="application/ld+json"]'),
        ),
        hasFavicon: Boolean(
          document.querySelector('link[rel="icon"], link[rel="shortcut icon"]'),
        ),
        cookieBannerSeen: Boolean(
          document.querySelector(
            '[id*="cookie" i], [class*="cookie" i], [aria-label*="cookie" i]',
          ),
        ),
      };
    },
    { storeOrigin: origin, excerptLimit: TEXT_EXCERPT_LIMIT },
  );
}

async function dismissOverlays(page: Page): Promise<void> {
  const candidates = [
    'button:has-text("Accept")',
    'button:has-text("Close")',
    'button:has-text("NORTH AMERICA")',
    '[aria-label="Close"]',
  ];

  for (const selector of candidates) {
    const button = page.locator(selector).first();
    if (await button.isVisible({ timeout: 500 }).catch(() => false)) {
      await button.click({ timeout: 2_000 }).catch(() => undefined);
      await sleep(500);
    }
  }
}

async function warmUp(page: Page, origin: string): Promise<string[]> {
  const response = await page.goto(origin, {
    waitUntil: "domcontentloaded",
    timeout: NAV_TIMEOUT,
  });
  await page
    .waitForLoadState("networkidle", { timeout: 10_000 })
    .catch(() => undefined);
  await sleep(2_000);
  await dismissOverlays(page);

  if ((response?.status() ?? 0) >= 400) {
    await sleep(3_000);
    await page.reload({ waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT });
    await dismissOverlays(page);
  }

  const data = await extractPageData(page, origin);
  return data.links;
}

async function navigateTo(
  page: Page,
  targetUrl: string,
  origin: string,
): Promise<{ status: number | null; finalUrl: string }> {
  const response = await page.goto(targetUrl, {
    waitUntil: "domcontentloaded",
    timeout: NAV_TIMEOUT,
    referer: page.url() || origin,
  });
  await page
    .waitForLoadState("networkidle", { timeout: 8_000 })
    .catch(() => undefined);
  await sleep(1_000);
  await dismissOverlays(page);

  return {
    status: response?.status() ?? null,
    finalUrl: page.url(),
  };
}

async function capturePage(
  page: Page,
  targetUrl: string,
  origin: string,
  screenshotDir: string,
  screenshotFile: string,
): Promise<CrawlPageState> {
  const kind = classifyUrl(targetUrl);
  const base: CrawlPageState = {
    url: targetUrl,
    kind,
    status: null,
    error: null,
    blocked: false,
    title: "",
    metaDescription: "",
    h1: "",
    textExcerpt: "",
    screenshotPath: null,
    links: [],
    hasStructuredData: false,
    hasFavicon: false,
  };

  try {
    let navigation = await navigateTo(page, targetUrl, origin);
    let data = await extractPageData(page, origin);
    let blocked = isBlockedContent(data.title, data.textExcerpt);

    if (blocked) {
      await sleep(4_000);
      navigation = await navigateTo(page, targetUrl, origin);
      data = await extractPageData(page, origin);
      blocked = isBlockedContent(data.title, data.textExcerpt);
    }

    const screenshotPath = path.join(screenshotDir, screenshotFile);
    await page.screenshot({ path: screenshotPath, fullPage: true });

    return {
      ...base,
      url: navigation.finalUrl || targetUrl,
      status: navigation.status,
      title: data.title,
      metaDescription: data.metaDescription,
      h1: data.h1,
      textExcerpt: data.textExcerpt,
      links: data.links,
      screenshotPath: path.join("screenshots", screenshotFile),
      blocked,
      hasStructuredData: data.hasStructuredData,
      hasFavicon: data.hasFavicon,
      error: blocked ? "Blocked by bot protection" : null,
    };
  } catch (error) {
    return {
      ...base,
      error: (error as Error).message,
    };
  }
}

async function captureMobileScreenshot(
  page: Page,
  origin: string,
  screenshotDir: string,
): Promise<boolean> {
  try {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await page.goto(origin, {
      waitUntil: "domcontentloaded",
      timeout: NAV_TIMEOUT,
    });
    await dismissOverlays(page);
    await sleep(1_000);
    await page.screenshot({
      path: path.join(screenshotDir, "homepage-mobile.png"),
      fullPage: false,
    });
    return true;
  } catch {
    return false;
  } finally {
    await page.setViewportSize(DESKTOP_VIEWPORT);
  }
}

async function fetchStatus(
  context: BrowserContext,
  url: string,
): Promise<{ status: number | null; detail: string }> {
  try {
    const response = await context.request.get(url, { timeout: 15_000 });
    return { status: response.status(), detail: `HTTP ${response.status()}` };
  } catch (error) {
    return { status: null, detail: (error as Error).message };
  }
}

async function main() {
  const rawUrl = process.argv[2];
  if (!rawUrl) usage();

  const storeUrl = normalizeStoreUrl(rawUrl);
  const storeSlug = storeSlugFromUrl(storeUrl);
  const { artifactDir, screenshotDir } = artifactPaths(storeSlug);
  await mkdir(screenshotDir, { recursive: true });

  console.log(`Crawling ${storeUrl} -> artifacts/${storeSlug}/`);

  const { browser, context } = await createBrowserContext();
  const page = await context.newPage();

  try {
    const homepageLinks = await warmUp(page, storeUrl);
    const targets = selectCrawlTargets(storeUrl, homepageLinks);
    console.log(`Selected ${targets.length} pages`);

    const counters: Record<string, number> = {};
    const pages: CrawlPageState[] = [];

    for (const target of targets) {
      const kind = classifyUrl(target);
      counters[kind] = (counters[kind] ?? 0) + 1;
      const screenshotFile = screenshotFileName(
        target,
        kind,
        counters[kind]!,
      );
      console.log(`  ${target}`);
      pages.push(
        await capturePage(
          page,
          target,
          storeUrl,
          screenshotDir,
          screenshotFile,
        ),
      );
      await sleep(BETWEEN_PAGES_MS);
    }

    const mobileScreenshotOk = await captureMobileScreenshot(
      page,
      storeUrl,
      screenshotDir,
    );

    const httpUrl = storeUrl.replace("https://", "http://");
    const httpProbe = await fetchStatus(context, httpUrl);
    const homepage = pages.find((p) => p.kind === "homepage");
    const homepageLoaded = Boolean(
      homepage && !homepage.blocked && !homepage.error && (homepage.status ?? 0) < 400,
    );

    let httpRedirectStatus: CheckStatus;
    if (httpProbe.status && [301, 302, 307, 308].includes(httpProbe.status)) {
      httpRedirectStatus = "Pass";
    } else if (httpProbe.status === 200) {
      httpRedirectStatus = "Warn";
    } else if (httpProbe.status === 403 && homepageLoaded) {
      httpRedirectStatus = "Warn";
    } else {
      httpRedirectStatus = "Fail";
    }

    const httpRedirectDetail =
      httpProbe.status === null
        ? httpProbe.detail
        : httpProbe.status === 403 && homepageLoaded
          ? "HTTP version returned 403 during crawler check; HTTPS storefront loaded successfully"
          : `HTTP ${httpProbe.status} for ${httpUrl}`;

    const sitemapProbe = await fetchStatus(context, `${storeUrl}/sitemap.xml`);
    const robotsProbe = await fetchStatus(context, `${storeUrl}/robots.txt`);

    const privacyVisible = pages.some((p) =>
      p.links.some((href) => /privacy/i.test(href)),
    );
    const cookieBannerSeen = pages.some((p) =>
      /cookie/i.test(p.textExcerpt),
    );

    const technicalChecks = buildTechnicalChecks(storeUrl, pages, {
      httpRedirectStatus,
      httpRedirectDetail,
      sitemapStatus: sitemapProbe.status,
      robotsStatus: robotsProbe.status,
      mobileScreenshotOk,
      privacyVisible,
      cookieBannerSeen,
    });

    const output = {
      storeUrl,
      storeSlug,
      crawledAt: new Date().toISOString(),
      pages: pages.map(toPageRecord),
    };

    await writeFile(
      path.join(artifactDir, "pages.json"),
      JSON.stringify(output, null, 2),
    );
    await writeFile(
      path.join(artifactDir, "technical_checks.json"),
      JSON.stringify(technicalChecks, null, 2),
    );

    const blockedCount = pages.filter((p) => p.blocked).length;
    console.log(
      `Done. ${pages.length} pages, ${blockedCount} blocked. Artifacts in artifacts/${storeSlug}/`,
    );
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
