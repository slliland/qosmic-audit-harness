import { access, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  storeSlugFromUrl,
  type CrawlArtifacts,
  type TechnicalCheck,
} from "./common.js";

const REQUIRED_SECTIONS = [
  "Executive summary",
  "Proposed experiments",
  "Competitor analysis",
  "Technical checks",
] as const;

const REQUIRED_PILLARS = [
  "Conversion",
  "AOV",
  "Retention",
  "Acquisition",
  "Performance",
] as const;

const VAGUE_PATTERNS = [
  /\bimprove the homepage\b/i,
  /\bimprove homepage\b/i,
  /\bmake the site better\b/i,
  /\boptimize the site\b/i,
  /\bincrease conversions\b/i,
  /\bfix the website\b/i,
];

const GENERIC_KPI_PATTERNS = [
  /^conversion$/i,
  /^cvr$/i,
  /^conversion rate$/i,
  /^revenue$/i,
  /^sales$/i,
  /^engagement$/i,
  /^performance$/i,
];

const LIFT_PATTERN = /\+\d+\s*[–-]\d+%/;

const CATEGORY_TERMS = [
  "ginger",
  "turmeric",
  "nausea",
  "candy",
  "chew",
  "digestive",
  "motion sickness",
  "wellness",
  "supplement",
  "beverage",
  "juice",
  "food",
  "organic",
  "natural",
  "beauty",
  "skincare",
  "apparel",
  "coffee",
  "tea",
  "pet",
  "fitness",
];

const CATEGORY_MAX = {
  contract_compliance: 20,
  evidence_grounding: 25,
  cro_quality: 20,
  pillar_diversity: 10,
  technical_checks: 15,
  generalization: 10,
} as const;

type CategoryKey = keyof typeof CATEGORY_MAX;

interface ParsedExperiment {
  id: string;
  title: string;
  pillar: string;
  url: string;
  evidence: string;
  hypothesis: string;
  primaryChange: string;
  primaryKpi: string;
  decisionRule: string;
  expectedLift: string;
  confidence: string;
  block: string;
}

interface ParsedReport {
  raw: string;
  sections: Record<(typeof REQUIRED_SECTIONS)[number], string>;
  experiments: ParsedExperiment[];
  competitorRows: string[][];
  technicalRows: Array<{ check: string; status: string; detail: string }>;
}

interface UrlIndex {
  crawled: Set<string>;
  linked: Set<string>;
  all: Set<string>;
}

interface EvalCheck {
  id: string;
  name: string;
  passed: boolean;
  detail: string;
  category: CategoryKey;
  points: number;
  maxPoints: number;
  repair?: string;
  warning?: string;
}

interface EvalResult {
  storeSlug: string;
  evaluatedAt: string;
  reportPath: string;
  total_score: number;
  pass_fail: "pass" | "fail";
  category_scores: Record<CategoryKey, number>;
  checks: EvalCheck[];
  warnings: string[];
  top_failures: string[];
  repair_instructions: string[];
}

function usage(): never {
  console.error("Usage: npm run eval -- <storefront-url-or-slug>");
  process.exit(1);
}

function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url.replace(/[).,]+$/, ""));
    parsed.hash = "";
    const normalized = parsed.toString().replace(/\/$/, "");
    return normalized || parsed.origin;
  } catch {
    return url.trim();
  }
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function extractSection(
  markdown: string,
  heading: string,
  allHeadings: readonly string[],
): string {
  const start = markdown.indexOf(`## ${heading}`);
  if (start === -1) return "";

  let end = markdown.length;
  for (const other of allHeadings) {
    if (other === heading) continue;
    const idx = markdown.indexOf(`## ${other}`, start + 1);
    if (idx !== -1 && idx < end) end = idx;
  }

  return markdown.slice(start, end).trim();
}

function parseExperiments(section: string): ParsedExperiment[] {
  const blocks = section.split(/^### /m).slice(1);
  return blocks.map((block) => {
    const [headerLine] = block.split("\n");
    const headerMatch = headerLine?.match(/^(exp-[a-z0-9]+)\s+—\s+(.+)$/);
    const field = (label: string): string => {
      const match = block.match(
        new RegExp(`\\*\\*${label}:\\*\\*\\s*(.+)$`, "m"),
      );
      return match?.[1]?.trim() ?? "";
    };

    return {
      id: headerMatch?.[1] ?? "",
      title: headerMatch?.[2]?.trim() ?? headerLine?.trim() ?? "",
      pillar: field("Pillar"),
      url: field("URL"),
      evidence: field("Evidence"),
      hypothesis: field("Hypothesis"),
      primaryChange: field("Primary change"),
      primaryKpi: field("Primary KPI"),
      decisionRule: field("Decision rule"),
      expectedLift: field("Expected lift"),
      confidence: field("Confidence"),
      block,
    };
  });
}

function parseMarkdownTable(section: string): string[][] {
  const rows: string[][] = [];
  for (const line of section.split("\n")) {
    if (!line.trim().startsWith("|")) continue;
    const cells = line
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim());
    if (cells.every((cell) => /^-+$/.test(cell))) continue;
    if (
      cells[0]?.toLowerCase() === "competitor" ||
      cells[0]?.toLowerCase() === "check"
    ) {
      continue;
    }
    rows.push(cells);
  }
  return rows;
}

