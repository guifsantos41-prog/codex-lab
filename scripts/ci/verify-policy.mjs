import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));

function sandbox(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'projecthub-ci-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  return cwd;
}

function run(command, args, cwd, env = process.env) {
  // Nested fixture runners must not inherit the parent Node test worker context.
  const childEnv = { ...env };
  delete childEnv.NODE_TEST_CONTEXT;
  const child = spawnSync(command, args, { cwd, env: childEnv, encoding: 'utf8', timeout: 15000 });
  if (child.error) throw child.error;
  return { status: child.status, output: child.stdout + child.stderr };
}

function check(t, suite, result, status, message) {
  const cwd = sandbox(t);
  if (result !== undefined) {
    writeFileSync(join(cwd, 'report.json'), typeof result === 'string' ? result : JSON.stringify(result));
  }
  const checked = run(process.execPath, [join(root, 'scripts/ci/check-results.mjs'), suite, 'report.json'], cwd);
  assert.equal(checked.status, status, checked.output);
  assert.match(checked.output, message);
}

function nodeOutcome(name, overrides = {}) {
  return {
    name, file: '/fixture.test.js', entryFile: '/fixture.test.js', nesting: 0,
    kind: 'test', passed: true, skipped: false, todo: false, ...overrides,
  };
}

const node = {
  suite: 'node', plan: 21,
  outcomes: Array.from({ length: 21 }, (_, i) => nodeOutcome(`caso ${i}`)),
  summary: { success: true, counts: {
    tests: 21, topLevel: 21, suites: 0, passed: 21, failed: 0, cancelled: 0, skipped: 0, todo: 0,
  } },
};
const chromium = {
  suite: 'chromium', planned: 19, executed: 19, passed: 19, failed: 0, errors: 0,
  skipped: 0, expectedFailures: 0, unexpectedSuccesses: 0, stopped: false, success: true,
};

test('aprova relatórios completos no mínimo exigido', t => {
  check(t, 'node', node, 0, /21 testes aprovados/);
  check(t, 'chromium', chromium, 0, /19 testes aprovados/);
});

test('rejeita relatório ausente, vazio, malformado, com suíte errada ou contagens inválidas', t => {
  for (const suite of ['node', 'chromium']) {
    for (const invalid of [undefined, '', '{', null, { suite }, { suite: 'outra' }]) {
      check(t, suite, invalid, 1, /Resultado de testes rejeitado/);
    }
  }
  check(t, 'node', { ...node, summary: { ...node.summary, counts: { ...node.summary.counts, passed: '21' } } }, 1, /contagens/);
  check(t, 'chromium', { ...chromium, passed: -1 }, 1, /contagens/);
});

test('rejeita um plano divergente ou um balanço incompleto mesmo com o mínimo aprovado', t => {
  check(t, 'node', { ...node, plan: 22 }, 1, /incompleto/);
  check(t, 'node', { ...node, summary: { ...node.summary, counts: { ...node.summary.counts, tests: 22 } } }, 1, /incompleto/);
  check(t, 'chromium', { ...chromium, planned: 20 }, 1, /incompleto/);
  check(t, 'chromium', { ...chromium, executed: 20, planned: 20 }, 1, /incompleto/);
});

test('rejeita cancelados, todo, falhas e resultados esperados sem aprovação', t => {
  for (const field of ['failed', 'cancelled', 'skipped', 'todo']) {
    const counts = { ...node.summary.counts, tests: 22, topLevel: 22, [field]: 1 };
    check(t, 'node', { ...node, plan: 22, summary: { success: true, counts } }, 1, /Node registrou/);
  }
  for (const field of ['failed', 'errors', 'skipped', 'expectedFailures', 'unexpectedSuccesses']) {
    check(t, 'chromium', { ...chromium, [field]: 1 }, 1, /Chromium registrou/);
  }
  check(t, 'chromium', { ...chromium, stopped: true }, 1, /interrupção/);
});

