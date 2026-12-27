(function (window, document) {
  'use strict';

  var PK_STORAGE_KEY = 'margin_studio_pk_items_v1';

  var INCOTERM_ORDER = ['EXW', 'FOB', 'CIF', 'DDP'];

  var INCOTERM_DESC = {
    EXW: '卖方仅承担工厂备货；国内港杂、头程、保险与目的国关税均由买方承担。',
    FOB: '卖方承担至装运港的国内拖车与报关杂费；国际海运及保险由买方承担。',
    CIF: '卖方承担至目的港的国际运费与海运保险（按 110% 投保）；清关关税归买方。',
    DDP: '卖方承担国际运输、保险、目的国清关、进口关税及尾程派送。'
  };

  var PRESET_SPECIAL_TAG = {
    sd_battery_rebate_b2b: '退税退坡',
    luzhong_home_b2c: '抛货'
  };

  var state = {
    activePresetId: null,
    activeTab: 'waterfall',
    heatmapDimension: 'rebate',
    input: {},
    calcResult: null,
    pkItems: []
  };

  var el = {};
  var toastTimer = null;

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getCurrencySymbol(code) {
    var info = window.MarginStudio.Presets.CURRENCY_INFO[code];
    return info ? info.symbol : '$';
  }

  function fmtRmb(val) {
    if (val === null || val === undefined || !isFinite(val)) return '--';
    var sign = val < 0 ? '-' : '';
    return sign + '¥' + Math.abs(val).toLocaleString('zh-CN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function fmtForeign(val, currency) {
    if (val === null || val === undefined || !isFinite(val)) return '--';
    var sym = getCurrencySymbol(currency || state.input.currency);
    var sign = val < 0 ? '-' : '';
    return sign + sym + Math.abs(val).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function fmtPct(rate, digits) {
    if (rate === null || rate === undefined || !isFinite(rate)) return '--';
    return (rate * 100).toFixed(digits === undefined ? 1 : digits) + '%';
  }

  function showToast(msg) {
    if (!el.toast) return;
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.toast.classList.add('hidden');
    }, 2400);
  }

  function cacheDom() {
    el = {
      btnModeB2B: $('btnModeB2B'),
      btnModeB2C: $('btnModeB2C'),
      btnExportExcel: $('btnExportExcel'),
      btnOpenQuotation: $('btnOpenQuotation'),
      btnOpenQuotation2: $('btnOpenQuotation2'),
      btnResetPreset: $('btnResetPreset'),
      presetCards: $('presetCards'),

      inputProductName: $('inputProductName'),
      inputSkuCode: $('inputSkuCode'),
      inputQuantity: $('inputQuantity'),
      inputPurchasePrice: $('inputPurchasePrice'),
      inputVatRate: $('inputVatRate'),
      inputRebateRate: $('inputRebateRate'),
      rebateQuickChips: $('rebateQuickChips'),
      rebateAmountBadge: $('rebateAmountBadge'),
      inputCurrency: $('inputCurrency'),
      inputFxRate: $('inputFxRate'),

      inputUnitWeight: $('inputUnitWeight'),
      inputVolDivisor: $('inputVolDivisor'),
      inputLength: $('inputLength'),
      inputWidth: $('inputWidth'),
      inputHeight: $('inputHeight'),
      valActualWeight: $('valActualWeight'),
      valVolWeight: $('valVolWeight'),
      valChargeWeight: $('valChargeWeight'),
      valTotalCbm: $('valTotalCbm'),
      barActualWeight: $('barActualWeight'),
      barVolWeight: $('barVolWeight'),
      volTrapTag: $('volTrapTag'),
      volTrapAlert: $('volTrapAlert'),

      b2bLogisticsBlock: $('b2bLogisticsBlock'),
      b2cLogisticsBlock: $('b2cLogisticsBlock'),
      incotermPills: $('incotermPills'),
      incotermExplain: $('incotermExplain'),
      inputShippingMethod: $('inputShippingMethod'),
      fieldIntlFreightKg: $('fieldIntlFreightKg'),
      fieldContainerFreight: $('fieldContainerFreight'),
      inputIntlFreightKg: $('inputIntlFreightKg'),
      inputContainerFreight: $('inputContainerFreight'),
      inputDomesticFreight: $('inputDomesticFreight'),
      inputDestDutyB2B: $('inputDestDutyB2B'),
      inputDestClearance: $('inputDestClearance'),
      inputInsuranceRate: $('inputInsuranceRate'),

      platformPills: $('platformPills'),
      inputFirstLegKg: $('inputFirstLegKg'),
      inputLastMile: $('inputLastMile'),
      inputPlatformComm: $('inputPlatformComm'),
      inputCreatorComm: $('inputCreatorComm'),
      inputAdCost: $('inputAdCost'),
      inputReturnLoss: $('inputReturnLoss'),
      inputDestDutyB2C: $('inputDestDutyB2C'),

      inputSellingPrice: $('inputSellingPrice'),
      inputFxLoss: $('inputFxLoss'),
      sliderTargetMargin: $('sliderTargetMargin'),
      valTargetMargin: $('valTargetMargin'),
      btnApplySuggested: $('btnApplySuggested'),
      valSuggestedInline: $('valSuggestedInline'),
      valBreakEvenInline: $('valBreakEvenInline'),
      btnAddToPk: $('btnAddToPk'),

      heroMarginBig: $('heroMarginBig'),
      kpiPriceMain: $('kpiPriceMain'),
      kpiPriceSub: $('kpiPriceSub'),
      kpiProfitMain: $('kpiProfitMain'),
      kpiProfitSub: $('kpiProfitSub'),
      kpiBatchMain: $('kpiBatchMain'),
      kpiBatchSub: $('kpiBatchSub'),
      kpiSpecialLabel: $('kpiSpecialLabel'),
      kpiSpecialMain: $('kpiSpecialMain'),
      kpiSpecialSub: $('kpiSpecialSub'),
      verdictBadge: $('verdictBadge'),
      verdictHeadline: $('verdictHeadline'),
      verdictAction: $('verdictAction'),
      balanceIndicator: $('balanceIndicator'),

      chartWaterfall: $('chartWaterfall'),
      chartDonut: $('chartDonut'),
      auditTableBody: $('auditTableBody'),
      heatmapDimGroup: $('heatmapDimGroup'),
      chartHeatmap: $('chartHeatmap'),
      chartTornado: $('chartTornado'),
      chartShipping: $('chartShipping'),
      shippingTableBody: $('shippingTableBody'),

      pkCountBadge: $('pkCountBadge'),
      pkTableBody: $('pkTableBody'),
      btnAddCurrentPk: $('btnAddCurrentPk'),
      btnResetPk: $('btnResetPk'),
      emailCardsContainer: $('emailCardsContainer'),

      glossaryPopover: $('glossaryPopover'),
      glossaryPopTitle: $('glossaryPopTitle'),
      glossaryPopBody: $('glossaryPopBody'),

      quotationModal: $('quotationModal'),
      quotationContent: $('quotationContent'),
      btnPrintQuotation: $('btnPrintQuotation'),
      toast: $('toast')
    };
  }

  function clonePreset(preset) {
    return Object.assign({}, preset, {
      productName: preset.name || preset.productName || '未命名商品'
    });
  }

  function loadPkItems() {
    try {
      var raw = window.localStorage.getItem(PK_STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return window.MarginStudio.Presets.INITIAL_PK_ITEMS.map(function (item) {
      return Object.assign({}, item, { productName: item.name || item.productName });
    });
  }

  function savePkItems() {
    try {
      window.localStorage.setItem(PK_STORAGE_KEY, JSON.stringify(state.pkItems));
    } catch (e) {}
  }

  function renderPresetCards() {
    var presets = window.MarginStudio.Presets.PRESETS;
    el.presetCards.innerHTML = presets.map(function (p) {
      var activeCls = p.id === state.activePresetId ? ' active' : '';
      var special = PRESET_SPECIAL_TAG[p.id];
      var tagHtml = special ? '<span class="scenario-tag-special">' + escapeHtml(special) + '</span>' : '';
      return (
        '<button type="button" class="scenario-tab' + activeCls + '" data-preset-id="' + escapeHtml(p.id) + '">' +
          escapeHtml(p.name) + tagHtml +
        '</button>'
      );
    }).join('');
  }

  function applyPreset(presetId) {
    var presets = window.MarginStudio.Presets.PRESETS;
    var found = presets.find(function (p) { return p.id === presetId; }) || presets[0];
    state.activePresetId = found.id;
    state.input = clonePreset(found);
    state.heatmapDimension = found.mode === 'b2c' ? 'acos' : 'rebate';

    syncFormFromState();
    renderPresetCards();
    recalcAndRender();
  }

  function updateIncotermChainVisual(term) {
    var idx = INCOTERM_ORDER.indexOf(term);
    if (idx < 0) idx = 1;
    el.incotermPills.querySelectorAll('.chain-node').forEach(function (btn) {
      var t = btn.getAttribute('data-incoterm');
      var tIdx = INCOTERM_ORDER.indexOf(t);
      btn.classList.toggle('covered', tIdx <= idx);
      btn.classList.toggle('active', t === term);
    });
    el.incotermExplain.textContent = INCOTERM_DESC[term] || '';
  }

  function syncFormFromState() {
    var d = state.input;
    var isB2C = d.mode === 'b2c';

    el.btnModeB2B.classList.toggle('active', !isB2C);
    el.btnModeB2B.setAttribute('aria-selected', String(!isB2C));
    el.btnModeB2C.classList.toggle('active', isB2C);
    el.btnModeB2C.setAttribute('aria-selected', String(isB2C));
    el.b2bLogisticsBlock.classList.toggle('hidden', isB2C);
    el.b2cLogisticsBlock.classList.toggle('hidden', !isB2C);

    el.inputProductName.value = d.productName || '';
    el.inputSkuCode.value = d.skuCode || '';
    el.inputQuantity.value = d.quantity;
    el.inputPurchasePrice.value = d.purchasePriceRmb;
    el.inputVatRate.value = Number((d.vatRate * 100).toFixed(2));
    el.inputRebateRate.value = Number((d.rebateRate * 100).toFixed(2));
    el.inputCurrency.value = d.currency || 'USD';
    el.inputFxRate.value = d.fxRate;

    document.querySelectorAll('.currency-code').forEach(function (node) {
      node.textContent = d.currency || 'USD';
    });

    var rebatePct = Math.round(d.rebateRate * 1000) / 10;
    el.rebateQuickChips.querySelectorAll('.seg-chip').forEach(function (btn) {
      btn.classList.toggle('active', Number(btn.getAttribute('data-rebate')) === rebatePct);
    });

    el.inputUnitWeight.value = d.unitWeightKg;
    el.inputVolDivisor.value = String(d.volumetricDivisor || 5000);
    el.inputLength.value = d.lengthCm;
    el.inputWidth.value = d.widthCm;
    el.inputHeight.value = d.heightCm;

    updateIncotermChainVisual(d.incoterm || 'FOB');
    el.inputShippingMethod.value = d.shippingMethod || 'sea_lcl';
    var isFcl = d.shippingMethod === 'sea_fcl';
    el.fieldContainerFreight.classList.toggle('hidden', !isFcl);
    el.fieldIntlFreightKg.classList.toggle('hidden', isFcl);
    el.inputIntlFreightKg.value = d.intlFreightPerKgRmb;
    el.inputContainerFreight.value = d.containerTotalFreightRmb;
    el.inputDomesticFreight.value = d.domesticFreightRmb;
    el.inputDestDutyB2B.value = Number((d.destDutyRate * 100).toFixed(2));
    el.inputDestClearance.value = d.destClearanceRmb;
    el.inputInsuranceRate.value = Number((d.insuranceRate * 100).toFixed(3));

    el.platformPills.querySelectorAll('.seg-chip').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-platform') === d.platform);
    });
    el.inputFirstLegKg.value = d.firstLegPerKgRmb;
    el.inputLastMile.value = d.lastMileFeeForeign;
    el.inputPlatformComm.value = Number((d.platformCommissionRate * 100).toFixed(2));
    el.inputCreatorComm.value = Number((d.creatorCommissionRate * 100).toFixed(2));
    el.inputAdCost.value = Number((d.adCostRate * 100).toFixed(2));
    el.inputReturnLoss.value = Number((d.returnLossRate * 100).toFixed(2));
    el.inputDestDutyB2C.value = Number((d.destDutyRate * 100).toFixed(2));

    el.inputSellingPrice.value = d.sellingPriceForeign;
    el.inputFxLoss.value = Number((d.fxLossRate * 100).toFixed(2));
    var targetPct = Math.round((d.targetMarginRate || 0.2) * 100);
    el.sliderTargetMargin.value = Math.max(5, Math.min(45, targetPct));
    el.valTargetMargin.textContent = targetPct + '%';

    el.heatmapDimGroup.querySelectorAll('.seg-chip').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-dim') === state.heatmapDimension);
    });
  }

  function readInputNumber(node, fallback) {
    var n = parseFloat(node.value);
    return isFinite(n) ? n : fallback;
  }

  function readStateFromForm() {
    var d = state.input;
    d.productName = el.inputProductName.value.trim() || '未命名商品';
    d.skuCode = el.inputSkuCode.value.trim() || 'SKU-DEMO';
    d.quantity = Math.max(1, Math.floor(readInputNumber(el.inputQuantity, 100)));
    d.purchasePriceRmb = Math.max(0, readInputNumber(el.inputPurchasePrice, 0));
    d.vatRate = Math.max(0, readInputNumber(el.inputVatRate, 13)) / 100;
    d.rebateRate = Math.max(0, readInputNumber(el.inputRebateRate, 0)) / 100;
    d.currency = el.inputCurrency.value || 'USD';
    d.fxRate = Math.max(0.1, readInputNumber(el.inputFxRate, 7.22));

    d.unitWeightKg = Math.max(0, readInputNumber(el.inputUnitWeight, 0.5));
    d.volumetricDivisor = parseInt(el.inputVolDivisor.value, 10) || 5000;
    d.lengthCm = Math.max(0, readInputNumber(el.inputLength, 10));
    d.widthCm = Math.max(0, readInputNumber(el.inputWidth, 10));
    d.heightCm = Math.max(0, readInputNumber(el.inputHeight, 10));

    d.shippingMethod = el.inputShippingMethod.value || 'sea_lcl';
    d.intlFreightPerKgRmb = Math.max(0, readInputNumber(el.inputIntlFreightKg, 0));
    d.containerTotalFreightRmb = Math.max(0, readInputNumber(el.inputContainerFreight, 0));
    d.domesticFreightRmb = Math.max(0, readInputNumber(el.inputDomesticFreight, 0));
    d.destClearanceRmb = Math.max(0, readInputNumber(el.inputDestClearance, 0));
    d.insuranceRate = Math.max(0, readInputNumber(el.inputInsuranceRate, 0.3)) / 100;

    if (d.mode === 'b2b') {
      d.destDutyRate = Math.max(0, readInputNumber(el.inputDestDutyB2B, 0)) / 100;
      el.inputDestDutyB2C.value = el.inputDestDutyB2B.value;
    } else {
      d.destDutyRate = Math.max(0, readInputNumber(el.inputDestDutyB2C, 0)) / 100;
      el.inputDestDutyB2B.value = el.inputDestDutyB2C.value;
    }

    d.firstLegPerKgRmb = Math.max(0, readInputNumber(el.inputFirstLegKg, 0));
    d.lastMileFeeForeign = Math.max(0, readInputNumber(el.inputLastMile, 0));
    d.platformCommissionRate = Math.max(0, readInputNumber(el.inputPlatformComm, 0)) / 100;
    d.creatorCommissionRate = Math.max(0, readInputNumber(el.inputCreatorComm, 0)) / 100;
    d.adCostRate = Math.max(0, readInputNumber(el.inputAdCost, 0)) / 100;
    d.returnLossRate = Math.max(0, readInputNumber(el.inputReturnLoss, 0)) / 100;

    d.sellingPriceForeign = Math.max(0, readInputNumber(el.inputSellingPrice, 0));
    d.fxLossRate = Math.max(0, readInputNumber(el.inputFxLoss, 0)) / 100;
    d.targetMarginRate = (parseFloat(el.sliderTargetMargin.value) || 20) / 100;

    var rebatePct = Math.round(d.rebateRate * 1000) / 10;
    el.rebateQuickChips.querySelectorAll('.seg-chip').forEach(function (btn) {
      btn.classList.toggle('active', Number(btn.getAttribute('data-rebate')) === rebatePct);
    });
    el.valTargetMargin.textContent = Math.round(d.targetMarginRate * 100) + '%';
    var isFcl = d.shippingMethod === 'sea_fcl';
    el.fieldContainerFreight.classList.toggle('hidden', !isFcl);
    el.fieldIntlFreightKg.classList.toggle('hidden', isFcl);
    document.querySelectorAll('.currency-code').forEach(function (node) {
      node.textContent = d.currency;
    });
  }

  function buildSituationCopy(d, r) {
    var priceStr = fmtForeign(d.sellingPriceForeign, d.currency);
    var beStr = r.breakEvenForeign !== null ? fmtForeign(r.breakEvenForeign, d.currency) : '无法保本';
    var topSlice = (r.costBreakdown || []).slice().sort(function (a, b) { return b.value - a.value; })[0];
    var topCostNote = topSlice
      ? ('最大成本项为' + topSlice.label + '（' + fmtRmb(topSlice.value) + '，占总成本 ' + fmtPct(topSlice.shareRate, 0) + '）。')
      : '';

    var headline;
    var action;
    if (r.netProfitRmb < 0) {
      headline = '按当前 ' + priceStr + ' 报价每件倒亏 ' + fmtRmb(Math.abs(r.netProfitRmb)) + '，低于保本底价 ' + beStr + '。';
      if (r.isVolumetricTrap) {
        action = '主因包装体积重达实重 ' + r.volumetricRatio.toFixed(1) + ' 倍导致头程过高；优先改折叠/压缩包装，或提价至 ' +
          (r.suggestedPriceForeign !== null ? fmtForeign(r.suggestedPriceForeign, d.currency) : beStr) + ' 以上。';
      } else {
        action = topCostNote + (r.suggestedPriceForeign !== null
          ? ' 若按目标净利率 ' + fmtPct(d.targetMarginRate, 0) + ' 核价，需提价至 ' + fmtForeign(r.suggestedPriceForeign, d.currency) + '。'
          : ' 当前比例费率合计过高，须先压缩佣金或广告占比。');
      }
    } else if (r.healthLevel === 'warning') {
      headline = '按 ' + priceStr + ' 报价单件净赚 ' + fmtRmb(r.netProfitRmb) + '，安全垫偏薄（距保本价仅差 ' +
        (r.breakEvenForeign !== null ? fmtForeign(d.sellingPriceForeign - r.breakEvenForeign, d.currency) : '--') + '）。';
      action = topCostNote + (d.rebateRate > 0
        ? ' 若出口退税归零，单件利润将减少 ' + fmtRmb(r.taxRebateRmb) + '，建议提前预留调价条款。'
        : ' 建议优化头程通道或小幅提价以对冲汇率波动。');
    } else {
      headline = '按 ' + priceStr + ' 报价每件净赚 ' + fmtRmb(r.netProfitRmb) + '，整单 ' + d.quantity.toLocaleString('zh-CN') + ' 件预计净利 ' + fmtRmb(r.totalProfitRmb) + '。';
      action = topCostNote + (d.rebateRate > 0
        ? ' 若退税率降至 0%，单件利润将缩水至 ' + fmtRmb(r.netProfitRmb - r.taxRebateRmb) + '。'
        : ' 当前费率结构稳健，可在下方热力图核对汇率波动区间。');
    }
    return { headline: headline, action: action };
  }

  function renderKpisAndVerdict(r) {
    var d = state.input;

    el.rebateAmountBadge.textContent = '退税 ' + fmtRmb(r.taxRebateRmb) + '/件';
    el.valActualWeight.textContent = d.unitWeightKg.toFixed(2) + ' kg';
    el.valVolWeight.textContent = r.volumetricWeightKg.toFixed(2) + ' kg';
    el.valChargeWeight.textContent = r.chargeableWeightKg.toFixed(2) + ' kg';
    el.valTotalCbm.textContent = r.totalCbm.toFixed(2);

    // Visual proportional weight bars
    var maxW = Math.max(0.01, d.unitWeightKg, r.volumetricWeightKg);
    el.barActualWeight.style.width = Math.max(6, (d.unitWeightKg / maxW) * 100).toFixed(1) + '%';
    el.barVolWeight.style.width = Math.max(6, (r.volumetricWeightKg / maxW) * 100).toFixed(1) + '%';
    el.barVolWeight.classList.toggle('is-trap', r.isVolumetricTrap);
    el.volTrapTag.classList.toggle('hidden', !r.isVolumetricTrap);

    if (r.isVolumetricTrap) {
      el.volTrapAlert.classList.remove('hidden');
      el.volTrapAlert.textContent = '体积重为实重 ' + r.volumetricRatio.toFixed(1) + ' 倍，物流按 ' + r.chargeableWeightKg.toFixed(2) + ' kg 计费';
    } else {
      el.volTrapAlert.classList.add('hidden');
    }

    el.valSuggestedInline.textContent = r.suggestedPriceImpossible
      ? '无法反推'
      : fmtForeign(r.suggestedPriceForeign, d.currency);
    el.valBreakEvenInline.textContent = r.breakEvenForeign === null
      ? '无法保本'
      : fmtForeign(r.breakEvenForeign, d.currency);

    // Focal Hero Profit Block
    el.kpiProfitMain.textContent = fmtRmb(r.netProfitRmb);
    el.kpiProfitMain.className = 'hero-number num is-' + r.healthLevel;
    el.heroMarginBig.textContent = '净利率 ' + fmtPct(r.netMarginRate, 1);
    el.kpiProfitSub.textContent = fmtForeign(r.netProfitForeign, d.currency) + ' / 件';

    var badgeText = r.netProfitRmb < 0 ? '亏损' : (r.healthLevel === 'healthy' ? '毛利充足' : '利润偏薄');
    el.verdictBadge.className = 'status-tag ' + r.healthLevel;
    el.verdictBadge.textContent = badgeText;

    var copy = buildSituationCopy(d, r);
    el.verdictHeadline.textContent = copy.headline;
    el.verdictAction.textContent = copy.action;

    // Quiet Ledger Strip
    el.kpiPriceMain.textContent = fmtForeign(d.sellingPriceForeign, d.currency);
    el.kpiPriceSub.textContent = '折合 ' + fmtRmb(r.revenueRmb) + ' · 保本 ' +
      (r.breakEvenForeign !== null ? fmtForeign(r.breakEvenForeign, d.currency) : '--');

    el.kpiBatchMain.textContent = fmtRmb(r.totalProfitRmb);
    el.kpiBatchSub.textContent = d.quantity.toLocaleString('zh-CN') + ' 件 · ROI ' + fmtPct(r.roiRate, 1);

    if (d.mode === 'b2b') {
      el.kpiSpecialLabel.innerHTML = '出口退税 / 征退税差 <button type="button" class="help-dot" data-glossary="vatDiff">?</button>';
      el.kpiSpecialMain.textContent = fmtRmb(r.taxRebateRmb) + ' / 件';
      el.kpiSpecialSub.textContent = '整单 ' + fmtRmb(r.totalTaxRebateRmb) + ' · 税差 ' + fmtRmb(r.vatDiffCostRmb);
    } else {
      el.kpiSpecialLabel.innerHTML = '保本 ROAS / 广告上限 <button type="button" class="help-dot" data-glossary="breakEvenRoas">?</button>';
      el.kpiSpecialMain.textContent = r.breakEvenRoas !== null ? r.breakEvenRoas.toFixed(2) + 'x' : '已亏损';
      el.kpiSpecialSub.textContent = '广告上限 ' + fmtPct(r.breakEvenAcos, 1) + '（当前 ' + fmtPct(d.adCostRate, 1) + '）';
    }

    if (el.balanceIndicator) {
      el.balanceIndicator.textContent = r.waterfallBalanced ? '科目勾稽平衡 · 人民币单件折算' : '人民币单件折算';
    }
  }

  function renderAuditTable(r) {
    var d = state.input;
    var rev = r.revenueRmb > 0 ? r.revenueRmb : 1;
    var rows = [
      {
        name: '单件销售收入',
        formula: fmtForeign(d.sellingPriceForeign, d.currency) + ' × ' + d.fxRate,
        amt: r.revenueRmb,
        pct: 1,
        cls: ''
      },
      {
        name: '含税采购成本',
        formula: '含税出厂价（增值税 ' + fmtPct(d.vatRate, 0) + '）',
        amt: -d.purchasePriceRmb,
        pct: -d.purchasePriceRmb / rev,
        cls: ''
      }
    ];

    if (r.taxRebateRmb > 0 || d.mode === 'b2b') {
      rows.push({
        name: '出口退税补贴',
        formula: '¥' + d.purchasePriceRmb + ' ÷ (1+' + fmtPct(d.vatRate, 0) + ') × ' + fmtPct(d.rebateRate, 1),
        amt: r.taxRebateRmb,
        pct: r.taxRebateRmb / rev,
        cls: 'text-emerald'
      });
    }

    if (d.mode === 'b2b') {
      rows.push({
        name: '国内港杂与报关',
        formula: d.incoterm === 'EXW' ? 'EXW 由买方承担' : (fmtRmb(d.domesticFreightRmb) + ' ÷ ' + d.quantity + ' 件'),
        amt: -r.domesticPerUnitRmb,
        pct: -r.domesticPerUnitRmb / rev,
        cls: ''
      });
      rows.push({
        name: '国际头程运费',
        formula: (d.incoterm === 'EXW' || d.incoterm === 'FOB')
          ? d.incoterm + ' 由买方承担'
          : (d.shippingMethod === 'sea_fcl'
            ? fmtRmb(d.containerTotalFreightRmb) + ' ÷ ' + d.quantity + ' 件'
            : r.chargeableWeightKg.toFixed(2) + ' kg × ¥' + d.intlFreightPerKgRmb),
        amt: -r.intlFreightPerUnitRmb,
        pct: -r.intlFreightPerUnitRmb / rev,
        cls: ''
      });
      if (r.insuranceRmb > 0 || d.incoterm === 'CIF' || d.incoterm === 'DDP') {
        rows.push({
          name: '运输保险费',
          formula: '售价 × 110% × ' + fmtPct(d.insuranceRate, 2),
          amt: -r.insuranceRmb,
          pct: -r.insuranceRmb / rev,
          cls: ''
        });
      }
      if (d.incoterm === 'DDP') {
        rows.push({
          name: '目的国关税与清关',
          formula: '关税 ' + fmtPct(d.destDutyRate, 1) + ' + 清关 ' + fmtRmb(r.destClearancePerUnitRmb),
          amt: -(r.dutyRmb + r.destClearancePerUnitRmb),
          pct: -(r.dutyRmb + r.destClearancePerUnitRmb) / rev,
          cls: ''
        });
      }
    } else {
      rows.push({
        name: '跨境头程运费',
        formula: r.chargeableWeightKg.toFixed(2) + ' kg × ¥' + d.firstLegPerKgRmb,
        amt: -r.firstLegPerUnitRmb,
        pct: -r.firstLegPerUnitRmb / rev,
        cls: ''
      });
      rows.push({
        name: '尾程履约费',
        formula: fmtForeign(d.lastMileFeeForeign, d.currency) + ' × ' + d.fxRate,
        amt: -r.lastMilePerUnitRmb,
        pct: -r.lastMilePerUnitRmb / rev,
        cls: ''
      });
      rows.push({
        name: '平台与达人佣金',
        formula: '平台 ' + fmtPct(d.platformCommissionRate, 1) + ' + 达人 ' + fmtPct(d.creatorCommissionRate, 1),
        amt: -(r.platformCommissionRmb + r.creatorCommissionRmb),
        pct: -(r.platformCommissionRmb + r.creatorCommissionRmb) / rev,
        cls: ''
      });
      rows.push({
        name: '广告与退货损耗',
        formula: '广告 ' + fmtPct(d.adCostRate, 1) + ' + 退货 ' + fmtPct(d.returnLossRate, 1),
        amt: -(r.adCostRmb + r.returnLossRmb),
        pct: -(r.adCostRmb + r.returnLossRmb) / rev,
        cls: ''
      });
      if (r.dutyRmb > 0) {
        rows.push({
          name: '目的国关税估算',
          formula: '售价 × ' + fmtPct(d.destDutyRate, 1),
          amt: -r.dutyRmb,
          pct: -r.dutyRmb / rev,
          cls: ''
        });
      }
    }

    rows.push({
      name: '结汇汇损',
      formula: '售价 × ' + fmtPct(d.fxLossRate, 2),
      amt: -r.fxLossRmb,
      pct: -r.fxLossRmb / rev,
      cls: ''
    });

    rows.push({
      name: '单件净利润',
      formula: '全科目汇总',
      amt: r.netProfitRmb,
      pct: r.netMarginRate,
      cls: 'row-total ' + (r.netProfitRmb >= 0 ? 'text-emerald' : 'text-rose')
    });

    el.auditTableBody.innerHTML = rows.map(function (row) {
      return (
        '<tr class="' + row.cls + '">' +
          '<td>' + escapeHtml(row.name) + '</td>' +
          '<td class="muted">' + escapeHtml(row.formula) + '</td>' +
          '<td class="num">' + fmtRmb(row.amt) + '</td>' +
          '<td class="num">' + fmtPct(row.pct, 1) + '</td>' +
        '</tr>'
      );
    }).join('');
  }

  function renderShippingTable(routes) {
    el.shippingTableBody.innerHTML = routes.map(function (rt) {
      var marginCls = rt.netMarginRate >= 0.18 ? 'text-emerald'
        : (rt.netMarginRate >= 0.08 ? 'text-amber' : 'text-rose');
      return (
        '<tr>' +
          '<td><strong>' + escapeHtml(rt.label) + '</strong></td>' +
          '<td class="num">' + rt.transitDays + ' 天</td>' +
          '<td class="num">' + fmtRmb(rt.unitFreightRmb) + '</td>' +
          '<td class="num ' + marginCls + '"><strong>' + fmtRmb(rt.netProfitRmb) + '</strong></td>' +
          '<td class="num ' + marginCls + '"><strong>' + fmtPct(rt.netMarginRate, 1) + '</strong></td>' +
          '<td class="num">' + fmtRmb(rt.totalProfitRmb) + '</td>' +
          '<td class="muted">' + escapeHtml(rt.recommendedTag || '—') + '</td>' +
        '</tr>'
      );
    }).join('');
  }

  function renderPkTable() {
    el.pkCountBadge.textContent = String(state.pkItems.length);
    if (state.pkItems.length === 0) {
      el.pkTableBody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:#8a8882;padding:24px;">暂无对比记录</td></tr>';
      return;
    }

    el.pkTableBody.innerHTML = state.pkItems.map(function (item, idx) {
      var res = window.MarginStudio.CalcEngine.calculate(item);
      var status = item.decisionStatus || (res.netMarginRate >= 0.15 ? 'selected' : (res.netProfitRmb < 0 ? 'rejected' : 'watch'));
      var profitCls = res.netProfitRmb >= 0 ? 'text-emerald' : 'text-rose';
      var modeLabel = item.mode === 'b2c' ? 'B2C · ' + (item.platform || '').toUpperCase() : 'B2B · ' + (item.incoterm || 'FOB');
      return (
        '<tr>' +
          '<td><strong>' + escapeHtml(item.productName || item.name) + '</strong><br/><span class="muted">' + escapeHtml(modeLabel) + '</span></td>' +
          '<td class="num">' + fmtRmb(item.purchasePriceRmb) + '</td>' +
          '<td class="num">' + Number(item.unitWeightKg).toFixed(2) + ' / <strong>' + res.chargeableWeightKg.toFixed(2) + ' kg</strong>' +
            (res.isVolumetricTrap ? '<br/><span class="alert-tag">抛货</span>' : '') + '</td>' +
          '<td class="num">' + fmtForeign(item.sellingPriceForeign, item.currency) + '</td>' +
          '<td class="num ' + profitCls + '"><strong>' + fmtRmb(res.netProfitRmb) + '</strong></td>' +
          '<td class="num ' + profitCls + '"><strong>' + fmtPct(res.netMarginRate, 1) + '</strong></td>' +
          '<td>' +
            '<select class="pk-status-select ' + status + '" data-pk-status-idx="' + idx + '">' +
              '<option value="selected"' + (status === 'selected' ? ' selected' : '') + '>入选</option>' +
              '<option value="watch"' + (status === 'watch' ? ' selected' : '') + '>待优化</option>' +
              '<option value="rejected"' + (status === 'rejected' ? ' selected' : '') + '>暂不选</option>' +
            '</select>' +
          '</td>' +
          '<td>' +
            '<input type="text" class="pk-reason-input" data-pk-reason-idx="' + idx + '" value="' + escapeHtml(item.decisionReason || '') + '" placeholder="记录取舍理由" />' +
          '</td>' +
          '<td><button type="button" class="btn-text" data-pk-remove-idx="' + idx + '">移除</button></td>' +
        '</tr>'
      );
    }).join('');
  }

  function renderEmails(r) {
    var emailsObj = window.MarginStudio.ExportTools.generateBusinessEmails(state.input, r);
    var keys = ['initialQuote', 'rebatePriceAdjust', 'priceNegotiation'];
    var fallbackTitles = {
      initialQuote: '首次英文报价',
      rebatePriceAdjust: '退税调整调价函',
      priceNegotiation: '议价底线回复'
    };

    el.emailCardsContainer.innerHTML = keys.map(function (k) {
      var item = emailsObj[k] || {};
      var fullText = 'Subject: ' + (item.subject || '') + '\n\n' + (item.body || '');
      var zhNote = item.summaryZh || item.chineseSummary || item.summary || '';
      return (
        '<div class="email-card">' +
          '<div class="email-card-head">' +
            '<span class="email-card-title">' + escapeHtml(item.title || fallbackTitles[k]) + '</span>' +
            '<button type="button" class="btn btn-quiet btn-sm" data-copy-email="' + k + '">复制</button>' +
          '</div>' +
          (zhNote ? '<div class="email-zh-note">' + escapeHtml(zhNote) + '</div>' : '') +
          '<pre class="email-pre" id="emailPre_' + k + '">' + escapeHtml(fullText) + '</pre>' +
        '</div>'
      );
    }).join('');
  }

  function renderActiveTabVisuals() {
    var r = state.calcResult;
    if (!r) return;
    var Charts = window.MarginStudio.Charts;
    var Engine = window.MarginStudio.CalcEngine;

    if (state.activeTab === 'waterfall') {
      Charts.renderWaterfall(el.chartWaterfall, r);
      Charts.renderCostDonut(el.chartDonut, r);
      renderAuditTable(r);
    } else if (state.activeTab === 'sensitivity') {
      var matInput = Object.assign({}, state.input, { rowDimension: state.heatmapDimension });
      Charts.renderSensitivityHeatmap(el.chartHeatmap, Engine.buildSensitivityMatrix(matInput));
      Charts.renderTornado(el.chartTornado, Engine.buildTornadoSensitivity(state.input));
    } else if (state.activeTab === 'shipping') {
      var routes = Engine.compareShippingRoutes(state.input);
      Charts.renderShippingComparison(el.chartShipping, routes);
      renderShippingTable(routes);
    } else if (state.activeTab === 'pk') {
      renderPkTable();
    } else if (state.activeTab === 'emails') {
      renderEmails(r);
    }
  }

  function recalcAndRender() {
    state.calcResult = window.MarginStudio.CalcEngine.calculate(state.input);
    renderKpisAndVerdict(state.calcResult);
    renderActiveTabVisuals();
    el.pkCountBadge.textContent = String(state.pkItems.length);
  }

  function bindGlossaryTooltips() {
    var glossary = window.MarginStudio.Presets.GLOSSARY;
    function showGlossary(target) {
      var key = target.getAttribute('data-glossary');
      if (!key || !glossary[key]) return;
      el.glossaryPopTitle.textContent = key;
      el.glossaryPopBody.textContent = glossary[key];
      el.glossaryPopover.classList.remove('hidden');
      var rect = target.getBoundingClientRect();
      var left = Math.min(window.innerWidth - 294, Math.max(12, rect.left - 20));
      var top = rect.bottom + 8;
      if (top + 110 > window.innerHeight) top = Math.max(12, rect.top - 96);
      el.glossaryPopover.style.left = left + 'px';
      el.glossaryPopover.style.top = top + 'px';
    }
    function hideGlossary() { el.glossaryPopover.classList.add('hidden'); }
    document.addEventListener('mouseover', function (e) {
      var btn = e.target.closest('.help-dot');
      if (btn) showGlossary(btn);
    });
    document.addEventListener('mouseout', function (e) {
      if (e.target.closest('.help-dot')) hideGlossary();
    });
    document.addEventListener('click', function (e) {
      var btn = e.target.closest('.help-dot');
      if (btn) { e.preventDefault(); showGlossary(btn); } else { hideGlossary(); }
    });
  }

  function bindEvents() {
    [el.btnModeB2B, el.btnModeB2C].forEach(function (btn) {
      btn.addEventListener('click', function () {
        var newMode = btn.getAttribute('data-mode');
        if (state.input.mode === newMode) return;
        state.input.mode = newMode;
        state.heatmapDimension = newMode === 'b2c' ? 'acos' : 'rebate';
        syncFormFromState();
        recalcAndRender();
      });
    });

    el.presetCards.addEventListener('click', function (e) {
      var tab = e.target.closest('[data-preset-id]');
      if (!tab) return;
      applyPreset(tab.getAttribute('data-preset-id'));
    });

    el.btnResetPreset.addEventListener('click', function () {
      applyPreset(state.activePresetId);
      showToast('已恢复默认参数');
    });

    el.inputCurrency.addEventListener('change', function () {
      var info = window.MarginStudio.Presets.CURRENCY_INFO[el.inputCurrency.value];
      if (info) el.inputFxRate.value = info.defaultRate;
      readStateFromForm();
      recalcAndRender();
    });

    el.rebateQuickChips.addEventListener('click', function (e) {
      var chip = e.target.closest('[data-rebate]');
      if (!chip) return;
      el.inputRebateRate.value = chip.getAttribute('data-rebate');
      readStateFromForm();
      recalcAndRender();
    });

    el.incotermPills.addEventListener('click', function (e) {
      var node = e.target.closest('[data-incoterm]');
      if (!node) return;
      state.input.incoterm = node.getAttribute('data-incoterm');
      updateIncotermChainVisual(state.input.incoterm);
      recalcAndRender();
    });

    el.platformPills.addEventListener('click', function (e) {
      var opt = e.target.closest('[data-platform]');
      if (!opt) return;
      var pf = opt.getAttribute('data-platform');
      var defaults = window.MarginStudio.Presets.PLATFORM_DEFAULTS[pf];
      state.input.platform = pf;
      if (defaults) {
        state.input.platformCommissionRate = defaults.platformCommissionRate;
        state.input.creatorCommissionRate = defaults.creatorCommissionRate;
        state.input.adCostRate = defaults.adCostRate;
        state.input.returnLossRate = defaults.returnLossRate;
        state.input.lastMileFeeForeign = defaults.lastMileFeeForeign;
        state.input.firstLegPerKgRmb = defaults.firstLegPerKgRmb;
      }
      syncFormFromState();
      recalcAndRender();
    });

    var formPanel = document.querySelector('.sheet-inputs');
    formPanel.addEventListener('input', function (e) {
      if (e.target.matches('input, select')) { readStateFromForm(); recalcAndRender(); }
    });
    formPanel.addEventListener('change', function (e) {
      if (e.target.matches('select')) { readStateFromForm(); recalcAndRender(); }
    });

    el.btnApplySuggested.addEventListener('click', function () {
      if (!state.calcResult || state.calcResult.suggestedPriceImpossible || state.calcResult.suggestedPriceForeign === null) {
        showToast('当前费率合计过高，请先调低佣金或目标毛利率');
        return;
      }
      var price = Number(state.calcResult.suggestedPriceForeign.toFixed(2));
      state.input.sellingPriceForeign = price;
      el.inputSellingPrice.value = price;
      recalcAndRender();
      showToast('已套用建议价 ' + fmtForeign(price, state.input.currency));
    });

    document.querySelector('.tabs-bar').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-tab]');
      if (!btn) return;
      var tab = btn.getAttribute('data-tab');
      state.activeTab = tab;
      document.querySelectorAll('.tab-btn').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-tab') === tab);
      });
      document.querySelectorAll('.tab-pane').forEach(function (p) {
        p.classList.toggle('active', p.id === 'tab-' + tab);
      });
      renderActiveTabVisuals();
      setTimeout(function () { window.MarginStudio.Charts.resizeAll(); }, 30);
    });

    el.heatmapDimGroup.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-dim]');
      if (!btn) return;
      state.heatmapDimension = btn.getAttribute('data-dim');
      el.heatmapDimGroup.querySelectorAll('.seg-chip').forEach(function (b) {
        b.classList.toggle('active', b === btn);
      });
      renderActiveTabVisuals();
    });

    function addCurrentToPk() {
      var snapshot = Object.assign({}, state.input, {
        id: 'pk_' + Date.now(),
        decisionStatus: state.calcResult.netProfitRmb < 0 ? 'rejected'
          : (state.calcResult.netMarginRate >= 0.15 ? 'selected' : 'watch'),
        decisionReason: state.calcResult.netProfitRmb < 0
          ? '测算亏损（' + fmtPct(state.calcResult.netMarginRate, 1) + '），建议优化包装或提价。'
          : '净利率 ' + fmtPct(state.calcResult.netMarginRate, 1) + '，单件净利 ' + fmtRmb(state.calcResult.netProfitRmb) + '。'
      });
      state.pkItems.unshift(snapshot);
      savePkItems();
      renderPkTable();
      showToast('已加入选品 PK 对比');
    }

    el.btnAddToPk.addEventListener('click', addCurrentToPk);
    el.btnAddCurrentPk.addEventListener('click', addCurrentToPk);

    el.btnResetPk.addEventListener('click', function () {
      state.pkItems = window.MarginStudio.Presets.INITIAL_PK_ITEMS.map(function (item) {
        return Object.assign({}, item, { productName: item.name || item.productName });
      });
      savePkItems();
      renderPkTable();
      showToast('已恢复默认对照');
    });

    el.pkTableBody.addEventListener('change', function (e) {
      var sel = e.target.closest('[data-pk-status-idx]');
      if (sel) {
        var idx = parseInt(sel.getAttribute('data-pk-status-idx'), 10);
        if (state.pkItems[idx]) {
          state.pkItems[idx].decisionStatus = sel.value;
          sel.className = 'pk-status-select ' + sel.value;
          savePkItems();
        }
      }
    });

    el.pkTableBody.addEventListener('input', function (e) {
      var inp = e.target.closest('[data-pk-reason-idx]');
      if (inp) {
        var idx = parseInt(inp.getAttribute('data-pk-reason-idx'), 10);
        if (state.pkItems[idx]) {
          state.pkItems[idx].decisionReason = inp.value;
          savePkItems();
        }
      }
    });

    el.pkTableBody.addEventListener('click', function (e) {
      var del = e.target.closest('[data-pk-remove-idx]');
      if (del) {
        state.pkItems.splice(parseInt(del.getAttribute('data-pk-remove-idx'), 10), 1);
        savePkItems();
        renderPkTable();
      }
    });

    el.emailCardsContainer.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-copy-email]');
      if (!btn) return;
      var pre = $('emailPre_' + btn.getAttribute('data-copy-email'));
      if (!pre) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(pre.textContent).then(function () {
          showToast('已复制到剪贴板');
        });
      }
    });

    el.btnExportExcel.addEventListener('click', function () {
      window.MarginStudio.ExportTools.exportExcelWorkbook(state.input, state.calcResult, state.pkItems);
      showToast('已导出测算底稿');
    });

    function openQuotationModal() {
      el.quotationContent.innerHTML = window.MarginStudio.ExportTools.buildQuotationHtml(state.input, state.calcResult, {
        sellerName: 'Jinan Demo Export Co., Ltd.',
        validityDays: 15
      });
      el.quotationModal.classList.remove('hidden');
    }

    el.btnOpenQuotation.addEventListener('click', openQuotationModal);
    el.btnOpenQuotation2.addEventListener('click', openQuotationModal);
    el.btnPrintQuotation.addEventListener('click', function () { window.print(); });

    document.addEventListener('click', function (e) {
      var closeBtn = e.target.closest('[data-close-modal]');
      if (closeBtn) {
        var m = $(closeBtn.getAttribute('data-close-modal'));
        if (m) m.classList.add('hidden');
      }
      if (e.target.classList.contains('modal-backdrop')) e.target.classList.add('hidden');
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') el.quotationModal.classList.add('hidden');
    });

    window.addEventListener('resize', function () {
      window.MarginStudio.Charts.resizeAll();
    });
  }

  function init() {
    cacheDom();
    state.pkItems = loadPkItems();
    bindGlossaryTooltips();
    bindEvents();
    applyPreset(window.MarginStudio.Presets.PRESETS[0].id);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window, document);