function parseReport(markdown: string): ParsedReport {
  const sections = Object.fromEntries(
    REQUIRED_SECTIONS.map((heading) => [
      heading,
      extractSection(markdown, heading, REQUIRED_SECTIONS),
    ]),
  ) as Record<(typeof REQUIRED_SECTIONS)[number], string>;

  return {
    raw: markdown,
    sections,
    experiments: parseExperiments(sections["Proposed experiments"]),
    competitorRows: parseMarkdownTable(sections["Competitor analysis"]),
    technicalRows: parseMarkdownTable(sections["Technical checks"]).map(
      (cells) => ({
        check: cells[0] ?? "",
        status: cells[1] ?? "",
        detail: cells[2] ?? "",
      }),
    ),
  };
}

function buildUrlIndex(artifacts: CrawlArtifacts): UrlIndex {
  const crawled = new Set<string>();
  const linked = new Set<string>();

  for (const page of artifacts.pages) {
    crawled.add(normalizeUrl(page.url));
    for (const link of page.links) {
      linked.add(normalizeUrl(link));
    }
  }

  return {
    crawled,
    linked,
    all: new Set([...crawled, ...linked]),
  };
}

function extractScreenshotPaths(text: string, storeSlug: string): string[] {
  const paths = new Set<string>();
  const fullPathPattern = new RegExp(
    `artifacts/${storeSlug}/screenshots/[^\\s)]+`,
    "g",
  );
  for (const match of text.match(fullPathPattern) ?? []) {
    paths.add(match);
  }
  for (const match of text.match(/screenshots\/[^\s)]+\.png/g) ?? []) {
    paths.add(path.join("artifacts", storeSlug, match));
  }
  return [...paths];
}

function extractUrls(text: string): string[] {
  return [...new Set((text.match(/https?:\/\/[^\s),]+/g) ?? []).map(normalizeUrl))];
}

function inferCategoryTerms(artifacts: CrawlArtifacts): string[] {
  const text = artifacts.pages
    .map((page) => `${page.title} ${page.textExcerpt} ${page.h1}`)
    .join(" ")
    .toLowerCase();

  return CATEGORY_TERMS.filter((term) => text.includes(term));
}

function parseConfidence(value: string): number | null {
  const match = value.match(/(\d+)\s*%/);
  return match ? Number(match[1]) : null;
}

function isGenericKpi(kpi: string): boolean {
  const trimmed = kpi.trim();
  return GENERIC_KPI_PATTERNS.some((pattern) => pattern.test(trimmed));
}

function evidenceIsGrounded(evidence: string, index: Set<string>): boolean {
  const trimmed = evidence.trim();
  if (!trimmed) return false;
  if (/not crawled|did not include enough evidence/i.test(trimmed)) return false;

  for (const candidate of index) {
    if (trimmed.includes(candidate) || candidate.includes(trimmed)) {
      return true;
    }
  }

  return extractUrls(trimmed).some((url) => index.has(url));
}

function urlIsAllowed(url: string, urlIndex: UrlIndex): boolean {
  if (!url || /not crawled|\(new\)/i.test(url)) return false;
  const normalized = normalizeUrl(url);
  return urlIndex.crawled.has(normalized) || urlIndex.linked.has(normalized);
}

function countArtifactCitations(
  text: string,
  storeSlug: string,
  urlIndex: UrlIndex,
  existingScreenshots: Set<string>,
): number {
  const citations = new Set<string>();

  for (const shot of extractScreenshotPaths(text, storeSlug)) {
    if (existingScreenshots.has(shot)) citations.add(shot);
  }

  for (const url of extractUrls(text)) {
    if (urlIndex.all.has(url)) citations.add(url);
  }

  return citations.size;
}

function isVagueExperiment(exp: ParsedExperiment): boolean {
  const text = `${exp.title} ${exp.primaryChange}`;
  return VAGUE_PATTERNS.some((pattern) => pattern.test(text));
}

