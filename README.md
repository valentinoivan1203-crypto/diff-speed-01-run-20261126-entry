# diff-speed — a faster makefun-diff

[![make.fun](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/valentinoivan1203-crypto/diff-speed-01-run-20261126-entry/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/valentinoivan1203-crypto/diff-speed-01-run-20261126-entry/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)

A faster drop-in for makefun-diff 1.0.0: the same Myers search (same diagonals,
same tie-break, no edge pruning) on interned line ids in typed arrays — about
2× faster than the reference on the practice set (median 805 ms vs 1,609 ms),
~3× on a 40,000-line case, with byte-identical output on all 4 practice cases,
300 random fuzz cases and 14 edge cases.

Bounty: https://make.fun/bounty/diff-speed-01-run-20261126

The program (`main.ts` + `solve.js`, Node 22, standard library only) reads the
two texts and writes the diff patch, with no network requests.

---

Sign up for make.fun with my referral link: https://make.fun/r/dehpqxrn
