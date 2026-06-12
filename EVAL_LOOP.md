# EVAL_LOOP.md

The eval system should become the product memory for the audit agent.

Today, the loop is deterministic: crawl a store, generate a report, score the report, then repair failures. The evaluator checks contract compliance, evidence grounding, CRO quality, pillar diversity, technical-check consistency, and basic generalization risk. This already caught a real failure on the Zen Rojas report: the first report scored 91/100 but failed because evidence was reused too heavily and Conversion dominated the experiment set. The repair loop then rebalanced the report and improved evidence diversity.

Over the next 1–3 months, I would evolve this into a self-improving eval loop:

1. **Run every audit through deterministic gates first.** These gates catch structural failures: missing sections, wrong experiment count, missing evidence, invalid technical statuses, repeated screenshots, and over-concentrated pillars.

2. **Add semantic LLM judging second.** The LLM judge should not replace deterministic checks. It should review whether the cited evidence actually supports the hypothesis, whether the experiment is commercially useful, whether the KPI matches the change, and whether the competitor analysis is category-relevant.

3. **Turn human edits into training data.** Every human correction becomes a labeled failure mode. For example: “unsupported free-shipping claim,” “weak competitor set,” “too many homepage tests,” or “evidence citation does not support hypothesis.”

4. **Use merchant outcomes as the highest-signal eval.** When experiments are shipped, the system should record whether the test won, lost, or was rejected. Over time, the evaluator can learn which recommendation patterns produce real lift and which only sound plausible.

5. **Let the evaluator propose repairs.** When a report fails, the evaluator should emit specific repair instructions, not just a score. The generator then repairs the report and re-runs the eval until it passes or hits a retry ceiling.

6. **Let the system improve its own prompts and crawl plan.** If the evaluator repeatedly flags weak evidence on product pages, the crawler should learn to capture more PDP screenshots. If competitor analysis fails often, the competitor-selection prompt should be updated and regression-tested.

Humans remain in the loop for new failure-mode labeling, final approval on high-impact audits, and judging whether eval changes match Qosmic’s taste. Over time, that surface should shrink: humans should move from editing reports to reviewing eval diffs, failure clusters, and outcome-driven prompt changes.

The target state is not “agent writes report and human fixes it.” The target state is: agent generates, evaluator catches failures, repair loop improves the output, outcomes update the rubric, and humans only intervene when the system sees a new class of failure.
