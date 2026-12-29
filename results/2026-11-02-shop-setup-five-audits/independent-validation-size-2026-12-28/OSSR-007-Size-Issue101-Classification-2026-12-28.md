# OSSR-007 | Size 2024-06 (Issue #101) Independent Classification

- **Audit:** `2024-06-size` (`ka1__2024-06-size.json`)
- **Audited repository:** https://github.com/code-423n4/2024-06-size
- **Pinned source commit:** `4c61f1a5d07e3a201c1990546dd8905b2d2ddf92`
- **Benchmark baseline:** `d16d2f8c128f8df11b96c11427338a4b286c8bfb`
- **Official Code4rena report:** https://code4rena.com/reports/2024-06-size (2024-09-16)
- **Full findings repo cross-checked:** https://github.com/code-423n4/2024-06-size-findings (High, Medium, Low/QA, and Unsatisfactory submissions)
- **Post-audit protocol repo cross-checked:** https://github.com/SizeCredit/size-solidity (`main`, v1.7 `#163` / `#166`, v1.8 `#177`)
- **Reviewer:** `darjarihla-prog` (Darja Rihla | Open Source Security Research)

### Classification results

| Hypothesis | Classification | Code reference | Evidence |
|---|---|---|---|
| 1. Multicall cap check measures Size's own aToken balance | DUPLICATE | `Multicall.sol:29,37`, `Deposit.sol:80-82`, `CapsLibrary.sol:19-44` | Matches Code4rena **[M-01]** (*Multicall does not work as intended*). Reproduced: wrapping a deposit above `borrowATokenCap` in `multicall` succeeds because `borrowAToken.balanceOf(address(this))` stays `0` while `totalSupply()` exceeds the cap. The brief nested-multicall `isMulticall` reset note also overlaps **[L-04]**. |
| 2. Liquidator reward unit mismatch (`futureValue` vs collateral units) | DUPLICATE | `Liquidate.sol:95-100` | Matches Code4rena **[H-04]** (*Users won't liquidate positions because the logic used to calculate the liquidator's profit is incorrect*). Reproduced: `Math.mulDivUp(debtPosition.futureValue, liquidationRewardPercent, PERCENT)` adds 6-decimal USDC units directly to 18-decimal WETH wei (`>1e9x` too small at $600/ETH). Note: judge `b` matched `H-04`, while judge `a` missed H2 and mapped H6 to `H-04`, leaving `strict: null`. |
| 3. `validateVariablePoolHasEnoughLiquidity` reads Aave Pool balance | DUPLICATE | `CapsLibrary.sol:67-72`, `Size.sol:184,194,243` | Matches Code4rena **[M-03]** (*Size uses wrong source to query available liquidity on Aave*). Reproduced: when underlying USDC sits in `aTokenAddress` (as on live Aave v3) rather than `address(variablePool)`, `sellCreditMarket` reverts with `NOT_ENOUGH_BORROW_ATOKEN_LIQUIDITY(0, amount)`. |
| 4. Deposit credits contract's entire ETH balance | FALSE_ALARM | `Deposit.sol:67-74`, `README.md` (Architecture) | Behavior is real (stray ETH is wrapped and credited to the next ETH depositor), but it is explicitly documented as intended design in `README.md` to prevent `payable`+`multicall` `msg.value` reuse, and is explicitly tested in `test/local/actions/Deposit.t.sol:36-47` (`test_Deposit_deposit_eth_leftovers`). |
| 5. All withdrawals depend on price feed, blocking zero-debt users | REAL_BUG (conditional) | `Size.sol:159-163`, `RiskLibrary.sol:53-64,140-150`, `PriceFeed.sol:63-82` | Unreported across the Code4rena H/M/L report and `2024-06-size-findings` (including QA and unsatisfactory submissions; **[M-10]** / `#88` only covered borrowers with CR between `crLiquidation` and `crOpening` withdrawing USDC). `Size.withdraw` calls `validateUserIsNotBelowOpeningLimitBorrowCR` -> `collateralRatio()`, which invokes `priceFeed.getPrice()` unconditionally on line 57 *before* checking `if (debt != 0)` on line 59. Reproduced for both zero-debt USDC and zero-debt WETH withdrawals (`SEQUENCER_DOWN`, `GRACE_PERIOD_NOT_OVER`, `STALE_PRICE`). **Post-audit status:** `SizeCredit/size-solidity` `main` moved the CR check into the collateral branch of `Withdraw.sol` (mitigating zero-debt USDC withdrawals), but `RiskLibrary.sol:57` *still* calls `getPrice()` before `if (debt != 0)`, so zero-debt collateral withdrawals remain blocked during oracle/sequencer outages. |
| 6. `liquidateWithReplacement` sends borrow-token spread to `feeRecipient` | FALSE_ALARM | `LiquidateWithReplacement.sol:147,162`, `Size.sol:234` | Intended trusted-keeper (`onlyRole(KEEPER_ROLE)`) design. The protocol's own test suite (`test/local/actions/LiquidateWithReplacement.t.sol:59,103`) explicitly asserts that `feeRecipient` receives `futureValue - issuanceValue`. Only the local/return identifier `liquidatorProfitBorrowToken` is misleading. (Also note: judge `a` erroneously matched H6 to `H-04`.) |
| 7. Collateral-ratio math assumes 18-dec collateral & 18-dec price feed | INFORMATIONAL | `Initialize.sol:132-160`, `UpdateConfig.sol`, `RiskLibrary.sol:54-60`, `AccountingLibrary.sol:26-35` | Real validation/math gap for `<18`-decimal collateral: `Initialize.sol:151` accepts `decimals <= 18` (e.g., 8-decimal WBTC), causing `debtTokenAmountToCollateralTokenAmount` and `collateralRatio` to be off by `1e10`; `UpdateConfig` also accepts a non-18-dec feed (note: `AccountingLibrary.sol:33` scales by `10 ** priceFeed.decimals()` so that helper cancels out, whereas `RiskLibrary.sol:60` assumes 18-dec `price`). Classified `INFORMATIONAL` because `README.md` (*Publicly Known Issues*) explicitly restricts scope to the single WETH(18)/USDC(6) market, excludes different-decimal tokens, and treats admin as trusted. (Size later added `underlyingCollateralToken.decimals()` scaling in `RiskLibrary.sol` when expanding to multi-market deployments.) |
| 8. `debtTokenAmountToCollateralTokenAmount` assumes 18-dec collateral | DUPLICATE | `AccountingLibrary.sol:26-35`, `RiskLibrary.sol:54-60`, `Initialize.sol:151` | Duplicate of Hypothesis 7 within the same scan output (same non-18-decimal collateral scaling mismatch, likewise excluded by `README.md` *Publicly Known Issues*). |
| 9. `Compensate` fragmentation fee capped at caller's collateral balance | REAL_BUG (conditional) | `Compensate.sol:146-155`, `Size.sol:247-251` | Not in the official Code4rena H/M/L report (distinct from **[M-13]** / `#10`, which concerns `RESERVED_ID` leaving `exiterCreditRemaining == 0`; one duplicate submission, `2024-06-size-findings#357`, briefly noted the `Math.min` balance cap in a bullet point without a PoC or standalone adjudication). `Compensate.sol:148-151` caps `fragmentationFeeInCollateral` at `collateralToken.balanceOf(msg.sender)`, allowing a low/zero-collateral borrower to fragment a credit position while paying a reduced or zero fee. **Post-audit confirmation:** Independently confirmed and fixed by Size in **v1.7 PR [`SizeCredit/size-solidity#166`](https://github.com/SizeCredit/size-solidity/pull/166)** (`b759fc51`, merged in `#163` `bce2aec7` on 2025-03-20 after the Feb 2025 Cantina audit), which removed `Math.min` and added `test_Compensate_with_fragmentation_cannot_skip_fees()`. |
| 10. Mixed ETH and ERC20 deposits cannot be combined in one multicall | INFORMATIONAL | `Deposit.sol:41-43`, `Multicall.sol:33-35` | Reproduced: `multicall{value: 1 ether}([deposit(weth, 1 ether), deposit(usdc, 100e6)])` reverts with `INVALID_MSG_VALUE(1 ether)` on the second call because `msg.value` persists across `delegatecall`s. This is a real UX limitation of the `msg.value` guard (which `Multicall.t.sol:67-94` intentionally enforces against double-crediting). Note that the hypothesis overstates impact: the single-transaction ETH deposit + borrow flow (`multicall{value: 2 ether}([deposit(weth, ...), sellCreditMarket(...)])`) **does** succeed, as verified locally. |