function fixtures(t) {
  const cwd = sandbox(t);
  mkdirSync(join(cwd, 'tests'));
  cpSync(join(root, 'scripts/ci'), join(cwd, 'scripts/ci'), { recursive: true, filter: path => !path.endsWith('verify-policy.mjs') });
  cpSync(join(root, 'tests/run-node.sh'), join(cwd, 'tests/run-node.sh'));
  cpSync(join(root, 'tests/run-browser.sh'), join(cwd, 'tests/run-browser.sh'));
  cpSync(join(root, 'package.json'), join(cwd, 'package.json'));
  cpSync(join(root, 'server.mjs'), join(cwd, 'server.mjs'));
  cpSync(join(root, 'index.html'), join(cwd, 'index.html'));
  return cwd;
}

test('comando Node preserva falhas reais e rejeita suítes vazias, ignoradas, parciais ou abaixo do mínimo', t => {
  const cwd = fixtures(t);
  const script = join(cwd, 'tests', 'fixture.test.js');
  for (const [passes, extra, status, message] of [
    [0, '', 1, /Resultado de testes rejeitado/],
    [0, "test.skip('ignorado', () => {});", 1, /Node registrou/],
    [21, "test.skip('ignorado', () => {});", 1, /Node registrou/],
    [20, '', 1, /aprovados insuficientes: 20/],
    [21, "test.todo('pendente');", 1, /Node registrou/],
    [21, "test('falha real', () => assert.fail('falha original'));", 1, /falha original/],
    [21, '', 0, /Resultado validado \(node\): 21/],
  ]) {
    if (passes || extra) {
      writeFileSync(script, `import test from 'node:test';\nimport assert from 'node:assert/strict';\n
        for (let i = 0; i < ${passes}; i++) test('caso ' + i, () => {});
        ${extra}\n`);
    }
    const result = run('bash', ['tests/run-node.sh'], cwd);
    assert.equal(result.status, status, result.output);
    assert.match(result.output, message);
    if (extra.includes('falha real')) assert.doesNotMatch(result.output, /Resultado de testes rejeitado/);
  }
});

test('arquivos sem casos não contam para o mínimo do Node', t => {
  const cwd = fixtures(t);
  for (let i = 0; i < 21; i++) {
    writeFileSync(join(cwd, 'tests', `empty-${i}.test.js`), '// arquivo sem casos\n');
  }
  const empty = run('bash', ['tests/run-node.sh'], cwd);
  assert.equal(empty.status, 1, empty.output);
  assert.match(empty.output, /aprovados insuficientes: 0, mínimo 21/);

  const file = join(cwd, 'tests', 'real.test.js');
  const real = `import test from 'node:test';
    for (let i = 0; i < 20; i++) test('caso ' + i, () => {});\n`;
  writeFileSync(file, real);
  const mixed = run('bash', ['tests/run-node.sh'], cwd);
  assert.equal(mixed.status, 1, mixed.output);
  assert.match(mixed.output, /aprovados insuficientes: 20, mínimo 21/);
  // A real test may use the same name as its own file.
  writeFileSync(file, real + 'test(import.meta.filename, () => {});\n');
  const complete = run('bash', ['tests/run-node.sh'], cwd);
  assert.equal(complete.status, 0, complete.output);
  assert.match(complete.output, /Resultado validado \(node\): 21/);
});

