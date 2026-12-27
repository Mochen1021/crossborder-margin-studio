'use strict';

/**
 * MarginStudio core calculation engine unit tests.
 *
 * Run from the project root:
 *   node tests/calcEngine.test.js
 *
 * Dependencies: Node.js built-in assert module only.
 * Exit codes: 0 = all tests passed, 1 = one or more failures.
 */

const assert = require('assert');

const {
  calculate,
  buildSensitivityMatrix,
  buildTornadoSensitivity,
  compareShippingRoutes
} = require('../js/calcEngine.js');

const {
  PRESETS,
  INITIAL_PK_ITEMS
} = require('../js/presets.js');

// ---------------------------------------------------------------------------
// Test runner
// ---------------------------------------------------------------------------

let passed = 0;
let failed = 0;

function section(title) {
  console.log(`\n${title}`);
}

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`  FAIL  ${name}`);

    const message = error instanceof Error
      ? error.message
      : String(error);

    console.error(`        ${message.replace(/\n/g, '\n        ')}`);

    if (!(error instanceof assert.AssertionError) && error && error.stack) {
      console.error(error.stack);
    }
  }
}

// ---------------------------------------------------------------------------
// Assertion helpers
// ---------------------------------------------------------------------------

const EXACT_TOLERANCE = 1e-10;
const MONEY_TOLERANCE = 0.05;
const MARGIN_TOLERANCE = 0.0005;

const VALID_HEALTH_LEVELS = ['healthy', 'warning', 'danger'];

function assertFinite(value, label) {
  assert.ok(
    Number.isFinite(value),
    `${label} must be a finite number; received ${String(value)}`
  );
}

function assertClose(actual, expected, tolerance = EXACT_TOLERANCE, label = 'value') {
  assertFinite(actual, label);
  assertFinite(expected, `${label} expected value`);

  const difference = Math.abs(actual - expected);

  assert.ok(
    difference <= tolerance,
    `${label}: expected ${expected} ± ${tolerance}, received ${actual} ` +
      `(difference: ${difference})`
  );
}

function assertPositiveFinite(value, label) {
  assertFinite(value, label);
  assert.ok(value > 0, `${label} must be positive; received ${value}`);
}

/**
 * Recursively inspect every numeric field, including nested chart data,
 * normalized inputs, summaries and diagnostic calculations.
 *
 * Null is valid for explicitly unavailable financial metrics, such as
 * B2B break-even ROAS and economically impossible suggested prices.
 */
function assertAllNumbersFinite(value, path = 'result', visited = new Set()) {
  if (typeof value === 'number') {
    assertFinite(value, path);
    return;
  }

  if (value === null || typeof value !== 'object' || visited.has(value)) {
    return;
  }

  visited.add(value);

  for (const key of Object.keys(value)) {
    const childPath = Array.isArray(value)
      ? `${path}[${key}]`
      : `${path}.${key}`;

    assertAllNumbersFinite(value[key], childPath, visited);
  }
}

function expectedHealthLevel(margin) {
  if (margin >= 0.18) {
    return 'healthy';
  }

  if (margin >= 0.08) {
    return 'warning';
  }

  return 'danger';
}

function assertHealthLevel(level, margin, label = 'healthLevel') {
  assertFinite(margin, `${label} margin`);

  assert.ok(
    VALID_HEALTH_LEVELS.includes(level),
    `${label}: invalid health level "${level}"`
  );

  assert.strictEqual(
    level,
    expectedHealthLevel(margin),
    `${label}: incorrect classification for margin ${margin}`
  );
}

function assertWaterfallBalanced(result) {
  const steps = result.waterfall;

  assert.ok(Array.isArray(steps), 'waterfall must be an array');
  assert.ok(steps.length >= 3, 'waterfall must contain accounting movements');

  const totals = steps.filter((step) => step.isTotal === true);
  const movements = steps.filter((step) => step.isTotal === false);

  assert.strictEqual(totals.length, 1, 'waterfall must contain exactly one total');
  assert.strictEqual(
    movements.length + totals.length,
    steps.length,
    'every waterfall step must have a boolean isTotal flag'
  );

  assert.strictEqual(steps[0].key, 'revenue');
  assert.strictEqual(steps[0].type, 'start');
  assert.strictEqual(steps[steps.length - 1].key, 'netProfit');
  assert.strictEqual(steps[steps.length - 1].isTotal, true);

  for (const step of steps) {
    assertFinite(step.value, `waterfall.${step.key}.value`);

    assertClose(
      step.amountRmb,
      step.value,
      EXACT_TOLERANCE,
      `waterfall.${step.key}.amountRmb`
    );

    if (step.type === 'cost') {
      assert.ok(
        step.value <= 0,
        `waterfall cost "${step.key}" must not be positive`
      );
    }

    if (step.type === 'income' || step.type === 'start') {
      assert.ok(
        step.value >= 0,
        `waterfall income "${step.key}" must not be negative`
      );
    }
  }

  // The final total is a derived endpoint, not another accounting movement.
  // Independently sum signed movements rather than trusting the engine flag.
  const movementSum = movements.reduce((sum, step) => sum + step.value, 0);

  assertClose(
    movementSum,
    result.netProfitRmb,
    MONEY_TOLERANCE,
    'waterfall movement sum'
  );

  assertClose(
    totals[0].value,
    result.netProfitRmb,
    EXACT_TOLERANCE,
    'waterfall net profit endpoint'
  );

  assert.strictEqual(
    result.waterfallBalanced,
    true,
    'engine must report a balanced waterfall'
  );

  assertClose(
    result.waterfallDifferenceRmb,
    0,
    MONEY_TOLERANCE,
    'waterfall reconciliation difference'
  );
}

function assertAccountingIdentities(result) {
  assertClose(
    result.revenueRmb,
    result.sellingPriceForeign * result.fxRate,
    EXACT_TOLERANCE,
    'revenue conversion'
  );

  assertClose(
    result.netPurchaseRmb,
    result.purchasePriceRmb - result.taxRebateRmb,
    EXACT_TOLERANCE,
    'net purchase cost'
  );

  assertClose(
    result.variableCostRmb,
    result.revenueRmb * result.variableRate,
    EXACT_TOLERANCE,
    'variable cost'
  );

  assertClose(
    result.totalCostRmb,
    result.fixedCostRmb + result.variableCostRmb,
    EXACT_TOLERANCE,
    'total unit cost'
  );

  assertClose(
    result.netProfitRmb,
    result.revenueRmb - result.totalCostRmb,
    EXACT_TOLERANCE,
    'unit net profit'
  );

  assertClose(
    result.netProfitForeign,
    result.netProfitRmb / result.fxRate,
    EXACT_TOLERANCE,
    'foreign currency profit'
  );

  assertClose(
    result.netMarginRate,
    result.revenueRmb > 0 ? result.netProfitRmb / result.revenueRmb : 0,
    EXACT_TOLERANCE,
    'net margin'
  );

  assertClose(
    result.totalRevenueRmb,
    result.revenueRmb * result.quantity,
    MONEY_TOLERANCE,
    'shipment revenue'
  );

  assertClose(
    result.totalProfitRmb,
    result.netProfitRmb * result.quantity,
    MONEY_TOLERANCE,
    'shipment profit'
  );

  assertClose(
    result.totalCostAllRmb,
    result.totalCostRmb * result.quantity,
    MONEY_TOLERANCE,
    'shipment cost'
  );

  assertClose(
    result.totalTaxRebateRmb,
    result.taxRebateRmb * result.quantity,
    MONEY_TOLERANCE,
    'shipment tax rebate'
  );

  assertClose(
    result.roiRate,
    result.totalInvestmentRmb > 0
      ? result.totalProfitRmb / result.totalInvestmentRmb
      : 0,
    EXACT_TOLERANCE,
    'return on investment'
  );
}

function assertCostBreakdown(result) {
  const slices = result.costBreakdown;

  assert.ok(Array.isArray(slices), 'costBreakdown must be an array');

  const keys = new Set();

  for (const slice of slices) {
    assert.ok(!keys.has(slice.key), `duplicate cost slice: ${slice.key}`);
    keys.add(slice.key);

    assertPositiveFinite(slice.value, `costBreakdown.${slice.key}.value`);

    assertClose(
      slice.amountRmb,
      slice.value,
      EXACT_TOLERANCE,
      `costBreakdown.${slice.key}.amountRmb`
    );

    assertClose(
      slice.shareRate,
      slice.value / result.totalCostRmb,
      EXACT_TOLERANCE,
      `costBreakdown.${slice.key}.shareRate`
    );
  }

  const totalCost = slices.reduce((sum, slice) => sum + slice.value, 0);
  const totalShare = slices.reduce((sum, slice) => sum + slice.shareRate, 0);

  assertClose(
    totalCost,
    result.totalCostRmb,
    MONEY_TOLERANCE,
    'cost breakdown sum'
  );

  assertClose(
    totalShare,
    result.totalCostRmb > 0 ? 1 : 0,
    EXACT_TOLERANCE,
    'cost breakdown shares'
  );
}

