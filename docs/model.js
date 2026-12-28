// The rules of IAT.c, in JavaScript: which blocks are recorded, and what is printed.
// tests/website.test.js runs the same steps through the real program and compares every line.
// Windows itself is not part of this: whoever calls these functions says which address Windows gave.
class MallocDebug {
  constructor(print, max = 1024) {
    this.print = print;
    this.records = Array.from({ length: max }, () => ({ address: null, size: 0, active: false, reported: false }));
    this.watching = false;
  }

  find(address) { return this.records.findIndex((r) => r.active && r.address === address); }

  clear(i) { this.records[i] = { address: null, size: 0, active: false, reported: false }; }

  record(address, size) {
    let slot = this.find(address);
    if (slot < 0) slot = this.records.findIndex((r) => !r.active);
    if (slot < 0) return this.print('warning: allocation tracking array is full');
    this.records[slot] = { address, size, active: true, reported: false };
  }

  init() { this.watching = true; }

  // malloc and calloc: the address is null if Windows had no memory left
  allocated(address, size) { if (this.watching && address !== null) this.record(address, size); }

  reallocated(old, size, address) {
    if (!this.watching) return;
    if (old === null) return this.allocated(address, size);
    const slot = this.find(old);
    if (slot < 0) this.print(`warning: reallocating untracked pointer ${old}`);
    if (size !== 0 && address === null) return; // it failed, so the old block is still there
    if (slot >= 0) this.clear(slot);
    if (address !== null) this.record(address, size);
  }

  freed(address) {
    if (!this.watching || address === null) return;
    const slot = this.find(address);
    if (slot >= 0) this.clear(slot);
    else this.print(`warning: freeing untracked pointer ${address} (may predate Init)`);
  }

  done() {
    if (!this.watching) return;
    this.print('', 'checking for memory leaks');
    let blocks = 0, bytes = 0, old = 0;
    for (const r of this.records) {
      if (!r.active) continue;
      if (r.reported) { old++; continue; }
      this.print(`memory leak: ${r.address} (${r.size} bytes)`);
      blocks++; bytes += r.size; r.reported = true;
    }
    if (!blocks && !old) this.print('no memory leaks detected.');
    else {
      this.print(`new leaks: ${blocks} blocks, ${bytes} bytes`);
      if (old) this.print(`previously reported records retained (may be stale): ${old}`);
    }
    this.watching = false;
  }
}

if (typeof module !== 'undefined') module.exports = MallocDebug;
