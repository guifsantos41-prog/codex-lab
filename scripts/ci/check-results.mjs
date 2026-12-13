import { readFileSync } from 'node:fs';

// Changes to these minimums require an explicit review of the suite inventory.
const minimums = { node: 21, chromium: 19 };
const isCount = value => Number.isSafeInteger(value) && value >= 0;

function checkCounts(counts, fields) {
  if (!counts || !fields.every(field => isCount(counts[field]))) {
    throw new Error('contagens ausentes ou inválidas');
  }
}

function checkNode({ plan, summary }) {
  const counts = summary?.counts;
  checkCounts(counts, ['tests', 'topLevel', 'suites', 'passed', 'failed', 'cancelled', 'skipped', 'todo']);
  if (!isCount(plan) || plan !== counts.topLevel || plan === 0 || plan > counts.tests + counts.suites ||
      counts.tests !== counts.passed + counts.failed + counts.cancelled + counts.skipped + counts.todo) {
    throw new Error('plano ou balanço Node incompleto ou inconsistente');
  }
  if (summary.success !== true || counts.failed || counts.cancelled || counts.skipped || counts.todo) {
    throw new Error('Node registrou falhas, cancelamentos, testes ignorados ou todo');
  }
  return counts.passed;
}

function checkChromium(report) {
  checkCounts(report, ['planned', 'executed', 'passed', 'failed', 'errors', 'skipped', 'expectedFailures', 'unexpectedSuccesses']);
  if (report.success !== true || report.stopped !== false || report.failed || report.errors ||
      report.skipped || report.expectedFailures || report.unexpectedSuccesses) {
    throw new Error('Chromium registrou falhas, interrupção, testes ignorados ou resultados esperados sem aprovação');
  }
  if (report.planned !== report.executed || report.executed !== report.passed) {
    throw new Error('plano ou balanço Chromium incompleto ou inconsistente');
  }
  return report.passed;
}

const [suite, path] = process.argv.slice(2);
try {
  if (!Object.hasOwn(minimums, suite)) throw new Error('suíte desconhecida');
  const report = JSON.parse(readFileSync(path, 'utf8'));
  if (report?.suite !== suite) throw new Error('identificação da suíte incorreta ou ausente');
  const passed = suite === 'node' ? checkNode(report) : checkChromium(report);
  if (passed < minimums[suite]) {
    throw new Error(`aprovados insuficientes: ${passed}, mínimo ${minimums[suite]}`);
  }
  console.log(`Resultado validado (${suite}): ${passed} testes aprovados (mínimo ${minimums[suite]}).`);
} catch (error) {
  console.error(`Resultado de testes rejeitado (${suite}): ${error.message}`);
  process.exitCode = 1;
}