function withSellingPrice(input, sellingPriceForeign) {
  return calculate({ ...input, sellingPriceForeign });
}

// ---------------------------------------------------------------------------
// Independent, deterministic fixtures
// ---------------------------------------------------------------------------

// Revenue = 40 × 5 = RMB 200.
// Net purchase = 113 - 13 = RMB 100.
// Domestic freight = 300 / 100 = RMB 3.
// International freight = 2 × 7 = RMB 14.
// Insurance = 200 × 1.10 × 0.01 = RMB 2.20.
// Duty = 200 × 0.08 = RMB 16.
// Destination clearance = 400 / 100 = RMB 4.
// FX loss = 200 × 0.02 = RMB 4.
const B2B_FIXTURE = Object.freeze({
  mode: 'b2b',
  incoterm: 'DDP',
  quantity: 100,
  purchasePriceRmb: 113,
  sellingPriceForeign: 40,
  fxRate: 5,
  vatRate: 0.13,
  rebateRate: 0.13,
  fxLossRate: 0.02,
  targetMarginRate: 0.20,
  lengthCm: 10,
  widthCm: 10,
  heightCm: 10,
  unitWeightKg: 2,
  volumetricDivisor: 5000,
  shippingMethod: 'sea_lcl',
  domesticFreightRmb: 300,
  intlFreightPerKgRmb: 7,
  containerTotalFreightRmb: 2500,
  insuranceRate: 0.01,
  destDutyRate: 0.08,
  destClearanceRmb: 400,

  // Deliberately nonzero: B2B must ignore B2C-only fees.
  firstLegPerKgRmb: 25,
  lastMileFeeForeign: 6,
  platformCommissionRate: 0.15,
  creatorCommissionRate: 0.10,
  adCostRate: 0.12,
  returnLossRate: 0.05
});

// Revenue = RMB 200.
// Fixed cost = 50 + 2 × 10 + 4 × 5 = RMB 90.
// Variable rate = 10% + 5% + 12% + 3% + 4% + 1% = 35%.
// Profit = 200 - 90 - 70 = RMB 40.
// Net margin = 20%; break-even ACoS = 32%; ROAS = 3.125.
const B2C_FIXTURE = Object.freeze({
  ...B2B_FIXTURE,
  mode: 'b2c',
  purchasePriceRmb: 50,
  vatRate: 0,
  rebateRate: 0,
  fxLossRate: 0.01,
  firstLegPerKgRmb: 10,
  lastMileFeeForeign: 4,
  platformCommissionRate: 0.10,
  creatorCommissionRate: 0.05,
  adCostRate: 0.12,
  returnLossRate: 0.03,
  destDutyRate: 0.04,
  targetMarginRate: 0.18
});

// ---------------------------------------------------------------------------
// 1. Preset integrity and complete accounting reconciliation
// ---------------------------------------------------------------------------

section('1. Presets and accounting reconciliation');

test('Exactly four distinct presets are available', () => {
  assert.ok(Array.isArray(PRESETS), 'PRESETS must be an array');
  assert.strictEqual(PRESETS.length, 4);

  const ids = PRESETS.map((preset) => preset.id);

  assert.strictEqual(new Set(ids).size, 4, 'preset IDs must be unique');

  assert.deepStrictEqual(
    ids.slice().sort(),
    [
      'jinan_autoparts_b2b',
      'jinan_laser_b2b',
      'sd_battery_rebate_b2b',
      'luzhong_home_b2c'
    ].sort()
  );
});

for (const preset of PRESETS) {
  test(`${preset.id}: finite results, balanced waterfall and valid health`, () => {
    const input = { ...preset };
    const before = { ...input };
    const result = calculate(input);

    assert.deepStrictEqual(input, before, 'calculate() must not mutate its input');

    assertAllNumbersFinite(result, preset.id);

    const requiredNumericFields = [
      'priceExclVatRmb',
      'taxRebateRmb',
      'vatDiffCostRmb',
      'netPurchaseRmb',
      'volumetricWeightKg',
      'chargeableWeightKg',
      'revenueRmb',
      'fixedCostRmb',
      'variableRate',
      'variableCostRmb',
      'totalCostRmb',
      'netProfitRmb',
      'netMarginRate',
      'totalProfitRmb',
      'roiRate',
      'breakEvenForeign',
      'suggestedPriceForeign'
    ];

    for (const field of requiredNumericFields) {
      assertFinite(result[field], `${preset.id}.${field}`);
    }

    assert.strictEqual(result.mode, preset.mode);
    assert.strictEqual(result.quantity, preset.quantity);
    assert.strictEqual(result.incoterm, preset.incoterm);

    assertAccountingIdentities(result);
    assertWaterfallBalanced(result);
    assertCostBreakdown(result);
    assertHealthLevel(result.healthLevel, result.netMarginRate);

    assert.strictEqual(result.summary.healthLevel, result.healthLevel);
    assert.strictEqual(result.suggestedPriceImpossible, false);

    assert.ok(
      typeof result.verdict.headline === 'string' &&
        result.verdict.headline.length > 0,
      'verdict must contain a headline'
    );

    assert.ok(Array.isArray(result.verdict.bullets));
    assert.strictEqual(result.verdict.bullets.length, 3);
  });
}

test('Health levels classify exact 8% and 18% boundaries correctly', () => {
  const cases = [
    { purchasePriceRmb: 110, expected: 'danger' },
    { purchasePriceRmb: 93, expected: 'danger' },
    { purchasePriceRmb: 92, expected: 'warning' },
    { purchasePriceRmb: 83, expected: 'warning' },
    { purchasePriceRmb: 82, expected: 'healthy' },
    { purchasePriceRmb: 75, expected: 'healthy' }
  ];

  for (const item of cases) {
    const result = calculate({
      mode: 'b2b',
      incoterm: 'EXW',
      sellingPriceForeign: 100,
      fxRate: 1,
      purchasePriceRmb: item.purchasePriceRmb
    });

    assert.strictEqual(
      result.healthLevel,
      item.expected,
      `incorrect health level at cost ${item.purchasePriceRmb}`
    );
  }
});

// ---------------------------------------------------------------------------
// 2. VAT and export rebate accounting
// ---------------------------------------------------------------------------

section('2. VAT and export rebate math');

const VAT_CASES = [
  {
    rebateRate: 0.13,
    taxRebateRmb: 13,
    vatDiffCostRmb: 0,
    netPurchaseRmb: 100
  },
  {
    rebateRate: 0.06,
    taxRebateRmb: 6,
    vatDiffCostRmb: 7,
    netPurchaseRmb: 107
  },
  {
    rebateRate: 0,
    taxRebateRmb: 0,
    vatDiffCostRmb: 13,
    netPurchaseRmb: 113
  }
];

for (const scenario of VAT_CASES) {
  test(`P=113, VAT=13%, rebate=${scenario.rebateRate * 100}%`, () => {
    const result = calculate({
      mode: 'b2b',
      incoterm: 'EXW',
      quantity: 10,
      purchasePriceRmb: 113,
      vatRate: 0.13,
      rebateRate: scenario.rebateRate,
      sellingPriceForeign: 150,
      fxRate: 1
    });

    assertClose(result.priceExclVatRmb, 100, EXACT_TOLERANCE, 'price excluding VAT');

    assertClose(
      result.taxRebateRmb,
      scenario.taxRebateRmb,
      EXACT_TOLERANCE,
      'tax rebate'
    );

    assertClose(
      result.vatDiffCostRmb,
      scenario.vatDiffCostRmb,
      EXACT_TOLERANCE,
      'VAT differential'
    );

    assertClose(
      result.netPurchaseRmb,
      scenario.netPurchaseRmb,
      EXACT_TOLERANCE,
      'net purchase'
    );

    assertClose(
      result.netPurchaseRmb,
      result.priceExclVatRmb + result.vatDiffCostRmb,
      EXACT_TOLERANCE,
      'VAT differential must be included exactly once'
    );

    assertClose(
      result.fixedCostRmb,
      scenario.netPurchaseRmb,
      EXACT_TOLERANCE,
      'fixed cost must not double-count the VAT differential'
    );

    assertClose(
      result.netProfitRmb,
      150 - scenario.netPurchaseRmb,
      EXACT_TOLERANCE,
      'profit after rebate'
    );

    assertClose(
      result.totalTaxRebateRmb,
      scenario.taxRebateRmb * 10,
      EXACT_TOLERANCE,
      'shipment tax rebate'
    );

    const rebateSteps = result.waterfall.filter(
      (step) => step.key === 'taxRebate'
    );

    assert.strictEqual(
      rebateSteps.length,
      scenario.taxRebateRmb > 0 ? 1 : 0,
      'rebate waterfall movement must match the actual rebate'
    );

    if (rebateSteps.length > 0) {
      assertClose(
        rebateSteps[0].value,
        scenario.taxRebateRmb,
        EXACT_TOLERANCE,
        'waterfall rebate'
      );
    }

    assertWaterfallBalanced(result);
  });
}

