import test from 'node:test';
import assert from 'node:assert/strict';
import { aiToolsOf, kindOf, labelOf } from '../scripts/messages.mjs';

const toolsFor = author => aiToolsOf(`x\n\nCo-authored-by: ${author}\n`);

test('finds the AI tools that sign as a co-author', () => {
  const cases = {
    Claude: ['Claude <noreply@anthropic.com>', 'Claude Opus 4.5 (1M context) <noreply@anthropic.com>', 'Claude Opus <a@b.c>', 'Claude Code <a@b.c>', 'Claude 3.5 Sonnet', 'claude[bot] <209825114+claude[bot]@users.noreply.github.com>'],
    Copilot: ['Copilot <copilot@github.com>', 'Copilot <223556219+Copilot@users.noreply.github.com>', 'Copilot <c@d.e>', 'GitHub Copilot <c@d.e>', 'GitHub Copilot (Claude Sonnet 4.5) <c@d.e>',
      'copilot-swe-agent[bot] <198982749+Copilot@users.noreply.github.com>', 'Copilot Autofix powered by AI <62310815+github-advanced-security[bot]@users.noreply.github.com>'],
    Cursor: ['Cursor <cursoragent@cursor.com>', 'Cursor Agent <199161495+cursoragent@users.noreply.github.com>'],
    Codex: ['Codex <noreply@openai.com>'],
    Gemini: ['gemini-code-assist[bot] <176961590+gemini-code-assist[bot]@users.noreply.github.com>', 'Gemini CLI <a@b.c>', 'Gemini 2.5 Pro <a@b.c>'],
    Devin: ['Devin AI <158243242+devin-ai-integration[bot]@users.noreply.github.com>', 'Devin <noreply@cognition.ai>'],
    Jules: ['google-labs-jules[bot] <161369871+google-labs-jules[bot]@users.noreply.github.com>'],
    Aider: ['aider (some/model) <aider@aider.chat>'],
    Amp: ['Amp <amp@ampcode.com>'],
    OpenHands: ['openhands <openhands@all-hands.dev>'],
    'Qwen Code': ['Qwen-Coder <qwen-coder@alibabacloud.com>'],
    Crush: ['Crush <crush@charm.land>'],
    Droid: ['factory-droid[bot] <138933559+factory-droid[bot]@users.noreply.github.com>', 'Droid'],
    Warp: ['Oz <oz-agent@warp.dev>'],
  };
  for (const [tool, authors] of Object.entries(cases)) for (const author of authors) assert.deepEqual(toolsFor(author), [tool], author);
});

test('a person is not an AI tool', () => {
  for (const person of ['Gemini Rossi <gemini@example.com>', 'Claude <claude@example.com>', 'Claude Martin <claude@example.com>', 'Claude Codeman <c@example.com>', 'Devin <devin@example.com>', 'Devin Smith <12+devinai@users.noreply.github.com>',
    'Jules <jules@example.com>', 'Cursor <cursor@example.com>', 'Cursor Lee <1+cursorlee@users.noreply.github.com>', 'Copilot Fan <1+copilotfan@users.noreply.github.com>', 'Ann <ann@anthropic.com>', 'Bo <bo@openai.com>',
    'Amp <amp@example.com>', 'Warp <warp@example.com>', 'Aider Ali <aider@example.com>']) assert.deepEqual(toolsFor(person), [], person);
  assert.deepEqual(aiToolsOf('docs: explain Claude Code'), []);
});

test('reads every co-author once, with any line ending', () => {
  assert.deepEqual(aiToolsOf('x\r\n\r\nCo-authored-by: Claude Opus <a@b.c>\r\nCo-Authored-By: Copilot <c@d.e>\r\nco-authored-by: Claude <noreply@anthropic.com>'), ['Claude', 'Copilot']);
});

test('reads labels in the common styles', () => {
  const kinds = {
    feat: ['feat: x', 'feat(web)!: x', 'Feature: x', 'FEATURES: x', 'ENH: x', 'enhancement: x', 'EVO-1234 feat: x', '[ABC-12] feat: x', '[web] feat: x', '✨ Add x', ':sparkles: x', '✨ feat: x', 'feat：x', '[Feature] x'],
    fix: ['fix: x', 'Fix: x', 'FIX(api)!: x', 'fix!: x', 'fix : x', 'fix (api): x', 'fixes: x', 'bug: x', 'bugfix: x', 'bug-fix: x', 'Bug fix: x', 'hotfix: x', 'hot-fix(api): x', 'EVO-1234 fix: x', 'EVO-1234: fix: x', 'evo-1234 - fix: x', '(ABC-1) fix: x',
      '#12 fix: x', 'ABC-1, ABC-2 fix: x', '[ABC-12][web] fix: x', 'fix #12: x', 'fix ABC-12: x', '🐛 x', ':bug: x', '🚑️ x', '🩹 x', '🐛 ABC-1 fix: x', '🐛 utils: x', '[BUGFIX] x', '[hot fix] x'],
  };
  for (const [kind, messages] of Object.entries(kinds)) for (const message of messages) assert.equal(kindOf(labelOf(message)), kind, message);
  assert.equal(labelOf('docs(readme): x'), 'docs');
  assert.equal(kindOf(labelOf('✨ docs: x')), 'feat');
  assert.deepEqual(['fix: x', 'Bug-fix: x'].map(labelOf), ['fix', 'bugfix']);
});

test('a normal sentence has no label', () => {
  for (const message of ['Update readme', 'Fix the login page', 'Fix the bug: it was old', 'Fixes #12', 'Feature flags for the menu', 'Bug in the menu', 'Quick fix: x', 'http://example.com', 'fix://x', 'EVO-1234 Fix login', '[web] Fix login', 'Add x\n\nfix: y', '📝 Update x', ''])
    assert.equal(labelOf(message), null, message);
  assert.equal(kindOf(labelOf('suffix: x')), null);
  assert.equal(kindOf(null), null);
});
