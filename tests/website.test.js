// The demo on the website must behave like the real program. This runs the same random steps through both.
// Needs Windows and gcc. Run with: node --test tests/website.test.js
const { test, after } = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const MallocDebug = require('../docs/model.js');
const root = path.join(__dirname, '..'), folder = fs.mkdtempSync(path.join(os.tmpdir(), 'malloc-debug-site-'));
after(() => fs.rmSync(folder, { recursive: true, force: true }));

const main = `#define IAT_NO_MAIN
#include "IAT.c"
/* Reads steps, does them, and prints "@" with the address that Windows gave. */
int main(void) {
    static void *blocks[64]; char what; int i; size_t size;
    while (scanf(" %c %d %zu", &what, &i, &size) == 3) {
        void *volatile p = NULL;
        if (what == 'I') MallocDebug_Init();
        if (what == 'D') MallocDebug_Done();
        if (what == 'm') p = blocks[i] = malloc(size);
        if (what == 'c') p = blocks[i] = calloc(2, size);
        if (what == 'r') p = blocks[i] = realloc(blocks[i], size);
        if (what == 'f') { free(blocks[i]); blocks[i] = NULL; }
        printf("@ %p\\n", p);
    }
    return 0;
}
`;

// The same numbers every time, so that a failure can be repeated
function steps(seed, count) {
  const next = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648, Math.floor(seed / 65536) % n);
  const used = new Set(), list = [];
  for (let n = 0; n < count; n++) {
    const i = next(64), size = 1 + next(300), dice = next(20);
    if (dice === 0) list.push(['I', 0, 0]);
    else if (dice === 1) list.push(['D', 0, 0]);
    else if (!used.has(i)) { list.push([dice < 9 ? 'm' : dice < 14 ? 'c' : 'r', i, size]); used.add(i); }
    else if (dice < 8) { const zero = next(4) === 0; list.push(['r', i, zero ? 0 : size]); if (zero) used.delete(i); }
    else { list.push(['f', i, 0]); used.delete(i); }
  }
  return [...list, ['D', 0, 0]];
}

test('the demo prints the same lines as the real program', () => {
  const source = path.join(folder, 'steps.c'), program = path.join(folder, 'steps.exe');
  fs.writeFileSync(source, main);
  execFileSync('gcc', ['-O0', `-I${root}`, source, '-o', program], { stdio: 'pipe' });
  let warnings = 0, leaks = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const list = steps(seed, 400);
    const real = execFileSync(program, { input: list.map((s) => s.join(' ')).join('\n'), encoding: 'utf8' }).replace(/\r/g, '').split('\n');
    const given = real.filter((l) => l.startsWith('@')).map((l) => (/^@ 0+$/.test(l) ? null : l.slice(2)));
    assert.equal(given.length, list.length);

    const lines = [], blocks = {}, demo = new MallocDebug((...l) => lines.push(...l));
    list.forEach(([what, i, size], n) => {
      const address = given[n], old = blocks[i] ?? null;
      if (what === 'I') demo.init();
      if (what === 'D') demo.done();
      if (what === 'm') demo.allocated(address, size);
      if (what === 'c') demo.allocated(address, 2 * size);
      if (what === 'r') demo.reallocated(old, size, address);
      if (what === 'f') demo.freed(old);
      if ('mcrf'.includes(what)) blocks[i] = address;
    });
    assert.deepEqual(lines, real.filter((l) => !l.startsWith('@')).slice(0, -1), `seed ${seed}`);
    warnings += lines.filter((l) => l.startsWith('warning')).length;
    leaks += lines.filter((l) => l.startsWith('memory leak')).length;
  }
  assert.ok(warnings > 20 && leaks > 20, 'the steps reach the interesting cases');
});

test('the code on the website is the code of the program', () => {
  const tidy = (s) => s.replace(/\s+/g, ' ').trim();
  const plain = (s) => tidy(s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
  const page = fs.readFileSync(path.join(root, 'docs/index.html'), 'utf8'), code = tidy(fs.readFileSync(path.join(root, 'IAT.c'), 'utf8'));
  const parts = [...page.matchAll(/<code data-from="IAT.c">([\s\S]*?)<\/code>/g)].flatMap((m) => plain(m[1]).split(/ ?… ?/));
  assert.ok(parts.length >= 3);
  for (const part of parts) assert.ok(code.includes(part), part);
});