test('Removing a rebate reduces profit by exactly the lost rebate', () => {
  const original = calculate(B2B_FIXTURE);
  const withoutRebate = calculate({ ...B2B_FIXTURE, rebateRate: 0 });

  assertClose(
    original.netProfitRmb - withoutRebate.netProfitRmb,
    original.taxRebateRmb,
    EXACT_TOLERANCE,
    'profit impact of rebate removal'
  );
});

// ---------------------------------------------------------------------------
// 3. Incoterms 2020 cost boundaries
// ---------------------------------------------------------------------------

section('3. Incoterms cost boundaries');

const INCOTERM_CASES = [
  {
    term: 'EXW',
    domestic: 0,
    international: 0,
    insuranceRate: 0,
    insurance: 0,
    dutyRate: 0,
    duty: 0,
    clearance: 0,
    fixedCost: 100,
    variableRate: 0.02,
    profit: 96
  },
  {
    term: 'FOB',
    domestic: 3,
    international: 0,
    insuranceRate: 0,
    insurance: 0,
    dutyRate: 0,
    duty: 0,
    clearance: 0,
    fixedCost: 103,
    variableRate: 0.02,
    profit: 93
  },
  {
    term: 'CIF',
    domestic: 3,
    international: 14,
    insuranceRate: 0.011,
    insurance: 2.2,
    dutyRate: 0,
    duty: 0,
    clearance: 0,
    fixedCost: 117,
    variableRate: 0.031,
    profit: 76.8
  },
  {
    term: 'DDP',
    domestic: 3,
    international: 14,
    insuranceRate: 0.011,
    insurance: 2.2,
    dutyRate: 0.08,
    duty: 16,
    clearance: 4,
    fixedCost: 121,
    variableRate: 0.111,
    profit: 56.8
  }
];

for (const expected of INCOTERM_CASES) {
  test(`${expected.term}: exact seller-side fixed and variable costs`, () => {
    const result = calculate({
      ...B2B_FIXTURE,
      incoterm: expected.term
    });

    assert.strictEqual(result.incoterm, expected.term);
    assert.strictEqual(result.tradeTerm, expected.term);

    const expectedFields = {
      revenueRmb: 200,
      domesticPerUnitRmb: expected.domestic,
      intlFreightPerUnitRmb: expected.international,
      insuranceRateEffective: expected.insuranceRate,
      insuranceRmb: expected.insurance,
      dutyRateEffective: expected.dutyRate,
      dutyRmb: expected.duty,
      destClearancePerUnitRmb: expected.clearance,
      fixedCostRmb: expected.fixedCost,
      variableRate: expected.variableRate,
      variableCostRmb: expected.variableRate * 200,
      fxLossRmb: 4,
      netProfitRmb: expected.profit,
      totalLogisticsRmb:
        expected.domestic + expected.international + expected.clearance,
      firstLegPerUnitRmb: 0,
      lastMilePerUnitRmb: 0,
      platformFeesRmb: 0
    };

    for (const [field, value] of Object.entries(expectedFields)) {
      assertClose(
        result[field],
        value,
        EXACT_TOLERANCE,
        `${expected.term}.${field}`
      );
    }

    assert.strictEqual(result.breakEvenAcos, null);
    assert.strictEqual(result.breakEvenRoas, null);

    assertAccountingIdentities(result);
    assertWaterfallBalanced(result);
    assertCostBreakdown(result);
  });
}

test('EXW ≤ FOB ≤ CIF ≤ DDP for fixed, variable and total costs', () => {
  const results = INCOTERM_CASES.map(({ term }) =>
    calculate({ ...B2B_FIXTURE, incoterm: term })
  );

  for (let i = 1; i < results.length; i += 1) {
    const previous = results[i - 1];
    const current = results[i];

    for (const field of [
      'fixedCostRmb',
      'variableRate',
      'variableCostRmb',
      'totalCostRmb'
    ]) {
      assert.ok(
        previous[field] <= current[field],
        `${field} must not decrease from ${previous.incoterm} ` +
          `to ${current.incoterm}`
      );
    }

    assert.ok(
      previous.netProfitRmb >= current.netProfitRmb,
      `profit must not increase from ${previous.incoterm} ` +
        `to ${current.incoterm}`
    );
  }

  const [exw, fob, cif, ddp] = results;

  assertClose(
    fob.fixedCostRmb - exw.fixedCostRmb,
    B2B_FIXTURE.domesticFreightRmb / B2B_FIXTURE.quantity,
    EXACT_TOLERANCE,
    'EXW → FOB domestic freight'
  );

  assertClose(
    cif.fixedCostRmb - fob.fixedCostRmb,
    B2B_FIXTURE.unitWeightKg * B2B_FIXTURE.intlFreightPerKgRmb,
    EXACT_TOLERANCE,
    'FOB → CIF international freight'
  );

  assertClose(
    cif.variableRate - fob.variableRate,
    1.10 * B2B_FIXTURE.insuranceRate,
    EXACT_TOLERANCE,
    'FOB → CIF effective insurance rate'
  );

  assertClose(
    ddp.fixedCostRmb - cif.fixedCostRmb,
    B2B_FIXTURE.destClearanceRmb / B2B_FIXTURE.quantity,
    EXACT_TOLERANCE,
    'CIF → DDP destination clearance'
  );

  assertClose(
    ddp.variableRate - cif.variableRate,
    B2B_FIXTURE.destDutyRate,
    EXACT_TOLERANCE,
    'CIF → DDP duty rate'
  );
});

test('FCL freight uses shipment total instead of per-kilogram freight', () => {
  for (const term of ['EXW', 'FOB', 'CIF', 'DDP']) {
    const result = calculate({
      ...B2B_FIXTURE,
      incoterm: term,
      shippingMethod: 'sea_fcl',
      containerTotalFreightRmb: 2500,
      intlFreightPerKgRmb: 999
    });

    const expectedFreight = term === 'CIF' || term === 'DDP' ? 25 : 0;

    assertClose(
      result.intlFreightPerUnitRmb,
      expectedFreight,
      EXACT_TOLERANCE,
      `${term} FCL freight`
    );
  }
});

// ---------------------------------------------------------------------------
// 4. Volumetric weight and chargeable weight
// ---------------------------------------------------------------------------

section('4. Volumetric weight detection');

test('Solid wood box: 32 × 24 × 18 / 5000 = 2.7648 kg', () => {
  const preset = PRESETS.find((item) => item.id === 'luzhong_home_b2c');

  assert.ok(preset, 'solid wood box preset must exist');

  const result = calculate(preset);

  assert.strictEqual(result.unitWeightKg, 0.72);
  assert.strictEqual(result.volumetricDivisor, 5000);
  assert.strictEqual(result.volumetricWeightKg, 2.7648);
  assert.strictEqual(result.chargeableWeightKg, 2.7648);
  assert.strictEqual(result.isVolumetricTrap, true);

  assertClose(
    result.volumetricRatio,
    2.7648 / 0.72,
    EXACT_TOLERANCE,
    'volumetric-to-actual weight ratio'
  );

  assertClose(
    result.firstLegPerUnitRmb,
    2.7648 * 22,
    EXACT_TOLERANCE,
    'first-leg freight must use chargeable weight'
  );

  assertClose(
    result.unitCbm,
    0.013824,
    EXACT_TOLERANCE,
    'unit volume in cubic meters'
  );

  assertClose(
    result.totalCbm,
    13.824,
    EXACT_TOLERANCE,
    'shipment volume in cubic meters'
  );
});

test('Dense goods use actual weight without a volumetric trap', () => {
  const result = calculate(B2B_FIXTURE);

  assertClose(result.volumetricWeightKg, 0.2, EXACT_TOLERANCE, 'volume weight');
  assert.strictEqual(result.chargeableWeightKg, 2);
  assert.strictEqual(result.isVolumetricTrap, false);
  assert.strictEqual(result.intlFreightPerUnitRmb, 14);
});

