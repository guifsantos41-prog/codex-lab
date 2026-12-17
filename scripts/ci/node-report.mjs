// Only the top-level plan and summary describe the whole run.
export default async function* report(events) {
  const plans = [];
  const summaries = [];
  const outcomes = [];
  for await (const { type, data } of events) {
    // File wrappers can emit test:complete even when their outcomes aren't counted.
    if (type === 'test:pass' || type === 'test:fail') {
      const { name, file, entryFile, nesting, line, column, details } = data;
      outcomes.push({
        name, file, entryFile, nesting, line, column, kind: details?.type,
        passed: type === 'test:pass',
        skipped: data.skip !== undefined,
        todo: data.todo !== undefined,
      });
    }
    if (data?.file !== undefined) continue;
    if (type === 'test:plan' && data.nesting === 0) plans.push(data.count);
    if (type === 'test:summary') summaries.push(data);
  }
  if (plans.length === 1 && summaries.length === 1) {
    yield JSON.stringify({ suite: 'node', plan: plans[0], summary: summaries[0], outcomes }) + '\n';
  }
}
