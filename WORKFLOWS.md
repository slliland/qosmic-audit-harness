# WORKFLOWS.md

I use coding agents as fast implementation partners, but I do not treat them as owners of architecture or quality.

My normal workflow is:

1. Write the contract first.
2. Ask the agent for a plan before code.
3. Let the agent implement small patches.
4. Run the code locally.
5. Review the diff myself.
6. Ask the agent to repair specific failures.
7. Add evals or tests so the same failure does not come back.

I let agents drive:

* boilerplate
* small scripts
* refactors
* parsing utilities
* markdown/report formatting
* first-pass tests
* repetitive TypeScript or Python implementation details

I keep control of:

* system architecture
* data contracts
* eval criteria
* security-sensitive code
* production behavior
* final review
* any claim that requires evidence

For this project, I used the agent to implement the crawler, report generator, and evaluator quickly. I stayed hands-on with the important judgment calls: what pages to crawl, what evidence to preserve, how to score reports, when an eval result should count as a hard failure, and how to avoid store-specific hardcoding.

My preferred delegation pattern is to give the agent a narrow task with explicit inputs, outputs, and failure conditions. For example, instead of saying “build an audit tool,” I ask for one step: “Implement `scripts/crawl.ts` so this exact command creates these exact artifacts.” Then I run it, inspect the outputs, and only then move to the next step.

I also use agents for adversarial review. If an output looks too good, I ask why the eval might be over-scoring it. In this project, the first eval returned 100/100, and I treated that as suspicious. I tightened the evaluator until it could catch real issues such as evidence reuse and pillar imbalance.

The pattern I trust most is:

```txt
generate → evaluate → repair → re-evaluate → document the failure mode
```

That is how I try to use agents day-to-day: not as one-shot code generators, but as workers inside a loop with clear contracts and quality gates.