test('Volumetric trap threshold is strictly greater than 115% of actual weight', () => {
  const fixture = {
    ...B2C_FIXTURE,
    lengthCm: 10,
    widthCm: 10,
    volumetricDivisor: 1000,
    unitWeightKg: 1
  };

  const below = calculate({ ...fixture, heightCm: 11 });
  const boundary = calculate({ ...fixture, heightCm: 11.5 });
  const above = calculate({ ...fixture, heightCm: 11.6 });

  assert.strictEqual(below.isVolumetricTrap, false);
  assert.strictEqual(boundary.isVolumetricTrap, false);
  assert.strictEqual(above.isVolumetricTrap, true);

  assertClose(
    boundary.chargeableWeightKg,
    1.15,
    EXACT_TOLERANCE,
    'boundary chargeable weight'
  );

  assertClose(
    above.chargeableWeightKg,
    1.16,
    EXACT_TOLERANCE,
    'above-threshold chargeable weight'
  );
});

// ---------------------------------------------------------------------------
// 5. Reverse pricing and break-even round trips
// ---------------------------------------------------------------------------

section('5. Reverse pricing round trips');

const PRICING_CASES = [
  ...PRESETS.map((preset) => ({
    name: preset.id,
    input: preset
  })),
  ...['EXW', 'FOB', 'CIF', 'DDP'].map((term) => ({
    name: `B2B ${term}`,
    input: { ...B2B_FIXTURE, incoterm: term }
  })),
  {
    name: 'B2C controlled fixture',
    input: B2C_FIXTURE
  }
];

for (const { name, input } of PRICING_CASES) {
  test(`${name}: suggested price reaches target margin`, () => {
    const result = calculate(input);

    assert.strictEqual(result.suggestedPriceImpossible, false);
    assertPositiveFinite(result.suggestedPriceForeign, 'suggestedPriceForeign');
    assertPositiveFinite(result.suggestedPriceRmb, 'suggestedPriceRmb');

    assertClose(
      result.suggestedPriceRmb,
      result.fixedCostRmb / (1 - result.variableRate - input.targetMarginRate),
      EXACT_TOLERANCE,
      'analytical target price'
    );

    const repriced = withSellingPrice(input, result.suggestedPriceForeign);

    assertClose(
      repriced.netMarginRate,
      input.targetMarginRate,
      MARGIN_TOLERANCE,
      'target margin round trip'
    );

    assertAllNumbersFinite(repriced);
    assertWaterfallBalanced(repriced);
  });

  test(`${name}: break-even price produces zero profit`, () => {
    const result = calculate(input);

    assertPositiveFinite(result.breakEvenForeign, 'breakEvenForeign');
    assertPositiveFinite(result.breakEvenRmb, 'breakEvenRmb');

    assertClose(
      result.breakEvenRmb,
      result.fixedCostRmb / (1 - result.variableRate),
      EXACT_TOLERANCE,
      'analytical break-even price'
    );

    const repriced = withSellingPrice(input, result.breakEvenForeign);

    assertClose(
      repriced.netProfitRmb,
      0,
      MONEY_TOLERANCE,
      'break-even unit profit'
    );

    assertClose(
      repriced.netMarginRate,
      0,
      MARGIN_TOLERANCE,
      'break-even margin'
    );

    assertAllNumbersFinite(repriced);
    assertWaterfallBalanced(repriced);
  });
}

test('A zero target margin produces the same price as break-even', () => {
  const result = calculate({
    ...B2C_FIXTURE,
    targetMarginRate: 0
  });

  assert.strictEqual(result.suggestedPriceImpossible, false);

  assertClose(
    result.suggestedPriceForeign,
    result.breakEvenForeign,
    EXACT_TOLERANCE,
    'zero-margin suggested price'
  );
});

// ---------------------------------------------------------------------------
// 6. Impossible target margin guard
// ---------------------------------------------------------------------------

section('6. Impossible target margin guard');

const IMPOSSIBLE_CASES = [
  {
    name: 'exactly 99% combined rate',
    variableRate: 0.79,
    targetMarginRate: 0.20
  },
  {
    name: '99% boundary with decimal floating-point arithmetic',
    variableRate: 0.69,
    targetMarginRate: 0.30
  },
  {
    name: 'above 99% but below 100%',
    variableRate: 0.795,
    targetMarginRate: 0.20
  },
  {
    name: 'exactly 100% combined rate',
    variableRate: 0.80,
    targetMarginRate: 0.20
  },
  {
    name: 'negative pricing denominator',
    variableRate: 0.90,
    targetMarginRate: 0.25
  },
  {
    name: '100% variable rate',
    variableRate: 1,
    targetMarginRate: 0
  }
];

for (const scenario of IMPOSSIBLE_CASES) {
  test(`${scenario.name}: suggested prices are null`, () => {
    const result = calculate({
      mode: 'b2b',
      incoterm: 'EXW',
      purchasePriceRmb: 100,
      sellingPriceForeign: 30,
      fxRate: 7,
      fxLossRate: scenario.variableRate,
      targetMarginRate: scenario.targetMarginRate
    });

    assertClose(
      result.variableRate,
      scenario.variableRate,
      EXACT_TOLERANCE,
      'variable rate'
    );

    assert.strictEqual(result.suggestedPriceImpossible, true);
    assert.strictEqual(result.suggestedPriceForeign, null);
    assert.strictEqual(result.suggestedPriceRmb, null);
    assert.strictEqual(result.summary.suggestedPriceForeign, null);

    if (scenario.variableRate >= 0.99) {
      assert.strictEqual(result.breakEvenForeign, null);
      assert.strictEqual(result.breakEvenRmb, null);
    } else {
      assertPositiveFinite(
        result.breakEvenForeign,
        'break-even price remains available'
      );
    }

    assertAllNumbersFinite(result);
  });
}

test('A combined rate just below 99% remains feasible', () => {
  const input = {
    mode: 'b2b',
    incoterm: 'EXW',
    purchasePriceRmb: 100,
    sellingPriceForeign: 30,
    fxRate: 7,
    fxLossRate: 0.7899,
    targetMarginRate: 0.20
  };

  const result = calculate(input);

  assert.strictEqual(result.suggestedPriceImpossible, false);
  assertPositiveFinite(result.suggestedPriceForeign, 'suggestedPriceForeign');

  const repriced = withSellingPrice(input, result.suggestedPriceForeign);

  assertClose(
    repriced.netMarginRate,
    input.targetMarginRate,
    MARGIN_TOLERANCE,
    'near-boundary target margin'
  );
});

test('B2C combined fee rates above 100% cannot produce a valid price', () => {
  const result = calculate({
    ...B2C_FIXTURE,
    platformCommissionRate: 0.50,
    creatorCommissionRate: 0.30,
    adCostRate: 0.35,
    returnLossRate: 0.10
  });

  assert.ok(result.variableRate > 1, 'combined variable rate must exceed 100%');
  assert.strictEqual(result.suggestedPriceImpossible, true);
  assert.strictEqual(result.suggestedPriceForeign, null);
  assert.strictEqual(result.suggestedPriceRmb, null);
  assert.strictEqual(result.breakEvenForeign, null);
  assert.strictEqual(result.breakEvenRmb, null);
  assert.ok(result.netProfitRmb < 0);

  assertAllNumbersFinite(result);
  assertWaterfallBalanced(result);
});

// ---------------------------------------------------------------------------
// 7. B2C advertising economics and SKU comparison
// ---------------------------------------------------------------------------

section('7. B2C advertising economics and SKU comparison');

test('B2C exact fees, net profit, break-even ACoS and ROAS', () => {
  const result = calculate(B2C_FIXTURE);

  const expected = {
    revenueRmb: 200,
    netPurchaseRmb: 50,
    firstLegPerUnitRmb: 20,
    lastMilePerUnitRmb: 20,
    fixedCostRmb: 90,
    platformCommissionRmb: 20,
    creatorCommissionRmb: 10,
    adCostRmb: 24,
    returnLossRmb: 6,
    dutyRmb: 8,
    fxLossRmb: 2,
    platformFeesRmb: 60,
    variableRate: 0.35,
    variableCostRmb: 70,
    totalCostRmb: 160,
    netProfitRmb: 40,
    netMarginRate: 0.20,
    breakEvenAcos: 0.32,
    breakEvenRoas: 3.125
  };

  for (const [field, value] of Object.entries(expected)) {
    assertClose(result[field], value, EXACT_TOLERANCE, `B2C.${field}`);
  }

  assertClose(
    result.breakEvenAcos,
    result.netMarginRate + B2C_FIXTURE.adCostRate,
    EXACT_TOLERANCE,
    'break-even ACoS identity'
  );

  assertClose(
    result.breakEvenRoas,
    1 / result.breakEvenAcos,
    EXACT_TOLERANCE,
    'break-even ROAS identity'
  );

  assertAccountingIdentities(result);
  assertWaterfallBalanced(result);
  assertCostBreakdown(result);
});

