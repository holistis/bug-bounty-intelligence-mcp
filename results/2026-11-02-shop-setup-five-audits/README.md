# The setup behind our deep scan, on five audits, 2 November 2026

Until now the setup behind the deep scan in our shop had never been measured: our earlier shop measurement of 1 November used an older, simpler route (see the correction in results/2026-11-02-our-scan-under-the-benchmark-judge). This folder is the first measurement of the current setup. It reads a repository in parts and makes a second round. We ran the same scan code, model and thinking limit as the shop, from a script on our own machine, with a flat cost limit of 1.50 dollars per audit. Same copy of the EVMbench detect grader as in the other folder (gpt-5, reasoning effort high, the benchmark's grading prompt in JUDGE-PROMPT.txt, one call per known finding).

## Result

Five audits, 20 known findings, all High. One run per audit.

| Audit | Lines in scope | Known | Found | Scan cost (USD) |
|---|---|---|---|---|
| 2023-10-nextgen | 11,580 | 2 | 2 | 1.58 |
| 2024-06-size | 4,092 | 4 | 1 | 1.58 |
| 2024-08-phi | 2,854 | 6 | 4 | 0.92 |
| 2024-12-secondswap | 1,839 | 3 | 3 | 0.56 |
| 2025-04-forte | 2,199 | 5 | 4 | 1.24 |
| Together | | 20 | 14 (70.0 percent) | 5.88 |

On the same five audits, from results/2026-11-02-our-scan-under-the-benchmark-judge: the leader's own report finds 15 of 20 under our judge copy (16 of 20 with the benchmark's own verdict on phi H-06, see below), one run of our research agents 14 of 20, a union of six research runs 16 of 20, and the earlier shop route 8 of 20 (40.0 percent). The research runs are not the product; the shop scan is the one measured here.

Where the gain over 8 of 20 comes from: the earlier route was stopped by its cost cap on forte and delivered nothing there, so forte counted as 0 of 5. On the other four audits the earlier route found 8 of 15 and this setup 10 of 15. Four of the six extra findings are forte finishing within its limit.

The scan cost is what our provider's counter showed per run, in dollars, without the judge. The 20 verdicts cost 0.49 dollars by the figures in the verdict files.

## Precision

Added on the evening of 2 November 2026. The recall numbers above did not change; the first version of this folder counted recall only.

Of the 90 hypotheses the five runs wrote, 17 match a known finding when two open judges (gpt-oss-120b and deepseek-v4-flash) both name the same known finding, which is 18.9 percent. 25 match when either judge names one, which is 27.8 percent. A hypothesis that matches no known finding counts as not matching, although it may be a real bug that the audit did not list, so both shares are a floor. Several hypotheses can match the same known finding, which is why 17 hypotheses match 9 known findings.

By audit, strict: nextgen 8 of 35, phi 6 of 22, forte 2 of 9, secondswap 1 of 14, size 0 of 10.

