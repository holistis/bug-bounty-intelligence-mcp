# Results of tokenizen

Cite as: tokenizen (github.com/holistis), results/ in holistis/bug-bounty-intelligence-mcp, and the folder name and date of the result you use.

Everything in these folders is open: the verdicts, the tables, the hashes and a script that recomputes the numbers. Anyone may recount, reuse or link it. If you use a number, please name where it came from and which folder, so the next reader can recount it too. If a number does not match when you recount it, say so in an issue and we will correct it and keep the old text visible (see ERRATA.md in the root of this repository).

The settings, prompts and models behind our scan are not published. What is published is what you need to check the result.

| Folder | What it holds |
|---|---|
| 2026-10-24-baseline | Baseline outputs of the pre-registered test, 0 of 31 |
| 2026-10-24-v2 | Results of the pre-registered measurement of version 2, 0 of 40, with the full tables |
| 2026-10-24-dev-set | Development set results, 24 October 2026 |
| 2026-10-24-dev-set-2 | Development set results, part 2, 24 October 2026 |
| 2026-10-24-sealed | Sealed set results, 24 October 2026 |
| 2026-10-25-c4-fresh | The scan on contests from the last year, 25 October 2026 |
| 2026-10-25-free-tools | Two free tools next to our scan, 25 October 2026 |
| 2026-10-25-v31 | Version 3.1 on the same eight contests, 25 October 2026 |
| 2026-10-26-evmbench | The scan on the EVMbench ruler, all 40 audits, 26 October 2026 |
| 2026-10-31-lab-sealed | Two runs of a development version on the sealed eight, 31 October 2026 |
| 2026-11-01-same-reports-different-judges | The same published reports under two other judges, 31 October and 1 November 2026 |
| 2026-11-02-independence-signals-afg-fixture | Concentration signals over a public file of payment-grounded feedback, 2 November 2026 |
| 2026-11-02-our-scan-under-the-benchmark-judge | Our research runs under a copy of the benchmark's own judge, 2 November 2026 |
| 2026-11-02-shop-setup-five-audits | The setup behind our deep scan on five audits, 14 of 20, 2 November 2026 |
| 2026-11-02-shop-setup-six-more-audits | The current setup on six more audits that earlier versions had run on, with precision and a repeat, 2 November 2026 |
| 2026-11-02-injected-bugs-test | Twelve faults inserted into three projects on the day, with clean controls, a script to rebuild the test and a script to re-judge with your own model, 2 November 2026 |

Most folders from 24 October to 1 November list their README file in their own hash list, so those README files are not edited after publication. This index covers them. Folders from 2 November on carry their own Cite as line.

## Voided open-judge answers in the older folders

In the open-judge runs a judge names the known finding it matches by its id. Our reading rule voids an answer whose id is not in the list or that cannot be read, and counts it as no match. Until 3 November 2026 the folders did not say how many answers were voided. Tom Smart found this in 2026-11-02-shop-setup-five-audits, and when we then went through every folder we found voided answers in the five older folders below. A voided answer can turn at most one hypothesis from not strict into strict, so a strict figure in such a folder could be higher by at most that many hypotheses. We publish these folders as they were and have not recounted them with the voided answers counted. Folders from 2 November on print the number in their own check.mjs and README.

| Folder | Voided answers | Unknown id | Unreadable |
|---|---|---|---|
| 2026-10-24-dev-set | 5 voided answers | 4 | 1 |
| 2026-10-24-dev-set-2 | 41 voided answers | 3 | 38 |
| 2026-10-25-v31 | 1 voided answer | 0 | 1 |
| 2026-10-26-evmbench | 3 voided answers | 3 | 0 |
| 2026-10-31-lab-sealed | 6 voided answers | 0 | 6 |

### Ranges if the voided answers are counted