test('B2C ignores B2B-only freight, clearance and insurance', () => {
  const result = calculate(B2C_FIXTURE);

  assert.strictEqual(result.domesticPerUnitRmb, 0);
  assert.strictEqual(result.intlFreightPerUnitRmb, 0);
  assert.strictEqual(result.destClearancePerUnitRmb, 0);
  assert.strictEqual(result.insuranceRateEffective, 0);
  assert.strictEqual(result.insuranceRmb, 0);

  const altered = calculate({
    ...B2C_FIXTURE,
    incoterm: 'EXW',
    domesticFreightRmb: 999999,
    intlFreightPerKgRmb: 999999,
    containerTotalFreightRmb: 999999,
    destClearanceRmb: 999999,
    insuranceRate: 1
  });

  assertClose(
    altered.netProfitRmb,
    result.netProfitRmb,
    EXACT_TOLERANCE,
    'B2B-only inputs must not change B2C profit'
  );
});

test('Setting actual ACoS to break-even ACoS produces zero profit', () => {
  const base = calculate(B2C_FIXTURE);

  const breakEven = calculate({
    ...B2C_FIXTURE,
    adCostRate: base.breakEvenAcos
  });

  assertClose(
    breakEven.netProfitRmb,
    0,
    MONEY_TOLERANCE,
    'profit at break-even advertising rate'
  );

  assertClose(
    breakEven.netMarginRate,
    0,
    MARGIN_TOLERANCE,
    'margin at break-even advertising rate'
  );

  assertClose(
    breakEven.breakEvenAcos,
    base.breakEvenAcos,
    EXACT_TOLERANCE,
    'break-even ACoS must be independent of current advertising spend'
  );
});

test('Unprofitable before advertising returns null break-even ROAS', () => {
  const result = calculate({
    ...B2C_FIXTURE,
    purchasePriceRmb: 150
  });

  assert.ok(result.breakEvenAcos < 0);
  assert.strictEqual(result.breakEvenRoas, null);

  const noAds = calculate({
    ...B2C_FIXTURE,
    purchasePriceRmb: 150,
    adCostRate: 0
  });

  assert.ok(noAds.netProfitRmb < 0);
  assertAllNumbersFinite(result);
});

test('Near-zero break-even ACoS does not expose an unstable ROAS', () => {
  const result = calculate({
    mode: 'b2c',
    sellingPriceForeign: 100,
    fxRate: 1,
    purchasePriceRmb: 99.6,
    adCostRate: 0
  });

  assertClose(result.breakEvenAcos, 0.004, EXACT_TOLERANCE, 'small ACoS');
  assert.strictEqual(result.breakEvenRoas, null);
});

test('INITIAL_PK_ITEMS contains the rigid and foldable B2C candidates', () => {
  assert.ok(Array.isArray(INITIAL_PK_ITEMS));
  assert.strictEqual(INITIAL_PK_ITEMS.length, 2);

  const [itemA, itemB] = INITIAL_PK_ITEMS;

  assert.strictEqual(itemA.id, 'pk_home_a_rigid');
  assert.strictEqual(itemB.id, 'pk_home_b_foldable');
  assert.strictEqual(itemA.mode, 'b2c');
  assert.strictEqual(itemB.mode, 'b2c');

  for (const field of [
    'sellingPriceForeign',
    'fxRate',
    'platformCommissionRate',
    'creatorCommissionRate',
    'adCostRate',
    'returnLossRate',
    'fxLossRate',
    'firstLegPerKgRmb',
    'lastMileFeeForeign'
  ]) {
    assert.strictEqual(
      itemA[field],
      itemB[field],
      `SKU comparison must hold ${field} constant`
    );
  }
});

test('PK item A: rigid packaging creates a volumetric trap and a loss', () => {
  const item = INITIAL_PK_ITEMS.find((entry) => entry.id === 'pk_home_a_rigid');

  assert.ok(item, 'rigid SKU must exist');

  const result = calculate(item);

  assert.strictEqual(result.isVolumetricTrap, true);

  assertClose(
    result.volumetricWeightKg,
    5.472,
    EXACT_TOLERANCE,
    'item A volumetric weight'
  );

  assertClose(
    result.chargeableWeightKg,
    5.472,
    EXACT_TOLERANCE,
    'item A chargeable weight'
  );

  assertClose(
    result.firstLegPerUnitRmb,
    120.384,
    EXACT_TOLERANCE,
    'item A first-leg freight'
  );

  assertClose(
    result.revenueRmb,
    288.7278,
    EXACT_TOLERANCE,
    'item A revenue'
  );

  assert.ok(result.netProfitRmb < 0, 'item A must lose money');
  assert.ok(result.netMarginRate < 0, 'item A must have a negative margin');
  assert.strictEqual(result.healthLevel, 'danger');

  assertAllNumbersFinite(result);
  assertWaterfallBalanced(result);
});

test('PK item B: foldable packaging is profitable at approximately 20–22%', () => {
  const item = INITIAL_PK_ITEMS.find(
    (entry) => entry.id === 'pk_home_b_foldable'
  );

  assert.ok(item, 'foldable SKU must exist');

  const result = calculate(item);

  assertClose(
    result.volumetricWeightKg,
    1.368,
    EXACT_TOLERANCE,
    'item B volumetric weight'
  );

  assertClose(
    result.chargeableWeightKg,
    1.368,
    EXACT_TOLERANCE,
    'item B chargeable weight'
  );

  assertClose(
    result.firstLegPerUnitRmb,
    30.096,
    EXACT_TOLERANCE,
    'item B first-leg freight'
  );

  assert.ok(result.netProfitRmb > 0, 'item B must be profitable');

  assert.ok(
    result.netMarginRate >= 0.20 && result.netMarginRate <= 0.22,
    `item B margin must be within 20–22%; received ` +
      `${(result.netMarginRate * 100).toFixed(4)}%`
  );

  assert.ok(result.netMarginRate >= item.targetMarginRate);
  assert.strictEqual(result.healthLevel, 'healthy');

  assertAllNumbersFinite(result);
  assertWaterfallBalanced(result);
});

test('SKU comparison: freight savings outweigh the higher purchase price', () => {
  const [itemA, itemB] = INITIAL_PK_ITEMS;
  const rigid = calculate(itemA);
  const foldable = calculate(itemB);

  const freightSavings =
    rigid.firstLegPerUnitRmb - foldable.firstLegPerUnitRmb;

  const purchaseIncrease =
    foldable.netPurchaseRmb - rigid.netPurchaseRmb;

  assertClose(freightSavings, 90.288, EXACT_TOLERANCE, 'freight savings');
  assertClose(purchaseIncrease, 10, EXACT_TOLERANCE, 'purchase increase');

  assertClose(
    foldable.netProfitRmb - rigid.netProfitRmb,
    80.288,
    EXACT_TOLERANCE,
    'net profit improvement'
  );

  assertClose(
    foldable.netProfitRmb - rigid.netProfitRmb,
    freightSavings - purchaseIncrease,
    EXACT_TOLERANCE,
    'profit improvement reconciliation'
  );

  // Use the engine's B2C cost boundary rather than static referenceResult
  // figures, which include a separate domestic freight allocation.
  for (const [input, result] of [
    [itemA, rigid],
    [itemB, foldable]
  ]) {
    const expectedProfit =
      input.sellingPriceForeign * input.fxRate * (1 - 0.395) -
      input.purchasePriceRmb -
      result.firstLegPerUnitRmb -
      input.lastMileFeeForeign * input.fxRate;

    assertClose(
      result.netProfitRmb,
      expectedProfit,
      EXACT_TOLERANCE,
      `${input.id} independently calculated B2C profit`
    );
  }
});

// ---------------------------------------------------------------------------
// 8. Sensitivity matrices, tornado analysis and shipping routes
// ---------------------------------------------------------------------------

section('8. Sensitivity analysis and shipping routes');

const FX_SHIFTS = [-0.06, -0.03, 0, 0.03, 0.06];
const FX_LABELS = ['-6%', '-3%', '0%', '+3%', '+6%'];

