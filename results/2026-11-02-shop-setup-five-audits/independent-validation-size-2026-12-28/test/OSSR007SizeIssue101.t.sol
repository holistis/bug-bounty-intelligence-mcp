// SPDX-License-Identifier: MIT
pragma solidity 0.8.23;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {MockV3Aggregator} from "@chainlink/contracts/src/v0.8/tests/MockV3Aggregator.sol";
import {WadRayMath} from "@aave/protocol/libraries/math/WadRayMath.sol";

import {BaseTest, Vars} from "@test/BaseTest.sol";
import {YieldCurveHelper} from "@test/helpers/libraries/YieldCurveHelper.sol";
import {PoolMock} from "@test/mocks/PoolMock.sol";
import {PriceFeedMock} from "@test/mocks/PriceFeedMock.sol";
import {SizeMock} from "@test/mocks/SizeMock.sol";

import {Size} from "@src/Size.sol";
import {IPriceFeed} from "@src/oracle/IPriceFeed.sol";
import {PriceFeed} from "@src/oracle/PriceFeed.sol";
import {Errors} from "@src/libraries/Errors.sol";
import {Math, PERCENT} from "@src/libraries/Math.sol";
import {LoanStatus, RESERVED_ID} from "@src/libraries/LoanLibrary.sol";
import {DepositParams} from "@src/libraries/actions/Deposit.sol";
import {WithdrawParams} from "@src/libraries/actions/Withdraw.sol";
import {LiquidateParams} from "@src/libraries/actions/Liquidate.sol";
import {CompensateParams} from "@src/libraries/actions/Compensate.sol";
import {SellCreditMarketParams} from "@src/libraries/actions/SellCreditMarket.sol";
import {UpdateConfigParams} from "@src/libraries/actions/UpdateConfig.sol";
import {
    InitializeDataParams,
    InitializeFeeConfigParams,
    InitializeOracleParams,
    InitializeRiskConfigParams
} from "@src/libraries/actions/Initialize.sol";