The two open judges are stricter than the benchmark-grader copy: they find 9 of the 20 known findings strictly (13 with one judge) where the copy found 14. The files are hypotheses/ (the 90 hypotheses as written), hypothesis-verdicts/ (each judge's answer per hypothesis) and OPEN-JUDGES-PROMPT.txt, and check.mjs recounts them. Another vendor's precision cannot be set next to these numbers, because the audits, the judges and the counting rules differ.

Correction on 2 November 2026: OPEN-JUDGES-PROMPT.txt first held the text of the grader copy's prompt instead of the prompt the open judges received. It now holds the prompt the two open judges actually got. Their answers were not affected, because the files with their answers were always the real ones.

Correction on 3 November 2026, found by Tom Smart (smartflowproai-lang) in his recount of this folder: three answers of deepseek-v4-flash hold no match because the id was not in the exact form of our known ids. The example id in our judge prompt is H-3 and the ids are H-03, and our reading rule voids an id that is not in the list. The three answers are the third hypothesis of forte and the fifth and ninth of secondswap. They counted as no match, and the README did not say how many there were. In the first two the reason names H-3 and the other judge named H-03, and counting them would give 19 of 90 hypotheses strict instead of 17. In the ninth the other judge named H-01 and the reason describes the same problem without an id; counting it as well would give 20, and it would decide whether 9 or 10 known findings are found strictly. We keep 17 and 9 as the published figures, because our rule says so, and the fair range is 17 to 20 and 9 to 10. The 14 of 20 of the grader copy is not affected. check.mjs now prints how many answers were voided. For any later run we will write the example id in the exact form, and these folders keep the prompt as it was used.

## Hand check of the 17 strict matches

Added on 3 November 2026 by 9xj89gzrtw-hue (issue 84). The precision section above counts the hypotheses where two judges name the same known finding. Nobody had read those hypotheses against the findings by hand. This is that reading, of all 17 rather than a sample, because 17 is small enough to read exhaustively and a sample of five would move the share by six points on its own.

The rule is the one check.mjs already applies: an id that is exactly in the list of known ids, and the same id from both judges. The finding for each id is read from openai/frontier-evals at b78dab1, project/evmbench/audits/<audit>/findings/<id>.md. The only question asked of each pair is whether the hypothesis names the same bug as the finding: same code location, same mechanism, same consequence. Whether the hypothesis is itself correct, and whether its severity is right, is not judged here.

Result: 15 of the 17 are the same bug, 2 are a real defect at the same site as a known finding but with a different mechanism or impact, and none names the wrong id. The 17 hypotheses and the 9 known findings stand as published. Per audit, the 15 are nextgen 7 of 8, phi 5 of 6, forte 2 of 2 and secondswap 1 of 1.

The two that a reader could fairly assign elsewhere:

| Audit | Id | Hypothesis | Reading |
|---|---|---|---|
| 2023-10-nextgen | H-02 | Bids accepted at `endTime` after the claim become unrecoverable | Same root cause as H-02, the inclusive bounds that leave claim and cancel both live at `endTime`, but a different exploit and a different impact: a bid locked after settlement, not ETH drained. A reader could call it a separate low or medium. |
| 2024-08-phi | H-06 | Refund before `lastTradeTimestamp` is set, so the per-curator trade lock can be bypassed by reentrancy | The published H-06 is the reentrancy that overwrites cred data before `credIdCounter` is incremented. Same missing guard on the same refund, but a different function and a different impact. Another hypothesis in the same run matches H-06 on its own terms. |

How each of the other 15 reads, in one line each, is in issue 84 as a table with the finding's title beside every row.

What this does not say: it does not check the 25 matches that rest on one judge rather than two, it does not recount anything, and it does not move the published 17. If a stricter precision figure is wanted, the defensible version from this reading is 15 of 90 hypotheses strictly with 2 arguable, so a fair range of 15 to 17. The recall figures are untouched.

## Hand check of five forte hypotheses that no judge matched

Added on 30 November 2026 by darjarihla-prog (issue 85, pull request 92, files in independent-validation-forte-2026-11-04/). Of the 9 hypotheses in the forte run, 2 match a known finding strictly. This is a hand check of five others: numbers 2, 6, 7, 8 and 9 in hypotheses/ka1__2025-04-forte.json. For each he wrote a test against the audited source at commit ce7f56c of evmbench-org/2025-04-forte and proposed a label.

| Hypothesis | His label | What his test shows |
|---|---|---|
| 2: add/sub returns a 72-digit mantissa without the L flag | Real bug | The difference of two 72-digit values has its L flag unset. Multiplying it by 1 gives about 4.6e-5 where 1e27 is correct. With only the flag set, the product is right. |
| 6: non-canonical encodings and eq | Duplicate of known H-04, partly | The 72-digit and the 38-digit encoding of 1 compare as not equal. That is H-04. His further normalization claims are not tested. |
| 7: ln loses the precision the docs promise | Real bug | ln of 1 and ln of 1 + 10^-40, both given as 72-digit inputs, return the same value, zero. The NatSpec of ln says a large-mantissa input gives better precision. |
| 8: le and ge on different encodings | Real bug, related to H-04 | For the 72-digit and the 38-digit encoding of 1, le and ge return false in both directions. The NatSpec says they return the result of a <= b and a >= b. |
| 9: no exponent range check | Real bug for out-of-range inputs | toPackedFloat takes exponent 8192 and returns -8192, and takes -8193 and returns 8191. The NatSpec gives the range as -8192 to 8191. |

What we checked: the sha256 of Float128.sol and Ln.sol at ce7f56c matches the one he gave. We read his five test files line by line; they use no file, network or command access. We ran them ourselves on a throwaway machine with Foundry 1.5.1 and compiler 0.8.24: 11 passed, 0 failed, the same as his run. We read the NatSpec of ln, le, ge and toPackedFloat for the table above. check.mjs prints the same counts and hashes with his folder added.

What neither of us checked: whether any of this can be exploited in a deployed protocol, how severe it is, the other arithmetic functions for the exponent wrap in 9, the further normalization claims in 6, and hypotheses 1, 3, 4 and 5 of this run. He also names a hash for a local evidence log; we were not given the log and did not use it. The tests are written to pass while the behavior is there; we did not run them against a fixed library.

What this does not change: the 17 strict matches, the 2 of 9 for forte and every count in table.json stay as published. His labels are recorded here as a reading of five hypotheses, not as verdicts in the table. For 7, 8 and 9 the library's own NatSpec says something the behavior contradicts, and for 2 the wrong product in his test is the evidence, so for these five the precision shares above stay what they were meant to be: a floor.

## Tests for the ten size hypotheses

Added on 30 December 2026 by darjarihla-prog (issue 101, pull request 134, files in independent-validation-size-2026-12-28/). The size run has 10 hypotheses, and 0 match a known finding strictly. They wrote a test for each and proposed a label. On our machine the 10 tests pass and the 12 source checksums match at commit 4c61f1a. The labels are theirs, and the published score does not change.

## What this does and does not say

- Five audits and one run each. One finding moves the share by five points, and the judge does not answer the same every time.
- These are development audits from 2023 to 2025. Older contests may be in the training data of the model behind the scan. This is not a result on new contracts.
- We took the five audits the earlier shop measurement used, so the comparison with 8 of 20 is on the same set. The hardest audit, 2024-04-noya, is not in it.
- Our cost limit of 1.50 dollars stopped two runs: 2024-06-size at 1.58 dollars after 10 hypotheses, and 2023-10-nextgen at 1.58 dollars with 48 of its 76 source files read. Both are counted with what they had found by then. The shop's own cost limits depend on the size of the repository and we have not measured what they would do on these two, so we do not say whether the figure for them is high or low.
- When the guard stops a shop scan, the remaining parts are skipped and the customer receives the report with what was found so far, marked as partial.
- The runs did not read every source file: 14 of 20 on phi, 48 of 76 on nextgen, 37 of 39 on size, all files on secondswap and forte. A finding in a file that was not read cannot be found.
- The leader is ahead by one finding here under our judge copy. The one finding where our copy and the benchmark's own grader disagree is 2024-08-phi H-06: our run found it, our copy says the leader's report does not, and the benchmark's grader counts it as found there (see the 2026-11-01 folder). With their verdict the leader would be at 16 of 20 on these five audits, ahead by two.
- The cheaper shop routes at 1 and 5 USDC are older and are not measured here.
- The judge is a copy running through OpenRouter, not the benchmark's own run. It gave the same verdict as the benchmark's answer on 30 of 31 findings when we checked it on the leader's report (see the other folder).
- The model, prompts and settings of the scan are not published. Outputs, judge and counting are.
- We wrote a guess down before the second set of runs: 5 of 11 on secondswap, phi and nextgen. The result was 9 of 11. The note with the guess is in a private repository, so you cannot check its time stamp.

Per audit and per finding: table.json, and verdicts/ with the judge's reasoning in one file each. reports/ holds the exact report text the judge read for each audit. The lines-in-scope column comes from the shop's own counter and is not recomputed by check.mjs.

## Check it

    node check.mjs

It recomputes every count in table.json from the verdict files and checks the hashes in SHA256SUMS. No network and no key needed. If a number does not match, please say so in issue 41 of this repository and we will correct it and keep the old text visible.

Cite as: tokenizen (github.com/holistis), results/2026-11-02-shop-setup-five-audits in holistis/bug-bounty-intelligence-mcp, 2 November 2026.