const MATRIX_CASES = [
  {
    dimension: 'rebate',
    input: { ...B2B_FIXTURE, rebateRate: 0.06 },
    labels: ['13%', '9%', '6%', '3%', '0%'],
    currentRow: 2,
    rows: [0.13, 0.09, 0.06, 0.03, 0].map((rebateRate) => ({
      rebateRate
    }))
  },
  {
    dimension: 'freight',
    input: B2B_FIXTURE,
    labels: ['-20%', '-10%', '0%', '+10%', '+20%'],
    currentRow: 2,
    rows: [0.8, 0.9, 1, 1.1, 1.2].map((factor) => ({
      domesticFreightRmb: B2B_FIXTURE.domesticFreightRmb * factor,
      intlFreightPerKgRmb: B2B_FIXTURE.intlFreightPerKgRmb * factor
    }))
  },
  {
    dimension: 'duty',
    input: { ...B2B_FIXTURE, destDutyRate: 0.10 },
    labels: ['0%', '5%', '10%', '15%', '20%'],
    currentRow: 2,
    rows: [0, 0.05, 0.10, 0.15, 0.20].map((destDutyRate) => ({
      destDutyRate
    }))
  },
  {
    dimension: 'acos',
    input: B2C_FIXTURE,
    labels: ['2%', '7%', '12%', '17%', '22%'],
    currentRow: 2,
    rows: [0.02, 0.07, 0.12, 0.17, 0.22].map((adCostRate) => ({
      adCostRate
    }))
  }
];

for (const scenario of MATRIX_CASES) {
  test(`${scenario.dimension}: 5×5 matrix, current marker and scenario accuracy`, () => {
    const input = {
      ...scenario.input,
      rowDimension: scenario.dimension
    };

    const before = { ...input };
    const matrix = buildSensitivityMatrix(input);
    const base = calculate(input);

    assert.deepStrictEqual(input, before, 'matrix builder must not mutate input');
    assert.ok(Array.isArray(matrix), 'matrix must be an array');
    assert.strictEqual(matrix.length, 5, 'matrix must have five rows');

    assertAllNumbersFinite(matrix, `${scenario.dimension}Matrix`);

    let currentCount = 0;

    for (let rowIndex = 0; rowIndex < 5; rowIndex += 1) {
      const row = matrix[rowIndex];

      assert.ok(Array.isArray(row), `row ${rowIndex} must be an array`);
      assert.strictEqual(row.length, 5, `row ${rowIndex} must have five columns`);

      for (let colIndex = 0; colIndex < 5; colIndex += 1) {
        const cell = row[colIndex];
        const location = `${scenario.dimension}[${rowIndex}][${colIndex}]`;

        const expected = calculate({
          ...input,
          ...scenario.rows[rowIndex],
          fxRate: input.fxRate * (1 + FX_SHIFTS[colIndex])
        });

        assert.strictEqual(
          cell.rowLabel,
          scenario.labels[rowIndex],
          `${location}.rowLabel`
        );

        assert.strictEqual(
          cell.colLabel,
          FX_LABELS[colIndex],
          `${location}.colLabel`
        );

        assertClose(
          cell.netProfitRmb,
          expected.netProfitRmb,
          EXACT_TOLERANCE,
          `${location}.netProfitRmb`
        );

        assertClose(
          cell.netMarginRate,
          expected.netMarginRate,
          EXACT_TOLERANCE,
          `${location}.netMarginRate`
        );

        assertHealthLevel(cell.level, cell.netMarginRate, `${location}.level`);

        const shouldBeCurrent =
          rowIndex === scenario.currentRow && colIndex === 2;

        assert.strictEqual(
          cell.isCurrent,
          shouldBeCurrent,
          `${location}.isCurrent`
        );

        if (cell.isCurrent) {
          currentCount += 1;

          assertClose(
            cell.netProfitRmb,
            base.netProfitRmb,
            EXACT_TOLERANCE,
            'current cell profit'
          );

          assertClose(
            cell.netMarginRate,
            base.netMarginRate,
            EXACT_TOLERANCE,
            'current cell margin'
          );
        }
      }
    }

    assert.strictEqual(currentCount, 1, 'exactly one cell must be current');
  });
}

test('Rebate outside the policy ladder does not mark a false current cell', () => {
  const matrix = buildSensitivityMatrix({
    ...B2B_FIXTURE,
    rowDimension: 'rebate',
    rebateRate: 0.07
  });

  const currentCells = matrix
    .reduce((cells, row) => cells.concat(row), [])
    .filter((cell) => cell.isCurrent);

  assert.strictEqual(currentCells.length, 0);
});

test('Duty and ACoS scenario windows remain valid near 0% and 100%', () => {
  for (const dimension of ['duty', 'acos']) {
    const field = dimension === 'duty' ? 'destDutyRate' : 'adCostRate';

    for (const rate of [0, 0.02, 0.98, 1]) {
      const input = {
        ...B2C_FIXTURE,
        rowDimension: dimension,
        [field]: rate
      };

      const matrix = buildSensitivityMatrix(input);
      const labels = matrix.map((row) => row[0].rowLabel);
      const currentCells = [];

      assert.strictEqual(matrix.length, 5);
      assert.strictEqual(new Set(labels).size, 5, 'rows must be distinct');

      for (const row of matrix) {
        assert.strictEqual(row.length, 5);

        const percentage = Number.parseFloat(row[0].rowLabel);

        assert.ok(
          percentage >= 0 && percentage <= 100,
          `invalid rate scenario: ${row[0].rowLabel}`
        );

        for (const cell of row) {
          if (cell.isCurrent) {
            currentCells.push(cell);
          }
        }
      }

      assert.strictEqual(
        currentCells.length,
        1,
        `${dimension}=${rate} must have one current cell`
      );

      assertClose(
        currentCells[0].netProfitRmb,
        calculate(input).netProfitRmb,
        EXACT_TOLERANCE,
        `${dimension} boundary current profit`
      );

      assertAllNumbersFinite(matrix);
    }
  }
});

test('B2C freight sensitivity scales both first-leg and last-mile costs', () => {
  const input = {
    ...B2C_FIXTURE,
    rowDimension: 'freight'
  };

  const matrix = buildSensitivityMatrix(input);
  const base = calculate(input);

  const freight = base.firstLegPerUnitRmb + base.lastMilePerUnitRmb;

  assertClose(
    matrix[0][2].netProfitRmb,
    base.netProfitRmb + 0.20 * freight,
    EXACT_TOLERANCE,
    '20% lower B2C freight'
  );

  assertClose(
    matrix[4][2].netProfitRmb,
    base.netProfitRmb - 0.20 * freight,
    EXACT_TOLERANCE,
    '20% higher B2C freight'
  );
});

for (const preset of PRESETS) {
  test(`${preset.id}: tornado drivers sorted by descending profit spread`, () => {
    const input = { ...preset };
    const before = { ...input };
    const drivers = buildTornadoSensitivity(input);
    const base = calculate(input);

    assert.deepStrictEqual(input, before, 'tornado analysis must not mutate input');

    assert.ok(Array.isArray(drivers));
    assert.strictEqual(drivers.length, 5, 'must return the top five drivers');

    assertAllNumbersFinite(drivers, `${preset.id}.tornado`);

    const uniqueKeys = new Set();

    for (let i = 0; i < drivers.length; i += 1) {
      const driver = drivers[i];

      assert.ok(
        typeof driver.key === 'string' && driver.key.length > 0,
        'driver must have a key'
      );

      assert.ok(!uniqueKeys.has(driver.key), `duplicate driver: ${driver.key}`);
      uniqueKeys.add(driver.key);

      assertFinite(driver.lowProfitRmb, `${driver.key}.lowProfitRmb`);
      assertFinite(driver.highProfitRmb, `${driver.key}.highProfitRmb`);
      assertFinite(driver.lowMargin, `${driver.key}.lowMargin`);
      assertFinite(driver.highMargin, `${driver.key}.highMargin`);

      assertClose(
        driver.baseMargin,
        base.netMarginRate,
        EXACT_TOLERANCE,
        `${driver.key}.baseMargin`
      );

      assertClose(
        driver.spreadRmb,
        Math.abs(driver.highProfitRmb - driver.lowProfitRmb),
        EXACT_TOLERANCE,
        `${driver.key}.spreadRmb`
      );

      assert.ok(driver.spreadRmb >= 0, 'profit spread cannot be negative');

      if (i > 0) {
        assert.ok(
          drivers[i - 1].spreadRmb >= driver.spreadRmb,
          `tornado drivers must be sorted descending at index ${i}`
        );
      }
    }
  });
}

