Make this change to the repository. It is about where the cost of a model call comes from.

1. When OpenRouter returns a finite `usage.cost` of at least 0 for a successful call, the OpenRouter runner returns it as
   the reported cost. Every other OpenAI-compatible runner ignores that field.
2. When the usage marks the call as BYOK (`usage.is_byok` is true, or `usage.cost_details.upstream_inference_cost` is
   above 0), the OpenRouter runner reports no cost.
3. When a call has both a reported cost (finite, at least 0) and a price from the built-in table, the engine records the
   reported one.
4. When the span of a call records a cost, it also records `indaba.cost.source` as `reported` or `pricing_table`. When
   the cost is unknown, both attributes are absent.
5. When the Home screen of the terminal dashboard shows a run with unpriced calls, it writes `unknown` if no call has a
   price, and otherwise `at least $X.XX (N unpriced)`. The other forms stay as they are.

Change only the source code needed for this. Do not write tests, specs or documentation.
