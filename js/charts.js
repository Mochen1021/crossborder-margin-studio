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
    containerEl.style.height = (heightPx || 310) + 'px';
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

  // -------------------------------------------------------------------------
  // 1. P&L Waterfall Chart (ECharts + Crisp SVG Fallback)
  // -------------------------------------------------------------------------
  function renderWaterfall(containerEl, calcResult) {
    if (!containerEl) return;
    var steps = calcResult && Array.isArray(calcResult.waterfall) ? calcResult.waterfall : [];
    if (!steps.length) {
      disposeIfEchart(containerEl);
      containerEl.innerHTML = '<div style="padding:36px;text-align:center;color:#64748b;">暂无损益数据</div>';
      return;
    }

    // Build floating bar ranges [start, end] for each step
    var running = 0;
    var items = steps.map(function (st) {
      var val = Number(st.value) || 0;
      var start, end, color;
      if (st.type === 'start') {
        start = 0;
        end = val;
        running = val;
        color = '#4F46E5';
      } else if (st.isTotal || st.type === 'total') {
        start = 0;
        end = val;
        color = val >= 0 ? '#059669' : '#DC2626';
      } else {
        start = running;
        end = running + val;
        running = end;
        color = val >= 0 ? '#10B981' : '#EF4444';
      }
      return {
        label: st.label,
        value: val,
        type: st.type,
        isTotal: !!st.isTotal,
        base: Math.min(start, end),
        top: Math.max(start, end),
        height: Math.abs(end - start),
        color: color
      };
    });

    if (hasEcharts()) {
      var chart = getOrCreateEchart(containerEl, 310);
      var labels = items.map(function (it) { return it.label; });
      var assistData = items.map(function (it) { return Number(it.base.toFixed(2)); });
      var barData = items.map(function (it) {
        return {
          value: Number(it.height.toFixed(2)),
          rawVal: it.value,
          isTotal: it.isTotal,
          itemStyle: { color: it.color, borderRadius: [4, 4, 4, 4] }
        };
      });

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
        grid: { left: 54, right: 18, top: 28, bottom: 44 },
        xAxis: {
          type: 'category',
          data: labels,
          axisLine: { lineStyle: { color: '#CBD5E1' } },
          axisLabel: { color: '#475569', fontSize: 11, interval: 0, rotate: labels.length > 6 ? 16 : 0 }
        },
        yAxis: {
          type: 'value',
          axisLabel: { color: '#64748B', fontSize: 11, formatter: '¥{value}' },
          splitLine: { lineStyle: { color: '#F1F5F9' } }
        },
        series: [
          {
            name: '辅助',
            type: 'bar',
            stack: 'wf',
            silent: true,
            itemStyle: { borderColor: 'transparent', color: 'transparent' },
            emphasis: { itemStyle: { borderColor: 'transparent', color: 'transparent' } },
            data: assistData
          },
          {
            name: '单件损益',
            type: 'bar',
            stack: 'wf',
            barMaxWidth: 38,
            label: {
              show: true,
              position: 'top',
              fontSize: 11,
              fontWeight: 600,
              color: '#334155',
              formatter: function (p) {
                var raw = p.data.rawVal;
                return (raw > 0 && p.dataIndex > 0 && !p.data.isTotal ? '+' : '') + fmtRmb(raw);
              }
            },
            data: barData
          }
        ]
      }, true);
      return;
    }

    // Crisp Offline SVG Waterfall
    disposeIfEchart(containerEl);
    var minY = 0;
    var maxY = 0;
    items.forEach(function (it) {
      if (it.base < minY) minY = it.base;
      if (it.top > maxY) maxY = it.top;
    });
    if (maxY === minY) maxY = minY + 10;
    var padTop = (maxY - minY) * 0.16;
    var padBot = minY < 0 ? (maxY - minY) * 0.12 : 0;
    var yMax = maxY + padTop;
    var yMin = minY - padBot;

    var W = 540, H = 285, mL = 54, mR = 16, mT = 22, mB = 52;
    var plotW = W - mL - mR;
    var plotH = H - mT - mB;
    function yPos(v) {
      return mT + ((yMax - v) / (yMax - yMin)) * plotH;
    }

    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block;" role="img" aria-label="单件利润瀑布图">';
    // Grid lines
    for (var g = 0; g <= 4; g++) {
      var gv = yMin + ((yMax - yMin) * g) / 4;
      var gy = yPos(gv);
      svg += '<line x1="' + mL + '" y1="' + gy.toFixed(1) + '" x2="' + (W - mR) + '" y2="' + gy.toFixed(1) + '" stroke="#E2E8F0" stroke-dasharray="' + (Math.abs(gv) < 0.01 ? '' : '3,3') + '" />';
      svg += '<text x="' + (mL - 6) + '" y="' + (gy + 4).toFixed(1) + '" text-anchor="end" fill="#64748B" font-size="10">¥' + Math.round(gv) + '</text>';
    }
    // Zero baseline
    var zeroY = yPos(0);
    svg += '<line x1="' + mL + '" y1="' + zeroY.toFixed(1) + '" x2="' + (W - mR) + '" y2="' + zeroY.toFixed(1) + '" stroke="#94A3B8" stroke-width="1.2" />';

    var slotW = plotW / items.length;
    var barW = Math.min(40, slotW * 0.56);
    items.forEach(function (it, idx) {
      var cx = mL + slotW * idx + slotW / 2;
      var x = cx - barW / 2;
      var y1 = yPos(it.top);
      var y2 = yPos(it.base);
      var bh = Math.max(3, y2 - y1);

      svg += '<rect x="' + x.toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="4" fill="' + it.color + '" />';
      var valText = (it.value > 0 && idx > 0 && !it.isTotal ? '+' : '') + fmtRmb(it.value);
      svg += '<text x="' + cx.toFixed(1) + '" y="' + Math.max(12, y1 - 5).toFixed(1) + '" text-anchor="middle" fill="#0F172A" font-size="10.5" font-weight="600">' + escapeHtml(valText) + '</text>';

      // Multi-line short x-axis label
      var shortLabel = it.label.length > 6 ? [it.label.slice(0, 5), it.label.slice(5)] : [it.label];
      shortLabel.forEach(function (line, li) {
        svg += '<text x="' + cx.toFixed(1) + '" y="' + (H - mB + 16 + li * 13) + '" text-anchor="middle" fill="#475569" font-size="10.5">' + escapeHtml(line) + '</text>';
      });
    });

    svg += '</svg>';
    containerEl.innerHTML = svg;
  }

  // -------------------------------------------------------------------------
  // 2. Cost Composition Donut Chart (ECharts + Non-Overflowing SVG Fallback)
  // -------------------------------------------------------------------------
  var DONUT_COLORS = [
    '#4F46E5', '#0EA5E9', '#10B981', '#F59E0B', '#EF4444',
    '#8B5CF6', '#EC4899', '#14B8A6', '#6366F1', '#64748B'
  ];

  function renderCostDonut(containerEl, calcResult) {
    if (!containerEl) return;
    var slices = calcResult && Array.isArray(calcResult.costBreakdown) ? calcResult.costBreakdown : [];
    var totalCost = calcResult ? Number(calcResult.totalCostRmb) || 0 : 0;

    if (!slices.length || totalCost <= 0) {
      disposeIfEchart(containerEl);
      containerEl.innerHTML = '<div style="padding:36px;text-align:center;color:#64748b;">暂无成本构成数据</div>';
      return;
    }

    if (hasEcharts()) {
      var chart = getOrCreateEchart(containerEl, 310);
      chart.setOption({
        color: DONUT_COLORS,
        tooltip: {
          trigger: 'item',
          formatter: function (p) {
            return '<strong>' + escapeHtml(p.name) + '</strong><br/>' + fmtRmb(p.value) + ' (' + p.percent + '%)';
          }
        },
        legend: {
          type: 'scroll',
          bottom: 0,
          textStyle: { color: '#475569', fontSize: 11 }
        },
        series: [
          {
            name: '成本构成',
            type: 'pie',
            radius: ['48%', '72%'],
            center: ['50%', '43%'],
            avoidLabelOverlap: true,
            itemStyle: { borderRadius: 4, borderColor: '#fff', borderWidth: 2 },
            label: { show: false },
            data: slices.map(function (s) {
              return { name: s.label, value: Number(s.value.toFixed(2)) };
            })
          }
        ],
        graphic: [
          {
            type: 'text',
            left: 'center',
            top: '38%',
            style: {
              text: fmtRmb(totalCost),
              fill: '#0F172A',
              font: '700 16px Inter, sans-serif'
            }
          },
          {
            type: 'text',
            left: 'center',
            top: '47%',
            style: {
              text: '单件总成本',
              fill: '#64748B',
              font: '500 11px Inter, sans-serif'
            }
          }
        ]
      }, true);
      return;
    }

    // Offline SVG Donut + Compact 2-Column Legend (never overflows!)
    disposeIfEchart(containerEl);
    var size = 186, r = 68, cx = 93, cy = 93;
    var circ = 2 * Math.PI * r;
    var offset = 0;
    var circles = slices.map(function (s, idx) {
      var frac = s.value / totalCost;
      var dash = Math.max(0.5, frac * circ);
      var col = DONUT_COLORS[idx % DONUT_COLORS.length];
      var c = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + col +
        '" stroke-width="22" stroke-dasharray="' + dash.toFixed(2) + ' ' + circ.toFixed(2) +
        '" stroke-dashoffset="' + (-offset).toFixed(2) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')" />';
      offset += dash;
      return c;
    }).join('');

    var legendHtml = slices.map(function (s, idx) {
      var col = DONUT_COLORS[idx % DONUT_COLORS.length];
      return (
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11.5px;padding:2px 0;">' +
          '<span style="display:inline-flex;align-items:center;gap:5px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' +
            '<i style="width:8px;height:8px;border-radius:2px;background:' + col + ';flex-shrink:0;"></i>' +
            escapeHtml(s.label) +
          '</span>' +
          '<strong style="color:#0F172A;flex-shrink:0;font-variant-numeric:tabular-nums;">' + fmtPct(s.shareRate) + '</strong>' +
        '</div>'
      );
    }).join('');

    containerEl.innerHTML =
      '<div style="display:flex;flex-direction:column;align-items:center;gap:10px;padding-top:4px;">' +
        '<svg viewBox="0 0 ' + size + ' ' + size + '" style="width:176px;height:176px;display:block;">' +
          circles +
          '<text x="' + cx + '" y="' + (cy - 3) + '" text-anchor="middle" fill="#0F172A" font-size="16" font-weight="700">' + escapeHtml(fmtRmb(totalCost)) + '</text>' +
          '<text x="' + cx + '" y="' + (cy + 15) + '" text-anchor="middle" fill="#64748B" font-size="11">单件总成本</text>' +
        '</svg>' +
        '<div style="width:100%;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:14px;row-gap:3px;">' +
          legendHtml +
        '</div>' +
      '</div>';
  }

  // -------------------------------------------------------------------------
  // 3. 5x5 Sensitivity Heatmap (Crisp Interactive HTML Table — Works Everywhere)
  // -------------------------------------------------------------------------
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
      containerEl.innerHTML = '<div style="padding:28px;text-align:center;color:#64748b;">暂无敏感性分析数据</div>';
      return;
    }

    var colHeaders = matrixData[0].map(function (c) { return c.colLabel; });
    var html = '<table class="heatmap-table"><thead><tr><th>纵轴情景 \\ 汇率波动</th>';
    colHeaders.forEach(function (col) {
      html += '<th>汇率 ' + escapeHtml(col) + '</th>';
    });
    html += '</tr></thead><tbody>';

    matrixData.forEach(function (row) {
      var rowLabel = row[0] ? row[0].rowLabel : '';
      html += '<tr><th>' + escapeHtml(rowLabel) + '</th>';
      row.forEach(function (cell) {
        var cls = getHeatmapClass(cell.netMarginRate) + (cell.isCurrent ? ' is-current' : '');
        var title = '情景: ' + cell.rowLabel + ' | 汇率 ' + cell.colLabel + ' | 净利率 ' + fmtPct(cell.netMarginRate) + ' | 单件净利 ' + fmtRmb(cell.netProfitRmb);
        html +=
          '<td class="heatmap-cell ' + cls + '" title="' + escapeHtml(title) + '">' +
            '<span class="hm-margin">' + fmtPct(cell.netMarginRate) + '</span>' +
            '<span class="hm-profit">' + fmtRmb(cell.netProfitRmb) + (cell.isCurrent ? ' · 当前' : '') + '</span>' +
          '</td>';
      });
      html += '</tr>';
    });

    html += '</tbody></table>';
    html +=
      '<div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:10px;font-size:11.5px;color:#64748b;">' +
        '<span>🟩 深绿 ≥20% 高盈利</span>' +
        '<span>🟢 浅绿 12%–20% 健康</span>' +
        '<span>🟡 浅黄 5%–12% 偏薄</span>' +
        '<span>🟠 浅红 0%–5% 警戒</span>' +
        '<span>🟥 深红 &lt;0% 亏损</span>' +
        '<span style="color:#4f46e5;font-weight:600;">🟦 紫框 = 当前基准参数</span>' +
      '</div>';

    containerEl.innerHTML = html;
  }

  // -------------------------------------------------------------------------
  // 4. Single-Factor Tornado Sensitivity Chart (ECharts + Crisp HTML Fallback)
  // -------------------------------------------------------------------------
  function renderTornado(containerEl, tornadoData) {
    if (!containerEl) return;
    var list = Array.isArray(tornadoData) ? tornadoData : [];
    if (!list.length) {
      disposeIfEchart(containerEl);
      containerEl.innerHTML = '<div style="padding:28px;text-align:center;color:#64748b;">暂无因素敏感性数据</div>';
      return;
    }

    // Compute baseline profit from first item's low/high relative to spread
    var items = list.map(function (d) {
      var minP = Math.min(d.lowProfitRmb, d.highProfitRmb);
      var maxP = Math.max(d.lowProfitRmb, d.highProfitRmb);
      var minNote = d.lowProfitRmb <= d.highProfitRmb ? d.lowNote : d.highNote;
      var maxNote = d.lowProfitRmb <= d.highProfitRmb ? d.highNote : d.lowNote;
      return {
        label: d.label,
        minP: minP,
        maxP: maxP,
        spread: d.spreadRmb,
        minNote: minNote,
        maxNote: maxNote
      };
    });

    if (hasEcharts()) {
      var chart = getOrCreateEchart(containerEl, 260);
      var reversed = items.slice().reverse();
      chart.setOption({
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'shadow' },
          formatter: function (params) {
            var idx = params[0].dataIndex;
            var it = reversed[idx];
            return (
              '<strong>' + escapeHtml(it.label) + '</strong><br/>' +
              '不利情景（' + escapeHtml(it.minNote) + '）：' + fmtRmb(it.minP) + '<br/>' +
              '有利情景（' + escapeHtml(it.maxNote) + '）：' + fmtRmb(it.maxP) + '<br/>' +
              '利润波动跨度：<strong>' + fmtRmb(it.spread) + '/件</strong>'
            );
          }
        },
        grid: { left: 100, right: 64, top: 18, bottom: 28 },
        xAxis: {
          type: 'value',
          axisLabel: { color: '#64748B', fontSize: 11, formatter: '¥{value}' },
          splitLine: { lineStyle: { color: '#F1F5F9' } }
        },
        yAxis: {
          type: 'category',
          data: reversed.map(function (it) { return it.label; }),
          axisLine: { lineStyle: { color: '#CBD5E1' } },
          axisLabel: { color: '#0F172A', fontWeight: 600, fontSize: 12 }
        },
        series: [
          {
            name: '不利情景下限',
            type: 'bar',
            barMaxWidth: 16,
            itemStyle: { color: '#EF4444', borderRadius: [4, 4, 4, 4] },
            data: reversed.map(function (it) { return Number(it.minP.toFixed(2)); })
          },
          {
            name: '有利情景上限',
            type: 'bar',
            barMaxWidth: 16,
            itemStyle: { color: '#10B981', borderRadius: [4, 4, 4, 4] },
            label: {
              show: true,
              position: 'right',
              fontSize: 11,
              color: '#475569',
              formatter: function (p) {
                return '跨度 ' + fmtRmb(reversed[p.dataIndex].spread);
              }
            },
            data: reversed.map(function (it) { return Number(it.maxP.toFixed(2)); })
          }
        ]
      }, true);
      return;
    }

    // Crisp Offline HTML Tornado Bars
    disposeIfEchart(containerEl);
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
        '<div style="display:grid;grid-template-columns:110px 1fr 125px;align-items:center;gap:10px;margin-bottom:11px;font-size:12px;">' +
          '<div style="font-weight:700;color:#0F172A;">' + escapeHtml(it.label) + '</div>' +
          '<div>' +
            '<div style="height:20px;background:#F1F5F9;border-radius:6px;position:relative;overflow:hidden;">' +
              '<div style="position:absolute;top:2px;bottom:2px;left:' + leftPct.toFixed(1) + '%;width:' + widthPct.toFixed(1) + '%;background:linear-gradient(90deg,#EF4444 0%,#4F46E5 50%,#10B981 100%);border-radius:4px;"></div>' +
            '</div>' +
            '<div style="display:flex;justify-content:space-between;font-size:11px;color:#64748B;margin-top:2px;">' +
              '<span>' + escapeHtml(it.minNote) + ': ' + fmtRmb(it.minP) + '</span>' +
              '<span>' + escapeHtml(it.maxNote) + ': ' + fmtRmb(it.maxP) + '</span>' +
            '</div>' +
          '</div>' +
          '<div style="text-align:right;font-weight:700;color:#4F46E5;font-variant-numeric:tabular-nums;">波动 ' + fmtRmb(it.spread) + '</div>' +
        '</div>'
      );
    }).join('');

    containerEl.innerHTML = '<div style="padding:8px 4px 2px;">' + rowsHtml + '</div>';
  }

  // -------------------------------------------------------------------------
  // 5. Shipping Route Comparison Chart (ECharts + Crisp HTML Fallback)
  // -------------------------------------------------------------------------
  function renderShippingComparison(containerEl, routesData) {
    if (!containerEl) return;
    var routes = Array.isArray(routesData) ? routesData : [];
    if (!routes.length) {
      disposeIfEchart(containerEl);
      containerEl.innerHTML = '<div style="padding:28px;text-align:center;color:#64748b;">暂无物流对比数据</div>';
      return;
    }

    if (hasEcharts()) {
      var chart = getOrCreateEchart(containerEl, 260);
      chart.setOption({
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
        legend: { top: 0, textStyle: { color: '#475569', fontSize: 12 } },
        grid: { left: 52, right: 52, top: 34, bottom: 32 },
        xAxis: {
          type: 'category',
          data: routes.map(function (r) { return r.label; }),
          axisLine: { lineStyle: { color: '#CBD5E1' } },
          axisLabel: { color: '#0F172A', fontWeight: 600, fontSize: 12 }
        },
        yAxis: [
          {
            type: 'value',
            name: '净毛利率(%)',
            axisLabel: { color: '#64748B', formatter: '{value}%' },
            splitLine: { lineStyle: { color: '#F1F5F9' } }
          },
          {
            type: 'value',
            name: '在途天数',
            axisLabel: { color: '#64748B', formatter: '{value}天' },
            splitLine: { show: false }
          }
        ],
        series: [
          {
            name: '净毛利率 (%)',
            type: 'bar',
            barMaxWidth: 34,
            data: routes.map(function (r) {
              var val = Number((r.netMarginRate * 100).toFixed(1));
              return {
                value: val,
                itemStyle: {
                  color: val >= 15 ? '#059669' : (val >= 0 ? '#4F46E5' : '#DC2626'),
                  borderRadius: [4, 4, 0, 0]
                }
              };
            })
          },
          {
            name: '预计在途天数',
            type: 'line',
            yAxisIndex: 1,
            smooth: true,
            symbolSize: 8,
            itemStyle: { color: '#F59E0B' },
            lineStyle: { width: 2.5, color: '#F59E0B' },
            data: routes.map(function (r) { return r.transitDays; })
          }
        ]
      }, true);
      return;
    }

    // Crisp Offline Dual-Metric HTML Cards (Zero Overflow!)
    disposeIfEchart(containerEl);
    var maxAbsMargin = Math.max.apply(null, routes.map(function (r) {
      return Math.max(10, Math.abs(r.netMarginRate * 100));
    }));
    var maxDays = Math.max.apply(null, routes.map(function (r) { return r.transitDays || 1; }));

    var rowsHtml = routes.map(function (r) {
      var mPct = r.netMarginRate * 100;
      var barW = Math.min(100, Math.max(4, (Math.abs(mPct) / maxAbsMargin) * 100));
      var barColor = mPct >= 15 ? '#059669' : (mPct >= 0 ? '#4F46E5' : '#DC2626');
      var dayW = Math.min(100, Math.max(8, (r.transitDays / maxDays) * 100));
      return (
        '<div style="padding:10px 12px;border:1px solid #E2E8F0;border-radius:10px;background:#F8FAFC;margin-bottom:8px;">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' +
            '<strong style="font-size:13px;color:#0F172A;">' + escapeHtml(r.label) + '</strong>' +
            '<span style="font-size:12px;color:#64748B;">单件头程 ' + fmtRmb(r.unitFreightRmb) + (r.recommendedTag ? ' · <strong style="color:#059669;">' + escapeHtml(r.recommendedTag) + '</strong>' : '') + '</span>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;font-size:12px;">' +
            '<div>' +
              '<div style="display:flex;justify-content:space-between;margin-bottom:3px;"><span>净毛利率</span><strong style="color:' + barColor + ';">' + fmtPct(r.netMarginRate) + ' (' + fmtRmb(r.netProfitRmb) + ')</strong></div>' +
              '<div style="height:8px;background:#E2E8F0;border-radius:99px;overflow:hidden;"><div style="height:100%;width:' + barW.toFixed(1) + '%;background:' + barColor + ';border-radius:99px;"></div></div>' +
            '</div>' +
            '<div>' +
              '<div style="display:flex;justify-content:space-between;margin-bottom:3px;"><span>预计在途时效</span><strong style="color:#D97706;">约 ' + r.transitDays + ' 天</strong></div>' +
              '<div style="height:8px;background:#E2E8F0;border-radius:99px;overflow:hidden;"><div style="height:100%;width:' + dayW.toFixed(1) + '%;background:#F59E0B;border-radius:99px;"></div></div>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    containerEl.innerHTML = '<div style="padding-top:4px;">' + rowsHtml + '</div>';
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