async function screenshotExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function loadCompetitorSets(
  excludeSlug: string,
): Promise<Map<string, string[]>> {
  const sets = new Map<string, string[]>();

  let files: string[] = [];
  try {
    files = await readdir("sample_output");
  } catch {
    return sets;
  }

  for (const file of files.filter((name) => name.endsWith("_audit.md"))) {
    const slug = file.replace(/_audit\.md$/, "");
    if (slug === excludeSlug) continue;

    const markdown = await readFile(path.join("sample_output", file), "utf8");
    const parsed = parseReport(markdown);
    const names = parsed.competitorRows
      .map((row) => row[0]?.trim() ?? "")
      .filter(Boolean)
      .sort();
    if (names.length > 0) sets.set(slug, names);
  }

  return sets;
}

async function runChecks(
  report: ParsedReport,
  artifacts: CrawlArtifacts,
  technicalChecksJson: TechnicalCheck[],
  storeSlug: string,
): Promise<{ checks: EvalCheck[]; warnings: string[] }> {
  const checks: EvalCheck[] = [];
  const warnings: string[] = [];
  const urlIndex = buildUrlIndex(artifacts);
  const categoryTerms = inferCategoryTerms(artifacts);
  const pillarCounts = new Map<string, number>();

  const evidenceIndex = new Set<string>();
  for (const page of artifacts.pages) {
    evidenceIndex.add(normalizeUrl(page.url));
    if (page.screenshotPath) {
      evidenceIndex.add(`artifacts/${storeSlug}/${page.screenshotPath}`);
      evidenceIndex.add(page.screenshotPath);
    }
    for (const link of page.links) evidenceIndex.add(normalizeUrl(link));
  }

  const existingScreenshots = new Set<string>();
  for (const page of artifacts.pages) {
    if (!page.screenshotPath) continue;
    const fullPath = path.join("artifacts", storeSlug, page.screenshotPath);
    if (await screenshotExists(fullPath)) existingScreenshots.add(fullPath);
  }

  for (const heading of REQUIRED_SECTIONS) {
    const present = report.sections[heading].length > 0;
    checks.push({
      id: `section-${heading.toLowerCase().replace(/\s+/g, "-")}`,
      name: `Section present: ${heading}`,
      passed: present,
      detail: present ? "Found" : "Missing",
      category: "contract_compliance",
      points: present ? 3 : 0,
      maxPoints: 3,
      repair: present
        ? undefined
        : `Add a "## ${heading}" section to the report.`,
    });
  }

  const experimentCount = report.experiments.length;
  const exactTen = experimentCount === 10;
  checks.push({
    id: "experiment-count",
    name: "Exactly 10 proposed experiments",
    passed: exactTen,
    detail: `Found ${experimentCount} experiment(s)`,
    category: "contract_compliance",
    points: exactTen ? 4 : Math.max(0, 4 - Math.abs(10 - experimentCount)),
    maxPoints: 4,
    repair: exactTen
      ? undefined
      : "Generate exactly 10 experiments in the Proposed experiments section.",
  });

  const competitorCount = report.competitorRows.length;
  const competitorOk = competitorCount >= 3 && competitorCount <= 4;
  checks.push({
    id: "competitor-count",
    name: "Competitor table has 3 to 4 competitors",
    passed: competitorOk,
    detail: `Found ${competitorCount} competitor row(s)`,
    category: "contract_compliance",
    points: competitorOk ? 4 : competitorCount === 2 ? 2 : 0,
    maxPoints: 4,
    repair: competitorOk
      ? undefined
      : "Add a competitor analysis table with 3 to 4 rows.",
  });

  const missingEvidence = report.experiments.filter((exp) => !exp.evidence);
  const allHaveEvidence = missingEvidence.length === 0;
  checks.push({
    id: "experiment-evidence-present",
    name: "Every experiment has an Evidence field",
    passed: allHaveEvidence,
    detail: allHaveEvidence
      ? "All experiments include Evidence"
      : `${missingEvidence.length} experiment(s) missing Evidence`,
    category: "evidence_grounding",
    points: allHaveEvidence ? 3 : Math.max(0, 3 - missingEvidence.length),
    maxPoints: 3,
    repair: allHaveEvidence
      ? undefined
      : "Add an **Evidence:** line to every experiment citing a screenshot path or crawled URL.",
  });

  const ungrounded = report.experiments.filter(
    (exp) => exp.evidence && !evidenceIsGrounded(exp.evidence, evidenceIndex),
  );
  const groundingRatio =
    report.experiments.length === 0
      ? 0
      : (report.experiments.length - ungrounded.length) / report.experiments.length;
  checks.push({
    id: "experiment-evidence-grounded",
    name: "Evidence references crawled screenshots or URLs",
    passed: ungrounded.length === 0,
    detail:
      ungrounded.length === 0
        ? "All evidence references crawl artifacts"
        : `${ungrounded.length} experiment(s) cite evidence outside the crawl`,
    category: "evidence_grounding",
    points: Math.round(3 * groundingRatio),
    maxPoints: 3,
    repair:
      ungrounded.length === 0
        ? undefined
        : `Ground evidence for: ${ungrounded.map((exp) => exp.id).join(", ")}.`,
  });

  const screenshotEvidenceFailures: string[] = [];
  for (const exp of report.experiments) {
    const shots = extractScreenshotPaths(exp.evidence, storeSlug);
    for (const shot of shots) {
      if (!(await screenshotExists(shot))) {
        screenshotEvidenceFailures.push(`${exp.id}: ${shot}`);
      }
    }
  }
  const screenshotsOnDisk = screenshotEvidenceFailures.length === 0;
  const experimentsWithScreenshotEvidence = report.experiments.filter((exp) =>
    extractScreenshotPaths(exp.evidence, storeSlug).length > 0,
  ).length;
  checks.push({
    id: "evidence-screenshots-exist",
    name: "Evidence screenshot paths exist on disk",
    passed: screenshotsOnDisk,
    detail: screenshotsOnDisk
      ? "All cited screenshot files exist under artifacts/"
      : `${screenshotEvidenceFailures.length} missing screenshot file(s)`,
    category: "evidence_grounding",
    points: screenshotsOnDisk
      ? 4
      : Math.max(0, Math.round(4 * (1 - screenshotEvidenceFailures.length / Math.max(experimentsWithScreenshotEvidence, 1)))),
    maxPoints: 4,
    repair: screenshotsOnDisk
      ? undefined
      : "Cite screenshot paths that exist under artifacts/{store}/screenshots/.",
  });

  const badEvidenceUrls: string[] = [];
  for (const exp of report.experiments) {
    for (const url of extractUrls(exp.evidence)) {
      if (!urlIndex.all.has(url)) badEvidenceUrls.push(`${exp.id}: ${url}`);
    }
  }
  const evidenceUrlsOk = badEvidenceUrls.length === 0;
  checks.push({
    id: "evidence-urls-in-crawl",
    name: "Evidence URLs appear in pages.json urls or links",
    passed: evidenceUrlsOk,
    detail: evidenceUrlsOk
      ? "All evidence URLs are present in the crawl"
      : `${badEvidenceUrls.length} evidence URL(s) not found in crawl`,
    category: "evidence_grounding",
    points: evidenceUrlsOk ? 4 : Math.max(0, 4 - badEvidenceUrls.length),
    maxPoints: 4,
    repair: evidenceUrlsOk
      ? undefined
      : "Only cite URLs that appear in pages.json pages[].url or pages[].links.",
  });

  const badExperimentUrls = report.experiments.filter(
    (exp) => exp.url && !urlIsAllowed(exp.url, urlIndex),
  );
  const experimentUrlsOk = badExperimentUrls.length === 0;
  checks.push({
    id: "experiment-urls-valid",
    name: "Experiment URLs are crawled or discovered in links",
    passed: experimentUrlsOk,
    detail: experimentUrlsOk
      ? "All experiment URLs are grounded in the crawl"
      : `${badExperimentUrls.length} experiment URL(s) not crawled or linked`,
    category: "evidence_grounding",
    points: experimentUrlsOk
      ? 4
      : Math.max(0, 4 - badExperimentUrls.length),
    maxPoints: 4,
    repair: experimentUrlsOk
      ? undefined
      : `Use crawled URLs or links discovered in pages.json for: ${badExperimentUrls.map((exp) => exp.id).join(", ")}.`,
  });

  const execSummary = report.sections["Executive summary"];
  const execCitations = countArtifactCitations(
    execSummary,
    storeSlug,
    urlIndex,
    existingScreenshots,
  );
  const execCitationOk = execCitations >= 2;
  checks.push({
    id: "executive-summary-citations",
    name: "Executive summary includes at least 2 artifact citations",
    passed: execCitationOk,
    detail: `Found ${execCitations} artifact citation(s)`,
    category: "evidence_grounding",
    points:
      execCitations >= 4
        ? 5
        : execCitations === 3
          ? 4
          : execCitations === 2
            ? 2
            : execCitations === 1
              ? 1
              : 0,
    maxPoints: 5,
    repair: execCitationOk
      ? execCitations >= 3
        ? undefined
        : "Add a third artifact citation in the executive summary for stronger grounding."
      : "Add at least two executive-summary citations to screenshot paths or crawled URLs.",
  });

  const evidenceReuse = new Map<string, number>();
  for (const exp of report.experiments) {
    const key = exp.evidence.trim();
    evidenceReuse.set(key, (evidenceReuse.get(key) ?? 0) + 1);
  }
  const overReusedEvidence = [...evidenceReuse.entries()].filter(
    ([, count]) => count > 2,
  );
  const evidenceReuseOk = overReusedEvidence.length === 0;
  checks.push({
    id: "evidence-not-over-reused",
    name: "Evidence is not reused across more than 2 experiments",
    passed: evidenceReuseOk,
    detail: evidenceReuseOk
      ? "No single evidence citation is reused more than twice"
      : `${overReusedEvidence.length} evidence citation(s) reused on 3+ experiments`,
    category: "evidence_grounding",
    points: evidenceReuseOk ? 2 : overReusedEvidence.length === 1 ? 1 : 0,
    maxPoints: 2,
    repair: evidenceReuseOk
      ? undefined
      : "Spread experiments across distinct screenshots or crawled URLs instead of reusing the same evidence.",
  });

  const missingFields = report.experiments.filter(
    (exp) =>
      !exp.hypothesis ||
      !exp.primaryChange ||
      !exp.primaryKpi ||
      !exp.decisionRule,
  );
  const fieldsOk = missingFields.length === 0;
  checks.push({
    id: "experiment-required-fields",
    name: "Experiments include hypothesis, primary change, KPI, and decision rule",
    passed: fieldsOk,
    detail: fieldsOk
      ? "All required experiment fields present"
      : `${missingFields.length} experiment(s) missing required fields`,
    category: "cro_quality",
    points: fieldsOk ? 3 : Math.max(0, 3 - missingFields.length),
    maxPoints: 3,
    repair: fieldsOk
      ? undefined
      : "Fill in Hypothesis, Primary change, Primary KPI, and Decision rule for every experiment.",
  });

  const vague = report.experiments.filter(isVagueExperiment);
  const notVague = vague.length === 0;
  checks.push({
    id: "experiment-not-vague",
    name: "Experiments avoid vague recommendations",
    passed: notVague,
    detail: notVague
      ? "No vague experiment wording detected"
      : `${vague.length} experiment(s) use vague wording`,
    category: "cro_quality",
    points: notVague ? 2 : Math.max(0, 2 - vague.length),
    maxPoints: 2,
    repair: notVague
      ? undefined
      : "Replace vague recommendations with specific, testable primary changes.",
  });

  const missingLift = report.experiments.filter(
    (exp) => !LIFT_PATTERN.test(exp.expectedLift),
  );
  const liftOk = missingLift.length === 0;
  checks.push({
    id: "experiment-expected-lift",
    name: "Each experiment includes an expected lift range",
    passed: liftOk,
    detail: liftOk
      ? "All experiments include a +X–Y% lift range"
      : `${missingLift.length} experiment(s) missing lift range pattern`,
    category: "cro_quality",
    points: liftOk
      ? 4
      : Math.max(0, Math.round(4 * ((report.experiments.length - missingLift.length) / Math.max(report.experiments.length, 1)))),
    maxPoints: 4,
    repair: liftOk
      ? undefined
      : "Add **Expected lift:** values like +6–12% to every experiment.",
  });

  const badConfidence = report.experiments.filter((exp) => {
    const value = parseConfidence(exp.confidence);
    return value === null || value < 50 || value > 90;
  });
  const confidenceOk = badConfidence.length === 0;
  checks.push({
    id: "experiment-confidence-range",
    name: "Each experiment confidence is between 50% and 90%",
    passed: confidenceOk,
    detail: confidenceOk
      ? "All confidence values are within 50–90%"
      : `${badConfidence.length} experiment(s) have missing or out-of-range confidence`,
    category: "cro_quality",
    points: confidenceOk
      ? 4
      : Math.max(0, Math.round(4 * ((report.experiments.length - badConfidence.length) / Math.max(report.experiments.length, 1)))),
    maxPoints: 4,
    repair: confidenceOk
      ? undefined
      : "Set **Confidence:** between 50% and 90% on every experiment.",
  });

  const genericKpis = report.experiments.filter((exp) =>
    isGenericKpi(exp.primaryKpi),
  );
  const kpiOk = genericKpis.length === 0;
  checks.push({
    id: "experiment-specific-kpi",
    name: "Experiment KPIs are specific, not generic",
    passed: kpiOk,
    detail: kpiOk
      ? "All primary KPIs are specific"
      : `${genericKpis.length} experiment(s) use generic KPI wording`,
    category: "cro_quality",
    points: kpiOk ? 4 : Math.max(0, 4 - genericKpis.length),
    maxPoints: 4,
    repair: kpiOk
      ? undefined
      : "Use surface-specific KPIs such as outbound retailer click rate or recipe-page click-through.",
  });

  const weakChanges = report.experiments.filter(
    (exp) => wordCount(exp.primaryChange) < 12,
  );
  const changeLengthOk = weakChanges.length === 0;
  checks.push({
    id: "experiment-primary-change-length",
    name: "Primary changes are specific (at least 12 words)",
    passed: changeLengthOk,
    detail: changeLengthOk
      ? "All primary changes are sufficiently specific"
      : `${weakChanges.length} experiment(s) have primary changes under 12 words`,
    category: "cro_quality",
    points: changeLengthOk
      ? 3
      : Math.max(0, Math.round(3 * ((report.experiments.length - weakChanges.length) / Math.max(report.experiments.length, 1)))),
    maxPoints: 3,
    repair: changeLengthOk
      ? undefined
      : "Expand primary changes with concrete UI, copy, or merchandising details.",
  });

  for (const exp of report.experiments) {
    pillarCounts.set(exp.pillar, (pillarCounts.get(exp.pillar) ?? 0) + 1);
  }

  const missingPillars = REQUIRED_PILLARS.filter(
    (pillar) => !pillarCounts.has(pillar),
  );
  const allPillars = missingPillars.length === 0;
  checks.push({
    id: "pillar-coverage",
    name: "All 5 pillars are represented",
    passed: allPillars,
    detail: allPillars
      ? "Conversion, AOV, Retention, Acquisition, and Performance are all present"
      : `Missing pillar(s): ${missingPillars.join(", ")}`,
    category: "pillar_diversity",
    points: allPillars ? 6 : Math.max(0, 6 - missingPillars.length * 2),
    maxPoints: 6,
    repair: allPillars
      ? undefined
      : `Add at least one experiment for: ${missingPillars.join(", ")}.`,
  });

  const overloadedPillar = [...pillarCounts.entries()].find(
    ([, count]) => count > 4,
  );
  const heavyPillar = [...pillarCounts.entries()].find(([, count]) => count === 4);
  const balanced = !overloadedPillar;
  checks.push({
    id: "pillar-balance",
    name: "No pillar dominates with more than 4 experiments",
    passed: balanced,
    detail: balanced
      ? heavyPillar
        ? `${heavyPillar[0]} has 4 experiments; distribution is acceptable but heavy`
        : "Pillar distribution is reasonably balanced"
      : `${overloadedPillar?.[0]} has ${overloadedPillar?.[1]} experiments`,
    category: "pillar_diversity",
    points: balanced ? (heavyPillar ? 2 : 4) : 1,
    maxPoints: 4,
    repair: balanced
      ? undefined
      : "Rebalance experiments so one pillar does not contain more than 4 of the 10 tests.",
  });

  const technicalCount = report.technicalRows.length;
  const technicalCountOk = technicalCount >= 13 && technicalCount <= 17;
  checks.push({
    id: "technical-row-count",
    name: "Technical checks table has around 15 rows",
    passed: technicalCountOk,
    detail: `Found ${technicalCount} technical check row(s)`,
    category: "technical_checks",
    points: technicalCountOk ? 3 : technicalCount >= 10 ? 2 : 1,
    maxPoints: 3,
    repair: technicalCountOk
      ? undefined
      : "Render about 15 technical checks from technical_checks.json.",
  });

  const invalidStatuses = report.technicalRows.filter(
    (row) => !["Pass", "Warn", "Fail"].includes(row.status),
  );
  const statusesOk = invalidStatuses.length === 0;
  checks.push({
    id: "technical-valid-statuses",
    name: "Technical check statuses are Pass, Warn, or Fail only",
    passed: statusesOk,
    detail: statusesOk
      ? "All technical check statuses are valid"
      : `${invalidStatuses.length} row(s) use invalid statuses`,
    category: "technical_checks",
    points: statusesOk ? 2 : 0,
    maxPoints: 2,
    repair: statusesOk
      ? undefined
      : "Use only Pass, Warn, or Fail in the technical checks table.",
  });

  const tablePresent = report.sections["Technical checks"].includes("| Check |");
  checks.push({
    id: "technical-table-present",
    name: "Technical checks section includes a markdown table",
    passed: tablePresent,
    detail: tablePresent ? "Markdown table found" : "No markdown table found",
    category: "technical_checks",
    points: tablePresent ? 2 : 0,
    maxPoints: 2,
    repair: tablePresent
      ? undefined
      : "Add a markdown table with Check, Status, and Detail columns.",
  });

  const statusMismatches = technicalChecksJson.filter((jsonCheck) => {
    const row = report.technicalRows.find((item) => item.check === jsonCheck.check);
    return !row || row.status !== jsonCheck.status;
  });
  const statusesMatch = statusMismatches.length === 0;
  checks.push({
    id: "technical-statuses-match-json",
    name: "Technical check statuses match technical_checks.json",
    passed: statusesMatch,
    detail: statusesMatch
      ? "All technical check statuses match crawl artifacts"
      : `${statusMismatches.length} status mismatch(es): ${statusMismatches.map((item) => item.check).join(", ")}`,
    category: "technical_checks",
    points: statusesMatch
      ? 4
      : Math.max(0, 4 - statusMismatches.length),
    maxPoints: 4,
    repair: statusesMatch
      ? undefined
      : "Copy Pass/Warn/Fail statuses directly from artifacts/{store}/technical_checks.json.",
  });

  const jsonFails = technicalChecksJson.filter((item) => item.status === "Fail");
  const failMismatches = jsonFails.filter((jsonCheck) => {
    const row = report.technicalRows.find((item) => item.check === jsonCheck.check);
    return row?.status !== "Fail";
  });
  const failsPreserved = failMismatches.length === 0;
  checks.push({
    id: "technical-fail-preserved",
    name: "Fail statuses from technical_checks.json are preserved",
    passed: failsPreserved,
    detail: failsPreserved
      ? jsonFails.length > 0
        ? `Preserved ${jsonFails.length} Fail status(es) from crawl`
        : "No Fail statuses in crawl artifacts"
      : `Missing Fail for: ${failMismatches.map((item) => item.check).join(", ")}`,
    category: "technical_checks",
    points: failsPreserved ? 4 : 0,
    maxPoints: 4,
    repair: failsPreserved
      ? undefined
      : "Do not soften crawl Fail results in the technical checks table.",
  });

  const competitorText = [
    report.sections["Competitor analysis"],
    ...report.competitorRows.flat(),
  ]
    .join(" ")
    .toLowerCase();

  const overlapCount = categoryTerms.filter((term) =>
    competitorText.includes(term),
  ).length;
  const competitorRelevant = overlapCount >= 1;
  checks.push({
    id: "competitor-category-relevance",
    name: "Competitor analysis overlaps with inferred store category",
    passed: competitorRelevant,
    detail: competitorRelevant
      ? `${overlapCount} category term(s) overlap: ${categoryTerms.filter((term) => competitorText.includes(term)).slice(0, 5).join(", ")}`
      : `No overlap with inferred category terms (${categoryTerms.slice(0, 5).join(", ") || "none inferred"})`,
    category: "generalization",
    points:
      overlapCount >= 4 ? 7 : overlapCount === 3 ? 6 : overlapCount === 2 ? 4 : overlapCount === 1 ? 2 : 0,
    maxPoints: 7,
    repair: competitorRelevant
      ? undefined
      : "Ground competitor positioning in category terms inferred from the crawled storefront text.",
  });

  const currentCompetitors = report.competitorRows
    .map((row) => row[0]?.trim() ?? "")
    .filter(Boolean)
    .sort();
  const otherSets = await loadCompetitorSets(storeSlug);
  const duplicateWith = [...otherSets.entries()].find(([, names]) =>
    names.length === currentCompetitors.length &&
    names.every((name, index) => name === currentCompetitors[index]),
  );

  const duplicateWarning = duplicateWith
    ? `Competitor set matches ${duplicateWith[0]}_audit.md exactly; verify category relevance per store.`
    : undefined;
  if (duplicateWarning) warnings.push(duplicateWarning);

  const duplicateOk = !duplicateWith;
  checks.push({
    id: "competitor-duplicate-set",
    name: "Competitor set is not duplicated across store reports",
    passed: duplicateOk,
    detail: duplicateWith
      ? `Exact competitor set also used in ${duplicateWith[0]}`
      : otherSets.size === 0
        ? "No other store reports to compare"
        : "Competitor set appears store-specific",
    category: "generalization",
    points: duplicateWith ? 0 : otherSets.size === 0 ? 2 : 3,
    maxPoints: 3,
    warning: duplicateWarning,
    repair: duplicateWith
      ? "Tailor competitor selection and positioning to the crawled store category instead of reusing the same four brands."
      : undefined,
  });

  return { checks, warnings };
}

