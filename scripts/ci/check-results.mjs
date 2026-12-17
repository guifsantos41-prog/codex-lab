import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Changes to these minimums require an explicit review of the suite inventory.
const minimums = { node: 21, chromium: 19 };
const isCount = value => Number.isSafeInteger(value) && value >= 0;

function checkCounts(counts, fields) {
  if (!counts || !fields.every(field => isCount(counts[field]))) {
    throw new Error('contagens ausentes ou inválidas');
  }
}

function checkNodeOutcomes(outcomes, counts) {
  if (!Array.isArray(outcomes)) throw new Error('eventos individuais Node ausentes');
  let cases = 0;
  let suites = 0;
  let files = 0;
  let topLevel = 0;
  for (const outcome of outcomes) {
    if (!outcome || !isCount(outcome.nesting) || typeof outcome.name !== 'string' ||
        typeof outcome.file !== 'string' || !outcome.file ||
        !['test', 'suite'].includes(outcome.kind) ||
        ![outcome.passed, outcome.skipped, outcome.todo].every(value => typeof value === 'boolean')) {
      throw new Error('evento individual Node inválido');
    }
    if (!outcome.passed || outcome.skipped || outcome.todo) {
      throw new Error(`Node registrou falha, cancelamento, skip ou todo no evento: ${outcome.name}`);
    }
    if (outcome.nesting === 0) topLevel++;
    if (typeof outcome.entryFile === 'string' && outcome.entryFile) {
      if (outcome.kind === 'suite') suites++;
      else cases++;
    } else {
      // With process isolation, only the runner's file wrapper lacks entryFile.
      if (outcome.entryFile !== undefined || outcome.kind !== 'test' || outcome.nesting !== 0 ||
          resolve(outcome.name) !== resolve(outcome.file) || outcome.line !== 1 || outcome.column !== 1) {
        throw new Error('evento Node sem arquivo de entrada ou wrapper reconhecível');
      }
      files++;
    }
  }
  if (cases + files !== counts.passed || suites !== counts.suites || topLevel !== counts.topLevel) {
    throw new Error('eventos individuais Node divergentes do resumo global');
  }
  return cases;
}

function checkNode({ plan, summary, outcomes }) {
  const counts = summary?.counts;
  checkCounts(counts, ['tests', 'topLevel', 'suites', 'passed', 'failed', 'cancelled', 'skipped', 'todo']);
  if (!isCount(plan) || plan !== counts.topLevel || plan === 0 || plan > counts.tests + counts.suites ||
      counts.tests !== counts.passed + counts.failed + counts.cancelled + counts.skipped + counts.todo) {
    throw new Error('plano ou balanço Node incompleto ou inconsistente');
  }
  if (summary.success !== true || counts.failed || counts.cancelled || counts.skipped || counts.todo) {
    throw new Error('Node registrou falhas, cancelamentos, testes ignorados ou todo');
  }
  return checkNodeOutcomes(outcomes, counts);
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
