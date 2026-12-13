// The runner emits per-file summaries as well as the final summary.
export default async function* report(events) {
  const plans = [];
  const summaries = [];
  for await (const { type, data } of events) {
    if (data?.file !== undefined) continue;
    if (type === 'test:plan' && data.nesting === 0) plans.push(data.count);
    if (type === 'test:summary') summaries.push(data);
  }
  if (plans.length === 1 && summaries.length === 1) {
    yield JSON.stringify({ suite: 'node', plan: plans[0], summary: summaries[0] }) + '\n';
  }
}
