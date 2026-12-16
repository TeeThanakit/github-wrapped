// The addresses and names that each tool writes in its commits. The sources are in the design document.
const AI_TOOLS = {
  Claude: { ids: ['noreply@anthropic.com', 'claude[bot]'], name: /^claude[ -](code|opus|sonnet|haiku|fable|\d[\d.]*( (opus|sonnet|haiku))?)\b/ },
  Copilot: { ids: ['copilot@github.com', 'copilot', 'copilot-swe-agent[bot]'], name: /^(github )?copilot( (cli|chat|agent|coding agent|autofix|autofix powered by ai))?$/ },
  Cursor: { ids: ['cursoragent@cursor.com', 'cursoragent', 'cursor[bot]'], name: /^cursor agent$/ },
  Codex: { ids: ['noreply@openai.com', 'chatgpt-codex-connector[bot]'], name: /^(openai )?codex( cli)?$/ },
  Gemini: { ids: ['gemini-code-assist[bot]'], name: /^gemini[ -](cli|code assist|\d)/ },
  Devin: { ids: ['devin-ai-integration[bot]', 'noreply@cognition.ai'] },
  Jules: { ids: ['google-labs-jules[bot]'] },
  Aider: { ids: ['aider@aider.chat'] },
  Amp: { ids: ['amp@ampcode.com'] },
  OpenHands: { ids: ['openhands@all-hands.dev'] },
  'Qwen Code': { ids: ['qwen-coder@alibabacloud.com'] },
  Crush: { ids: ['crush@charm.land'] },
  Droid: { ids: ['factory-droid[bot]'], name: /^droid$/ },
  Warp: { ids: ['oz-agent@warp.dev'] },
};
const GITHUB_ADDRESS = /^(?:\d+\+)?(.+)@users\.noreply\.github\.com$/;

function toolOf(author) {
  const [name, email = ''] = author.toLowerCase().split(/[<>]/).map(part => part.trim());
  const ids = [name.endsWith('[bot]') && name, email.replace(GITHUB_ADDRESS, '$1')], short = name.replace(/ *\(.*$/, '');
  return Object.keys(AI_TOOLS).find(tool => ids.some(id => AI_TOOLS[tool].ids.includes(id)) || AI_TOOLS[tool].name?.test(short));
}

export const aiToolsOf = message => [...new Set([...message.matchAll(/^co-authored-by:(.+)/gim)].map(m => toolOf(m[1])).filter(Boolean))];

const FEATURES = ['feat', 'feats', 'feature', 'features', 'enh', 'enhancement', 'enhancements', 'sparkles'];
const FIXES = ['fix', 'fixes', 'fixed', 'bug', 'bugs', 'bugfix', 'bugfixes', 'hotfix', 'hotfixes', 'ambulance', 'adhesivebandage'];
const GITMOJI = { '✨': 'sparkles', '🐛': 'bug', '🚑': 'ambulance', '🩹': 'adhesivebandage' };
const TICKET = String.raw`(?:[a-z][a-z0-9_]*-\d+|#\d+)(?![\w.])`;
const PREFIX = new RegExp(String.raw`^(?:\[([^\]\n]{1,40})\]|\(${TICKET}\)|${TICKET}|:([a-z0-9_+-]+):|(\p{Extended_Pictographic})[\p{Emoji_Modifier}\uFE0F\u200D]*)[\s:|,/–—-]*`, 'iu');
const LABEL = new RegExp(String.raw`^((?:bug|hot)[ _-]fix(?:es)?|[a-z]+)\s?(?:\([^)\n]*\))?(?:\s${TICKET})?\s?!?\s?[:：](?!//)`, 'iu');

const plain = word => word.toLowerCase().replace(/[ _-]/g, '');
export const kindOf = label => FEATURES.includes(label) ? 'feat' : FIXES.includes(label) ? 'fix' : null;

export function labelOf(message) {
  let text = message.split('\n', 1)[0], hint = null;
  for (let found; (found = text.match(PREFIX)); text = text.slice(found[0].length)) {
    const word = GITMOJI[found[3]] ?? plain(found[1] ?? found[2] ?? '');
    if (!hint && kindOf(word)) hint = word;
  }
  const word = text.match(LABEL)?.[1], label = word ? plain(word) : null;
  return kindOf(label) ? label : hint ?? label;
}
