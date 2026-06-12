# Qosmic Audit Harness

Thin runtime harness + eval system for generating Qosmic-style CRO audits from a single Shopify storefront URL.

The current version is deterministic and does not require an LLM API key, so it is reproducible for review. Optional LLM-backed report writing and semantic eval judging would be the next layer.

## Output

Given one storefront URL, the harness produces:

1. Executive summary
2. 10 proposed experiments across Conversion, AOV, Retention, Acquisition, and Performance
3. Competitor analysis
4. Technical checks

## Setup

```bash
npm install
npx playwright install chromium
````

## Commands

Type-check:

```bash
npm run check
```

Crawl:

```bash
npm run crawl -- https://gingerpeople.com
```

Generate audit:

```bash
npm run report -- https://gingerpeople.com
```

Evaluate audit:

```bash
npm run eval -- https://gingerpeople.com
```

Run the generalization target:

```bash
npm run crawl -- https://zenrojas.com
npm run report -- https://zenrojas.com
npm run eval -- https://zenrojas.com
```

## Files

```txt
artifacts/{store}/pages.json
artifacts/{store}/technical_checks.json
artifacts/{store}/screenshots/

sample_output/{store}_audit.md

eval_results/{store}_eval.json
eval_results/{store}_eval.md
```

## How it works

### 1. Crawl

`scripts/crawl.ts` visits representative storefront pages:

* homepage
* product pages
* collection pages
* cart
* search
* content pages such as about, FAQ, blog, or contact when found

It saves page text, links, screenshots, and technical checks.

### 2. Report

`scripts/run_audit.ts` reads crawl artifacts and writes a structured markdown audit with 10 evidence-grounded experiments.

### 3. Eval

`scripts/eval_report.ts` scores the report for:

* required sections
* exactly 10 experiments
* pillar coverage and balance
* evidence grounding
* screenshot existence
* URL grounding
* CRO specificity
* technical check consistency
* competitor/category relevance

A report can fail even with a high score if it violates a hard quality gate.

## Sample results

Ginger People:

```txt
97/100 pass
```

Zen Rojas:

```txt
initial: 91/100 fail
repaired: 98/100 pass
```

The intended loop is:

```txt
generate → evaluate → repair → re-evaluate
```

## Known limitations

* Page speed is not measured yet.
* Image optimization is not measured at byte level yet.
* Competitor selection is heuristic.
* Report generation is deterministic; optional LLM generation is a future extension.

````

Also keep `.gitignore` simple:

```gitignore
node_modules/
.env
.DS_Store
dist/
````