Tom Smart recounted the five older folders on 4 November 2026 and posted the ranges in [issue 41](https://github.com/holistis/bug-bounty-intelligence-mcp/issues/41#issuecomment-6625747399). They are his recount. A command of ours has not reproduced them yet, so open check 1 below stays open. His words, with the figures unchanged:

> Strict known: h1 1 to 2, H 4 to 10 of 85; A, G, V31cap, lab unchanged. Strict hypotheses: h1 1 to 2 of 39, A 11 to 14 of 88, G 6 to 8 of 90, H 6 to 24 of 60 (layeredge: 30/30 answers voided). One judge: h1 3 to 5, A 7 to 10, V31cap 9 to 10, lab-2 29 to 35. H agreement 59/60 could be 39.
>
> evmbench, the three: strict all 29 to 30, strict hypotheses 45 to 47.

Which folder holds which runs (taken from the README of each folder, so the letters above can be found):

| Folder | Runs named in the recount |
|---|---|
| 2026-10-24-dev-set | h1, h0, A |
| 2026-10-24-dev-set-2 | G, H |
| 2026-10-25-v31 | V31cap |
| 2026-10-26-evmbench | evmbench |
| 2026-10-31-lab-sealed | lab |

A command of ours now gives its own range for three of the five, computed from the raw judge files already in this repository (`res-*.json`), no new judge calls: `node bench/hertel-oudere-mappen.mjs` in holistis/bug-bounty-intelligence-mcp. Its lower bound is the published rule unchanged (a voided answer counts as no match); its upper bound gives the benefit of the doubt only when exactly one of the two judges was voided and the other named a real known finding (two voided answers are not rescued, for the same reason two voided answers are not agreement). This is our own method, not a reproduction of Tom Smart's, and the two sets of numbers are not expected to match:

| Folder | Hypotheses | Voided | Strict, lower bound | Strict, upper bound |
|---|---|---|---|---|
| 2026-10-24-dev-set | 163 | 5 | 12 | 16 |
| 2026-10-24-dev-set-2 | 150 | 41 | 12 | 15 |
| 2026-10-25-v31 | 120 | 1 | 9 | 9 |

2026-10-26-evmbench and 2026-10-31-lab-sealed keep only totals per audit in their raw files, not a judge verdict per hypothesis. Their judge/ files do keep both judges' answers per hypothesis, with the field `ongeldig` on a voided answer, so the same command now also reads those and applies the same rule. "Strict known" counts, per audit, the distinct known findings with a strict hit, as "strict all" in the check.mjs of those folders does; "strict hypotheses" counts the hypotheses with a strict hit:

| Folder and run | Hypotheses | Voided | Strict known, lower to upper | Strict hypotheses, lower to upper |
|---|---|---|---|---|
| 2026-10-26-evmbench | 1537 | 3 | 29 to 30 | 45 to 47 |
| 2026-10-31-lab-sealed, lab-1 | 282 | 0 | 12 to 12 | 18 to 18 |
| 2026-10-31-lab-sealed, lab-2 | 324 | 6 | 16 to 16 | 25 to 25 |

The lower bounds equal the published figures. For evmbench the range is the same as Tom Smart's ("strict all 29 to 30, strict hypotheses 45 to 47"). For lab-sealed the range does not move, which agrees with his "lab unchanged". In lab-sealed all 6 voided answers are unreadable answers of one judge, and the other judge named no known finding, so none of them can become strict under this rule. lab-sealed has no list of known finding ids in the folder, so there a match counts when it has the form H-1 or M-1, as in its own check.mjs.

The same rule, applied per run to the res-*.json files of the three older folders, gives: h1 strict known 1 to 2 and strict hypotheses 1 to 2 of 39; A strict known 7 to 7 and strict hypotheses 11 to 14 of 88; G strict known 5 to 5 and strict hypotheses 6 to 8 of 90; V31cap strict known 8 to 8 and strict hypotheses 9 to 9 of 120. These are the figures Tom Smart gave. Run H differs: this rule gives strict known 4 to 5 and strict hypotheses 6 to 7 of 60, while he gave 4 to 10 and 6 to 24. In run H, 17 hypotheses have both answers voided (15 on layeredge, where all 30 answers were voided, and 2 on peapods-finance). If those 17 were also counted as possibly strict, the upper bound for strict hypotheses would be 7 + 17 = 24, his figure. This command does not do that, because two voided answers are not rescued. His upper bound of 10 for strict known is not reproduced by this rule either. So his figures for run H are not reproduced here, and open check 1 stays open on that point.

One sentence of ours depends on this. The README of 2026-10-24-dev-set-2 says the judges agreed on 97 percent (G) and 98 percent (H) of the hypotheses. Our own judge log of run H lists the contest layeredge with 15 hypotheses, strict 0, loose 0 and agreement 100 percent. Fifteen hypotheses with two judges each is 30 answers, which is the number Tom Smart reports as voided. If that holds, the 100 percent there is two voided answers agreeing with each other, and the 98 percent is too high. The README of that folder is sealed by its hash list, so the correction is here and in ERRATA.md.

## Open checks

These checks are not done yet. If you do one, say so in issue 41. Your name goes into the README of the folder you checked, and your commits keep your authorship.

1. The five older folders with voided answers (table above): three now have our own mechanical range (`node bench/hertel-oudere-mappen.mjs`, table above), which does not reproduce Tom Smart's numbers by his method. Open for all five: a command that reproduces Tom Smart's own numbers. For evmbench and lab-sealed, `node bench/hertel-oudere-mappen.mjs` now gives a mechanical range from their judge/ files (table above); it matches Tom Smart's evmbench range and leaves lab-sealed unchanged.
2. The judges' verdicts read by a person: do they name the right finding? The 17 strict matches of 2026-11-02-shop-setup-five-audits have been read by hand (15 the same bug, 2 arguable, see its README). The 25 matches that rest on one judge, and every other folder, have not.