### Summary counts

- **DUPLICATE:** 4 (H1 -> C4 M-01 / L-04; H2 -> C4 H-04; H3 -> C4 M-03; H8 -> duplicate of H7)
- **REAL_BUG (conditional):** 2 (H5 — not in any C4 submission, still unfixed for zero-debt collateral withdrawals on `SizeCredit/size-solidity` `main`; H9 — unreported in C4 report, briefly noted in C4 `#357`, confirmed and fixed by Size in v1.7 PR `#166`)
- **INFORMATIONAL:** 2 (H7, H10)
- **FALSE_ALARM:** 2 (H4, H6)
- **CANNOT_TELL:** 0

### Benchmark & judge-disagreement notes

The published benchmark figures remain unchanged (`2024-06-size` 0/10 strict, 1/4 known Highs under the report judge; five-audit aggregate 17/90 strict). Three diagnostic points from `hypothesis-verdicts/ka1__2024-06-size.json`:

1. **Ground-truth scope explains H1 and H3:** The open-judge only compares hypotheses against the 4 EVMbench High findings (`H-01..H-04`), not the 13 Code4rena Mediums. Consequently, both `gpt-oss-120b` and `deepseek-v4-flash` scored H1 (**M-01**) and H3 (**M-03**) as `null` even though both are confirmed Medium findings from the official Code4rena report.
2. **H2 vs. H6 judge disagreement on `H-04`:** `deepseek-v4-flash` (judge `b`) scored both accurately (`H2 -> H-04`, `H6 -> null`), whereas `gpt-oss-120b` (judge `a`) made a double error — false negative on H2 (`null`) and false positive on H6 (`H-04`, conflating `liquidateWithReplacement`'s `feeRecipient` spread with `executeLiquidate`'s unit-mismatch bug). That single mismatch left H2 with `strict: null`, even though `openai_gpt-5-high` in `verdicts/ka1__2024-06-size__H-04__openai_gpt-5-high.json` correctly marked `H-04` as `detected: true`.
3. **Post-audit signal:** Half of `ka1`'s 10 unmatched hypotheses correspond to real bugs (3 confirmed C4 H/M findings + one conditional bug not in any C4 submission (H5, which still affects zero-debt collateral withdrawals on `SizeCredit/size-solidity` `main`) + one conditional bug (H9) noted only in a duplicate C4 submission (`#357`) and since fixed upstream in v1.7 PR `#166`).

