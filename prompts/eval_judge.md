# Eval Judge Prompt

You are evaluating a Qosmic storefront audit report.

Score the report on:

1. Contract compliance
2. Evidence grounding
3. CRO quality
4. Pillar diversity
5. Generalization
6. Technical audit quality

## Scoring

Return a score from 0 to 100.

Penalize heavily for:

- Missing required sections
- Fewer or more than 10 experiments
- Missing evidence
- Unsupported claims
- All experiments in one pillar
- Vague recommendations
- Hardcoded findings from another store
- Technical checks without concrete details

## Output

Return:

- total_score
- category_scores
- pass_fail
- top_failures
- repair_instructions