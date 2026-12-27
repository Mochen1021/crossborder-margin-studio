(function (window, document) {
  'use strict';

  var PK_STORAGE_KEY = 'margin_studio_pk_items_v1';

  var INCOTERM_DESC = {
    EXW: 'EXW 出厂价：卖方只在工厂交货，不承担国内港杂、海运、保险与目的国关税。',
    FOB: 'FOB 离岸价：卖方承担国内集港、拖车与出口报关费；海运与保险由买方承担。',
    CIF: 'CIF 到港价：卖方承担至目的港的国际运费与海运保险（按 110% 投保）；目的港清关关税由买方承担。',
    DDP: 'DDP 完税后交货：卖方包揽海运/空运、保险、目的国清关、进口关税及尾程派送。'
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
    }, 2600);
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
      presetHintText: $('presetHintText'),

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
      valVolWeight: $('valVolWeight'),
      valChargeWeight: $('valChargeWeight'),
      valTotalCbm: $('valTotalCbm'),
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

      kpiPriceMain: $('kpiPriceMain'),
      kpiPriceSub: $('kpiPriceSub'),
      kpiProfitCard: $('kpiProfitCard'),
      kpiProfitMain: $('kpiProfitMain'),
      kpiProfitSub: $('kpiProfitSub'),
      kpiBatchMain: $('kpiBatchMain'),
      kpiBatchSub: $('kpiBatchSub'),
      kpiSpecialLabel: $('kpiSpecialLabel'),
      kpiSpecialMain: $('kpiSpecialMain'),
      kpiSpecialSub: $('kpiSpecialSub'),

      verdictCard: $('verdictCard'),
      verdictBadge: $('verdictBadge'),
      verdictHeadline: $('verdictHeadline'),
      verdictBullets: $('verdictBullets'),
      verdictAction: $('verdictAction'),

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
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      // ignore storage errors on restricted browsers
    }
    return window.MarginStudio.Presets.INITIAL_PK_ITEMS.map(function (item) {
      return Object.assign({}, item, { productName: item.name || item.productName });
    });
  }

  function savePkItems() {
    try {
      window.localStorage.setItem(PK_STORAGE_KEY, JSON.stringify(state.pkItems));
    } catch (e) {
      // ignore
    }
  }

  function renderPresetCards() {
    var presets = window.MarginStudio.Presets.PRESETS;
    el.presetCards.innerHTML = presets.map(function (p) {
      var activeCls = p.id === state.activePresetId ? ' active' : '';
      return (
        '<button type="button" class="preset-card' + activeCls + '" data-preset-id="' + escapeHtml(p.id) + '">' +
          '<div class="preset-card-title">' + escapeHtml(p.name) + '</div>' +
          '<div class="preset-card-tag">' + escapeHtml(p.storyTag || p.subtitle) + '</div>' +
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

    if (el.presetHintText) {
      el.presetHintText.textContent = '💡 ' + (found.highlightNote || '');
    }

    syncFormFromState();
    renderPresetCards();
    recalcAndRender();
  }

  function syncFormFromState() {
    var d = state.input;

    // Mode toggle buttons
    var isB2C = d.mode === 'b2c';
    el.btnModeB2B.classList.toggle('active', !isB2C);
    el.btnModeB2B.setAttribute('aria-selected', String(!isB2C));
    el.btnModeB2C.classList.toggle('active', isB2C);
    el.btnModeB2C.setAttribute('aria-selected', String(isB2C));
    el.b2bLogisticsBlock.classList.toggle('hidden', isB2C);
    el.b2cLogisticsBlock.classList.toggle('hidden', !isB2C);

    // Basic fields
    el.inputProductName.value = d.productName || '';
    el.inputSkuCode.value = d.skuCode || '';
    el.inputQuantity.value = d.quantity;
    el.inputPurchasePrice.value = d.purchasePriceRmb;
    el.inputVatRate.value = Number((d.vatRate * 100).toFixed(2));
    el.inputRebateRate.value = Number((d.rebateRate * 100).toFixed(2));
    el.inputCurrency.value = d.currency || 'USD';
    el.inputFxRate.value = d.fxRate;

    // Update currency code spans
    document.querySelectorAll('.currency-code').forEach(function (node) {
      node.textContent = d.currency || 'USD';
    });

    // Rebate quick chips active state
    var rebatePct = Math.round(d.rebateRate * 1000) / 10;
    el.rebateQuickChips.querySelectorAll('.chip').forEach(function (btn) {
      btn.classList.toggle('active', Number(btn.getAttribute('data-rebate')) === rebatePct);
    });

    // Weight & dimensions
    el.inputUnitWeight.value = d.unitWeightKg;
    el.inputVolDivisor.value = String(d.volumetricDivisor || 5000);
    el.inputLength.value = d.lengthCm;
    el.inputWidth.value = d.widthCm;
    el.inputHeight.value = d.heightCm;

    // B2B fields
    el.incotermPills.querySelectorAll('.pill-opt').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-incoterm') === d.incoterm);
    });
    el.incotermExplain.textContent = INCOTERM_DESC[d.incoterm] || '';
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

    // B2C fields
    el.platformPills.querySelectorAll('.pill-opt').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-platform') === d.platform);
    });
    el.inputFirstLegKg.value = d.firstLegPerKgRmb;
    el.inputLastMile.value = d.lastMileFeeForeign;
    el.inputPlatformComm.value = Number((d.platformCommissionRate * 100).toFixed(2));
    el.inputCreatorComm.value = Number((d.creatorCommissionRate * 100).toFixed(2));
    el.inputAdCost.value = Number((d.adCostRate * 100).toFixed(2));
    el.inputReturnLoss.value = Number((d.returnLossRate * 100).toFixed(2));
    el.inputDestDutyB2C.value = Number((d.destDutyRate * 100).toFixed(2));

    // Pricing
    el.inputSellingPrice.value = d.sellingPriceForeign;
    el.inputFxLoss.value = Number((d.fxLossRate * 100).toFixed(2));
    var targetPct = Math.round((d.targetMarginRate || 0.2) * 100);
    el.sliderTargetMargin.value = Math.max(5, Math.min(45, targetPct));
    el.valTargetMargin.textContent = targetPct + '%';

    // Heatmap seg buttons
    el.heatmapDimGroup.querySelectorAll('.seg-btn').forEach(function (btn) {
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

    // Sync minor visual chips
    var rebatePct = Math.round(d.rebateRate * 1000) / 10;
    el.rebateQuickChips.querySelectorAll('.chip').forEach(function (btn) {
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

  function renderKpisAndVerdict(r) {
    var d = state.input;

    // Inline badges in left panel
    el.rebateAmountBadge.textContent = '退税 ' + fmtRmb(r.taxRebateRmb) + '/件';
    el.valVolWeight.textContent = r.volumetricWeightKg.toFixed(2) + ' kg';
    el.valChargeWeight.textContent = r.chargeableWeightKg.toFixed(2) + ' kg';
    el.valTotalCbm.textContent = r.totalCbm.toFixed(2) + ' CBM';

    if (r.isVolumetricTrap) {
      el.volTrapAlert.classList.remove('hidden');
      el.volTrapAlert.textContent =
        '⚠️ 抛货预警：体积重(' + r.volumetricWeightKg.toFixed(2) + 'kg)是实重(' +
        d.unitWeightKg.toFixed(2) + 'kg)的 ' + r.volumetricRatio.toFixed(1) +
        ' 倍，物流按体积重计费会大幅吃掉利润！';
    } else {
      el.volTrapAlert.classList.add('hidden');
    }

    el.valSuggestedInline.textContent = r.suggestedPriceImpossible
      ? '费率过高无法反推'
      : fmtForeign(r.suggestedPriceForeign, d.currency) + ' (' + fmtRmb(r.suggestedPriceRmb) + ')';
    el.valBreakEvenInline.textContent = r.breakEvenForeign === null
      ? '无法保本'
      : fmtForeign(r.breakEvenForeign, d.currency);

    // KPI 1: Selling Price vs Break-even
    el.kpiPriceMain.textContent = fmtForeign(d.sellingPriceForeign, d.currency);
    el.kpiPriceSub.textContent =
      '折合 ' + fmtRmb(r.revenueRmb) + ' · 保本底价 ' +
      (r.breakEvenForeign !== null ? fmtForeign(r.breakEvenForeign, d.currency) : '无法保本');

    // KPI 2: Net Profit & Margin
    el.kpiProfitCard.classList.remove('is-healthy', 'is-warning', 'is-danger');
    el.kpiProfitCard.classList.add('is-' + r.healthLevel);
    el.kpiProfitMain.textContent = fmtRmb(r.netProfitRmb);
    el.kpiProfitMain.className = 'kpi-value ' + (
      r.healthLevel === 'healthy' ? 'text-emerald' :
      r.healthLevel === 'warning' ? 'text-amber' : 'text-rose'
    );
    el.kpiProfitSub.textContent =
      '净毛利率 ' + fmtPct(r.netMarginRate, 1) + ' · ' + fmtForeign(r.netProfitForeign, d.currency) + '/件';

    // KPI 3: Batch Profit & ROI
    el.kpiBatchMain.textContent = fmtRmb(r.totalProfitRmb);
    el.kpiBatchSub.textContent =
      '整单 ' + d.quantity.toLocaleString('zh-CN') + ' 件 · 资金 ROI ' + fmtPct(r.roiRate, 1);

    // KPI 4: Mode-specific highlight
    if (d.mode === 'b2b') {
      el.kpiSpecialLabel.innerHTML =
        '出口退税 / 征退税差 <button type="button" class="help-dot" data-glossary="vatDiff">?</button>';
      el.kpiSpecialMain.textContent = fmtRmb(r.taxRebateRmb) + '/件';
      el.kpiSpecialSub.textContent =
        '整单退税 ' + fmtRmb(r.totalTaxRebateRmb) + ' · 税差成本 ' + fmtRmb(r.vatDiffCostRmb) + '/件';
    } else {
      el.kpiSpecialLabel.innerHTML =
        '保本 ROAS / 保本广告率 <button type="button" class="help-dot" data-glossary="breakEvenRoas">?</button>';
      el.kpiSpecialMain.textContent = r.breakEvenRoas !== null
        ? r.breakEvenRoas.toFixed(2) + 'x'
        : '已亏损';
      el.kpiSpecialSub.textContent =
        '广告费率上限 ' + fmtPct(r.breakEvenAcos, 1) + '（当前 ' + fmtPct(d.adCostRate, 1) + '）';
    }

    // Plain-Chinese Verdict Card
    var badgeLabel = r.healthLevel === 'healthy' ? '盈利健康'
      : (r.healthLevel === 'warning' ? '利润偏薄' : (r.netProfitRmb < 0 ? '测算亏损' : '高危预警'));
    el.verdictCard.className = 'verdict-card ' + r.healthLevel;
    el.verdictBadge.className = 'verdict-badge ' + r.healthLevel;
    el.verdictBadge.textContent = badgeLabel;
    el.verdictHeadline.textContent = r.verdict.headline;
    el.verdictBullets.innerHTML = (r.verdict.bullets || []).map(function (b) {
      return '<li>' + escapeHtml(b) + '</li>';
    }).join('');
    el.verdictAction.textContent = '👉 决策建议：' + (r.verdict.actionTip || '');
  }

  function renderAuditTable(r) {
    var d = state.input;
    var rev = r.revenueRmb > 0 ? r.revenueRmb : 1;
    var rows = [
      {
        name: '单件销售收入',
        formula: fmtForeign(d.sellingPriceForeign, d.currency) + ' × 汇率 ' + d.fxRate,
        amt: r.revenueRmb,
        pct: 1,
        cls: ''
      },
      {
        name: '(-) 含税采购成本',
        formula: '供应商含税出厂价（增值税率 ' + fmtPct(d.vatRate, 0) + '）',
        amt: -d.purchasePriceRmb,
        pct: -d.purchasePriceRmb / rev,
        cls: ''
      }
    ];

    if (r.taxRebateRmb > 0 || d.mode === 'b2b') {
      rows.push({
        name: '(+) 出口退税补贴',
        formula: '¥' + d.purchasePriceRmb + ' ÷ (1 + ' + fmtPct(d.vatRate, 0) + ') × 退税率 ' + fmtPct(d.rebateRate, 1),
        amt: r.taxRebateRmb,
        pct: r.taxRebateRmb / rev,
        cls: 'text-emerald'
      });
    }

    if (d.mode === 'b2b') {
      rows.push({
        name: '(-) 国内集港与报关分摊',
        formula: d.incoterm === 'EXW' ? 'EXW 术语由买方承担' : (fmtRmb(d.domesticFreightRmb) + ' ÷ ' + d.quantity + ' 件'),
        amt: -r.domesticPerUnitRmb,
        pct: -r.domesticPerUnitRmb / rev,
        cls: ''
      });
      rows.push({
        name: '(-) 国际头程运费',
        formula: (d.incoterm === 'EXW' || d.incoterm === 'FOB')
          ? d.incoterm + ' 术语由买方承担'
          : (d.shippingMethod === 'sea_fcl'
            ? '整柜 ' + fmtRmb(d.containerTotalFreightRmb) + ' ÷ ' + d.quantity + ' 件'
            : '计费重 ' + r.chargeableWeightKg.toFixed(2) + 'kg × ¥' + d.intlFreightPerKgRmb + '/kg'),
        amt: -r.intlFreightPerUnitRmb,
        pct: -r.intlFreightPerUnitRmb / rev,
        cls: ''
      });
      if (r.insuranceRmb > 0 || d.incoterm === 'CIF' || d.incoterm === 'DDP') {
        rows.push({
          name: '(-) 海运/运输保险费',
          formula: '售价(¥) × 110% × 保险率 ' + fmtPct(d.insuranceRate, 2),
          amt: -r.insuranceRmb,
          pct: -r.insuranceRmb / rev,
          cls: ''
        });
      }
      if (d.incoterm === 'DDP') {
        rows.push({
          name: '(-) 目的国进口关税与清关派送',
          formula: '关税 ' + fmtPct(d.destDutyRate, 1) + ' + 清关 ' + fmtRmb(r.destClearancePerUnitRmb) + '/件',
          amt: -(r.dutyRmb + r.destClearancePerUnitRmb),
          pct: -(r.dutyRmb + r.destClearancePerUnitRmb) / rev,
          cls: ''
        });
      }
    } else {
      rows.push({
        name: '(-) 跨境头程运费',
        formula: '计费重 ' + r.chargeableWeightKg.toFixed(2) + 'kg × ¥' + d.firstLegPerKgRmb + '/kg',
        amt: -r.firstLegPerUnitRmb,
        pct: -r.firstLegPerUnitRmb / rev,
        cls: ''
      });
      rows.push({
        name: '(-) 尾程派送 / FBA 履约费',
        formula: fmtForeign(d.lastMileFeeForeign, d.currency) + ' × 汇率 ' + d.fxRate,
        amt: -r.lastMilePerUnitRmb,
        pct: -r.lastMilePerUnitRmb / rev,
        cls: ''
      });
      rows.push({
        name: '(-) 平台佣金 + 达人分润',
        formula: '平台 ' + fmtPct(d.platformCommissionRate, 1) + ' + 达人 ' + fmtPct(d.creatorCommissionRate, 1),
        amt: -(r.platformCommissionRmb + r.creatorCommissionRmb),
        pct: -(r.platformCommissionRmb + r.creatorCommissionRmb) / rev,
        cls: ''
      });
      rows.push({
        name: '(-) 广告投流 + 退货损耗',
        formula: '广告 ' + fmtPct(d.adCostRate, 1) + ' + 退货 ' + fmtPct(d.returnLossRate, 1),
        amt: -(r.adCostRmb + r.returnLossRmb),
        pct: -(r.adCostRmb + r.returnLossRmb) / rev,
        cls: ''
      });
      if (r.dutyRmb > 0) {
        rows.push({
          name: '(-) 目的国进口关税估算',
          formula: '售价(¥) × 关税率 ' + fmtPct(d.destDutyRate, 1),
          amt: -r.dutyRmb,
          pct: -r.dutyRmb / rev,
          cls: ''
        });
      }
    }

    rows.push({
      name: '(-) 结汇与收款汇损',
      formula: '售价(¥) × 汇损率 ' + fmtPct(d.fxLossRate, 2),
      amt: -r.fxLossRmb,
      pct: -r.fxLossRmb / rev,
      cls: ''
    });

    rows.push({
      name: '= 单件净利润（净毛利率）',
      formula: '以上所有科目精确汇总（勾稽校验：' + (r.waterfallBalanced ? '平衡 ✓' : '核查') + '）',
      amt: r.netProfitRmb,
      pct: r.netMarginRate,
      cls: 'row-total ' + (r.netProfitRmb >= 0 ? 'text-emerald' : 'text-rose')
    });

    el.auditTableBody.innerHTML = rows.map(function (row) {
      return (
        '<tr class="' + row.cls + '">' +
          '<td>' + escapeHtml(row.name) + '</td>' +
          '<td>' + escapeHtml(row.formula) + '</td>' +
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
      var tagHtml = rt.recommendedTag
        ? '<span class="mini-pill mini-pill-emerald">' + escapeHtml(rt.recommendedTag) + '</span>'
        : '<span class="mini-pill">可选方案</span>';
      return (
        '<tr>' +
          '<td><strong>' + escapeHtml(rt.label) + '</strong></td>' +
          '<td class="num">约 ' + rt.transitDays + ' 天</td>' +
          '<td class="num">' + fmtRmb(rt.unitFreightRmb) + '</td>' +
          '<td class="num ' + marginCls + '"><strong>' + fmtRmb(rt.netProfitRmb) + '</strong></td>' +
          '<td class="num ' + marginCls + '"><strong>' + fmtPct(rt.netMarginRate, 1) + '</strong></td>' +
          '<td class="num">' + fmtRmb(rt.totalProfitRmb) + '</td>' +
          '<td>' + tagHtml + '</td>' +
        '</tr>'
      );
    }).join('');
  }

  function renderPkTable() {
    el.pkCountBadge.textContent = String(state.pkItems.length);
    if (state.pkItems.length === 0) {
      el.pkTableBody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:#64748b;padding:24px;">暂无对比商品，请点击右上角「收录当前测算」加入对比。</td></tr>';
      return;
    }

    el.pkTableBody.innerHTML = state.pkItems.map(function (item, idx) {
      var res = window.MarginStudio.CalcEngine.calculate(item);
      var status = item.decisionStatus || (res.netMarginRate >= 0.15 ? 'selected' : (res.netProfitRmb < 0 ? 'rejected' : 'watch'));
      var profitCls = res.netProfitRmb >= 0 ? 'text-emerald' : 'text-rose';
      var modeLabel = item.mode === 'b2c' ? 'B2C · ' + (item.platform || '').toUpperCase() : 'B2B · ' + (item.incoterm || 'FOB');
      return (
        '<tr>' +
          '<td><strong>' + escapeHtml(item.productName || item.name) + '</strong><br/><span class="mini-pill">' + escapeHtml(modeLabel) + '</span></td>' +
          '<td class="num">' + fmtRmb(item.purchasePriceRmb) + '</td>' +
          '<td class="num">' + Number(item.unitWeightKg).toFixed(2) + ' / <strong>' + res.chargeableWeightKg.toFixed(2) + 'kg</strong>' +
            (res.isVolumetricTrap ? '<br/><span style="color:#d97706;font-size:11px;">⚠️ 抛货</span>' : '') + '</td>' +
          '<td class="num">' + fmtForeign(item.sellingPriceForeign, item.currency) + '</td>' +
          '<td class="num ' + profitCls + '"><strong>' + fmtRmb(res.netProfitRmb) + '</strong></td>' +
          '<td class="num ' + profitCls + '"><strong>' + fmtPct(res.netMarginRate, 1) + '</strong></td>' +
          '<td>' +
            '<select class="pk-status-select ' + status + '" data-pk-status-idx="' + idx + '">' +
              '<option value="selected"' + (status === 'selected' ? ' selected' : '') + '>✅ 建议入选</option>' +
              '<option value="watch"' + (status === 'watch' ? ' selected' : '') + '>🟡 需优化包装/谈价</option>' +
              '<option value="rejected"' + (status === 'rejected' ? ' selected' : '') + '>❌ 暂不选它</option>' +
            '</select>' +
          '</td>' +
          '<td>' +
            '<input type="text" class="pk-reason-input" data-pk-reason-idx="' + idx + '" value="' + escapeHtml(item.decisionReason || '') + '" placeholder="填写暂不选它或入选的原因..." />' +
          '</td>' +
          '<td><button type="button" class="btn btn-ghost btn-sm" data-pk-remove-idx="' + idx + '" title="删除">✕</button></td>' +
        '</tr>'
      );
    }).join('');
  }

  function renderEmails(r) {
    var emailsObj = window.MarginStudio.ExportTools.generateBusinessEmails(state.input, r);
    var keys = ['initialQuote', 'rebatePriceAdjust', 'priceNegotiation'];
    var fallbackTitles = {
      initialQuote: '1. 首次正式英文报价邮件',
      rebatePriceAdjust: '2. 退税退坡/调价说明函',
      priceNegotiation: '3. 客户砍价底线防守回复'
    };

    el.emailCardsContainer.innerHTML = keys.map(function (k) {
      var item = emailsObj[k] || {};
      var fullText = 'Subject: ' + (item.subject || '') + '\n\n' + (item.body || '');
      var zhNote = item.summaryZh || item.chineseSummary || item.summary || '';
      return (
        '<div class="email-card">' +
          '<div class="email-card-head">' +
            '<span class="email-card-title">' + escapeHtml(item.title || fallbackTitles[k]) + '</span>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-copy-email="' + k + '">📋 复制</button>' +
          '</div>' +
          (zhNote ? '<div class="email-zh-note">💬 中文大意：' + escapeHtml(zhNote) + '</div>' : '') +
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
      var matrix = Engine.buildSensitivityMatrix(matInput);
      var tornado = Engine.buildTornadoSensitivity(state.input);
      Charts.renderSensitivityHeatmap(el.chartHeatmap, matrix);
      Charts.renderTornado(el.chartTornado, tornado);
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
    var r = window.MarginStudio.CalcEngine.calculate(state.input);
    state.calcResult = r;
    renderKpisAndVerdict(r);
    renderActiveTabVisuals();
    el.pkCountBadge.textContent = String(state.pkItems.length);
  }

  function openModal(modalEl) {
    modalEl.classList.remove('hidden');
  }

  function closeModal(modalEl) {
    modalEl.classList.add('hidden');
  }

  function bindGlossaryTooltips() {
    var glossary = window.MarginStudio.Presets.GLOSSARY;

    function showGlossary(target) {
      var key = target.getAttribute('data-glossary');
      if (!key || !glossary[key]) return;
      el.glossaryPopTitle.textContent = '大白话解释 · ' + key;
      el.glossaryPopBody.textContent = glossary[key];
      el.glossaryPopover.classList.remove('hidden');

      var rect = target.getBoundingClientRect();
      var popW = 290;
      var left = Math.min(window.innerWidth - popW - 14, Math.max(12, rect.left - 20));
      var top = rect.bottom + 8;
      if (top + 110 > window.innerHeight) {
        top = Math.max(12, rect.top - 96);
      }
      el.glossaryPopover.style.left = left + 'px';
      el.glossaryPopover.style.top = top + 'px';
    }

    function hideGlossary() {
      el.glossaryPopover.classList.add('hidden');
    }

    document.addEventListener('mouseover', function (e) {
      var btn = e.target.closest('.help-dot');
      if (btn) showGlossary(btn);
    });
    document.addEventListener('mouseout', function (e) {
      if (e.target.closest('.help-dot')) hideGlossary();
    });
    document.addEventListener('click', function (e) {
      var btn = e.target.closest('.help-dot');
      if (btn) {
        e.preventDefault();
        showGlossary(btn);
      } else {
        hideGlossary();
      }
    });
  }

  function bindEvents() {
    // Mode switcher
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

    // Preset selection
    el.presetCards.addEventListener('click', function (e) {
      var card = e.target.closest('[data-preset-id]');
      if (!card) return;
      applyPreset(card.getAttribute('data-preset-id'));
      showToast('已切换演示案例，所有数值均可自由修改');
    });

    el.btnResetPreset.addEventListener('click', function () {
      applyPreset(state.activePresetId);
      showToast('已恢复当前案例默认参数');
    });

    // Currency change auto-fills reference rate
    el.inputCurrency.addEventListener('change', function () {
      var code = el.inputCurrency.value;
      var info = window.MarginStudio.Presets.CURRENCY_INFO[code];
      if (info) {
        el.inputFxRate.value = info.defaultRate;
      }
      readStateFromForm();
      recalcAndRender();
    });

    // Quick rebate chips
    el.rebateQuickChips.addEventListener('click', function (e) {
      var chip = e.target.closest('[data-rebate]');
      if (!chip) return;
      el.inputRebateRate.value = chip.getAttribute('data-rebate');
      readStateFromForm();
      recalcAndRender();
    });

    // Incoterms pills
    el.incotermPills.addEventListener('click', function (e) {
      var opt = e.target.closest('[data-incoterm]');
      if (!opt) return;
      state.input.incoterm = opt.getAttribute('data-incoterm');
      syncFormFromState();
      recalcAndRender();
    });

    // B2C platform preset pills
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
      showToast('已套用 ' + (defaults ? defaults.label : pf) + ' 参考费率');
    });

    // Live inputs
    var formPanel = document.querySelector('.panel-inputs');
    formPanel.addEventListener('input', function (e) {
      if (e.target.matches('input, select')) {
        readStateFromForm();
        recalcAndRender();
      }
    });
    formPanel.addEventListener('change', function (e) {
      if (e.target.matches('select')) {
        readStateFromForm();
        recalcAndRender();
      }
    });

    // Apply suggested price
    el.btnApplySuggested.addEventListener('click', function () {
      if (!state.calcResult || state.calcResult.suggestedPriceImpossible || state.calcResult.suggestedPriceForeign === null) {
        showToast('当前费率合计过高，请先调低佣金/广告或目标毛利率');
        return;
      }
      var price = Number(state.calcResult.suggestedPriceForeign.toFixed(2));
      state.input.sellingPriceForeign = price;
      el.inputSellingPrice.value = price;
      recalcAndRender();
      showToast('已套用建议报价 ' + fmtForeign(price, state.input.currency));
    });

    // Tabs switching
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
      setTimeout(function () {
        window.MarginStudio.Charts.resizeAll();
      }, 30);
    });

    // Heatmap row dimension toggle
    el.heatmapDimGroup.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-dim]');
      if (!btn) return;
      state.heatmapDimension = btn.getAttribute('data-dim');
      el.heatmapDimGroup.querySelectorAll('.seg-btn').forEach(function (b) {
        b.classList.toggle('active', b === btn);
      });
      renderActiveTabVisuals();
    });

    // Add to SKU PK list
    function addCurrentToPk() {
      var snapshot = Object.assign({}, state.input, {
        id: 'pk_' + Date.now(),
        decisionStatus: state.calcResult.netProfitRmb < 0 ? 'rejected'
          : (state.calcResult.netMarginRate >= 0.15 ? 'selected' : 'watch'),
        decisionReason: state.calcResult.netProfitRmb < 0
          ? '测算亏损（' + fmtPct(state.calcResult.netMarginRate, 1) + '），建议优化包装/提价或放弃。'
          : '模拟净利率 ' + fmtPct(state.calcResult.netMarginRate, 1) + '，单件净利 ' + fmtRmb(state.calcResult.netProfitRmb) + '。'
      });
      state.pkItems.unshift(snapshot);
      savePkItems();
      renderPkTable();
      showToast('已加入「选品 PK 对比表」，可随时编辑放弃/入选理由');
    }

    el.btnAddToPk.addEventListener('click', addCurrentToPk);
    el.btnAddCurrentPk.addEventListener('click', addCurrentToPk);

    el.btnResetPk.addEventListener('click', function () {
      state.pkItems = window.MarginStudio.Presets.INITIAL_PK_ITEMS.map(function (item) {
        return Object.assign({}, item, { productName: item.name || item.productName });
      });
      savePkItems();
      renderPkTable();
      showToast('已恢复默认 A/B 款抛货对比示例');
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
        var idx = parseInt(del.getAttribute('data-pk-remove-idx'), 10);
        state.pkItems.splice(idx, 1);
        savePkItems();
        renderPkTable();
        showToast('已从 PK 清单移除');
      }
    });

    // Copy email buttons
    el.emailCardsContainer.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-copy-email]');
      if (!btn) return;
      var key = btn.getAttribute('data-copy-email');
      var pre = $('emailPre_' + key);
      if (!pre) return;
      var text = pre.textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          showToast('英文邮件已复制到剪贴板');
        }).catch(function () {
          showToast('请手动选中文本框复制');
        });
      } else {
        showToast('请手动选中文本框复制');
      }
    });

    // Export Excel
    el.btnExportExcel.addEventListener('click', function () {
      window.MarginStudio.ExportTools.exportExcelWorkbook(state.input, state.calcResult, state.pkItems);
      showToast('已触发测算底稿下载');
    });

    // Quotation Modal
    function openQuotationModal() {
      var html = window.MarginStudio.ExportTools.buildQuotationHtml(state.input, state.calcResult, {
        sellerName: 'Jinan Demo Export Co., Ltd.',
        validityDays: 15
      });
      el.quotationContent.innerHTML = html;
      openModal(el.quotationModal);
    }

    el.btnOpenQuotation.addEventListener('click', openQuotationModal);
    el.btnOpenQuotation2.addEventListener('click', openQuotationModal);
    el.btnPrintQuotation.addEventListener('click', function () {
      window.print();
    });

    // Close modals
    document.addEventListener('click', function (e) {
      var closeBtn = e.target.closest('[data-close-modal]');
      if (closeBtn) {
        var targetModal = $(closeBtn.getAttribute('data-close-modal'));
        if (targetModal) closeModal(targetModal);
      }
      if (e.target.classList.contains('modal-backdrop')) {
        closeModal(e.target);
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        closeModal(el.quotationModal);
      }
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