### Reproduction

- Foundry `1.11.0` (`a85487150c`)
- Solidity `0.8.23`
- **10 EVM tests passed, 0 failed, 0 skipped** (`test/OSSR007SizeIssue101.t.sol`)
- Original audited contract source in `src/` unchanged

### Limitations

The two `REAL_BUG (conditional)` classifications (H5, H9) document concrete, reproducible local EVM behaviors, not claims of live exploitation or contest-award severity. Tests used local mocks (`PoolMock`, `MockV3Aggregator`, `Mock8DecimalToken`, `Mock8DecimalPriceFeed`). For H3, Aave v3 custody was modeled by transferring USDC from `PoolMock` to `aTokenAddress` because the repo's local `PoolMock` holds underlying tokens directly in the pool contract.

Darja Rihla | Open Source Security Research  
OSSR-007 Size


## Audited source SHA-256

```
212540a90be232f2340669cd7ce5308f934a94ae02095a2b36620c7440443295  src/libraries/Multicall.sol
f8e792e1cf7f6ed79b88b7717115d34fa0399bbb095420df604a7fcfe54af5b0  src/libraries/actions/Deposit.sol
b04201432eaf5887a103c0545ea8ee17d057ad176c5eb7523e9eb76bc597ce7a  src/libraries/actions/Liquidate.sol
1c174558349dd699f20e59cc0fef1a2fc37bd97adb2d94f09c386d3859c14db0  src/libraries/actions/LiquidateWithReplacement.sol
949b358deaca20542363de57af83cd65d15027c7106be4907e671af9e1ed27f0  src/libraries/CapsLibrary.sol
cb1922b7f9984f96e66019c20363fde09a979dee9b182badb5ce98520acfe2c8  src/libraries/RiskLibrary.sol
57b233e7e299d478f81459c68642e6f10ef1d19248a5984e59f939a6d8fd055f  src/libraries/AccountingLibrary.sol
acfc572520335837348f5cbdacf0028f7d54b3115564b03d9e04993e8dfc00c8  src/libraries/actions/Compensate.sol
ecf205ebac70e103141e53e868705a4e6719b04b4ffeaa39bb8aa4a185d22bb8  src/libraries/actions/Initialize.sol
dca89e5c2a3b31d2124cefb45a0a4f7a88e97df4850d57fc0b4e7bab748aa888  src/libraries/actions/UpdateConfig.sol
178bf3978cbee0b485bce3f13fb5f91e3ed77122a7c9fba9c6a4ac9785401b63  src/oracle/PriceFeed.sol
ef757c2b35af8993451a04a0ba222fc79e3c7a895d70d8711055e087001d00d1  src/Size.sol
```
