---
name: qosmic-audit-skill
description: Produce evidence-grounded CRO audits for Shopify storefronts using crawled artifacts.
---

# Qosmic Audit Skill

Use this skill when asked to audit a Shopify storefront.

## Goal

Given one storefront URL, produce a Qosmic-style audit report.

## Process

1. Crawl representative storefront surfaces.
2. Save artifacts with screenshots and text summaries.
3. Reason over the artifacts.
4. Produce 10 experiments across five pillars.
5. Evaluate the report.
6. Repair the report if the eval finds contract or evidence failures.

## Quality bar

The report is only valid if:

- It has exactly 10 experiments.
- All 5 pillars are represented.
- Every experiment cites evidence.
- Technical checks are explicit.
- The report generalizes to stores not seen during calibration.

## Common failure modes

- Too many Conversion experiments.
- Vague changes like "improve homepage."
- Missing screenshot evidence.
- Competitors copied from another store.
- Technical checks marked Pass without being inspected.