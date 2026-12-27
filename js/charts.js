(function (window, document) {
  'use strict';

  window.MarginStudio = window.MarginStudio || {};

  var chartInstances = {};

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtRmb(val) {
    if (typeof val !== 'number' || !isFinite(val)) return '--';
    var sign = val < 0 ? '-' : '';
    return sign + '¥' + Math.abs(val).toFixed(2);
  }

  function fmtPct(rate) {
    if (typeof rate !== 'number' || !isFinite(rate)) return '--';
    return (rate * 100).toFixed(1) + '%';
  }

  function hasEcharts() {
    return typeof window.echarts !== 'undefined' && typeof window.echarts.init === 'function';
  }

  function getOrCreateEchart(containerEl, heightPx) {
    var key = containerEl.id || ('chart_' + Math.random().toString(36).slice(2));
    var existing = window.echarts.getInstanceByDom(containerEl);
    if (existing) {
      chartInstances[key] = existing;
      return existing;
    }
    containerEl.innerHTML = '';
    containerEl.style.height = (heightPx || 290) + 'px';
    var instance = window.echarts.init(containerEl);
    chartInstances[key] = instance;
    return instance;
  }

  function disposeIfEchart(containerEl) {
    if (hasEcharts()) {
      var inst = window.echarts.getInstanceByDom(containerEl);
      if (inst) inst.dispose();
    }
    containerEl.style.height = 'auto';
  }

  // 1. P&L Waterfall (Ink / Forest / Vermilion — Zero AI Purple)
  function renderWaterfall(containerEl, calcResult) {
    if (!containerEl) return;
    var steps = calcResult && Array.isArray(calcResult.waterfall) ? calcResult.waterfall : [];
    if (!steps.length) {
      disposeIfEchart(containerEl);
      containerEl.innerHTML = '<div style="padding:32px;text-align:center;color:#8a8882;">暂无数据</div>';
      return;
    }

    var running = 0;
    var items = steps.map(function (st) {
      var val = Number(st.value) || 0;
      var start, end, color;
      if (st.type === 'start') {
        start = 0; end = val; running = val; color = '#141413';
      } else if (st.isTotal || st.type === 'total') {
        start = 0; end = val; color = val >= 0 ? '#157347' : '#C81E1E';
      } else {
        start = running; end = running + val; running = end;
        color = val >= 0 ? '#157347' : '#A8A29E';
      }
      return {
        label: st.label,
        value: val,
        isTotal: !!st.isTotal,
        base: Math.min(start, end),
        top: Math.max(start, end),
        height: Math.abs(end - start),
        color: color
      };
    });

    if (hasEcharts()) {
      var chart = getOrCreateEchart(containerEl, 290);
      var labels = items.map(function (it) { return it.label; });
      chart.setOption({
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'shadow' },
          formatter: function (params) {
            var p = params[1] || params[0];
            if (!p || !p.data) return '';
            var raw = p.data.rawVal;
            var prefix = (!p.data.isTotal && p.dataIndex > 0 && raw > 0) ? '+' : '';
            return '<strong>' + escapeHtml(p.name) + '</strong><br/>' + prefix + fmtRmb(raw);
          }
        },
        grid: { left: 52, right: 16, top: 26, bottom: 42 },
        xAxis: {
          type: 'category',
          data: labels,
          axisLine: { lineStyle: { color: '#CFCBC2' } },
          axisLabel: { color: '#575651', fontSize: 11, interval: 0, rotate: labels.length > 6 ? 14 : 0 }
        },
        yAxis: {
          type: 'value',
          axisLabel: { color: '#8A8882', fontSize: 11, formatter: '¥{value}' },
          splitLine: { lineStyle: { color: '#EEEDE8' } }
        },
        series: [
          {
            name: '辅助',
            type: 'bar',
            stack: 'wf',
            silent: true,
            itemStyle: { borderColor: 'transparent', color: 'transparent' },
            emphasis: { itemStyle: { borderColor: 'transparent', color: 'transparent' } },
            data: items.map(function (it) { return Number(it.base.toFixed(2)); })
          },
          {
            name: '损益',
            type: 'bar',
            stack: 'wf',
            barMaxWidth: 34,
            label: {
              show: true,
              position: 'top',
              fontSize: 11,
              fontWeight: 600,
              color: '#141413',
              formatter: function (p) {
                var raw = p.data.rawVal;
                return (raw > 0 && p.dataIndex > 0 && !p.data.isTotal ? '+' : '') + fmtRmb(raw);
              }
            },
            data: items.map(function (it) {
              return {
                value: Number(it.height.toFixed(2)),
                rawVal: it.value,
                isTotal: it.isTotal,
                itemStyle: { color: it.color, borderRadius: [2, 2, 2, 2] }
              };
            })
          }
        ]
      }, true);
      return;
    }

    // Crisp Offline SVG Waterfall
    disposeIfEchart(containerEl);
    var minY = 0, maxY = 0;
    items.forEach(function (it) {
      if (it.base < minY) minY = it.base;
      if (it.top > maxY) maxY = it.top;
    });
    if (maxY === minY) maxY = minY + 10;
    var yMax = maxY + (maxY - minY) * 0.16;
    var yMin = minY - (minY < 0 ? (maxY - minY) * 0.12 : 0);

    var W = 540, H = 275, mL = 52, mR = 14, mT = 22, mB = 48;
    var plotW = W - mL - mR, plotH = H - mT - mB;
    function yPos(v) { return mT + ((yMax - v) / (yMax - yMin)) * plotH; }

    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block;" role="img" aria-label="单件利润瀑布图">';
    for (var g = 0; g <= 4; g++) {
      var gv = yMin + ((yMax - yMin) * g) / 4;
      var gy = yPos(gv);
      svg += '<line x1="' + mL + '" y1="' + gy.toFixed(1) + '" x2="' + (W - mR) + '" y2="' + gy.toFixed(1) + '" stroke="#EEEDE8" />';
      svg += '<text x="' + (mL - 6) + '" y="' + (gy + 4).toFixed(1) + '" text-anchor="end" fill="#8A8882" font-size="10">¥' + Math.round(gv) + '</text>';
    }
    var zeroY = yPos(0);
    svg += '<line x1="' + mL + '" y1="' + zeroY.toFixed(1) + '" x2="' + (W - mR) + '" y2="' + zeroY.toFixed(1) + '" stroke="#CFCBC2" stroke-width="1" />';

    var slotW = plotW / items.length;
    var barW = Math.min(36, slotW * 0.52);
    items.forEach(function (it, idx) {
      var cx = mL + slotW * idx + slotW / 2;
      var x = cx - barW / 2;
      var y1 = yPos(it.top), y2 = yPos(it.base);
      var bh = Math.max(3, y2 - y1);
      svg += '<rect x="' + x.toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="2" fill="' + it.color + '" />';
      var valText = (it.value > 0 && idx > 0 && !it.isTotal ? '+' : '') + fmtRmb(it.value);
      svg += '<text x="' + cx.toFixed(1) + '" y="' + Math.max(12, y1 - 5).toFixed(1) + '" text-anchor="middle" fill="#141413" font-size="10.5" font-weight="600">' + escapeHtml(valText) + '</text>';
      var shortLabel = it.label.length > 6 ? [it.label.slice(0, 5), it.label.slice(5)] : [it.label];
      shortLabel.forEach(function (line, li) {
        svg += '<text x="' + cx.toFixed(1) + '" y="' + (H - mB + 16 + li * 13) + '" text-anchor="middle" fill="#575651" font-size="10.5">' + escapeHtml(line) + '</text>';
      });
    });
    svg += '</svg>';
    containerEl.innerHTML = svg;
  }

  // 2. Cost Composition — Restrained Editorial Stacked Bar + Ledger List (Cleaner than noisy rainbow donut!)
  var MONO_PALETTE = [
    '#141413', '#575651', '#8A8882', '#B45309', '#C81E1E',
    '#157347', '#A8A29E', '#D6D3CD', '#78716C'
  ];

  function renderCostDonut(containerEl, calcResult) {
    if (!containerEl) return;
    var slices = calcResult && Array.isArray(calcResult.costBreakdown) ? calcResult.costBreakdown : [];
    var totalCost = calcResult ? Number(calcResult.totalCostRmb) || 0 : 0;

    if (!slices.length || totalCost <= 0) {
      disposeIfEchart(containerEl);
      containerEl.innerHTML = '<div style="padding:32px;text-align:center;color:#8a8882;">暂无成本数据</div>';
      return;
    }

    // Visual proportional stacked bar + clean hairline ledger list (directly inspired by #08 & #10!)
    disposeIfEchart(containerEl);
    var sorted = slices.slice().sort(function (a, b) { return b.value - a.value; });

    var barSegments = sorted.map(function (s, idx) {
      var pct = Math.max(1, (s.value / totalCost) * 100);
      var col = MONO_PALETTE[idx % MONO_PALETTE.length];
      var lbl = pct >= 14 ? fmtPct(s.shareRate) : '';
      return '<div title="' + escapeHtml(s.label + ' ' + fmtRmb(s.value) + ' (' + fmtPct(s.shareRate) + ')') +
        '" style="width:' + pct.toFixed(2) + '%;background:' + col +
        ';color:#fff;font-size:11px;font-weight:600;display:flex;align-items:center;justify-content:center;overflow:hidden;white-space:nowrap;">' +
        lbl + '</div>';
    }).join('');

    var rows = sorted.map(function (s, idx) {
      var col = MONO_PALETTE[idx % MONO_PALETTE.length];
      return (
        '<div style="display:flex;align-items:center;justify-content:space-between;padding:7px 0;border-bottom:1px solid #EEEDE8;font-size:12.5px;">' +
          '<span style="display:inline-flex;align-items:center;gap:8px;color:#141413;">' +
            '<i style="width:8px;height:8px;border-radius:2px;background:' + col + ';flex-shrink:0;"></i>' +
            escapeHtml(s.label) +
          '</span>' +
          '<span style="font-variant-numeric:tabular-nums;color:#575651;">' +
            '<strong style="color:#141413;margin-right:8px;">' + fmtRmb(s.value) + '</strong>' +
            fmtPct(s.shareRate) +
          '</span>' +
        '</div>'
      );
    }).join('');

    containerEl.innerHTML =
      '<div>' +
        '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;">' +
          '<span style="font-size:12px;color:#8A8882;">单件总成本</span>' +
          '<strong style="font-size:18px;color:#141413;font-variant-numeric:tabular-nums;">' + escapeHtml(fmtRmb(totalCost)) + '</strong>' +
        '</div>' +
        '<div style="display:flex;height:28px;border-radius:4px;overflow:hidden;gap:1px;background:#fff;margin-bottom:12px;">' +
          barSegments +
        '</div>' +
        '<div>' + rows + '</div>' +
      '</div>';
  }

  // 3. 5x5 Sensitivity Heatmap (Zero Emojis, Crisp Financial Scale)
  function getHeatmapClass(marginRate) {
    if (marginRate >= 0.20) return 'hm-lv-deep-green';
    if (marginRate >= 0.12) return 'hm-lv-green';
    if (marginRate >= 0.05) return 'hm-lv-amber';
    if (marginRate >= 0) return 'hm-lv-soft-red';
    return 'hm-lv-red';
  }

  function renderSensitivityHeatmap(containerEl, matrixData) {
    if (!containerEl) return;
    if (!Array.isArray(matrixData) || !matrixData.length || !Array.isArray(matrixData[0])) {
      containerEl.innerHTML = '<div style="padding:24px;text-align:center;color:#8a8882;">暂无数据</div>';
      return;
    }

    var colHeaders = matrixData[0].map(function (c) { return c.colLabel; });
    var html = '<table class="heatmap-table"><thead><tr><th>纵轴 \\ 汇率</th>';
    colHeaders.forEach(function (col) {
      html += '<th>' + escapeHtml(col) + '</th>';
    });
    html += '</tr></thead><tbody>';

    matrixData.forEach(function (row) {
      var rowLabel = row[0] ? row[0].rowLabel : '';
      html += '<tr><th>' + escapeHtml(rowLabel) + '</th>';
      row.forEach(function (cell) {
        var cls = getHeatmapClass(cell.netMarginRate) + (cell.isCurrent ? ' is-current' : '');
        html +=
          '<td class="heatmap-cell ' + cls + '">' +
            '<span class="hm-margin">' + fmtPct(cell.netMarginRate) + '</span>' +
            '<span class="hm-profit">' + fmtRmb(cell.netProfitRmb) + (cell.isCurrent ? ' · 基准' : '') + '</span>' +
          '</td>';
      });
      html += '</tr>';
    });

    html += '</tbody></table>';
    html +=
      '<div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:10px;font-size:11.5px;color:#8a8882;">' +
        '<span><i style="display:inline-block;width:9px;height:9px;background:#157347;border-radius:2px;margin-right:4px;"></i>≥20%</span>' +
        '<span><i style="display:inline-block;width:9px;height:9px;background:#d6efe0;border-radius:2px;margin-right:4px;"></i>12–20%</span>' +
        '<span><i style="display:inline-block;width:9px;height:9px;background:#faeccf;border-radius:2px;margin-right:4px;"></i>5–12%</span>' +
        '<span><i style="display:inline-block;width:9px;height:9px;background:#fadbd8;border-radius:2px;margin-right:4px;"></i>0–5%</span>' +
        '<span><i style="display:inline-block;width:9px;height:9px;background:#c81e1e;border-radius:2px;margin-right:4px;"></i>亏损</span>' +
        '<span style="color:#141413;font-weight:600;">黑框 = 当前基准</span>' +
      '</div>';

    containerEl.innerHTML = html;
  }

  // 4. Tornado Sensitivity (Solid Flat Bars — Zero Rainbow Gradient)
  function renderTornado(containerEl, tornadoData) {
    if (!containerEl) return;
    var list = Array.isArray(tornadoData) ? tornadoData : [];
    if (!list.length) {
      disposeIfEchart(containerEl);
      containerEl.innerHTML = '<div style="padding:24px;text-align:center;color:#8a8882;">暂无数据</div>';
      return;
    }

    disposeIfEchart(containerEl);
    var items = list.map(function (d) {
      var minP = Math.min(d.lowProfitRmb, d.highProfitRmb);
      var maxP = Math.max(d.lowProfitRmb, d.highProfitRmb);
      return {
        label: d.label,
        minP: minP,
        maxP: maxP,
        spread: d.spreadRmb,
        minNote: d.lowProfitRmb <= d.highProfitRmb ? d.lowNote : d.highNote,
        maxNote: d.lowProfitRmb <= d.highProfitRmb ? d.highNote : d.lowNote
      };
    });

    var globalMin = Infinity, globalMax = -Infinity;
    items.forEach(function (it) {
      if (it.minP < globalMin) globalMin = it.minP;
      if (it.maxP > globalMax) globalMax = it.maxP;
    });
    if (globalMax <= globalMin) globalMax = globalMin + 10;
    var span = globalMax - globalMin;

    var rowsHtml = items.map(function (it) {
      var leftPct = ((it.minP - globalMin) / span) * 100;
      var widthPct = Math.max(2, ((it.maxP - it.minP) / span) * 100);
      return (
        '<div style="display:grid;grid-template-columns:108px 1fr 110px;align-items:center;gap:12px;padding:9px 0;border-bottom:1px solid #EEEDE8;font-size:12px;">' +
          '<div style="font-weight:600;color:#141413;">' + escapeHtml(it.label) + '</div>' +
          '<div>' +
            '<div style="height:14px;background:#F7F6F3;border-radius:2px;position:relative;overflow:hidden;">' +
              '<div style="position:absolute;top:0;bottom:0;left:' + leftPct.toFixed(1) + '%;width:' + widthPct.toFixed(1) + '%;background:#141413;border-radius:2px;"></div>' +
            '</div>' +
            '<div style="display:flex;justify-content:space-between;font-size:11px;color:#8A8882;margin-top:3px;font-variant-numeric:tabular-nums;">' +
              '<span>' + escapeHtml(it.minNote) + ' ' + fmtRmb(it.minP) + '</span>' +
              '<span>' + escapeHtml(it.maxNote) + ' ' + fmtRmb(it.maxP) + '</span>' +
            '</div>' +
          '</div>' +
          '<div style="text-align:right;font-weight:700;color:#141413;font-variant-numeric:tabular-nums;">跨度 ' + fmtRmb(it.spread) + '</div>' +
        '</div>'
      );
    }).join('');

    containerEl.innerHTML = '<div>' + rowsHtml + '</div>';
  }

  // 5. Shipping Comparison — Flat Hairline Dual-Metric Bars
  function renderShippingComparison(containerEl, routesData) {
    if (!containerEl) return;
    var routes = Array.isArray(routesData) ? routesData : [];
    if (!routes.length) {
      disposeIfEchart(containerEl);
      containerEl.innerHTML = '<div style="padding:24px;text-align:center;color:#8a8882;">暂无数据</div>';
      return;
    }

    disposeIfEchart(containerEl);
    var maxAbsMargin = Math.max.apply(null, routes.map(function (r) {
      return Math.max(10, Math.abs(r.netMarginRate * 100));
    }));
    var maxDays = Math.max.apply(null, routes.map(function (r) { return r.transitDays || 1; }));

    var rowsHtml = routes.map(function (r) {
      var mPct = r.netMarginRate * 100;
      var barW = Math.min(100, Math.max(4, (Math.abs(mPct) / maxAbsMargin) * 100));
      var barColor = mPct >= 15 ? '#157347' : (mPct >= 0 ? '#141413' : '#C81E1E');
      var dayW = Math.min(100, Math.max(8, (r.transitDays / maxDays) * 100));
      return (
        '<div style="padding:11px 0;border-bottom:1px solid #EEEDE8;">' +
          '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px;">' +
            '<strong style="font-size:13px;color:#141413;">' + escapeHtml(r.label) + '</strong>' +
            '<span style="font-size:12px;color:#575651;font-variant-numeric:tabular-nums;">头程 ' + fmtRmb(r.unitFreightRmb) +
              (r.recommendedTag ? ' · <strong style="color:#157347;">' + escapeHtml(r.recommendedTag) + '</strong>' : '') + '</span>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;font-size:12px;">' +
            '<div>' +
              '<div style="display:flex;justify-content:space-between;margin-bottom:3px;font-variant-numeric:tabular-nums;"><span style="color:#8A8882;">净毛利率</span><strong style="color:' + barColor + ';">' + fmtPct(r.netMarginRate) + ' (' + fmtRmb(r.netProfitRmb) + ')</strong></div>' +
              '<div style="height:6px;background:#F7F6F3;border-radius:2px;overflow:hidden;"><div style="height:100%;width:' + barW.toFixed(1) + '%;background:' + barColor + ';border-radius:2px;"></div></div>' +
            '</div>' +
            '<div>' +
              '<div style="display:flex;justify-content:space-between;margin-bottom:3px;font-variant-numeric:tabular-nums;"><span style="color:#8A8882;">在途时效</span><strong style="color:#575651;">' + r.transitDays + ' 天</strong></div>' +
              '<div style="height:6px;background:#F7F6F3;border-radius:2px;overflow:hidden;"><div style="height:100%;width:' + dayW.toFixed(1) + '%;background:#8A8882;border-radius:2px;"></div></div>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    containerEl.innerHTML = '<div>' + rowsHtml + '</div>';
  }

  function resizeAll() {
    Object.keys(chartInstances).forEach(function (k) {
      var inst = chartInstances[k];
      if (inst && typeof inst.resize === 'function' && !inst.isDisposed()) {
        inst.resize();
      }
    });
  }

  window.MarginStudio.Charts = {
    renderWaterfall: renderWaterfall,
    renderCostDonut: renderCostDonut,
    renderSensitivityHeatmap: renderSensitivityHeatmap,
    renderTornado: renderTornado,
    renderShippingComparison: renderShippingComparison,
    resizeAll: resizeAll
  };
})(window, document);