test('Tornado analysis applies correct selling-price and purchase-price shocks', () => {
  const drivers = buildTornadoSensitivity(B2B_FIXTURE);

  const selling = drivers.find((driver) => driver.key === 'sellingPriceForeign');
  const purchase = drivers.find((driver) => driver.key === 'purchasePriceRmb');

  assert.ok(selling, 'selling-price driver must be present');
  assert.ok(purchase, 'purchase-price driver must be present');

  for (const [driver, field] of [
    [selling, 'sellingPriceForeign'],
    [purchase, 'purchasePriceRmb']
  ]) {
    const low = calculate({
      ...B2B_FIXTURE,
      [field]: B2B_FIXTURE[field] * 0.90
    });

    const high = calculate({
      ...B2B_FIXTURE,
      [field]: B2B_FIXTURE[field] * 1.10
    });

    assertClose(
      driver.lowProfitRmb,
      low.netProfitRmb,
      EXACT_TOLERANCE,
      `${field} low scenario`
    );

    assertClose(
      driver.highProfitRmb,
      high.netProfitRmb,
      EXACT_TOLERANCE,
      `${field} high scenario`
    );
  }

  assert.ok(selling.highProfitRmb > selling.lowProfitRmb);
  assert.ok(purchase.highProfitRmb < purchase.lowProfitRmb);
});

for (const preset of PRESETS) {
  test(`${preset.id}: four shipping routes with valid transit days`, () => {
    const input = { ...preset };
    const before = { ...input };
    const routes = compareShippingRoutes(input);
    const base = calculate(input);

    assert.deepStrictEqual(input, before, 'route comparison must not mutate input');

    assert.ok(Array.isArray(routes));
    assert.strictEqual(routes.length, 4);

    assert.deepStrictEqual(
      routes.map((route) => route.id).sort(),
      ['sea_fcl', 'sea_lcl', 'rail_qilu', 'air'].sort()
    );

    assertAllNumbersFinite(routes, `${preset.id}.routes`);

    for (const route of routes) {
      assert.ok(
        Number.isInteger(route.transitDays) && route.transitDays > 0,
        `${route.id} has invalid transitDays: ${route.transitDays}`
      );

      assert.ok(
        typeof route.label === 'string' && route.label.length > 0,
        `${route.id} must have a label`
      );

      assertFinite(route.unitFreightRmb, `${route.id}.unitFreightRmb`);
      assertFinite(route.netProfitRmb, `${route.id}.netProfitRmb`);
      assertFinite(route.netMarginRate, `${route.id}.netMarginRate`);

      assert.ok(route.unitFreightRmb >= 0, 'freight cannot be negative');

      assertClose(
        route.totalProfitRmb,
        route.netProfitRmb * input.quantity,
        MONEY_TOLERANCE,
        `${route.id} shipment profit`
      );

      assert.strictEqual(typeof route.recommendedTag, 'string');
    }

    const currentRoute = routes.find(
      (route) => route.id === input.shippingMethod
    );

    assert.ok(currentRoute, 'current shipping method must be returned');

    assertClose(
      currentRoute.netProfitRmb,
      base.netProfitRmb,
      EXACT_TOLERANCE,
      'current route profit'
    );

    assertClose(
      currentRoute.netMarginRate,
      base.netMarginRate,
      EXACT_TOLERANCE,
      'current route margin'
    );

    assertClose(
      currentRoute.unitFreightRmb,
      input.mode === 'b2c'
        ? base.firstLegPerUnitRmb
        : base.intlFreightPerUnitRmb,
      EXACT_TOLERANCE,
      'current route freight'
    );
  });
}

test('EXW and FOB route comparisons do not introduce seller-side freight', () => {
  for (const incoterm of ['EXW', 'FOB']) {
    const input = { ...B2B_FIXTURE, incoterm };
    const base = calculate(input);
    const routes = compareShippingRoutes(input);

    assert.strictEqual(routes.length, 4);

    for (const route of routes) {
      assert.strictEqual(route.unitFreightRmb, 0);

      assertClose(
        route.netProfitRmb,
        base.netProfitRmb,
        EXACT_TOLERANCE,
        `${incoterm}/${route.id} profit`
      );
    }
  }
});

test('Current shipping route preserves explicit zero freight and custom divisor', () => {
  const input = {
    ...B2C_FIXTURE,
    shippingMethod: 'air',
    firstLegPerKgRmb: 0,
    volumetricDivisor: 4500,
    lengthCm: 50,
    widthCm: 40,
    heightCm: 30
  };

  const base = calculate(input);
  const routes = compareShippingRoutes(input);
  const air = routes.find((route) => route.id === 'air');

  assert.ok(air);
  assert.strictEqual(air.unitFreightRmb, 0);

  assertClose(
    air.netProfitRmb,
    base.netProfitRmb,
    EXACT_TOLERANCE,
    'current zero-freight route'
  );
});

// ---------------------------------------------------------------------------
// 9. Input sanitation and edge cases
// ---------------------------------------------------------------------------

section('9. Input sanitation and edge cases');

for (const quantity of [0, -1, -100, -0.5]) {
  test(`quantity=${quantity} is safely normalized to one`, () => {
    const result = calculate({
      ...B2B_FIXTURE,
      quantity
    });

    assert.strictEqual(result.quantity, 1);
    assert.strictEqual(result.input.quantity, 1);
    assert.strictEqual(result.summary.quantity, 1);

    assertClose(
      result.domesticPerUnitRmb,
      B2B_FIXTURE.domesticFreightRmb,
      EXACT_TOLERANCE,
      'domestic freight with normalized quantity'
    );

    assertClose(
      result.destClearancePerUnitRmb,
      B2B_FIXTURE.destClearanceRmb,
      EXACT_TOLERANCE,
      'clearance with normalized quantity'
    );

    assertClose(
      result.totalProfitRmb,
      result.netProfitRmb,
      EXACT_TOLERANCE,
      'shipment profit at quantity one'
    );

    assertAllNumbersFinite(result);
    assertAccountingIdentities(result);
    assertWaterfallBalanced(result);
  });
}

test('Positive fractional quantity is floored to a whole unit', () => {
  const result = calculate({
    ...B2B_FIXTURE,
    quantity: 10.99
  });

  assert.strictEqual(result.quantity, 10);
  assert.strictEqual(result.domesticPerUnitRmb, 30);
  assertAllNumbersFinite(result);
});

for (const fxRate of [0, -7.22, 0.001, 0.01]) {
  test(`fxRate=${fxRate} is safely normalized to a positive minimum`, () => {
    const result = calculate({
      ...B2B_FIXTURE,
      fxRate
    });

    assertPositiveFinite(result.fxRate, 'normalized fxRate');

    assertClose(
      result.fxRate,
      0.010001,
      EXACT_TOLERANCE,
      'minimum FX rate'
    );

    assert.strictEqual(result.input.fxRate, result.fxRate);

    assertClose(
      result.revenueRmb,
      B2B_FIXTURE.sellingPriceForeign * result.fxRate,
      EXACT_TOLERANCE,
      'revenue with sanitized FX rate'
    );

    assertPositiveFinite(result.breakEvenForeign, 'sanitized break-even price');
    assertPositiveFinite(result.suggestedPriceForeign, 'sanitized target price');

    assertAllNumbersFinite(result);
    assertAccountingIdentities(result);
    assertWaterfallBalanced(result);
  });
}

for (const dimension of ['lengthCm', 'widthCm', 'heightCm']) {
  test(`Negative ${dimension} is clamped to zero`, () => {
    const result = calculate({
      ...B2C_FIXTURE,
      [dimension]: -25
    });

    assert.strictEqual(result[dimension], 0);
    assert.strictEqual(result.input[dimension], 0);
    assert.strictEqual(result.volumetricWeightKg, 0);
    assert.strictEqual(result.unitCbm, 0);
    assert.strictEqual(result.totalCbm, 0);
    assert.strictEqual(result.chargeableWeightKg, B2C_FIXTURE.unitWeightKg);
    assert.strictEqual(result.isVolumetricTrap, false);

    assertAllNumbersFinite(result);
    assertWaterfallBalanced(result);
  });
}

test('Negative dimensions and weight cannot create negative logistics costs', () => {
  const result = calculate({
    ...B2C_FIXTURE,
    lengthCm: -32,
    widthCm: -24,
    heightCm: -18,
    unitWeightKg: -0.72,
    volumetricDivisor: -5000
  });

  assert.strictEqual(result.lengthCm, 0);
  assert.strictEqual(result.widthCm, 0);
  assert.strictEqual(result.heightCm, 0);
  assert.strictEqual(result.unitWeightKg, 0);
  assert.strictEqual(result.volumetricDivisor, 1000);
  assert.strictEqual(result.volumetricWeightKg, 0);
  assert.strictEqual(result.chargeableWeightKg, 0);
  assert.strictEqual(result.firstLegPerUnitRmb, 0);
  assert.strictEqual(result.isVolumetricTrap, false);

  assert.ok(result.totalLogisticsRmb >= 0);

  assertAllNumbersFinite(result);
  assertWaterfallBalanced(result);
});

