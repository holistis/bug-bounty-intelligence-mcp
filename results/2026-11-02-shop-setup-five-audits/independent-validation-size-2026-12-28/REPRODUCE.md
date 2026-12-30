# OSSR-007 | Size 2024-06 reproduction

Original repository:
https://github.com/code-423n4/2024-06-size

Pinned source commit:
4c61f1a5d07e3a201c1990546dd8905b2d2ddf92

Solidity compiler: 0.8.23
Foundry: 1.11.0

## Reproduction

1. Clone the original Size audit repository and initialize submodules:
   ```bash
   git clone https://github.com/code-423n4/2024-06-size.git
   cd 2024-06-size
   git checkout 4c61f1a5d07e3a201c1990546dd8905b2d2ddf92
   git submodule update --init --recursive --depth 1
   ```
2. Copy `test/OSSR007SizeIssue101.t.sol` into `2024-06-size/test/`.
3. Execute:
   ```bash
   forge test --match-path test/OSSR007SizeIssue101.t.sol -vv
   ```

Expected result: 10 tests pass, 0 failed, 0 skipped.

These tests reproduce observed contract behavior for classification purposes.
No changes to the original Solidity source in `src/` are required.
