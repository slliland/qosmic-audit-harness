# AGENT_LOG.md

## Time spent

Total time: ~3.5 hours

- Repo setup and agent context files: ~20 min
- Crawl harness: ~50 min
- Report generation harness: ~45 min
- Eval system and stricter scoring pass: ~75 min
- Generalization run, repair loop, and docs: ~20 min

## Agent usage

I used a coding agent to move quickly on implementation, but I kept ownership of the architecture, artifact contract, eval criteria, and final review.

The agent drove the first implementation of `scripts/common.ts` and `scripts/crawl.ts`, including Playwright setup, artifact folder creation, screenshot capture, and JSON writing.

I took the wheel on the crawl contract: which Shopify surfaces to inspect, what evidence fields to preserve, how to keep the crawl small, and how to avoid unsupported `Pass` statuses in technical checks.

I reviewed the generated crawler for hardcoded Ginger People logic and verified that the same command shape could run against the generalization target.

## Prompts I used

For the crawler, I asked the agent to read `AGENTS.md`, `README.md`, and `skills/qosmic-audit-skill.md`, then implement a small Playwright crawler that could run:

```bash
npm run crawl -- https://gingerpeople.com
```

The required output was:

```txt
artifacts/{store}/pages.json
artifacts/{store}/technical_checks.json
artifacts/{store}/screenshots/
```

For report generation, I asked the agent to implement `scripts/run_audit.ts` without requiring an external LLM API key. The goal was to produce a deterministic baseline report from crawl artifacts first, then optionally improve it later with an API-backed generation path.

For evaluation, I asked the agent to implement `scripts/eval_report.ts` as a deterministic quality gate. The first version over-scored the generated report because it focused mostly on contract compliance. I treated the initial 100/100 as an eval failure rather than a success signal.

## Where I took the wheel

I tightened the evaluator with checks for:

* screenshot file existence
* crawl-grounded URLs
* technical status consistency
* expected lift and confidence formatting
* executive-summary citations
* evidence reuse
* pillar balance
* competitor/category relevance
* duplicated competitor sets across store reports

The goal was to make 100 rare and make the eval useful as an autonomous repair signal, not just a formatting checklist.

The tightened eval initially exposed repair opportunities on the Ginger People report around evidence reuse and citation strength. After repair, the final Ginger People report scored 97/100 and passed, while still surfacing mild pillar-balance feedback.

## Generalization target

I then ran the same harness against Zen Rojas:

```bash
npm run crawl -- https://zenrojas.com
npm run report -- https://zenrojas.com
npm run eval -- https://zenrojas.com
```

The Zen Rojas report initially scored 91/100 but failed because the evaluator caught two hard failures:

1. evidence was reused too heavily
2. Conversion had too many experiments

I treated this as the intended eval-loop behavior: a high score was not enough to pass if the report violated evidence diversity or pillar-balance gates.

I used the repair instructions to rebalance the experiments and spread citations across more crawl artifacts. The repaired Zen Rojas report scored 98/100 and passed.

## What the agent drove vs. what I drove

The agent drove:

* Playwright boilerplate
* JSON artifact writing
* first-pass deterministic report generation
* markdown table formatting
* first-pass eval implementation

I drove:

* crawl scope
* artifact schema
* report quality bar
* eval scoring design
* hard-failure definitions
* repair-loop behavior
* final review for hardcoding and unsupported claims