test('suítes agrupadas legítimas contam os casos, e skip, todo ou cancelamento bloqueiam', t => {
  const cwd = fixtures(t);
  const file = join(cwd, 'tests', 'group.test.js');
  const legitimate = `import { describe, it } from 'node:test';
    describe('grupo externo', () => {
      describe('grupo interno', () => {
        for (let i = 0; i < 21; i++) it('caso ' + i, () => {});
      });
    });\n`;
  for (const [extra, status, message] of [
    ['', 0, /Resultado validado \(node\): 21/],
    ["describe.skip('grupo ignorado', () => it('filho', () => {}));", 1, /evento: grupo ignorado/],
    ["describe.todo('grupo todo', () => {});", 1, /evento: grupo todo/],
    ["describe('grupo cancelado', { signal: AbortSignal.abort() }, () => it('filho', () => {}));", 1, /grupo cancelado/],
  ]) {
    writeFileSync(file, legitimate + extra);
    const result = run('bash', ['tests/run-node.sh'], cwd);
    assert.equal(result.status, status, result.output);
    assert.match(result.output, message);
    if (extra.includes('AbortSignal')) assert.doesNotMatch(result.output, /Resultado de testes rejeitado/);
  }
});

test('rejeita falta ou divergência dos eventos e falha de suíte mesmo com resumo verde', t => {
  check(t, 'node', { ...node, outcomes: undefined }, 1, /eventos individuais Node ausentes/);
  check(t, 'node', { ...node, outcomes: node.outcomes.slice(1) }, 1, /divergentes do resumo global/);
  check(t, 'node', { ...node, outcomes: [null, ...node.outcomes.slice(1)] }, 1, /evento individual Node inválido/);
  const counts = { ...node.summary.counts, suites: 1, topLevel: 22 };
  const failed = nodeOutcome('grupo cancelado', { kind: 'suite', passed: false });
  check(t, 'node', {
    ...node, plan: 22, summary: { success: true, counts }, outcomes: [...node.outcomes, failed],
  }, 1, /evento: grupo cancelado/);
});

async function localPort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  server.close();
  await once(server, 'close');
  return port;
}

test('comando Chromium preserva códigos do unittest e rejeita execução incompleta', async t => {
  const cwd = fixtures(t);
  const script = join(cwd, 'tests', 'browser_test.py');
  const nativeEmpty = run('python', ['-B', '-m', 'unittest'], cwd).status;
  for (const [passes, sample, status, message] of [
    [0, '', nativeEmpty || 1, /Ran 0 tests/],
    [0, 'self.skipTest("ignorado")', 1, /Chromium registrou/],
    [19, 'self.skipTest("ignorado")', 1, /Chromium registrou/],
    [18, '', 1, /aprovados insuficientes: 18/],
    [19, 'self.fail("falha original")', 1, /falha original/],
    [19, '', 0, /Resultado validado \(chromium\): 19/],
  ]) {
    const methods = Array.from({ length: passes }, (_, i) => `    def test_case_${i}(self): pass`).join('\n');
    const extra = sample ? `    def test_extra(self): ${sample}` : '';
    writeFileSync(script, `import unittest\nclass Fixture(unittest.TestCase):\n    pass\n${methods}\n${extra}\n`);
    const port = await localPort();
    const result = run('bash', ['tests/run-browser.sh'], cwd, { ...process.env, PORT: String(port) });
    assert.equal(result.status, status, result.output);
    assert.match(result.output, message);
    if (sample.includes('self.fail')) assert.doesNotMatch(result.output, /Resultado de testes rejeitado/);
  }
});

test('porta já respondendo não mascara falha na inicialização do servidor', async t => {
  const cwd = fixtures(t);
  writeFileSync(join(cwd, 'tests/browser_test.py'), 'raise RuntimeError("a suíte não deveria iniciar")\n');
  const server = createServer((_request, response) => response.end('outro servidor'));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const { port } = server.address();
  assert.equal(await (await fetch(`http://127.0.0.1:${port}/`)).text(), 'outro servidor');
  const child = spawn('bash', ['tests/run-browser.sh'], {
    cwd, env: { ...process.env, PORT: String(port) }, timeout: 6000,
  });
  let output = '';
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  const [status] = await once(child, 'close');
  assert.equal(status, 1, output);
  assert.match(output, /EADDRINUSE/);
  assert.doesNotMatch(output, /Servidor disponível|suíte não deveria iniciar|Resultado validado/);
});
