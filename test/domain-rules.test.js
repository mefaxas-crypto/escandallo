// Guardrail: every rule in docs/domain-rules.md is named by a test,
// and every rule a test names is written in the doc.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const doc = fs.readFileSync(path.join(root, 'docs', 'domain-rules.md'), 'utf8');
const rulesInDoc = new Set([...doc.matchAll(/^- \*\*(R\d+)\./gm)].map(m => m[1]));

const testSource = fs.readdirSync(__dirname)
    .filter(f => f.endsWith('.test.js') && f !== path.basename(__filename))
    .map(f => fs.readFileSync(path.join(__dirname, f), 'utf8'))
    .join('\n');
const rulesInTests = new Set([...testSource.matchAll(/\b(R\d+):/g)].map(m => m[1]));

test('the rules doc lists at least one rule', () => {
    assert.ok(rulesInDoc.size > 0);
});

test('every rule in docs/domain-rules.md has a test', () => {
    const untested = [...rulesInDoc].filter(r => !rulesInTests.has(r));
    assert.deepEqual(untested, [], `rules with no test: ${untested.join(', ')}`);
});

test('every rule a test names is written in docs/domain-rules.md', () => {
    const unwritten = [...rulesInTests].filter(r => !rulesInDoc.has(r));
    assert.deepEqual(unwritten, [], `rules missing from the doc: ${unwritten.join(', ')}`);
});