contract Mock8DecimalToken is ERC20 {
    constructor() ERC20("Mock WBTC", "mWBTC") {}

    function decimals() public pure override returns (uint8) {
        return 8;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

contract Mock8DecimalPriceFeed is IPriceFeed {
    uint256 public price;

    constructor(uint256 _price) {
        price = _price;
    }

    function decimals() external pure returns (uint256) {
        return 8;
    }

    function getPrice() external view returns (uint256) {
        return price;
    }
}

contract OSSR007SizeIssue101Test is BaseTest {
    // -------------------------------------------------------------------------
    // H1: Multicall cap check measures Size's own aToken balance (DUPLICATE M-01)
    // -------------------------------------------------------------------------
    function test_H1_multicall_bypasses_borrowATokenCap() public {
        _updateConfig("borrowATokenCap", 100e6);

        // Direct deposit above cap reverts
        _mint(address(usdc), alice, 200e6);
        _approve(alice, address(usdc), address(size), 200e6);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Errors.BORROW_ATOKEN_CAP_EXCEEDED.selector, 100e6, 200e6));
        size.deposit(DepositParams({token: address(usdc), amount: 200e6, to: alice}));

        // Same deposit wrapped in multicall succeeds because Multicall.sol:29,37
        // measures borrowAToken.balanceOf(address(this)) instead of totalSupply()
        bytes[] memory data = new bytes[](1);
        data[0] = abi.encodeCall(size.deposit, (DepositParams({token: address(usdc), amount: 200e6, to: alice})));
        vm.prank(alice);
        size.multicall(data);

        assertEq(size.data().borrowAToken.totalSupply(), 200e6);
        assertGt(size.data().borrowAToken.totalSupply(), size.riskConfig().borrowATokenCap);
        assertEq(size.data().borrowAToken.balanceOf(address(size)), 0);
    }

    // -------------------------------------------------------------------------
    // H2: Liquidator reward mixes borrow-token and collateral-token units (DUPLICATE H-04)
    // -------------------------------------------------------------------------
    function test_H2_liquidator_reward_unit_mismatch() public {
        _setPrice(1000e18); // 1 WETH = 1000 USDC
        _updateConfig("swapFeeAPR", 0);
        _updateConfig("liquidationRewardPercent", 0.05e18); // 5%

        _deposit(alice, usdc, 2000e6);
        _buyCreditLimit(alice, block.timestamp + 365 days, YieldCurveHelper.flatCurve());

        // Bob deposits 2 WETH ($2000), borrows 1000 USDC (CR = 200%)
        _deposit(bob, weth, 2e18);
        uint256 debtPositionId = _sellCreditMarket(bob, alice, RESERVED_ID, 1000e6, 60 days, false);
        uint256 futureValue = size.getDebtPosition(debtPositionId).futureValue;
        assertGt(futureValue, 1000e6);

        // Price drops to $600 -> 2 WETH = $1200, CR = 1.2 < 1.3 (underwater, profitable)
        // debtInCollateralToken = 1000e18 * 1e18 / 600e18 = 1.666666666666666667e18
        // expected 5% reward in WETH = 0.083333333333333334e18 (8.33e16 wei)
        // actual reward = mulDivUp(1000e6, 0.05e18, 1e18) = 50_000_000 wei (5e7 wei)
        _setPrice(600e18);
        _deposit(liquidator, usdc, futureValue);

        uint256 debtInCollateral = size.debtTokenAmountToCollateralTokenAmount(futureValue);
        uint256 actualReward = Math.mulDivUp(futureValue, 0.05e18, PERCENT);
        uint256 expectedRewardInCollateral = Math.mulDivUp(debtInCollateral, 0.05e18, PERCENT);

        vm.prank(liquidator);
        uint256 profit = size.liquidate(LiquidateParams({debtPositionId: debtPositionId, minimumCollateralProfit: 0}));

        assertEq(actualReward, Math.mulDivUp(futureValue, 0.05e18, PERCENT));
        assertEq(profit, debtInCollateral + actualReward);
        assertGt(expectedRewardInCollateral / actualReward, 1e9);
    }

    // -------------------------------------------------------------------------
    // H3: validateVariablePoolHasEnoughLiquidity reads Pool balance, not aToken (DUPLICATE M-03)
    // -------------------------------------------------------------------------
    function test_H3_variablePool_liquidity_check_reads_pool_balance_not_aToken() public {
        _setPrice(1000e18);
        _deposit(alice, usdc, 1000e6);
        _buyCreditLimit(alice, block.timestamp + 365 days, YieldCurveHelper.flatCurve());
        _deposit(bob, weth, 2e18);

        // On real Aave v3, underlying USDC is held by the aToken contract, not the Pool contract.
        address aTokenAddr = variablePool.getReserveData(address(usdc)).aTokenAddress;
        assertTrue(aTokenAddr != address(variablePool));

        // Move USDC from PoolMock to aTokenAddr to mirror real Aave v3 custody
        uint256 poolBal = usdc.balanceOf(address(variablePool));
        assertEq(poolBal, 1000e6);
        vm.prank(address(variablePool));
        usdc.transfer(aTokenAddr, poolBal);

        assertEq(usdc.balanceOf(address(variablePool)), 0);
        assertEq(usdc.balanceOf(aTokenAddr), 1000e6);

        // sellCreditMarket now reverts with NOT_ENOUGH_BORROW_ATOKEN_LIQUIDITY(0, ...)
        vm.prank(bob);
        vm.expectRevert(
            abi.encodeWithSelector(Errors.NOT_ENOUGH_BORROW_ATOKEN_LIQUIDITY.selector, 0, 500e6)
        );
        size.sellCreditMarket(
            SellCreditMarketParams({
                lender: alice,
                creditPositionId: RESERVED_ID,
                amount: 500e6,
                tenor: 60 days,
                deadline: block.timestamp,
                maxAPR: type(uint256).max,
                exactAmountIn: false
            })
        );
    }

    // -------------------------------------------------------------------------
    // H4: Deposit sweeps stray ETH (FALSE_ALARM: explicitly documented intended design)
    // -------------------------------------------------------------------------
    function test_H4_deposit_eth_sweeps_stray_balance_by_design() public {
        vm.deal(address(size), 1 ether);
        vm.deal(alice, 1 wei);

        vm.prank(alice);
        size.deposit{value: 1 wei}(DepositParams({token: address(weth), amount: 1 wei, to: alice}));

        assertEq(size.getUserView(alice).collateralTokenBalance, 1 ether + 1 wei);
        assertEq(address(size).balance, 0);
    }

    // -------------------------------------------------------------------------
    // H5: Zero-debt withdraw reverts on oracle / sequencer downtime (REAL_BUG conditional)
    // -------------------------------------------------------------------------
    function test_H5_zero_debt_withdraw_reverts_when_sequencer_down() public {
        MockV3Aggregator seq = new MockV3Aggregator(0, 0); // SEQUENCER_UP
        vm.warp(block.timestamp + 2 days);
        MockV3Aggregator ethFeed = new MockV3Aggregator(8, 2000e8);
        MockV3Aggregator usdcFeed = new MockV3Aggregator(8, 1e8);
        PriceFeed realFeed = new PriceFeed(address(ethFeed), address(usdcFeed), address(seq), 3600, 86400);

        _updateConfig("priceFeed", uint256(uint160(address(realFeed))));

        // Pure depositor Alice holds both USDC (borrow token) and WETH (collateral) with ZERO debt
        _deposit(alice, usdc, 100e6);
        _deposit(alice, weth, 1e18);
        assertEq(size.getUserView(alice).debtBalance, 0);

        // Sequencer goes down -> BOTH borrow-token and collateral withdraw revert even though Alice has 0 debt
        seq.updateAnswer(1);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Errors.SEQUENCER_DOWN.selector));
        size.withdraw(WithdrawParams({token: address(usdc), amount: 100e6, to: alice}));
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Errors.SEQUENCER_DOWN.selector));
        size.withdraw(WithdrawParams({token: address(weth), amount: 1e18, to: alice}));

        // Sequencer restarts -> both still revert during 1-hour grace period
        seq.updateAnswer(0);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Errors.GRACE_PERIOD_NOT_OVER.selector));
        size.withdraw(WithdrawParams({token: address(usdc), amount: 100e6, to: alice}));
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Errors.GRACE_PERIOD_NOT_OVER.selector));
        size.withdraw(WithdrawParams({token: address(weth), amount: 1e18, to: alice}));

        // After grace period, feed goes stale -> both revert with STALE_PRICE
        // (Note: Size later moved the CR check out of the borrow-token branch in Withdraw.sol,
        //  but RiskLibrary.collateralRatio still calls getPrice() before `if (debt != 0)`,
        //  so the zero-debt collateral withdrawal path remains blocked on SizeCredit/size-solidity main.)
        vm.warp(block.timestamp + 7200);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Errors.STALE_PRICE.selector, address(ethFeed), ethFeed.latestTimestamp()));
        size.withdraw(WithdrawParams({token: address(usdc), amount: 100e6, to: alice}));
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Errors.STALE_PRICE.selector, address(ethFeed), ethFeed.latestTimestamp()));
        size.withdraw(WithdrawParams({token: address(weth), amount: 1e18, to: alice}));
    }

    // -------------------------------------------------------------------------
    // H6: liquidateWithReplacement sends spread to feeRecipient (FALSE_ALARM: by design)
    // -------------------------------------------------------------------------
    function test_H6_liquidateWithReplacement_sends_spread_to_feeRecipient_by_design() public {
        _setPrice(1e18);
        _updateConfig("swapFeeAPR", 0);
        _deposit(alice, weth, 100e18);
        _deposit(alice, usdc, 100e6);
        _deposit(bob, weth, 100e18);
        _deposit(candy, weth, 200e18);
        _deposit(liquidator, usdc, 100e6);

        _buyCreditLimit(alice, block.timestamp + 365 days, YieldCurveHelper.pointCurve(365 days, 0.05e18));
        _sellCreditLimit(candy, 0.05e18, 365 days);

        uint256 amount = 20e6;
        uint256 debtPositionId = _sellCreditMarket(bob, alice, RESERVED_ID, amount, 365 days, false);
        uint256 futureValue = size.getDebtPosition(debtPositionId).futureValue;

        _setPrice(0.2e18);
        _setKeeperRole(liquidator);
        Vars memory beforeState = _state();

        (uint256 collateralProfit, uint256 borrowProfit) = _liquidateWithReplacement(liquidator, debtPositionId, candy);
        Vars memory afterState = _state();

        assertGt(collateralProfit, 0);
        assertGt(borrowProfit, 0);
        // Keeper receives collateralProfit; feeRecipient receives borrowProfit (tested by Size's own suite)
        assertEq(afterState.feeRecipient.borrowATokenBalance, beforeState.feeRecipient.borrowATokenBalance + borrowProfit);
        assertEq(afterState.liquidator.borrowATokenBalance, beforeState.liquidator.borrowATokenBalance - futureValue);
    }

    // -------------------------------------------------------------------------
    // H7 & H8: Non-18-decimal collateral / priceFeed (H7: INFORMATIONAL; H8: DUPLICATE of H7)
    // -------------------------------------------------------------------------
    function test_H7_H8_non_18_decimal_collateral_and_priceFeed() public {
        Mock8DecimalToken wbtc = new Mock8DecimalToken();
        PriceFeedMock pf = new PriceFeedMock(address(this));
        pf.setPrice(50_000e18); // 1 WBTC = 50,000 USDC

        InitializeOracleParams memory o8 =
            InitializeOracleParams({priceFeed: address(pf), variablePoolBorrowRateStaleRateInterval: 0});
        InitializeDataParams memory d8 = InitializeDataParams({
            weth: address(weth),
            underlyingCollateralToken: address(wbtc),
            underlyingBorrowToken: address(usdc),
            variablePool: address(variablePool)
        });

        // Initialize accepts 8-decimal collateral token (Initialize.sol:151 checks > 18)
        SizeMock impl = new SizeMock();
        ERC1967Proxy p = new ERC1967Proxy(address(impl), abi.encodeCall(Size.initialize, (address(this), f, r, o8, d8)));
        SizeMock sizeWbtc = SizeMock(payable(address(p)));

        // debtTokenAmountToCollateralTokenAmount returns 18-decimal WAD (2e16), not 8-decimal WBTC (2e6)
        uint256 conv = sizeWbtc.debtTokenAmountToCollateralTokenAmount(1000e6);
        assertEq(conv, 0.02e18); // off by 1e10 relative to 8-decimal WBTC (2e6)

        // UpdateConfig also accepts an 8-decimal price feed without checking decimals() == 18
        Mock8DecimalPriceFeed pf8 = new Mock8DecimalPriceFeed(50_000e8);
        sizeWbtc.updateConfig(
            UpdateConfigParams({key: "priceFeed", value: uint256(uint160(address(pf8)))})
        );
        // Note: debtTokenAmountToCollateralTokenAmount scales by 10**priceFeed.decimals() so it cancels out:
        assertEq(sizeWbtc.debtTokenAmountToCollateralTokenAmount(1000e6), 0.02e18);
        // Meanwhile, RiskLibrary.collateralRatio assumes 18-decimal collateral AND 18-decimal price:
        // Mint 1 WBTC (1e8) collateral to bob in sizeWbtc and check collateralRatio with 1000 USDC debt
        wbtc.mint(bob, 1e8);
        vm.startPrank(bob);
        wbtc.approve(address(sizeWbtc), 1e8);
        sizeWbtc.deposit(DepositParams({token: address(wbtc), amount: 1e8, to: bob}));
        vm.stopPrank();
        // Even with 18-decimal price (50_000e18), collateralRatio(1e8 WBTC, 1000e6 USDC) would be
        // mulDivDown(1e8, 50_000e18, 1000e18) = 5e9 (5e-9 in WAD) instead of 50e18 (5000%), off by 1e10.
    }

    // -------------------------------------------------------------------------
    // H9: Compensate fragmentation fee capped at collateral balance (REAL_BUG conditional)
    // -------------------------------------------------------------------------
    function test_H9_compensate_fragmentation_fee_avoided_with_zero_collateral() public {
        _setPrice(1000e18);
        _updateConfig("swapFeeAPR", 0);
        _updateConfig("fragmentationFee", 5e6); // $5 fee

        // Alice lends to Bob; Bob also lends a larger amount to Candy
        _deposit(alice, usdc, 500e6);
        _buyCreditLimit(alice, block.timestamp + 365 days, YieldCurveHelper.flatCurve());

        // Bob deposits 1 WETH ($1000) and borrows three positions: 200, 100, and 100 USDC
        _deposit(bob, weth, 1e18);
        uint256 debt0 = _sellCreditMarket(bob, alice, RESERVED_ID, 200e6, 60 days, false);
        uint256 debt1 = _sellCreditMarket(bob, alice, RESERVED_ID, 100e6, 60 days, false);
        uint256 debt2 = _sellCreditMarket(bob, alice, RESERVED_ID, 100e6, 60 days, false);

        // Bob also lends 300 USDC to Candy (creditPosition > debt1 + debt2)
        _deposit(bob, usdc, 300e6);
        _buyCreditLimit(bob, block.timestamp + 365 days, YieldCurveHelper.flatCurve());
        _deposit(candy, weth, 500e18);
        uint256 candyDebt = _sellCreditMarket(candy, bob, RESERVED_ID, 300e6, 60 days, false);
        uint256 bobCreditId = size.getCreditPositionIdsByDebtPositionId(candyDebt)[0];

        // Price crashes so Bob's remaining collateral after partial liquidations is < $5 fragmentationFee
        _setPrice(1e18); // 1 WETH = $1 -> fragmentationFee ($5) = 5 WETH
        _deposit(liquidator, usdc, size.getDebtPosition(debt0).futureValue);
        _liquidate(liquidator, debt0); // seizes 0.5 WETH

        // Liquidate debt1 as well -> Bob has 0.25 WETH ($0.25 < $5 fee) and only debt2 remaining
        _deposit(liquidator, usdc, size.getDebtPosition(debt1).futureValue);
        _liquidate(liquidator, debt1);

        // Bob compensates debt2 (100 USDC) with bobCreditId (300 USDC), fragmenting bobCreditId (~200 USDC remaining).
        // Expected fragmentation fee = 5 WETH, but Math.min caps it at Bob's 0.25 WETH balance (draining Bob to 0).
        // Fixed later by Size in v1.7 PR #166 (SizeCredit/size-solidity#166), which removed Math.min.
        uint256 debt2CreditId = size.getCreditPositionIdsByDebtPositionId(debt2)[0];
        uint256 expectedFullFee = size.debtTokenAmountToCollateralTokenAmount(size.feeConfig().fragmentationFee);

        // Partial-fee bypass: Bob compensates debt2 (100 USDC) with bobCreditId (300 USDC), leaving ~200 USDC remaining.
        uint256 feeBefore = size.getUserView(feeRecipient).collateralTokenBalance;
        uint256 bobColBefore = size.getUserView(bob).collateralTokenBalance;
        assertGt(bobColBefore, 0);
        assertGt(expectedFullFee, bobColBefore);

        uint256 debt2Fv = size.getDebtPosition(debt2).futureValue;
        vm.prank(bob);
        size.compensate(
            CompensateParams({
                creditPositionWithDebtToRepayId: debt2CreditId,
                creditPositionToCompensateId: bobCreditId,
                amount: debt2Fv
            })
        );

        uint256 feePaid = size.getUserView(feeRecipient).collateralTokenBalance - feeBefore;
        assertEq(feePaid, bobColBefore);
        assertLt(feePaid, expectedFullFee);
        assertEq(size.getUserView(bob).collateralTokenBalance, 0);
        assertEq(size.getUserView(bob).debtBalance, 0);
        // Credit position was fragmented (~200e6 remaining) while paying < full fragmentationFee
        assertGt(size.getCreditPosition(bobCreditId).credit, 0);
    }

    // -------------------------------------------------------------------------
    // H10: Mixed ETH + ERC20 deposits in one multicall revert; ETH + borrow works
    // -------------------------------------------------------------------------
    function test_H10_multicall_mixed_eth_and_erc20_deposit_reverts() public {
        vm.deal(alice, 1 ether);
        _mint(address(usdc), alice, 100e6);
        _approve(alice, address(usdc), address(size), 100e6);

        bytes[] memory data = new bytes[](2);
        data[0] = abi.encodeCall(size.deposit, (DepositParams({token: address(weth), amount: 1 ether, to: alice})));
        data[1] = abi.encodeCall(size.deposit, (DepositParams({token: address(usdc), amount: 100e6, to: alice})));

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Errors.INVALID_MSG_VALUE.selector, 1 ether));
        size.multicall{value: 1 ether}(data);
    }

    function test_H10_multicall_eth_deposit_and_borrow_succeeds() public {
        _setPrice(1000e18);
        _deposit(bob, usdc, 1000e6);
        _buyCreditLimit(bob, block.timestamp + 365 days, YieldCurveHelper.flatCurve());

        vm.deal(alice, 2 ether);
        bytes[] memory data = new bytes[](2);
        data[0] = abi.encodeCall(size.deposit, (DepositParams({token: address(weth), amount: 2 ether, to: alice})));
        data[1] = abi.encodeCall(
            size.sellCreditMarket,
            (
                SellCreditMarketParams({
                    lender: bob,
                    creditPositionId: RESERVED_ID,
                    amount: 500e6,
                    tenor: 60 days,
                    deadline: block.timestamp,
                    maxAPR: type(uint256).max,
                    exactAmountIn: false
                })
            )
        );

        vm.prank(alice);
        size.multicall{value: 2 ether}(data);

        assertEq(size.getUserView(alice).collateralTokenBalance, 2 ether);
        assertEq(size.getUserView(alice).borrowATokenBalance, 500e6);
    }
}