function summarizeScores(checks: EvalCheck[]): Record<CategoryKey, number> {
  const scores = Object.fromEntries(
    Object.keys(CATEGORY_MAX).map((key) => [key, 0]),
  ) as Record<CategoryKey, number>;

  for (const check of checks) {
    scores[check.category] += check.points;
  }

  for (const key of Object.keys(CATEGORY_MAX) as CategoryKey[]) {
    scores[key] = Math.min(scores[key], CATEGORY_MAX[key]);
  }

  return scores;
}

function buildEvalResult(
  storeSlug: string,
  reportPath: string,
  checks: EvalCheck[],
  warnings: string[],
): EvalResult {
  const category_scores = summarizeScores(checks);
  const total_score = Object.values(category_scores).reduce(
    (sum, score) => sum + score,
    0,
  );
  const failed = checks.filter((check) => !check.passed);
  const repair_instructions = [
    ...new Set(
      failed
        .map((check) => check.repair)
        .filter((instruction): instruction is string => Boolean(instruction)),
    ),
  ];

  return {
    storeSlug,
    evaluatedAt: new Date().toISOString(),
    reportPath,
    total_score,
    pass_fail: failed.length === 0 ? "pass" : "fail",
    category_scores,
    checks,
    warnings: [...new Set(warnings)],
    top_failures: failed.slice(0, 5).map((check) => `${check.name}: ${check.detail}`),
    repair_instructions,
  };
}

