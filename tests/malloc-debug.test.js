// Builds IAT.c in every variant and checks what it prints. Needs Windows and gcc.
// Run with: node --test tests/malloc-debug.test.js
// A test marked "todo" describes a known limit: it is reported, but does not fail the run.
const { test, after } = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync, spawnSync } = require('child_process');
const root = path.join(__dirname, '..'), folder = fs.mkdtempSync(path.join(os.tmpdir(), 'malloc-debug-'));
after(() => fs.rmSync(folder, { recursive: true, force: true }));

function run(name, source, ...flags) {
  const program = path.join(folder, `${name}.exe`);
  execFileSync('gcc', ['-Wall', '-Wextra', '-Werror', '-O0', `-I${root}`, ...flags, source, '-o', program], { stdio: 'pipe' });
  const result = spawnSync(program, { encoding: 'utf8', timeout: 20000 });
  assert.equal(result.status, 0, result.stdout);
  assert.doesNotMatch(result.stdout, /FAIL/);
  return result.stdout.replace(/\r/g, '');
}
const variant = (flag) => run(flag, path.join(root, 'IAT.c'), `-D${flag}`);

test('the normal program finds the one block it leaves behind', () => {
  const output = run('plain', path.join(root, 'IAT.c'));
  const left = output.match(/intentionally leaving (\S+) allocated/)[1];
  assert.ok(output.includes(`memory leak: ${left} (`));
  assert.match(output, /new leaks: 1 blocks/);
});

test('a failed realloc keeps the old record', () => assert.match(variant('TEST_ALLOC_EDGES'), /failed realloc kept original record: (yes|true|PASS)/i));
test('a failed start restores everything', () => assert.match(variant('TEST_INIT_ROLLBACK'), /PASS: partial Init restored/));
for (const flag of ['TEST_CROSS_SESSION', 'TEST_DONE_RETRY', 'TEST_REPEATED_CALLS', 'TEST_STALE_RECORDS']) test(flag, () => { variant(flag); });

function leaks(count) {
  const source = path.join(folder, `leak${count}.c`);
  fs.writeFileSync(source, `#define IAT_NO_MAIN
#include "IAT.c"
int main(void) {
    if (MallocDebug_Init() != 0) return 1;
    for (int i = 0; i < ${count}; i++) { void *volatile p = malloc(10); (void)p; }
    for (int i = 0; i < 5; i++) { void *volatile p = calloc(2, 8); free(p); }
    MallocDebug_Done();
    return 0;
}
`);
  return run(`leak${count}`, source);
}

test('counts blocks and bytes', () => {
  assert.match(leaks(0), /no memory leaks detected/);
  assert.match(leaks(7), /new leaks: 7 blocks, 70 bytes/);
});
test('more than 1024 blocks are all counted', { todo: 'the list has a fixed size, the README says so' }, () => assert.match(leaks(1100), /new leaks: 1100 blocks/));