test('Zero volumetric divisor cannot cause division by zero', () => {
  const result = calculate({
    ...B2C_FIXTURE,
    volumetricDivisor: 0
  });

  assert.strictEqual(result.volumetricDivisor, 1000);
  assert.strictEqual(result.volumetricWeightKg, 1);
  assert.strictEqual(result.chargeableWeightKg, 2);

  assertAllNumbersFinite(result);
});

test('Zero selling price returns a finite zero margin and actual cost loss', () => {
  const result = calculate({
    ...B2C_FIXTURE,
    sellingPriceForeign: 0
  });

  assert.strictEqual(result.revenueRmb, 0);
  assert.strictEqual(result.netMarginRate, 0);
  assert.strictEqual(result.variableCostRmb, 0);
  assert.strictEqual(result.healthLevel, 'danger');

  assertClose(
    result.netProfitRmb,
    -result.fixedCostRmb,
    EXACT_TOLERANCE,
    'zero-revenue profit'
  );

  assertAllNumbersFinite(result);
  assertWaterfallBalanced(result);
});

test('Null, undefined and empty inputs return safe default calculations', () => {
  for (const input of [undefined, null, {}, '', 0, false]) {
    const result = calculate(input);

    assert.strictEqual(result.mode, 'b2b');
    assert.strictEqual(result.incoterm, 'FOB');
    assert.strictEqual(result.quantity, 1);
    assert.strictEqual(result.fxRate, 1);
    assert.strictEqual(result.revenueRmb, 0);
    assert.strictEqual(result.netProfitRmb, 0);
    assert.strictEqual(result.netMarginRate, 0);
    assert.strictEqual(result.roiRate, 0);
    assert.strictEqual(result.healthLevel, 'danger');

    assertAllNumbersFinite(result);
    assertWaterfallBalanced(result);
    assertCostBreakdown(result);
  }
});

test('NaN, Infinity and malformed numeric inputs are sanitized', () => {
  const result = calculate({
    ...B2B_FIXTURE,
    quantity: NaN,
    fxRate: Infinity,
    purchasePriceRmb: -Infinity,
    sellingPriceForeign: 'not-a-number',
    lengthCm: NaN,
    widthCm: Infinity,
    heightCm: -Infinity,
    unitWeightKg: true,
    insuranceRate: {},
    rebateRate: 'invalid%',
    domesticFreightRmb: '1,2,3',
    destClearanceRmb: null
  });

  assert.strictEqual(result.quantity, 1);
  assert.strictEqual(result.fxRate, 1);
  assert.strictEqual(result.purchasePriceRmb, 0);
  assert.strictEqual(result.sellingPriceForeign, 0);
  assert.strictEqual(result.lengthCm, 0);
  assert.strictEqual(result.widthCm, 0);
  assert.strictEqual(result.heightCm, 0);
  assert.strictEqual(result.unitWeightKg, 0);
  assert.strictEqual(result.insuranceRate, 0);
  assert.strictEqual(result.rebateRate, 0);
  assert.strictEqual(result.domesticFreightRmb, 0);
  assert.strictEqual(result.destClearanceRmb, 0);

  assertAllNumbersFinite(result);
  assertWaterfallBalanced(result);
});

test('Numeric strings, grouped thousands and explicit percentages are parsed', () => {
  const result = calculate({
    mode: ' B2B ',
    incoterm: ' cif ',
    quantity: ' 2,000 ',
    purchasePriceRmb: '113.00',
    sellingPriceForeign: '2.5e1',
    fxRate: '7.22',
    vatRate: '13%',
    rebateRate: '6％',
    fxLossRate: '1.5%',
    insuranceRate: '0.3%',
    targetMarginRate: '20%',
    domesticFreightRmb: '3,200.00'
  });

  assert.strictEqual(result.mode, 'b2b');
  assert.strictEqual(result.incoterm, 'CIF');
  assert.strictEqual(result.quantity, 2000);
  assert.strictEqual(result.purchasePriceRmb, 113);
  assert.strictEqual(result.sellingPriceForeign, 25);
  assert.strictEqual(result.fxRate, 7.22);
  assert.strictEqual(result.domesticFreightRmb, 3200);

  assertClose(result.vatRate, 0.13, EXACT_TOLERANCE, 'parsed VAT');
  assertClose(result.rebateRate, 0.06, EXACT_TOLERANCE, 'parsed rebate');
  assertClose(result.fxLossRate, 0.015, EXACT_TOLERANCE, 'parsed FX loss');
  assertClose(result.insuranceRate, 0.003, EXACT_TOLERANCE, 'parsed insurance');
  assertClose(result.targetMarginRate, 0.20, EXACT_TOLERANCE, 'parsed target');
  assertClose(result.netPurchaseRmb, 107, EXACT_TOLERANCE, 'parsed net purchase');

  assertAllNumbersFinite(result);
  assertWaterfallBalanced(result);
});

test('Individual rates are clamped to the inclusive range [0, 1]', () => {
  const result = calculate({
    ...B2C_FIXTURE,
    vatRate: -0.13,
    rebateRate: -1,
    fxLossRate: -0.01,
    platformCommissionRate: 13,
    creatorCommissionRate: '250%',
    adCostRate: -0.20,
    returnLossRate: 1.5,
    destDutyRate: -0.05,
    targetMarginRate: 2
  });

  assert.strictEqual(result.vatRate, 0);
  assert.strictEqual(result.rebateRate, 0);
  assert.strictEqual(result.fxLossRate, 0);
  assert.strictEqual(result.platformCommissionRate, 1);
  assert.strictEqual(result.creatorCommissionRate, 1);
  assert.strictEqual(result.adCostRate, 0);
  assert.strictEqual(result.returnLossRate, 1);
  assert.strictEqual(result.destDutyRate, 0);
  assert.strictEqual(result.targetMarginRate, 1);

  // The sum of independently valid rates must not itself be clamped.
  assert.strictEqual(result.variableRate, 3);
  assert.strictEqual(result.suggestedPriceImpossible, true);
  assert.strictEqual(result.suggestedPriceForeign, null);

  assertAllNumbersFinite(result);
  assertWaterfallBalanced(result);
});

test('Invalid enums fall back to supported modes, terms and dimensions', () => {
  const result = calculate({
    mode: 'unknown',
    incoterm: 'INVALID',
    shippingMethod: 'unsupported',
    rowDimension: 'unsupported'
  });

  assert.strictEqual(result.mode, 'b2b');
  assert.strictEqual(result.incoterm, 'FOB');
  assert.strictEqual(result.shippingMethod, 'sea_lcl');
  assert.strictEqual(result.rowDimension, 'rebate');

  const b2c = calculate({
    mode: 'b2c',
    rowDimension: 'unsupported'
  });

  assert.strictEqual(b2c.rowDimension, 'acos');

  const alias = calculate({
    tradeTerm: 'ddp'
  });

  assert.strictEqual(alias.incoterm, 'DDP');
  assert.strictEqual(alias.tradeTerm, 'DDP');
});

test('All public APIs accept sanitized edge-case inputs without non-finite output', () => {
  const input = Object.freeze({
    ...B2C_FIXTURE,
    quantity: -10,
    fxRate: 0,
    unitWeightKg: -2,
    lengthCm: -20,
    widthCm: -30,
    heightCm: -40,
    volumetricDivisor: 0,
    sellingPriceForeign: 0,
    targetMarginRate: 1
  });

  const result = calculate(input);
  const matrix = buildSensitivityMatrix(input);
  const tornado = buildTornadoSensitivity(input);
  const routes = compareShippingRoutes(input);

  assertAllNumbersFinite(result, 'edgeCalculation');
  assertAllNumbersFinite(matrix, 'edgeMatrix');
  assertAllNumbersFinite(tornado, 'edgeTornado');
  assertAllNumbersFinite(routes, 'edgeRoutes');

  assert.strictEqual(result.quantity, 1);
  assert.strictEqual(result.suggestedPriceImpossible, true);
  assert.strictEqual(result.suggestedPriceForeign, null);
  assert.strictEqual(matrix.length, 5);
  assert.ok(matrix.every((row) => row.length === 5));
  assert.strictEqual(tornado.length, 5);
  assert.strictEqual(routes.length, 4);

  assertWaterfallBalanced(result);
});

// ---------------------------------------------------------------------------
// Final report
// ---------------------------------------------------------------------------

const total = passed + failed;

console.log('\n' + '-'.repeat(64));
console.log(`Tests: ${total} | Passed: ${passed} | Failed: ${failed}`);
console.log(failed === 0 ? 'ALL TESTS PASSED' : 'TEST SUITE FAILED');
console.log('-'.repeat(64));

process.exitCode = failed === 0 ? 0 : 1;