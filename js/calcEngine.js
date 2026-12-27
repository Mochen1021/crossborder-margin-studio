(function (root, factory) {
  'use strict';

  var engine = factory();

  if (root) {
    root.MarginStudio = root.MarginStudio || {};
    root.MarginStudio.CalcEngine = engine;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = engine;
  }
}(
  typeof window !== 'undefined'
    ? window
    : (typeof globalThis !== 'undefined' ? globalThis : this),
  function () {
    'use strict';

    // All monetary calculations use RMB per unit unless explicitly marked
    // as foreign currency or shipment totals. Rates are decimal fractions.
    var MAX_INPUT = Number.MAX_SAFE_INTEGER || 9007199254740991;
    var MIN_FX_RATE = 0.010001;
    var EPSILON = Number.EPSILON || 2.220446049250313e-16;

    var FX_SHIFTS = [-0.06, -0.03, 0, 0.03, 0.06];
    var REBATE_SCENARIOS = [0.13, 0.09, 0.06, 0.03, 0];
    var FREIGHT_SHIFTS = [-0.20, -0.10, 0, 0.10, 0.20];

    var TRADE_TERMS = ['EXW', 'FOB', 'CIF', 'DDP'];
    var SHIPPING_METHODS = ['sea_fcl', 'sea_lcl', 'rail_qilu', 'air'];
    var ROW_DIMENSIONS = ['rebate', 'freight', 'acos', 'duty'];

    /*
     * Indicative comparison benchmarks, not live freight quotations.
     *
     * FCL: estimated 40HQ shipment cost, usable volume and payload.
     * Other routes: RMB per chargeable kilogram.
     * B2C first-leg rates include indicative consolidation/handling costs.
     *
     * The user's current route retains its own freight rate and divisor.
     */
    var ROUTE_BENCHMARKS = [
      {
        id: 'sea_fcl',
        label: '海运整柜',
        transitDays: 38,
        containerFreightRmb: 24500,
        containerCbm: 68,
        containerPayloadKg: 26000,
        firstLegPerKgRmb: 4.2,
        volumetricDivisor: 6000
      },
      {
        id: 'sea_lcl',
        label: '海运拼箱',
        transitDays: 35,
        intlFreightPerKgRmb: 5.8,
        firstLegPerKgRmb: 6.5,
        volumetricDivisor: 1000
      },
      {
        id: 'rail_qilu',
        label: '齐鲁号中欧班列',
        transitDays: 18,
        intlFreightPerKgRmb: 11.5,
        firstLegPerKgRmb: 13.5,
        volumetricDivisor: 3000
      },
      {
        id: 'air',
        label: '国际空运/空派',
        transitDays: 7,
        intlFreightPerKgRmb: 36,
        firstLegPerKgRmb: 42,
        volumetricDivisor: 6000
      }
    ];

    // ---------------------------------------------------------------------
    // Numeric sanitation and display helpers
    // ---------------------------------------------------------------------

    function isFiniteNumber(value) {
      return typeof value === 'number' && isFinite(value);
    }

    function clamp(value, minimum, maximum) {
      return Math.min(maximum, Math.max(minimum, value));
    }

    /*
     * Accept ordinary numeric inputs and correctly grouped thousands.
     * Empty strings, booleans, objects, NaN and Infinity are not numbers.
     */
    function parseNumber(value) {
      if (isFiniteNumber(value)) {
        return value;
      }

      if (typeof value !== 'string') {
        return null;
      }

      var text = value.trim();

      if (!text) {
        return null;
      }

      if (/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(text)) {
        text = text.replace(/,/g, '');
      }

      if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(text)) {
        return null;
      }

      var number = Number(text);
      return isFiniteNumber(number) ? number : null;
    }

    function nonNegative(value, fallback) {
      var number = parseNumber(value);

      if (number === null) {
        return fallback === undefined ? 0 : fallback;
      }

      return clamp(number, 0, MAX_INPUT);
    }

    /*
     * Numeric rates use decimal fractions: 0.13 means 13%.
     * Explicit percent strings such as "13%" are also supported.
     * A numeric value of 13 is clamped, not silently reinterpreted.
     */
    function sanitizeRate(value) {
      var percentage = false;

      if (typeof value === 'string') {
        value = value.trim();

        if (/[%％]$/.test(value)) {
          percentage = true;
          value = value.slice(0, -1).trim();
        }
      }

      var number = parseNumber(value);

      if (number === null) {
        return 0;
      }

      return clamp(percentage ? number / 100 : number, 0, 1);
    }

    function sanitizeFxRate(value) {
      var number = parseNumber(value);

      if (number === null) {
        return 1;
      }

      if (number <= 0.01) {
        return MIN_FX_RATE;
      }

      return Math.min(number, MAX_INPUT);
    }

    function enumValue(value, allowed, fallback, uppercase) {
      if (typeof value !== 'string') {
        return fallback;
      }

      var normalized = value.trim();

      normalized = uppercase
        ? normalized.toUpperCase()
        : normalized.toLowerCase();

      return allowed.indexOf(normalized) !== -1 ? normalized : fallback;
    }

    function safeRatio(numerator, denominator, fallback) {
      if (!(denominator > 0)) {
        return fallback;
      }

      var result = numerator / denominator;

      if (isFiniteNumber(result)) {
        return result;
      }

      // Extremely small but positive denominators must not leak Infinity.
      return numerator < 0 ? -Number.MAX_VALUE : Number.MAX_VALUE;
    }

    function roundNumber(value, digits) {
      if (!isFiniteNumber(value)) {
        return null;
      }

      var result = Number(value.toFixed(digits));
      return result === 0 ? 0 : result;
    }

    function formatNumber(value, digits) {
      if (!isFiniteNumber(value)) {
        return '—';
      }

      var rounded = roundNumber(value, digits);
      var parts = rounded.toFixed(digits).split('.');

      if (!/[eE]/.test(parts[0])) {
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      }

      return parts.join('.');
    }

    function formatMoney(value) {
      return formatNumber(value, 2) + ' 元';
    }

    function formatPercent(value, digits) {
      if (!isFiniteNumber(value)) {
        return '—';
      }

      var percent = value * 100;

      if (!isFiniteNumber(percent)) {
        return value < 0 ? '极低' : '极高';
      }

      return formatNumber(percent, digits === undefined ? 2 : digits) + '%';
    }

    function percentLabel(value, signed) {
      var percent = roundNumber(value * 100, 6);

      if (percent === null) {
        return '—';
      }

      return (signed && percent > 0 ? '+' : '') + String(percent) + '%';
    }

    function negativeAmount(value) {
      return value === 0 ? 0 : -value;
    }

    function nearlyEqual(a, b) {
      return Math.abs(a - b) <= 1e-10;
    }

    /*
     * No caller-owned object is mutated. Keeping normalization centralized
     * also guarantees that sensitivity scenarios follow the same rules as
     * the main calculator.
     */
    function normalizeInput(rawInput) {
      var raw = rawInput && typeof rawInput === 'object' ? rawInput : {};
      var mode = enumValue(raw.mode, ['b2b', 'b2c'], 'b2b', false);

      var incoterm = enumValue(
        raw.incoterm || raw.tradeTerm || raw.incoterms,
        TRADE_TERMS,
        'FOB',
        true
      );

      return {
        mode: mode,
        incoterm: incoterm,
        tradeTerm: incoterm,

        quantity: Math.max(
          1,
          Math.floor(nonNegative(raw.quantity, 1))
        ),

        purchasePriceRmb: nonNegative(raw.purchasePriceRmb),
        sellingPriceForeign: nonNegative(raw.sellingPriceForeign),
        fxRate: sanitizeFxRate(raw.fxRate),

        vatRate: sanitizeRate(raw.vatRate),
        rebateRate: sanitizeRate(raw.rebateRate),
        fxLossRate: sanitizeRate(raw.fxLossRate),
        targetMarginRate: sanitizeRate(raw.targetMarginRate),

        lengthCm: nonNegative(raw.lengthCm),
        widthCm: nonNegative(raw.widthCm),
        heightCm: nonNegative(raw.heightCm),
        unitWeightKg: nonNegative(raw.unitWeightKg),

        volumetricDivisor: Math.max(
          1000,
          nonNegative(raw.volumetricDivisor, 6000)
        ),

        shippingMethod: enumValue(
          raw.shippingMethod,
          SHIPPING_METHODS,
          'sea_lcl',
          false
        ),

        domesticFreightRmb: nonNegative(raw.domesticFreightRmb),
        intlFreightPerKgRmb: nonNegative(raw.intlFreightPerKgRmb),
        containerTotalFreightRmb: nonNegative(raw.containerTotalFreightRmb),
        insuranceRate: sanitizeRate(raw.insuranceRate),
        destDutyRate: sanitizeRate(raw.destDutyRate),
        destClearanceRmb: nonNegative(raw.destClearanceRmb),

        firstLegPerKgRmb: nonNegative(raw.firstLegPerKgRmb),
        lastMileFeeForeign: nonNegative(raw.lastMileFeeForeign),
        platformCommissionRate: sanitizeRate(raw.platformCommissionRate),
        creatorCommissionRate: sanitizeRate(raw.creatorCommissionRate),
        adCostRate: sanitizeRate(raw.adCostRate),
        returnLossRate: sanitizeRate(raw.returnLossRate),

        rowDimension: enumValue(
          raw.rowDimension,
          ROW_DIMENSIONS,
          mode === 'b2c' ? 'acos' : 'rebate',
          false
        )
      };
    }

    function getHealthLevel(netMarginRate) {
      if (netMarginRate >= 0.18) {
        return 'healthy';
      }

      if (netMarginRate >= 0.08) {
        return 'warning';
      }

      return 'danger';
    }

    // ---------------------------------------------------------------------
    // Core accounting model
    // ---------------------------------------------------------------------

    /*
     * This function accepts normalized input only.
     *
     * Keeping the accounting model separate from charts and diagnostics
     * avoids recursive calculations and unnecessary allocations when
     * evaluating sensitivity matrices and route comparisons.
     */
    function compute(input) {
      var isB2C = input.mode === 'b2c';
      var isB2B = !isB2C;
      var term = input.incoterm;
      var quantity = input.quantity;
      var fxRate = input.fxRate;

      // 1. VAT and export rebate accounting.
      var priceExclVatRmb =
        input.purchasePriceRmb / (1 + input.vatRate);

      var taxRebateRmb =
        priceExclVatRmb * input.rebateRate;

      var vatDiffCostRmb =
        priceExclVatRmb * Math.max(0, input.vatRate - input.rebateRate);

      /*
       * The VAT/rebate differential is already reflected in net purchase
       * cost. Adding vatDiffCostRmb again would double-count that expense.
       */
      var netPurchaseRmb =
        input.purchasePriceRmb - taxRebateRmb;

      // 2. Packaging, physical weight and chargeable weight.
      var volumeCm3 =
        input.lengthCm * input.widthCm * input.heightCm;

      var volumetricWeightKg =
        volumeCm3 / input.volumetricDivisor;

      var chargeableWeightKg =
        Math.max(input.unitWeightKg, volumetricWeightKg);

      var isVolumetricTrap =
        volumetricWeightKg > input.unitWeightKg * 1.15;

      var volumetricRatio = input.unitWeightKg > 0
        ? safeRatio(volumetricWeightKg, input.unitWeightKg, 1)
        : 1;

      var unitCbm = volumeCm3 / 1000000;
      var totalCbm = unitCbm * quantity;

      // 3. Revenue and Incoterm-specific cost responsibility.
      var revenueRmb = input.sellingPriceForeign * fxRate;

      var sellerPaysDomestic = isB2B && term !== 'EXW';

      var sellerPaysInternational =
        isB2B && (term === 'CIF' || term === 'DDP');

      var sellerPaysDestination =
        isB2B && term === 'DDP';

      var domesticPerUnitRmb = sellerPaysDomestic
        ? input.domesticFreightRmb / quantity
        : 0;

      var intlFreightPerUnitRmb = 0;

      if (sellerPaysInternational) {
        intlFreightPerUnitRmb = input.shippingMethod === 'sea_fcl'
          ? input.containerTotalFreightRmb / quantity
          : chargeableWeightKg * input.intlFreightPerKgRmb;
      }

      var insuranceRateEffective = sellerPaysInternational
        ? 1.10 * input.insuranceRate
        : 0;

      var dutyRateEffective = isB2C || sellerPaysDestination
        ? input.destDutyRate
        : 0;

      var destClearancePerUnitRmb = sellerPaysDestination
        ? input.destClearanceRmb / quantity
        : 0;

      var firstLegPerUnitRmb = isB2C
        ? chargeableWeightKg * input.firstLegPerKgRmb
        : 0;

      var lastMilePerUnitRmb = isB2C
        ? input.lastMileFeeForeign * fxRate
        : 0;

      var intlFreightOrFirstLeg = isB2C
        ? firstLegPerUnitRmb
        : intlFreightPerUnitRmb;

      var totalLogisticsRmb =
        domesticPerUnitRmb +
        intlFreightPerUnitRmb +
        destClearancePerUnitRmb +
        firstLegPerUnitRmb +
        lastMilePerUnitRmb;

      // 4. Separate price-independent costs from revenue-based fees.
      var fixedCostRmb;
      var variableRate;

      if (isB2C) {
        fixedCostRmb =
          netPurchaseRmb +
          firstLegPerUnitRmb +
          lastMilePerUnitRmb;

        variableRate =
          input.platformCommissionRate +
          input.creatorCommissionRate +
          input.adCostRate +
          input.returnLossRate +
          input.destDutyRate +
          input.fxLossRate;
      } else {
        fixedCostRmb =
          netPurchaseRmb +
          domesticPerUnitRmb +
          intlFreightPerUnitRmb +
          destClearancePerUnitRmb;

        variableRate =
          input.fxLossRate +
          insuranceRateEffective +
          dutyRateEffective;
      }

      /*
       * Individual rates are bounded, but their sum deliberately is not.
       * A combined rate above 100% is an economically meaningful warning.
       */
      var insuranceRmb = revenueRmb * insuranceRateEffective;
      var dutyRmb = revenueRmb * dutyRateEffective;
      var fxLossRmb = revenueRmb * input.fxLossRate;

      var platformCommissionRmb = isB2C
        ? revenueRmb * input.platformCommissionRate
        : 0;

      var creatorCommissionRmb = isB2C
        ? revenueRmb * input.creatorCommissionRate
        : 0;

      var adCostRmb = isB2C
        ? revenueRmb * input.adCostRate
        : 0;

      var returnLossRmb = isB2C
        ? revenueRmb * input.returnLossRate
        : 0;

      var platformFeesRmb =
        platformCommissionRmb +
        creatorCommissionRmb +
        adCostRmb +
        returnLossRmb;

      var otherFeesRmb =
        dutyRmb + insuranceRmb + fxLossRmb;

      var variableCostRmb = revenueRmb * variableRate;
      var totalCostRmb = fixedCostRmb + variableCostRmb;

      // 5. Profit, shipment totals and invested capital.
      var netProfitRmb =
        revenueRmb * (1 - variableRate) - fixedCostRmb;

      var netProfitForeign = netProfitRmb / fxRate;

      var netMarginRate = revenueRmb > 0
        ? safeRatio(netProfitRmb, revenueRmb, 0)
        : 0;

      var totalRevenueRmb = revenueRmb * quantity;
      var totalProfitRmb = netProfitRmb * quantity;
      var totalCostAllRmb = totalCostRmb * quantity;
      var totalTaxRebateRmb = taxRebateRmb * quantity;

      /*
       * ROI uses cash committed to gross procurement and the relevant
       * up-front logistics, not the after-rebate accounting cost.
       * B2C last-mile delivery and revenue-based fees are excluded.
       */
      var totalInvestmentRmb = (
        input.purchasePriceRmb +
        domesticPerUnitRmb +
        intlFreightOrFirstLeg +
        destClearancePerUnitRmb
      ) * quantity;

      var roiRate = totalInvestmentRmb > 0
        ? safeRatio(totalProfitRmb, totalInvestmentRmb, 0)
        : 0;

      // 6. Analytical break-even and target-margin pricing.
      var breakEvenRmb = variableRate < 0.99
        ? fixedCostRmb / (1 - variableRate)
        : null;

      var breakEvenForeign = breakEvenRmb !== null
        ? breakEvenRmb / fxRate
        : null;

      var pricingDenominator =
        1 - variableRate - input.targetMarginRate;

      // Account for IEEE-754 noise at the exact 1% feasibility boundary.
      var suggestedPriceImpossible =
        pricingDenominator <= 0.01 + EPSILON;

      var suggestedPriceRmb = suggestedPriceImpossible
        ? null
        : fixedCostRmb / pricingDenominator;

      var suggestedPriceForeign = suggestedPriceRmb !== null
        ? suggestedPriceRmb / fxRate
        : null;

      var breakEvenAcos = isB2C
        ? netMarginRate + input.adCostRate
        : null;

      var breakEvenRoas =
        isB2C && breakEvenAcos > 0.005
          ? 1 / breakEvenAcos
          : null;

      return {
        priceExclVatRmb: priceExclVatRmb,
        taxRebateRmb: taxRebateRmb,
        vatDiffCostRmb: vatDiffCostRmb,
        netPurchaseRmb: netPurchaseRmb,

        volumetricWeightKg: volumetricWeightKg,
        chargeableWeightKg: chargeableWeightKg,
        isVolumetricTrap: isVolumetricTrap,
        volumetricRatio: volumetricRatio,
        unitCbm: unitCbm,
        totalCbm: totalCbm,

        revenueRmb: revenueRmb,

        domesticPerUnitRmb: domesticPerUnitRmb,
        intlFreightPerUnitRmb: intlFreightPerUnitRmb,
        insuranceRateEffective: insuranceRateEffective,
        dutyRateEffective: dutyRateEffective,
        destClearancePerUnitRmb: destClearancePerUnitRmb,

        firstLegPerUnitRmb: firstLegPerUnitRmb,
        lastMilePerUnitRmb: lastMilePerUnitRmb,
        intlFreightOrFirstLeg: intlFreightOrFirstLeg,

        insuranceRmb: insuranceRmb,
        dutyRmb: dutyRmb,
        fxLossRmb: fxLossRmb,
        platformCommissionRmb: platformCommissionRmb,
        creatorCommissionRmb: creatorCommissionRmb,
        adCostRmb: adCostRmb,
        returnLossRmb: returnLossRmb,

        totalLogisticsRmb: totalLogisticsRmb,
        platformFeesRmb: platformFeesRmb,
        otherFeesRmb: otherFeesRmb,

        fixedCostRmb: fixedCostRmb,
        variableRate: variableRate,
        variableCostRmb: variableCostRmb,
        totalCostRmb: totalCostRmb,

        netProfitRmb: netProfitRmb,
        netProfitForeign: netProfitForeign,
        netMarginRate: netMarginRate,

        totalRevenueRmb: totalRevenueRmb,
        totalProfitRmb: totalProfitRmb,
        totalCostAllRmb: totalCostAllRmb,
        totalTaxRebateRmb: totalTaxRebateRmb,
        totalInvestmentRmb: totalInvestmentRmb,
        roiRate: roiRate,

        breakEvenRmb: breakEvenRmb,
        breakEvenForeign: breakEvenForeign,
        suggestedPriceImpossible: suggestedPriceImpossible,
        suggestedPriceRmb: suggestedPriceRmb,
        suggestedPriceForeign: suggestedPriceForeign,
        breakEvenAcos: breakEvenAcos,
        breakEvenRoas: breakEvenRoas,

        healthLevel: getHealthLevel(netMarginRate)
      };
    }

    function evaluateScenario(input, changes) {
      return compute(normalizeInput(Object.assign({}, input, changes)));
    }

    // ---------------------------------------------------------------------
    // Chart-ready accounting data
    // ---------------------------------------------------------------------

    /*
     * Waterfall values are signed, unrounded RMB amounts.
     *
     * The final "total" entry is a derived endpoint, not another movement.
     * Summing all entries where isTotal === false reproduces net profit.
     */
    function buildWaterfall(input, metrics) {
      var steps = [];

      function addStep(key, label, value, type) {
        steps.push({
          key: key,
          label: label,
          value: value,
          amountRmb: value,
          type: type,
          isTotal: type === 'total'
        });
      }

      addStep(
        'revenue',
        '销售收入',
        metrics.revenueRmb,
        'start'
      );

      addStep(
        'purchase',
        '含税采购',
        negativeAmount(input.purchasePriceRmb),
        'cost'
      );

      if (metrics.taxRebateRmb > 0) {
        addStep(
          'taxRebate',
          '出口退税',
          metrics.taxRebateRmb,
          'income'
        );
      }

      addStep(
        'logistics',
        '跨境物流/港杂',
        negativeAmount(metrics.totalLogisticsRmb),
        'cost'
      );

      if (input.mode === 'b2c') {
        addStep(
          'platformFees',
          '平台/佣金/广告/退货',
          negativeAmount(metrics.platformFeesRmb),
          'cost'
        );
      }

      addStep(
        'otherFees',
        '关税/保险/汇损',
        negativeAmount(metrics.otherFeesRmb),
        'cost'
      );

      addStep(
        'netProfit',
        '单件净利润',
        metrics.netProfitRmb,
        'total'
      );

      return steps;
    }

    /*
     * Compensated summation limits floating-point cancellation when a
     * large sales amount is offset by several large expense movements.
     */
    function sumWaterfallMovements(waterfall) {
      var sum = 0;
      var compensation = 0;

      for (var i = 0; i < waterfall.length; i += 1) {
        if (waterfall[i].isTotal) {
          continue;
        }

        var value = waterfall[i].value;
        var next = sum + value;

        if (Math.abs(sum) >= Math.abs(value)) {
          compensation += (sum - next) + value;
        } else {
          compensation += (value - next) + sum;
        }

        sum = next;
      }

      return sum + compensation;
    }

    /*
     * Donut slices are positive, mutually exclusive cost components.
     * Procurement is shown net of the rebate, unlike the waterfall.
     */
    function buildCostBreakdown(metrics) {
      var slices = [];

      function addSlice(key, label, value) {
        if (!(value > 0)) {
          return;
        }

        slices.push({
          key: key,
          label: label,
          value: value,
          amountRmb: value,
          shareRate: metrics.totalCostRmb > 0
            ? safeRatio(value, metrics.totalCostRmb, 0)
            : 0
        });
      }

      addSlice('netPurchase', '退税后采购成本', metrics.netPurchaseRmb);
      addSlice('domesticFreight', '国内运输及港杂', metrics.domesticPerUnitRmb);
      addSlice('intlFreight', '国际运输', metrics.intlFreightPerUnitRmb);
      addSlice('destClearance', '目的地清关', metrics.destClearancePerUnitRmb);
      addSlice('firstLeg', '头程物流', metrics.firstLegPerUnitRmb);
      addSlice('lastMile', '尾程配送', metrics.lastMilePerUnitRmb);
      addSlice('platformCommission', '平台佣金', metrics.platformCommissionRmb);
      addSlice('creatorCommission', '达人佣金', metrics.creatorCommissionRmb);
      addSlice('adCost', '广告投放', metrics.adCostRmb);
      addSlice('returnLoss', '退货损耗', metrics.returnLossRmb);
      addSlice('duty', '目的国关税', metrics.dutyRmb);
      addSlice('insurance', '运输保险', metrics.insuranceRmb);
      addSlice('fxLoss', '汇兑损耗', metrics.fxLossRmb);

      return slices;
    }

    /*
     * Display-only numeric summary. Consumers performing further financial
     * calculations should always use the full-precision top-level fields.
     *
     * Monetary values: 2 decimals.
     * Rates: 4 decimal fractions (0.1234 represents 12.34%).
     * Cubic meters and exchange rates: 6 decimals.
     */
    function buildSummary(input, metrics) {
      var summary = {
        mode: input.mode,
        incoterm: input.incoterm,
        shippingMethod: input.shippingMethod,
        quantity: input.quantity,
        purchasePriceRmb: roundNumber(input.purchasePriceRmb, 2),
        sellingPriceForeign: roundNumber(input.sellingPriceForeign, 2),
        fxRate: roundNumber(input.fxRate, 6),
        vatRate: roundNumber(input.vatRate, 4),
        rebateRate: roundNumber(input.rebateRate, 4),
        targetMarginRate: roundNumber(input.targetMarginRate, 4)
      };

      Object.keys(metrics).forEach(function (key) {
        var value = metrics[key];

        if (typeof value !== 'number') {
          summary[key] = value;
          return;
        }

        var digits = 2;

        if (/Rate(?:Effective)?$/.test(key) || key === 'breakEvenAcos') {
          digits = 4;
        } else if (/Cbm$/.test(key)) {
          digits = 6;
        } else if (/Kg$/.test(key) || key === 'volumetricRatio') {
          digits = 4;
        }

        summary[key] = roundNumber(value, digits);
      });

      return summary;
    }

    // ---------------------------------------------------------------------
    // Plain-language Chinese financial diagnostics
    // ---------------------------------------------------------------------

    function buildVerdict(input, metrics, costBreakdown) {
      var headline;
      var profitBullet;
      var costBullet;
      var riskBullet;
      var actionTip;

      var profit = metrics.netProfitRmb;
      var margin = metrics.netMarginRate;
      var isB2C = input.mode === 'b2c';

      var usesWeightBasedFreight = isB2C
        ? input.firstLegPerKgRmb > 0
        : (
          (input.incoterm === 'CIF' || input.incoterm === 'DDP') &&
          input.shippingMethod !== 'sea_fcl' &&
          input.intlFreightPerKgRmb > 0
        );

      var hasBillableVolumeRisk =
        metrics.isVolumetricTrap && usesWeightBasedFreight;

      if (metrics.revenueRmb <= 0) {
        headline = profit < 0
          ? '尚未产生销售收入，当前成本无法收回'
          : '请先填写有效售价，再判断盈利能力';

        profitBullet =
          '当前单件销售收入为 0 元，已计入单件成本 ' +
          formatMoney(metrics.totalCostRmb) +
          '。零收入时净利率按 0% 显示。';
      } else if (profit < 0) {
        headline = '这笔生意正在亏损，需要尽快调整报价或成本';

        profitBullet =
          '每卖出一件亏损 ' + formatMoney(Math.abs(profit)) +
          '，净利率为 ' + formatPercent(margin) +
          '；按 ' + formatNumber(input.quantity, 0) +
          ' 件计算，合计亏损 ' +
          formatMoney(Math.abs(metrics.totalProfitRmb)) + '。';
      } else if (profit === 0) {
        headline = '当前恰好保本，没有额外的风险缓冲';

        profitBullet =
          '单件收入与成本相抵，净利润为 0 元。运费、汇率或税费稍有不利变化，就可能转为亏损。';
      } else {
        if (metrics.healthLevel === 'healthy') {
          headline = '利润空间较充足，当前盈利表现健康';
        } else if (metrics.healthLevel === 'warning') {
          headline = '目前有利润，但仍需留意成本波动';
        } else {
          headline = '利润较薄，成本小幅上涨就可能影响盈利';
        }

        profitBullet =
          '每件净赚 ' + formatMoney(profit) +
          '，净利率为 ' + formatPercent(margin) +
          '；按 ' + formatNumber(input.quantity, 0) +
          ' 件计算，预计总利润为 ' +
          formatMoney(metrics.totalProfitRmb) + '。';
      }

      // Identify the largest actual expense, without mixing in revenue.
      var largest = null;

      for (var i = 0; i < costBreakdown.length; i += 1) {
        if (!largest || costBreakdown[i].value > largest.value) {
          largest = costBreakdown[i];
        }
      }

      if (largest) {
        costBullet =
          '最大成本项是' + largest.label +
          '，每件 ' + formatMoney(largest.value) +
          '，占全部成本的 ' +
          formatPercent(largest.shareRate, 1) + '。';

        if (hasBillableVolumeRisk) {
          var weightRate = isB2C
            ? input.firstLegPerKgRmb
            : input.intlFreightPerKgRmb;

          var volumePremiumRmb =
            (metrics.chargeableWeightKg - input.unitWeightKg) * weightRate;

          costBullet +=
            '同时存在体积重陷阱：实重 ' +
            formatNumber(input.unitWeightKg, 3) +
            ' kg，计费重 ' +
            formatNumber(metrics.chargeableWeightKg, 3) +
            ' kg，相比按实重计费每件多付约 ' +
            formatMoney(volumePremiumRmb) + '。';
        } else if (
          largest.key === 'adCost' ||
          largest.key === 'platformCommission' ||
          largest.key === 'creatorCommission'
        ) {
          costBullet += '建议优先检查投放效率和佣金结构。';
        } else if (largest.key === 'netPurchase') {
          costBullet += '采购议价和供应商优化对利润改善最直接。';
        }
      } else {
        costBullet = '当前尚未录入有效成本，请补充采购、物流和相关费率后再评估利润。';
      }

      // Holding all other inputs constant, removing the rebate reduces
      // profit by exactly the current rebate amount.
      if (input.rebateRate > 0 && metrics.taxRebateRmb > 0) {
        var noRebateProfitRmb = profit - metrics.taxRebateRmb;

        riskBullet =
          '退税风险：若退税率从 ' +
          percentLabel(input.rebateRate, false) +
          ' 降至 0%，单件利润将减少 ' +
          formatMoney(metrics.taxRebateRmb) +
          '，整单利润减少 ' +
          formatMoney(metrics.totalTaxRebateRmb) +
          '，届时单件' +
          (noRebateProfitRmb < 0 ? '亏损 ' : '净利润为 ') +
          formatMoney(Math.abs(noRebateProfitRmb)) + '。';

        if (input.rebateRate > input.vatRate) {
          riskBullet += '当前退税率高于增值税率，请核实商品适用税率。';
        }
      } else if (metrics.revenueRmb > 0) {
        var fxScenario = evaluateScenario(input, {
          fxRate: input.fxRate * 0.97
        });

        var fxProfitChange = fxScenario.netProfitRmb - profit;

        riskBullet =
          '汇率风险：若结汇汇率下降 3%，其他条件不变，单件利润将' +
          (fxProfitChange < 0
            ? '减少 ' + formatMoney(Math.abs(fxProfitChange))
            : fxProfitChange > 0
              ? '增加 ' + formatMoney(fxProfitChange)
              : '基本不变') +
          '。建议在报价中预留汇率缓冲。';
      } else {
        riskBullet = '请核实结汇汇率、出口退税资格及目的国税费，避免漏计成本。';
      }

      if (metrics.suggestedPriceImpossible) {
        actionTip =
          '当前按销售额计提的费率合计为 ' +
          formatPercent(metrics.variableRate) +
          '，叠加目标净利率后，可覆盖固定成本的空间不足。请先降低费率或调整目标净利率。';
      } else if (metrics.revenueRmb <= 0) {
        actionTip =
          '按现有成本，建议外币售价至少为 ' +
          formatNumber(metrics.suggestedPriceForeign, 2) +
          '，以达到 ' +
          formatPercent(input.targetMarginRate) +
          ' 的目标净利率。';
      } else if (profit < 0 && metrics.breakEvenForeign !== null) {
        actionTip =
          '先将外币售价调整至保本价 ' +
          formatNumber(metrics.breakEvenForeign, 2) +
          ' 以上；如需达到 ' +
          formatPercent(input.targetMarginRate) +
          ' 的目标净利率，建议报价 ' +
          formatNumber(metrics.suggestedPriceForeign, 2) + '。';
      } else if (hasBillableVolumeRisk) {
        actionTip =
          '优先压缩包装体积或更换计费规则更合适的物流渠道，再比较运输时效与实际利润。';
      } else if (
        isB2C &&
        metrics.breakEvenAcos !== null &&
        metrics.breakEvenAcos <= 0
      ) {
        actionTip =
          '即使广告费降至零，当前售价也几乎没有盈利空间。建议先优化采购、物流和佣金成本。';
      } else if (margin < input.targetMarginRate) {
        actionTip =
          '距离目标净利率还差 ' +
          formatPercent(input.targetMarginRate - margin) +
          '。在成本不变时，建议将外币售价调整至 ' +
          formatNumber(metrics.suggestedPriceForeign, 2) + '。';
      } else if (isB2C && metrics.breakEvenAcos > 0) {
        actionTip =
          '当前保本广告费率为 ' +
          formatPercent(metrics.breakEvenAcos) +
          '，实际投放应留出足够安全空间，并持续跟踪退货损耗。';
      } else {
        actionTip =
          '当前报价达到目标净利率。建议锁定采购与物流报价，并定期用汇率和退税情景复核利润。';
      }

      return {
        headline: headline,
        bullets: [profitBullet, costBullet, riskBullet],
        actionTip: actionTip
      };
    }

    // ---------------------------------------------------------------------
    // Public API: complete calculation
    // ---------------------------------------------------------------------

    function calculate(rawInput) {
      var input = normalizeInput(rawInput);
      var metrics = compute(input);

      var waterfall = buildWaterfall(input, metrics);
      var costBreakdown = buildCostBreakdown(metrics);

      var waterfallMovementSumRmb = sumWaterfallMovements(waterfall);

      var waterfallDifferenceRmb =
        waterfallMovementSumRmb - metrics.netProfitRmb;

      /*
       * Reconcile the accounting presentation independently of the profit
       * formula. Never hide a discrepancy by modifying a cost component.
       */
      var waterfallBalanced = Math.abs(waterfallDifferenceRmb) < 0.01;

      return Object.assign({}, input, metrics, {
        input: input,
        summary: buildSummary(input, metrics),
        waterfall: waterfall,
        waterfallBalanced: waterfallBalanced,
        waterfallDifferenceRmb: waterfallDifferenceRmb,
        costBreakdown: costBreakdown,
        verdict: buildVerdict(input, metrics, costBreakdown)
      });
    }

    // ---------------------------------------------------------------------
    // Sensitivity analysis
    // ---------------------------------------------------------------------

    /*
     * Apply a proportional shock to all freight expenses borne by the
     * seller. Clearance, insurance, duty and commissions are not freight.
     *
     * The core model determines which of these inputs are effective for
     * the selected mode and Incoterm.
     */
    function freightChanges(input, shift) {
      var factor = Math.max(0, 1 + shift);

      return {
        domesticFreightRmb: input.domesticFreightRmb * factor,
        intlFreightPerKgRmb: input.intlFreightPerKgRmb * factor,
        containerTotalFreightRmb: input.containerTotalFreightRmb * factor,
        firstLegPerKgRmb: input.firstLegPerKgRmb * factor,
        lastMileFeeForeign: input.lastMileFeeForeign * factor
      };
    }

    /*
     * Build five distinct rate scenarios, normally centered on the current
     * rate. Near 0% or 100%, move the window rather than duplicating rows.
     * The current rate remains one of the five scenarios.
     */
    function buildRateScenarios(baseRate) {
      var step = 0.05;
      var lowerSteps = Math.floor((baseRate + EPSILON) / step);
      var upperSteps = Math.floor((1 - baseRate + EPSILON) / step);

      var stepsBelow = Math.min(2, lowerSteps);
      var stepsAbove = Math.min(2, upperSteps);

      if (stepsBelow + stepsAbove < 4) {
        stepsBelow = Math.min(lowerSteps, 4 - stepsAbove);
        stepsAbove = 4 - stepsBelow;
      }

      var scenarios = [];

      for (var index = -stepsBelow; index <= stepsAbove; index += 1) {
        scenarios.push(clamp(baseRate + index * step, 0, 1));
      }

      return scenarios;
    }

    function getMatrixRows(input) {
      var dimension = input.rowDimension;

      if (dimension === 'rebate') {
        return REBATE_SCENARIOS.map(function (rate) {
          return {
            label: percentLabel(rate, false),
            isCurrent: nearlyEqual(rate, input.rebateRate),
            changes: { rebateRate: rate }
          };
        });
      }

      if (dimension === 'freight') {
        return FREIGHT_SHIFTS.map(function (shift) {
          return {
            label: percentLabel(shift, true),
            isCurrent: shift === 0,
            changes: freightChanges(input, shift)
          };
        });
      }

      var field = dimension === 'duty'
        ? 'destDutyRate'
        : 'adCostRate';

      var baseRate = input[field];

      return buildRateScenarios(baseRate).map(function (rate) {
        var changes = {};
        changes[field] = rate;

        return {
          label: percentLabel(rate, false),
          isCurrent: nearlyEqual(rate, baseRate),
          changes: changes
        };
      });
    }

    /*
     * Returns a 5 x 5 array of cells, indexed [row][column].
     *
     * Columns always represent relative FX shifts.
     * Rebate rows use the fixed policy-scenario ladder. If the user's
     * actual rebate rate is not on that ladder, no cell is falsely marked
     * as current.
     */
    function buildSensitivityMatrix(rawInput) {
      var input = normalizeInput(rawInput);
      var rows = getMatrixRows(input);

      return rows.map(function (row) {
        return FX_SHIFTS.map(function (fxShift) {
          var changes = Object.assign({}, row.changes, {
            fxRate: input.fxRate * (1 + fxShift)
          });

          var result = evaluateScenario(input, changes);

          return {
            rowLabel: row.label,
            colLabel: percentLabel(fxShift, true),
            netMarginRate: result.netMarginRate,
            netProfitRmb: result.netProfitRmb,
            isCurrent: row.isCurrent && fxShift === 0,
            level: result.healthLevel
          };
        });
      });
    }

    /*
     * "Low" and "high" describe the tested driver value, not necessarily
     * the resulting profit. For example, a lower procurement price usually
     * produces a higher profit.
     *
     * Where more than five drivers apply, retain the five with the largest
     * absolute per-unit profit spreads.
     */
    function buildTornadoSensitivity(rawInput) {
      var input = normalizeInput(rawInput);
      var base = compute(input);
      var drivers = [];

      function addDriver(key, label, lowChanges, highChanges, lowNote, highNote) {
        var low = evaluateScenario(input, lowChanges);
        var high = evaluateScenario(input, highChanges);

        drivers.push({
          key: key,
          label: label,
          lowMargin: low.netMarginRate,
          baseMargin: base.netMarginRate,
          highMargin: high.netMarginRate,
          lowProfitRmb: low.netProfitRmb,
          highProfitRmb: high.netProfitRmb,
          spreadRmb: Math.abs(high.netProfitRmb - low.netProfitRmb),
          lowNote: lowNote,
          highNote: highNote
        });
      }

      function addRateDriver(key, label, rate, shock) {
        var lowRate = clamp(rate - shock, 0, 1);
        var highRate = clamp(rate + shock, 0, 1);

        var lowChanges = {};
        var highChanges = {};

        lowChanges[key] = lowRate;
        highChanges[key] = highRate;

        addDriver(
          key,
          label,
          lowChanges,
          highChanges,
          label + '降至 ' + percentLabel(lowRate, false),
          label + '升至 ' + percentLabel(highRate, false)
        );
      }

      addDriver(
        'fxRate',
        '结汇汇率',
        { fxRate: input.fxRate * 0.95 },
        { fxRate: input.fxRate * 1.05 },
        '汇率下降 5%',
        '汇率上升 5%'
      );

      addDriver(
        'freight',
        '物流运费',
        freightChanges(input, -0.20),
        freightChanges(input, 0.20),
        '运费下降 20%',
        '运费上涨 20%'
      );

      addDriver(
        'purchasePriceRmb',
        '含税采购价',
        { purchasePriceRmb: input.purchasePriceRmb * 0.90 },
        { purchasePriceRmb: input.purchasePriceRmb * 1.10 },
        '采购价下降 10%',
        '采购价上涨 10%'
      );

      addDriver(
        'sellingPriceForeign',
        '外币售价',
        { sellingPriceForeign: input.sellingPriceForeign * 0.90 },
        { sellingPriceForeign: input.sellingPriceForeign * 1.10 },
        '售价下降 10%',
        '售价上涨 10%'
      );

      /*
       * Rebate downside is intentionally asymmetric: a six-percentage-
       * point reduction, floored at zero, versus the existing policy.
       */
      if (input.mode === 'b2b' || input.rebateRate > 0) {
        var reducedRebateRate = Math.max(0, input.rebateRate - 0.06);

        addDriver(
          'rebateRate',
          '出口退税率',
          { rebateRate: reducedRebateRate },
          { rebateRate: input.rebateRate },
          '退税率降至 ' + percentLabel(reducedRebateRate, false),
          '退税率维持 ' + percentLabel(input.rebateRate, false)
        );
      }

      if (input.mode === 'b2c') {
        addRateDriver(
          'adCostRate',
          '广告费率（ACoS）',
          input.adCostRate,
          0.05
        );
      }

      if (input.mode === 'b2c' || input.incoterm === 'DDP') {
        addRateDriver(
          'destDutyRate',
          '目的国关税率',
          input.destDutyRate,
          0.05
        );
      }

      drivers.sort(function (a, b) {
        return b.spreadRmb - a.spreadRmb;
      });

      return drivers.slice(0, 5);
    }

    // ---------------------------------------------------------------------
    // Shipping route comparison
    // ---------------------------------------------------------------------

    function estimateContainerFreight(input, route) {
      var volumeCm3 =
        input.lengthCm * input.widthCm * input.heightCm;

      var shipmentCbm = volumeCm3 / 1000000 * input.quantity;
      var shipmentWeightKg = input.unitWeightKg * input.quantity;

      var containersByVolume =
        Math.ceil(shipmentCbm / route.containerCbm);

      var containersByWeight =
        Math.ceil(shipmentWeightKg / route.containerPayloadKg);

      var containerCount = Math.max(
        1,
        containersByVolume,
        containersByWeight
      );

      return Math.min(
        MAX_INPUT,
        containerCount * route.containerFreightRmb
      );
    }

    function getRouteChanges(input, route) {
      var isCurrentRoute = input.shippingMethod === route.id;

      var changes = {
        shippingMethod: route.id
      };

      /*
       * A matching route must reproduce the user's current calculation,
       * including explicitly entered zero freight and custom divisors.
       */
      if (isCurrentRoute) {
        return changes;
      }

      changes.volumetricDivisor = route.volumetricDivisor;

      if (input.mode === 'b2c') {
        /*
         * B2C inventory replenishment is modeled as first-leg RMB/kg.
         * Its FCL benchmark is a consolidated per-kilogram allocation,
         * not a full exporter's container invoice.
         */
        changes.firstLegPerKgRmb = route.firstLegPerKgRmb;
      } else if (route.id === 'sea_fcl') {
        changes.containerTotalFreightRmb =
          estimateContainerFreight(input, route);
      } else {
        changes.intlFreightPerKgRmb = route.intlFreightPerKgRmb;
      }

      return changes;
    }

    /*
     * Compare seller-side financial outcomes using the same accounting
     * model as calculate(). EXW and FOB do not acquire an international
     * freight expense merely because another route is being compared.
     *
     * Recommendations are descriptive, not guarantees of actual shipping
     * availability, delivery dates or carrier quotations.
     */
    function compareShippingRoutes(rawInput) {
      var input = normalizeInput(rawInput);

      var routes = ROUTE_BENCHMARKS.map(function (route) {
        var changes = getRouteChanges(input, route);
        var result = evaluateScenario(input, changes);

        return {
          id: route.id,
          label: route.label,
          transitDays: route.transitDays,
          unitFreightRmb: input.mode === 'b2c'
            ? result.firstLegPerUnitRmb
            : result.intlFreightPerUnitRmb,
          netProfitRmb: result.netProfitRmb,
          netMarginRate: result.netMarginRate,
          totalProfitRmb: result.totalProfitRmb,
          recommendedTag: ''
        };
      });

      var sellerPaysRoute =
        input.mode === 'b2c' ||
        input.incoterm === 'CIF' ||
        input.incoterm === 'DDP';

      var bestProfitRoute = routes[0];
      var fastestRoute = routes[0];
      var lowestProfit = routes[0].netProfitRmb;

      for (var i = 1; i < routes.length; i += 1) {
        var candidate = routes[i];

        if (
          candidate.netProfitRmb > bestProfitRoute.netProfitRmb ||
          (
            candidate.netProfitRmb === bestProfitRoute.netProfitRmb &&
            candidate.transitDays < bestProfitRoute.transitDays
          )
        ) {
          bestProfitRoute = candidate;
        }

        if (candidate.transitDays < fastestRoute.transitDays) {
          fastestRoute = candidate;
        }

        lowestProfit = Math.min(lowestProfit, candidate.netProfitRmb);
      }

      var hasProfitDifference =
        Math.abs(bestProfitRoute.netProfitRmb - lowestProfit) >= 0.01;

      if (!sellerPaysRoute || !hasProfitDifference) {
        fastestRoute.recommendedTag = '时效最快';
        return routes;
      }

      if (bestProfitRoute === fastestRoute) {
        bestProfitRoute.recommendedTag = '利润最高 · 时效最快';
        return routes;
      }

      bestProfitRoute.recommendedTag = bestProfitRoute.netProfitRmb >= 0
        ? '利润最高'
        : '亏损最少';

      fastestRoute.recommendedTag = '时效最快';

      /*
       * Highlight a meaningful middle ground only when it saves at least
       * seven transit days and retains at least 90% of the best profit.
       */
      if (bestProfitRoute.netProfitRmb > 0) {
        var balancedRoute = null;

        for (var j = 0; j < routes.length; j += 1) {
          var option = routes[j];

          if (
            option === bestProfitRoute ||
            option === fastestRoute ||
            option.transitDays > bestProfitRoute.transitDays - 7 ||
            option.netProfitRmb < bestProfitRoute.netProfitRmb * 0.90
          ) {
            continue;
          }

          if (
            !balancedRoute ||
            option.transitDays < balancedRoute.transitDays ||
            (
              option.transitDays === balancedRoute.transitDays &&
              option.netProfitRmb > balancedRoute.netProfitRmb
            )
          ) {
            balancedRoute = option;
          }
        }

        if (balancedRoute) {
          balancedRoute.recommendedTag = '兼顾利润与时效';
        }
      }

      return routes;
    }

    // ---------------------------------------------------------------------
    // UMD public interface
    // ---------------------------------------------------------------------

    return {
      calculate: calculate,
      buildSensitivityMatrix: buildSensitivityMatrix,
      buildTornadoSensitivity: buildTornadoSensitivity,
      compareShippingRoutes: compareShippingRoutes
    };
  }
));