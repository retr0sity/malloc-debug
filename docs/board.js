// The switchboard: draws the cables, plays the part of Windows, and shows what malloc-debug (model.js) does.
(() => {
  const $ = (id) => document.getElementById(id);
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), narrow = matchMedia('(max-width: 700px)');
  // In the order of the real table, with the addresses of a real run: where it points before and after the start
  const calls = [
    { name: 'calloc', windows: '00007FFBF96104D0', own: '00007FF65D95181E' },
    { name: 'free', windows: '00007FFBF95EAD80', own: '00007FF65D951952' },
    { name: 'malloc', windows: '00007FFBF95EADA0', own: '00007FF65D9517D5' },
    { name: 'realloc', windows: '00007FFBF9659BE0', own: '00007FF65D951878' },
  ];
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const output = $('output'), blocks = [];
  let debug, chosen = null, plugged = 0, run = 0, playing = false, next, drawn;

  // ---- Drawing. "a" runs from the program to Windows, "b" across: left to right on a wide screen, top to bottom on a phone.
  function draw() {
    const down = narrow.matches;
    const g = down
      ? { w: 360, h: 520, at: [48, 136, 224, 312], program: [14, 84], table: [118, 218], unit: [312, 382], windows: [450, 504], cross: [8, 352] }
      : { w: 1120, h: 380, at: [112, 182, 252, 322], program: [24, 190], table: [262, 566], unit: [682, 850], windows: [946, 1096], cross: [64, 360] };
    const point = (a, b) => (down ? [b, a] : [a, b]);
    const box = ([from, to], cls) => {
      const [x, y] = point(from, g.cross[0]), long = to - from, wide = g.cross[1] - g.cross[0];
      return `<rect class="box ${cls}" x="${x}" y="${y}" width="${down ? wide : long}" height="${down ? long : wide}" rx="12"/>`;
    };
    const jack = (a, b, c, cls = '') => { const [x, y] = point(a, b); return `<circle class="jack ${cls}" cx="${x}" cy="${y}" r="${down ? 7 : 8}" stroke="var(--${c})"/>`; };
    const line = (a1, b1, a2, b2, sag = 0) => {
      const d = (a2 - a1) * 0.45, [p, q, r, s] = [point(a1, b1), point(a1 + d, b1 + sag), point(a2 - d, b2 + sag), point(a2, b2)];
      return `M${p} C${q} ${r} ${s}`;
    };
    const title = ([from], text, y) => (down
      ? `<text class="title in" x="180" y="${from + y}" text-anchor="middle" font-size="${text === 'malloc-debug' ? 11.5 : 14}">${text}</text>`
      : `<text class="title" x="${from}" y="48" font-size="17">${text}</text>`);
    const small = down ? 11 : 13;
    let s = `<svg viewBox="0 0 ${g.w} ${g.h}" class="${plugged ? '' : 'off'}">`;
    s += box(g.program, '') + box(g.table, '') + box(g.unit, 'unit') + box(g.windows, '');
    calls.forEach((c, i) => {
      const b = g.at[i];
      s += `<path class="thin" stroke="var(--${c.name})" d="${line(g.program[1], b, g.table[0], b)}"/>`;
      if (down) {
        s += `<text x="${b}" y="${g.program[0] + 52}" text-anchor="middle" font-size="12">${c.name}</text>`;
        s += `<text x="${b}" y="${g.table[0] + 58}" text-anchor="middle" font-size="${small}" class="soft">${c.name}</text><text id="to-${c.name}" x="${b}" y="${g.table[0] + 80}" text-anchor="middle" font-size="12"></text>`;
      } else {
        s += `<text x="${g.program[0] + 18}" y="${b + 5}" font-size="15">${c.name}()</text>`;
        s += `<text x="${g.table[0] + 20}" y="${b + 5}" font-size="${small}" class="soft">${c.name}</text><text id="to-${c.name}" x="${g.table[1] - 26}" y="${b + 5}" text-anchor="end" font-size="${small}"></text>`;
        s += `<text x="${g.windows[0] + 22}" y="${b + 5}" font-size="${small}" class="soft">${c.name}</text>`;
      }
      s += jack(g.program[1], b, c.name) + jack(g.table[0], b, c.name) + jack(g.table[1], b, c.name) + jack(g.unit[0], b, c.name, 'inner') + jack(g.unit[1], b, c.name, 'inner') + jack(g.windows[0], b, c.name);
      s += `<g class="inner"><path id="out-${c.name}" class="thin" stroke="var(--${c.name})" d="${line(g.unit[0], b, g.unit[1], b)} ${line(g.unit[1], b, g.windows[0], b).replace('M', 'L')}"/></g>`;
    });
    s += title(g.program, 'Your program', 26) + title(g.table, 'Import Address Table', 32) + title(g.unit, 'malloc-debug', 40) + title(g.windows, 'Windows', 34);
    calls.forEach((c) => { s += `<path class="shade" id="shade-${c.name}"/><path class="cable" id="cable-${c.name}" stroke="var(--${c.name})"/>`; });
    s += calls.map((c) => `<circle id="call-${c.name}" r="${down ? 8 : 10}" fill="#fff" stroke="var(--${c.name})" stroke-width="4" opacity="0"/>`).join('') + '</svg>';
    $('board').innerHTML = s;
    drawn = { g, down, line };
    place(plugged);
  }

  // How far the plugs are on their way from Windows (0) to malloc-debug (1)
  function place(far) {
    plugged = far;
    const { g, down, line } = drawn;
    calls.forEach((c, i) => {
      const t = Math.min(1, Math.max(0, far * 1.6 - i * 0.2)), lift = Math.sin(t * Math.PI) * (down ? 22 : -34);
      const end = g.windows[0] + (g.unit[0] - g.windows[0]) * t;
      const d = line(g.table[1], g.at[i], end, g.at[i] + lift, down ? 0 : 10 + 16 * t);
      $(`cable-${c.name}`).setAttribute('d', d); $(`shade-${c.name}`).setAttribute('d', d);
      const text = $(`to-${c.name}`), value = t > 0.5 ? c.own : c.windows;
      text.textContent = down ? `…${value.slice(-4)}` : value;
      text.setAttribute('class', t > 0.5 ? 'changed' : '');
    });
    $('board').firstChild.setAttribute('class', far ? '' : 'off');
  }

  function animate(ms, step) {
    if (calm.matches || document.hidden) { step(1); return Promise.resolve(); }
    return new Promise((done) => {
      const start = performance.now();
      (function frame(now) {
        const t = Math.min(1, Math.max(0, (now - start) / ms));
        step(t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2);
        if (t < 1) requestAnimationFrame(frame); else done();
      })(start);
    });
  }

  async function ring(name) {
    const mine = (ring[name] = (ring[name] || 0) + 1);
    const parts = [$(`cable-${name}`)], from = narrow.matches;
    if (debug.watching) parts.push($(`out-${name}`));
    const long = parts.map((p) => p.getTotalLength()), all = long.reduce((a, b) => a + b);
    await animate(debug.watching ? 900 : 600, (t) => {
      const dot = $(`call-${name}`);
      if (ring[name] !== mine || from !== narrow.matches) return;
      let left = t * all, k = 0;
      while (k < parts.length - 1 && left > long[k]) left -= long[k++];
      const p = parts[k].getPointAtLength(left);
      dot.setAttribute('cx', p.x); dot.setAttribute('cy', p.y); dot.setAttribute('opacity', t === 1 ? 0 : 1);
    });
  }

  // ---- What the visitor sees in words
  const say = (text) => { $('says').textContent = text; };
  function print(text, kind) {
    const line = document.createElement(kind === 'call' ? 'span' : 'b');
    if (/^(warning|memory leak)/.test(text)) line.className = 'bad';
    line.textContent = text + '\n';
    output.append(line);
    output.scrollTop = output.scrollHeight;
  }

  function show() {
    const list = $('blocks');
    const focus = document.activeElement?.dataset?.block;
    list.replaceChildren(...blocks.map((b) => {
      const at = debug.find(b.address), known = at >= 0, leak = known && debug.records[at].reported;
      const tile = document.createElement('button');
      tile.type = 'button'; tile.dataset.block = b.address;
      tile.className = `block${known ? '' : ' unseen'}${leak ? ' leak' : ''}`;
      tile.style.setProperty('--c', `var(--${b.by})`);
      tile.style.width = `${Math.round(84 + Math.log2(b.size) * 7)}px`;
      tile.setAttribute('aria-pressed', b === chosen);
      tile.title = b.address;
      tile.innerHTML = `…${b.address.slice(-5)}<small>${b.size} B, ${leak ? 'leaked' : known ? 'on the list' : 'not seen'}</small>`;
      tile.onclick = () => { chosen = b; show(); };
      return tile;
    }));
    if (!blocks.length) list.innerHTML = '<p>Nothing yet. malloc or calloc puts a block here.</p>';
    if (focus) list.querySelector(`[data-block="${focus}"]`)?.focus();
    for (const button of document.querySelectorAll('[data-call]')) button.disabled = playing || (!chosen && /realloc|free/.test(button.dataset.call));
    $('picked').textContent = chosen ? `Selected: …${chosen.address.slice(-5)}, ${chosen.size} bytes` : 'realloc and free use the block you select.';
    $('watch').textContent = debug.watching ? 'Stop and check' : 'Start watching';
    $('board').setAttribute('aria-label', `Your program calls malloc, calloc, realloc and free through its import table. ${debug.watching ? 'The calls go to malloc-debug, which passes them on to Windows.' : 'The calls go straight to Windows.'}`);
  }

  // ---- The part of Windows: hands out addresses
  function give(size) {
    const address = next.toString(16).toUpperCase().padStart(16, '0');
    next += Math.ceil((size + 16) / 16) * 16;
    return address;
  }

  function call(name, size, block = chosen) {
    const seen = debug.watching, short = block && `…${block.address.slice(-5)}`;
    const known = block && debug.find(block.address) >= 0;
    ring(name);
    if (name === 'malloc' || name === 'calloc') {
      const made = { address: give(size), size, by: name };
      print(name === 'malloc' ? `malloc(${size})` : `calloc(1, ${size})`, 'call');
      debug.allocated(made.address, size);
      blocks.push(made); chosen = made;
      say(seen ? `malloc-debug passed the call on and wrote down ${size} bytes.` : `${name} went straight to Windows. malloc-debug never saw this block.`);
    } else if (name === 'realloc') {
      const address = size ? give(size) : null;
      print(`realloc(${short}, ${size})`, 'call');
      debug.reallocated(block.address, size, address);
      if (address) { Object.assign(block, { address, size, by: 'realloc' }); chosen = block; } else { blocks.splice(blocks.indexOf(block), 1); chosen = blocks.at(-1) || null; }
      say(!seen ? 'The block moved, and malloc-debug never saw it.' : !known ? 'malloc-debug didn’t know the old block, so it warns. The new one is on the list.' : size ? 'The old block is crossed off, and the new one is on the list.' : 'Zero bytes means: free it. The block is crossed off.');
    } else {
      print(`free(${short})`, 'call');
      debug.freed(block.address);
      blocks.splice(blocks.indexOf(block), 1); chosen = blocks.at(-1) || null;
      say(!seen ? 'Freed without malloc-debug noticing.' : known ? 'Crossed off the list. This one can’t leak any more.' : 'malloc-debug never saw this block being made, so it warns. Windows still frees it.');
    }
    show();
  }

  async function toggle() {
    const mine = run, move = (t) => { if (mine === run) place(t); };
    $('watch').disabled = true;
    if (!debug.watching) {
      print('MallocDebug_Init()', 'call');
      debug.init();
      say('Four addresses in the table now point to malloc-debug.');
      show();
      await animate(1100, move);
    } else {
      print('MallocDebug_Done()', 'call');
      const before = debug.records.filter((r) => r.active && !r.reported).length;
      debug.done();
      say(before ? `The addresses are back, and ${before === 1 ? 'one block was' : `${before} blocks were`} never freed.` : 'The addresses are back. Everything new was freed.');
      show();
      await animate(900, (t) => move(1 - t));
    }
    if (mine === run) $('watch').disabled = playing;
  }

  function reset() {
    run++;
    debug = new MallocDebug((...lines) => lines.forEach((l) => print(l)));
    blocks.length = 0; chosen = null; next = 0x22A4D5A3C70;
    output.textContent = '';
    playing = $('watch').disabled = $('play').disabled = false;
    say('The four calls go straight to Windows. Allocate something, or start watching first.');
    draw(); place(0); show();
  }

  // The same calls as main() in IAT.c
  async function play() {
    reset();
    const mine = run, go = async (ms, what) => { if (mine === run) { what(); await wait(ms); } };
    playing = $('play').disabled = $('watch').disabled = true;
    show();
    await go(1900, toggle);
    await go(1900, () => { print('realloc(NULL, 100)', 'call'); ring('realloc'); const b = { address: give(100), size: 100, by: 'realloc' }; debug.reallocated(null, 100, b.address); blocks.push(b); chosen = b; say('realloc without an old block works like malloc: 100 bytes, written down.'); show(); });
    await go(1700, () => call('free'));
    await go(1700, () => call('malloc', 100));
    await go(1900, () => call('realloc', 0));
    await go(2200, () => { call('calloc', 100); say('This block is left behind on purpose.'); });
    await go(0, toggle);
    if (mine !== run) return;
    playing = $('play').disabled = $('watch').disabled = false;
    show();
  }

  $('watch').onclick = toggle;
  $('reset').onclick = reset;
  $('play').onclick = play;
  for (const button of document.querySelectorAll('[data-call]')) button.onclick = () => {
    const field = $('size'), least = button.dataset.call === 'realloc' ? 0 : 1, size = field.value.trim() === '' ? NaN : Number(field.value);
    if (button.dataset.call !== 'free' && !(Number.isInteger(size) && size >= least && size <= 4096)) { say(`Enter a whole number from ${least} to 4096.`); field.focus(); return; }
    call(button.dataset.call, size);
  };
  narrow.addEventListener('change', draw);
  reset();
})();