function formatEvalMarkdown(result: EvalResult): string {
  const checkRows = result.checks
    .map(
      (check) =>
        `| ${check.name} | ${check.passed ? "Pass" : "Fail"} | ${check.detail.replace(/\|/g, "\\|")} | ${check.points}/${check.maxPoints} |`,
    )
    .join("\n");

  const repairs =
    result.repair_instructions.length === 0
      ? "No repairs required."
      : result.repair_instructions.map((item) => `- ${item}`).join("\n");

  const warningBlock =
    result.warnings.length === 0
      ? "None"
      : result.warnings.map((item) => `- ${item}`).join("\n");

  return `# Eval report — ${result.storeSlug}

**Total score:** ${result.total_score}/100
**Result:** ${result.pass_fail}

## Category scores

| Category | Score |
|---|---|
| Contract compliance | ${result.category_scores.contract_compliance}/20 |
| Evidence grounding | ${result.category_scores.evidence_grounding}/25 |
| CRO quality | ${result.category_scores.cro_quality}/20 |
| Pillar diversity | ${result.category_scores.pillar_diversity}/10 |
| Technical checks | ${result.category_scores.technical_checks}/15 |
| Generalization | ${result.category_scores.generalization}/10 |

## Checks

| Check | Result | Detail | Points |
|---|---|---|---|
${checkRows}

## Warnings

${warningBlock}

## Top failures

${result.top_failures.length === 0 ? "None" : result.top_failures.map((item) => `- ${item}`).join("\n")}

## Repair instructions

${repairs}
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

function storeSlugFromInput(rawInput: string): string {
  if (/^https?:\/\//i.test(rawInput) || rawInput.includes(".")) {
    return storeSlugFromUrl(rawInput);
  }
  return rawInput.replace(/[^a-zA-Z0-9-]/g, "-").toLowerCase();
}

async function main() {
  const rawInput = process.argv[2];
  if (!rawInput) usage();

  const storeSlug = storeSlugFromInput(rawInput);
  const reportPath = path.join("sample_output", `${storeSlug}_audit.md`);
  const pagesPath = path.join("artifacts", storeSlug, "pages.json");
  const checksPath = path.join("artifacts", storeSlug, "technical_checks.json");

  for (const [label, filePath] of [
    ["report", reportPath],
    ["pages.json", pagesPath],
    ["technical_checks.json", checksPath],
  ] as const) {
    if (!(await fileExists(filePath))) {
      console.error(`Missing ${label}: ${filePath}`);
      process.exit(1);
    }
  }

  const reportMarkdown = await readFile(reportPath, "utf8");
  const artifacts = JSON.parse(
    await readFile(pagesPath, "utf8"),
  ) as CrawlArtifacts;
  const technicalChecksJson = JSON.parse(
    await readFile(checksPath, "utf8"),
  ) as TechnicalCheck[];

  const parsed = parseReport(reportMarkdown);
  const { checks, warnings } = await runChecks(
    parsed,
    artifacts,
    technicalChecksJson,
    storeSlug,
  );
  const result = buildEvalResult(storeSlug, reportPath, checks, warnings);

  await mkdir("eval_results", { recursive: true });
  const jsonPath = path.join("eval_results", `${storeSlug}_eval.json`);
  const mdPath = path.join("eval_results", `${storeSlug}_eval.md`);

  await writeFile(jsonPath, JSON.stringify(result, null, 2));
  await writeFile(mdPath, formatEvalMarkdown(result));

  console.log(`Wrote ${jsonPath}`);
  console.log(`Wrote ${mdPath}`);
  console.log(`Score: ${result.total_score}/100 (${result.pass_fail})`);
  if (result.warnings.length > 0) {
    console.log(`Warnings: ${result.warnings.length}`);
  }
  if (result.repair_instructions.length > 0) {
    console.log(`Repairs needed: ${result.repair_instructions.length}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
