// diff-speed-01 entry: a faster drop-in for makefun-diff 1.0.0.
// run(input) returns exactly makefun-diff 1.0.0's diffPatch({ old, new }).
//
// How it is faster: the reference builds its edit script as linked lists of
// path/component objects, one allocation per search cell. This version keeps the
// same Myers search (same diagonals, same tie-break: the deletion when both
// candidates reach the same point, no edge pruning, snakes followed as far as
// they go) but on integer line ids in typed arrays: lines are interned once,
// the forward pass keeps only the furthest-x per diagonal plus a snapshot per
// depth, and the script is rebuilt by backtracking. No object is allocated in
// the search's inner loop.

const KEEP = '=';
const DELETE = '-';
const INSERT = '+';
const CONTEXT = 3;
const FORMAT = 'makefun-diff/1';

/** A text's lines, each with its "\n" (the last one without, when the text does not end in one). */
function tokenize(text) {
  const parts = text.split('\n');
  const lines = [];
  const last = parts.length - 1;
  for (let i = 0; i < last; i++) lines.push(`${parts[i]}\n`);
  if (parts[last] !== '') lines.push(parts[last]);
  return lines;
}

/**
 * The runs of the edit script of a into b: [{ kind, count }], in order.
 * a and b are Int32Array of interned line ids, the middle slices after the
 * common prefix and suffix have been stripped. Same rule as makefun-diff:
 * Myers's greedy search from the first lines, deletion preferred on a tie,
 * no move past either text's end, snakes followed to their end.
 */
function editRuns(a, b) {
  const n = a.length;
  const m = b.length;
  if (n === 0 && m === 0) return [];
  const maxD = n + m;
  const off = maxD + 1;
  // V holds, per diagonal, the old lines consumed after the snake (X), or -1
  // when the diagonal is unreachable at the depth that wrote it.
  const V = new Int32Array(2 * maxD + 3).fill(-1);
  const snaps = [];
  // Depth 0: the common prefix as a snake from (0, 0).
  let x = 0;
  let y = 0;
  while (x < n && y < m && a[x] === b[y]) {
    x++;
    y++;
  }
  V[off] = x;
  snaps.push(new Int32Array([x]));
  if (x >= n && y >= m) return x > 0 ? [{ kind: KEEP, count: x }] : [];
  for (let d = 1; d <= maxD; d++) {
    const snap = new Int32Array(2 * d + 1).fill(-1);
    let reached = false;
    let reachK = 0;
    for (let k = -d; k <= d; k += 2) {
      const prevDel = V[off + k - 1];
      const prevIns = V[off + k + 1];
      const canDel = prevDel !== -1 && prevDel < n;
      const canIns = prevIns !== -1 && prevIns - (k + 1) < m;
      if (!canDel && !canIns) continue;
      let xx;
      if (canDel && (!canIns || prevDel >= prevIns - 1)) xx = prevDel + 1;
      else xx = prevIns;
      let yy = xx - k;
      while (xx < n && yy < m && a[xx] === b[yy]) {
        xx++;
        yy++;
      }
      snap[k + d] = xx;
      V[off + k] = xx;
      if (xx >= n && yy >= m) {
        reached = true;
        reachK = k;
        break;
      }
    }
    snaps.push(snap);
    if (reached) return backtrack(a, b, snaps, d, reachK, n, m);
  }
  throw new Error('makefun-diff: the search ended without reaching both ends');
}

/** Rebuild the runs by walking back from (D, kFinal) through the snapshots. */
function backtrack(a, b, snaps, D, kFinal, n, m) {
  const steps = [];
  let k = kFinal;
  let x = snaps[D][k + D];
  for (let d = D; d >= 1; d--) {
    const prevSnap = snaps[d - 1];
    const xDel = prevSnap[k - 1 + (d - 1)];
    const xIns = prevSnap[k + 1 + (d - 1)];
    const canDel = xDel !== -1 && xDel < n;
    const canIns = xIns !== -1 && xIns - (k + 1) < m;
    let isDel;
    if (canDel && (!canIns || xDel >= xIns - 1)) isDel = true;
    else if (canIns) isDel = false;
    else throw new Error('makefun-diff: backtrack found no predecessor');
    let sx;
    if (isDel) sx = xDel + 1;
    else sx = xIns;
    const keep = x - sx;
    if (keep > 0) steps.push({ kind: KEEP, count: keep });
    steps.push({ kind: isDel ? DELETE : INSERT, count: 1 });
    x = isDel ? xDel : xIns;
    k = isDel ? k - 1 : k + 1;
  }
  const x0 = snaps[0][0];
  if (x0 > 0) steps.push({ kind: KEEP, count: x0 });
  steps.reverse();
  const runs = [];
  for (const s of steps) {
    const last = runs[runs.length - 1];
    if (last !== undefined && last.kind === s.kind) last.count += s.count;
    else runs.push({ kind: s.kind, count: s.count });
  }
  return runs;
}

/** A line as the patch writes it: its op, the line, a newline, and "%" on a line of its own when it had none. */
function written(op, line) {
  return line.endsWith('\n') ? `${op}${line}` : `${op}${line}\n%\n`;
}

/** makefun-diff 1.0.0's answer for one case's input. */
export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const a = tokenize(input.old);
  const b = tokenize(input.new);
  const n = a.length;
  const m = b.length;
  // Intern lines to ids so the search compares integers, not strings.
  const ids = new Map();
  const aId = new Int32Array(n);
  const bId = new Int32Array(m);
  for (let i = 0; i < n; i++) {
    const s = a[i];
    let id = ids.get(s);
    if (id === undefined) {
      id = ids.size;
      ids.set(s, id);
    }
    aId[i] = id;
  }
  for (let i = 0; i < m; i++) {
    const s = b[i];
    let id = ids.get(s);
    if (id === undefined) {
      id = ids.size;
      ids.set(s, id);
    }
    bId[i] = id;
  }
  // The common prefix, then the common suffix of what is left.
  let prefix = 0;
  while (prefix < n && prefix < m && aId[prefix] === bId[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && aId[n - 1 - suffix] === bId[m - 1 - suffix]) suffix++;
  const runs = [];
  if (prefix > 0) runs.push({ kind: KEEP, count: prefix });
  runs.push(...editRuns(aId.subarray(prefix, n - suffix), bId.subarray(prefix, m - suffix)));
  if (suffix > 0) runs.push({ kind: KEEP, count: suffix });

  // The change runs: each a stretch of deletions and insertions between two kept lines, at old line o and new line p.
  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (const r of runs) {
    if (r.kind === KEEP) {
      o += r.count;
      p += r.count;
      continue;
    }
    let c = changes[changes.length - 1];
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r.kind === DELETE) {
      c.dels += r.count;
      o += r.count;
      deleted += r.count;
    } else {
      c.ins += r.count;
      p += r.count;
      inserted += r.count;
    }
  }

  // The hunks: change runs at most 2 * CONTEXT kept lines apart share one.
  const hunks = [];
  for (const c of changes) {
    const h = hunks[hunks.length - 1];
    const prev = h !== undefined ? h[h.length - 1] : undefined;
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }
  const out = [`${FORMAT} old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (const h of hunks) {
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - CONTEXT);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(CONTEXT, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) out.push(written(KEEP, a[at]));
      for (let i = 0; i < c.dels; i++) out.push(written(DELETE, a[c.o + i]));
      for (let i = 0; i < c.ins; i++) out.push(written(INSERT, b[c.p + i]));
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) out.push(written(KEEP, a[at]));
  }
  return out.join('');
}
