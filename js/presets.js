/**
 * MarginStudio · 出口利润测算工作台
 * 预设案例、大白话术语库与 SKU 选品对比案例
 *
 * 使用方式：
 *   浏览器：window.MarginStudio.Presets
 *   Node.js：require('./js/presets.js')
 *
 * 数据口径：
 *   - 所有案例均为公开口径模拟演示参数，不代表真实企业经营数据。
 *   - 汇率、物流报价、平台费率及税率均为演示假设，不是实时数据。
 *   - 涉及退税、关税及原产地优惠时，实际业务应按商品编码、
 *     出口日期、目的国政策及企业资质核实。
 *   - 金额字段以 Rmb / Foreign 后缀区分人民币与外币。
 *   - 比率采用小数表示，例如 0.13 表示 13%。
 *   - 尺寸单位为厘米（cm），重量单位为千克（kg）。
 *   - 本文件只提供静态数据，不依赖 DOM、网络或第三方库。
 */
(function (root, factory) {
    'use strict';

    var presets = factory();

    if (typeof window !== 'undefined') {
        window.MarginStudio = window.MarginStudio || {};
        window.MarginStudio.Presets = presets;
    } else if (
        typeof module === 'undefined' ||
        !module.exports
    ) {
        root.MarginStudio = root.MarginStudio || {};
        root.MarginStudio.Presets = presets;
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = presets;
    }
}(
    typeof globalThis !== 'undefined'
        ? globalThis
        : (typeof self !== 'undefined' ? self : this),
    function () {
        'use strict';

        /**
         * 案例统一数据来源标识。
         *
         * 建议在案例选择器、结果卡片及导出报告中展示，
         * 避免将模拟测算误认为真实订单或实时市场报价。
         */
        var DEMO_LABEL = '公开口径模拟演示参数';

        /**
         * 一、预设案例
         *
         * 四个案例均使用统一的扁平字段结构，方便表单直接回填。
         * B2B 案例保留 B2C 参数，B2C 案例保留 B2B 参数，
         * 使用户切换业务模式时不必重新填写全部字段。
         *
         * 注意：
         *   - 汽配案例默认采用 CIF 成本承担口径进行演示，
         *     可切换 FOB 对比卖方承担国际运费前后的利润。
         *   - FOB、CIF 正式适用于海运及内河运输；
         *     铁路、航空等实际合同应结合 FCA、CPT、CIP 等术语。
         *   - 演示中的 DDP 成本仅覆盖模型已列出的费用项目，
         *     实际业务还应核实进口增值税、目的国合规及派送费用。
         */
        var PRESETS = [
            {
                id: 'jinan_autoparts_b2b',
                name: '🚛 济南汽配 · 重卡机油滤清器',
                label: '🚛 济南汽配 · 重卡机油滤清器（B2B · 出口欧洲 · FOB/齐鲁号中欧班列演示）',
                subtitle: 'B2B · 出口欧洲 · FOB/齐鲁号中欧班列演示',
                dataLabel: DEMO_LABEL,
                mode: 'b2b',
                skuCode: 'JN-FLT-2026',

                // 报价币种与结汇假设
                currency: 'USD',
                fxRate: 7.22,

                // 采购与出口退税
                purchasePriceRmb: 42,
                quantity: 2000,
                vatRate: 0.13,
                rebateRate: 0.13,

                // 单件包装信息
                unitWeightKg: 0.85,
                lengthCm: 14,
                widthCm: 14,
                heightCm: 22,
                volumetricDivisor: 6000,

                // B2B 贸易条款与国际物流
                incoterm: 'CIF',
                shippingMethod: 'rail_qilu',
                domesticFreightRmb: 3200,
                intlFreightPerKgRmb: 16.5,
                containerTotalFreightRmb: 24000,
                insuranceRate: 0.003,
                destDutyRate: 0.045,
                destClearanceRmb: 4800,
                fxLossRate: 0.012,

                // B2C 模式备用参数
                platform: 'amazon',
                platformCommissionRate: 0.15,
                creatorCommissionRate: 0,
                adCostRate: 0.12,
                returnLossRate: 0.05,
                lastMileFeeForeign: 4.5,
                firstLegPerKgRmb: 18,

                // 当前报价与目标利润
                sellingPriceForeign: 11.8,
                targetMarginRate: 0.20,

                // 案例讲解
                storyTag: '济南重汽配套产业带 · 齐鲁号中欧班列对比海运',
                highlightNote: '可切换到「物流方案对比」直观查看齐鲁号中欧班列(18天)与海运整柜(38天)的利润与时效权衡。',
                assumptionNote: '默认使用 CIF 的卖方运保费承担逻辑进行成本演示；铁路实际合同应根据交货地点及责任划分选择适用的贸易术语，不能直接照搬海运 CIF。'
            },
            {
                id: 'jinan_laser_b2b',
                name: '⚡ 高新区激光设备 · 光纤切割喷嘴套装',
                label: '⚡ 高新区激光设备 · 光纤切割喷嘴套装（B2B · 东南亚 RCEP · DDP 演示）',
                subtitle: 'B2B · 东南亚 RCEP · DDP 演示',
                dataLabel: DEMO_LABEL,
                mode: 'b2b',
                skuCode: 'JN-LSR-880',

                // 报价币种与结汇假设
                currency: 'USD',
                fxRate: 7.22,

                // 采购与出口退税
                purchasePriceRmb: 158,
                quantity: 500,
                vatRate: 0.13,
                rebateRate: 0.13,

                // 单件包装信息
                unitWeightKg: 0.45,
                lengthCm: 16,
                widthCm: 12,
                heightCm: 8,
                volumetricDivisor: 5000,

                // B2B 贸易条款与国际物流
                incoterm: 'DDP',
                shippingMethod: 'air',
                domesticFreightRmb: 1500,
                intlFreightPerKgRmb: 38,
                containerTotalFreightRmb: 18000,
                insuranceRate: 0.003,
                destDutyRate: 0.0,
                destClearanceRmb: 2600,
                fxLossRate: 0.015,

                // B2C 模式备用参数
                platform: 'amazon',
                platformCommissionRate: 0.15,
                creatorCommissionRate: 0,
                adCostRate: 0.12,
                returnLossRate: 0.05,
                lastMileFeeForeign: 4.0,
                firstLegPerKgRmb: 32,

                // 当前报价与目标利润
                sellingPriceForeign: 36.5,
                targetMarginRate: 0.25,

                // 案例讲解
                storyTag: '济南高新区激光优势品类 · RCEP 协定零关税模拟',
                highlightNote: '高货值轻小件走空派+DDP，可调高目的国关税对比有/无 RCEP 原产地证书的利润差。',
                assumptionNote: '零关税仅为符合对应税号、目的国减让安排及原产地规则时的模拟情景，持有原产地证书并不意味着所有商品都能享受零关税。'
            },
            {
                id: 'sd_battery_rebate_b2b',
                name: '🔋 储能电池模组 · 2026-2027 退税退坡压力测试',
                label: '🔋 储能电池模组 · 2026-2027 退税退坡压力测试（B2B · FOB 演示）',
                subtitle: 'B2B · FOB 演示',
                dataLabel: DEMO_LABEL,
                mode: 'b2b',
                skuCode: 'SD-BAT-48V',

                // 报价币种与结汇假设
                currency: 'USD',
                fxRate: 7.22,

                // 采购与出口退税
                purchasePriceRmb: 680,
                quantity: 300,
                vatRate: 0.13,
                rebateRate: 0.06,

                // 单件包装信息
                unitWeightKg: 6.2,
                lengthCm: 34,
                widthCm: 22,
                heightCm: 18,
                volumetricDivisor: 6000,

                // B2B 贸易条款与国际物流
                incoterm: 'FOB',
                shippingMethod: 'sea_fcl',
                domesticFreightRmb: 5800,
                intlFreightPerKgRmb: 12,
                containerTotalFreightRmb: 28000,
                insuranceRate: 0.0035,
                destDutyRate: 0.08,
                destClearanceRmb: 6500,
                fxLossRate: 0.015,

                // B2C 模式备用参数
                platform: 'amazon',
                platformCommissionRate: 0.15,
                creatorCommissionRate: 0,
                adCostRate: 0.12,
                returnLossRate: 0.05,
                lastMileFeeForeign: 12,
                firstLegPerKgRmb: 14,

                // 当前报价与目标利润
                sellingPriceForeign: 112,
                targetMarginRate: 0.15,

                // 案例讲解
                storyTag: '政策热点 · 电池退税 9%→6%→0% 利润冲击演示',
                highlightNote: '电池出口退税 2026 年降至 6%、2027 年取消。点击左侧「0% 取消」一键看净利缩水多少、需涨价多少保本。',
                assumptionNote: '本案例假定商品属于相关电池产品政策适用范围，按 9%、6%、0% 三档进行压力测试；实际退税率及生效时间应核对商品编码、出口日期和正式政策，电池运输还需另行核实危险品申报及附加费用。'
            },
            {
                id: 'luzhong_home_b2c',
                name: '🧺 鲁中实木桌面收纳盒 · TikTok/Amazon 抛货陷阱',
                label: '🧺 鲁中实木桌面收纳盒 · TikTok/Amazon 抛货陷阱（B2C 美区演示）',
                subtitle: 'B2C 美区演示',
                dataLabel: DEMO_LABEL,
                mode: 'b2c',
                skuCode: 'LZ-WOOD-09',

                // 报价币种与结汇假设
                currency: 'USD',
                fxRate: 7.22,

                // 采购与出口退税
                purchasePriceRmb: 34,
                quantity: 1000,
                vatRate: 0.13,
                rebateRate: 0.0,

                // 单件包装信息
                unitWeightKg: 0.72,
                lengthCm: 32,
                widthCm: 24,
                heightCm: 18,
                volumetricDivisor: 5000,

                // B2B 模式备用参数
                incoterm: 'FOB',
                shippingMethod: 'sea_lcl',
                domesticFreightRmb: 1200,
                intlFreightPerKgRmb: 14,
                containerTotalFreightRmb: 26000,
                insuranceRate: 0.003,
                destDutyRate: 0.075,
                destClearanceRmb: 2000,
                fxLossRate: 0.018,

                // B2C 平台及运营成本
                platform: 'tiktok',
                platformCommissionRate: 0.06,
                creatorCommissionRate: 0.15,
                adCostRate: 0.12,
                returnLossRate: 0.06,
                lastMileFeeForeign: 6.2,
                firstLegPerKgRmb: 22,

                // 当前售价与目标利润
                sellingPriceForeign: 29.99,
                targetMarginRate: 0.18,

                // 案例讲解
                storyTag: '跨境 B2C 实操 · 实重 0.72kg 但体积重 2.76kg 抛货警示',
                highlightNote: '进价只要 ¥34，看起来暴利？看右侧「抛货预警」：包装太大导致头程按 2.76kg 计费，直接吃掉大半利润！',
                assumptionNote: '体积重按 32×24×18÷5000=2.7648kg 计算；展示值保留两位小数，实际承运商可能另有最低计费重、进位规则及超尺寸附加费。'
            }
        ];

        /**
         * 二、大白话术语库
         *
         * 键名与业务字段、贸易术语或物流方式保持一致。
         * 每个值均为一句可直接用于 title、Tooltip 或帮助弹窗的解释。
         */
        var GLOSSARY = {
            EXW: '工厂交货：卖家在约定地点把货备好，买家通常自己负责装车、出口手续和后面的运输费用。',

            FOB: '船上交货：卖家负责把货装上买家指定的船，之后的海运费和运输风险主要由买家承担。',

            CIF: '成本加保险费加运费：卖家支付到目的港的海运费和约定保险费，但货物装上船后运输风险就转给了买家。',

            DDP: '完税后交货：卖家负责把货送到买家约定的地点，还要办理进口清关并承担应付的进口税费，通常由买家卸货。',

            rebateRate: '出口退税率：符合条件的商品出口后，国家按规定退回一部分税款，退得越多，同样报价下留给卖家的利润通常就越多。',

            vatDiff: '征退税差：买货时适用的增值税率比出口退税率高出来的那一部分，通常会变成卖家需要承担的额外成本。',

            volumetricWeight: '体积重：物流公司把包裹占用的空间换算成重量，常用算法是包装长×宽×高÷体积系数，所以轻但占地方的货也可能很贵。',

            chargeableWeight: '计费重：物流公司实际拿来算运费的重量，按这里的规则就是实重和体积重哪个大用哪个。',

            fxLossRate: '汇损率：把收到的外币换成人民币时，因为汇率变化、银行点差等原因，预计会少拿到的钱占原收入的比例。',

            breakEvenPrice: '保本售价：扣完模型里列出的采购、物流、平台等费用后，刚好不赚钱也不亏钱的最低售价。',

            breakEvenRoas: '保本 ROAS：每花 1 元广告费至少要带来多少元销售额，才能在扣完其他成本后不亏钱。',

            tacos: 'TACOS：总广告费占店铺全部销售额的比例，比如总销售额 100 元、广告花了 12 元，TACOS 就是 12%。',

            creatorCommission: '达人佣金：达人帮你推广并促成订单后，你按照约定从这笔成交金额里分给达人的钱。',

            sea_fcl: '海运整柜：自己包下一个集装箱运货，费用主要按柜计算，装得越满通常每件分摊的运费越低。',

            sea_lcl: '海运拼箱：自己的货不够装一整柜时，就和别人的货一起拼柜，通常按货物体积或重量折算收费。',

            rail_qilu: '齐鲁号中欧班列：从山东等地通过铁路把货运往欧洲，通常比海运快、比空运便宜，适合在时效和成本之间找平衡。',

            air: '空运：用飞机把货运到国外，速度快但运费通常更高，比较适合体积小、货值高或者急着补货的商品。',

            roi: '投资回报率：用赚到的净利润除以投入的成本，比如投入 100 元最后净赚 20 元，ROI 就是 20%。'
        };

        /**
         * 三、SKU PK 初始对比案例
         *
         * 典型对比案例：
         * A 款进价低 ¥28，但体积大，是抛货，模拟测算亏损后放弃；
         * B 款进价稍高 ¥38，但可折叠省运费，模拟净利率约 21%，入选。
         *
         * 对照实验原则：
         *   - 两款商品使用相同的售价、汇率、平台及运营费率。
         *   - 主要变量为采购价、包装尺寸和实重。
         *   - 不使用真实企业订单或虚构实际销售业绩。
         *
         * 以下参考结果采用统一的简化 B2C 测算口径：
         *
         *   单件销售收入 = 外币售价 × 汇率
         *   计费重 = max(实重, 长 × 宽 × 高 ÷ 体积系数)
         *   单件头程 = 计费重 × 头程单价
         *   单件尾程 = 外币尾程费 × 汇率
         *   国内运费分摊 = 国内运费总额 ÷ 数量
         *   比例费用 = 销售收入 × (平台佣金率 + 达人佣金率
         *              + 广告费率 + 退货损失率 + 汇损率)
         *   模拟净利润 = 销售收入 - 采购成本 - 国内运费分摊
         *              - 头程 - 尾程 - 比例费用
         *   模拟净利率 = 模拟净利润 ÷ 销售收入
         *
         * 两款均假设不享受出口退税，头程按给定综合运价模拟，
         * 不另外叠加 B2B 模式中的国际运费、保险及目的国清关费。
         *
         * A 款：
         *   体积重 = 38 × 30 × 24 ÷ 5000 = 5.472kg
         *   单件头程 = 5.472 × 22 = ¥120.384
         *   模拟净利率约 -6.82%
         *
         * B 款：
         *   体积重 = 38 × 30 × 6 ÷ 5000 = 1.368kg
         *   单件头程 = 1.368 × 22 = ¥30.096
         *   模拟净利率约 20.99%，按整数展示为 21%
         *
         * 参考结果仅用于说明选品故事，交互界面应优先根据当前参数
         * 实时计算利润，不应将参考结果当作不可变化的固定值。
         */
        var INITIAL_PK_ITEMS = [
            {
                id: 'pk_home_a_rigid',
                name: 'A款 · 一体式桌面收纳篮',
                label: 'A款 · 一体式桌面收纳篮（低进价大体积）',
                skuCode: 'PK-HOME-A01',
                dataLabel: DEMO_LABEL,
                mode: 'b2c',

                currency: 'USD',
                fxRate: 7.22,

                purchasePriceRmb: 28,
                quantity: 1000,
                vatRate: 0.13,
                rebateRate: 0,

                unitWeightKg: 0.86,
                lengthCm: 38,
                widthCm: 30,
                heightCm: 24,
                volumetricDivisor: 5000,

                incoterm: 'FOB',
                shippingMethod: 'sea_lcl',
                domesticFreightRmb: 1200,
                intlFreightPerKgRmb: 14,
                containerTotalFreightRmb: 26000,
                insuranceRate: 0.003,
                destDutyRate: 0,
                destClearanceRmb: 0,
                fxLossRate: 0.015,

                platform: 'tiktok',
                platformCommissionRate: 0.06,
                creatorCommissionRate: 0.15,
                adCostRate: 0.12,
                returnLossRate: 0.05,
                lastMileFeeForeign: 6.2,
                firstLegPerKgRmb: 22,

                sellingPriceForeign: 39.99,
                targetMarginRate: 0.18,

                decisionStatus: 'rejected',
                decisionReason: '进价虽然只要 ¥28，但一体式包装体积太大，实重仅 0.86kg，计费重却达到 5.472kg，单件头程约 ¥120.38，模拟测算后出现亏损，因此放弃。',

                storyTag: 'A款进价低 ¥28 · 体积大是抛货 · 测算亏损放弃',
                highlightNote: '便宜的采购价不一定能带来更高的利润，这款商品真正贵的是运输空间。',

                referenceResult: {
                    volumetricWeightKg: 5.472,
                    chargeableWeightKg: 5.472,
                    firstLegFeeRmb: 120.384,
                    revenueRmb: 288.7278,
                    netProfitRmb: -19.667681,
                    netMarginRate: -19.667681 / 288.7278,
                    isBulky: true,
                    isProfitable: false
                }
            },
            {
                id: 'pk_home_b_foldable',
                name: 'B款 · 可折叠桌面收纳篮',
                label: 'B款 · 可折叠桌面收纳篮（优化包装省运费）',
                skuCode: 'PK-HOME-B02',
                dataLabel: DEMO_LABEL,
                mode: 'b2c',

                currency: 'USD',
                fxRate: 7.22,

                purchasePriceRmb: 38,
                quantity: 1000,
                vatRate: 0.13,
                rebateRate: 0,

                unitWeightKg: 0.92,
                lengthCm: 38,
                widthCm: 30,
                heightCm: 6,
                volumetricDivisor: 5000,

                incoterm: 'FOB',
                shippingMethod: 'sea_lcl',
                domesticFreightRmb: 1200,
                intlFreightPerKgRmb: 14,
                containerTotalFreightRmb: 26000,
                insuranceRate: 0.003,
                destDutyRate: 0,
                destClearanceRmb: 0,
                fxLossRate: 0.015,

                platform: 'tiktok',
                platformCommissionRate: 0.06,
                creatorCommissionRate: 0.15,
                adCostRate: 0.12,
                returnLossRate: 0.05,
                lastMileFeeForeign: 6.2,
                firstLegPerKgRmb: 22,

                sellingPriceForeign: 39.99,
                targetMarginRate: 0.18,

                decisionStatus: 'selected',
                decisionReason: '进价虽然提高到 ¥38，但可折叠结构让包装厚度从 24cm 降到 6cm，单件头程降至约 ¥30.10，比 A 款节省约 ¥90.29，模拟净利率约 21%，超过 18% 的目标，因此入选。',

                storyTag: 'B款进价稍高 ¥38 · 可折叠省运费 · 模拟净利率 21% 入选',
                highlightNote: '多花 ¥10 采购成本，换来约 ¥90.29 的单件头程节省，说明优化包装比一味压采购价更有效。',

                referenceResult: {
                    volumetricWeightKg: 1.368,
                    chargeableWeightKg: 1.368,
                    firstLegFeeRmb: 30.096,
                    revenueRmb: 288.7278,
                    netProfitRmb: 60.620319,
                    netMarginRate: 60.620319 / 288.7278,
                    isBulky: true,
                    isProfitable: true
                }
            }
        ];

        /**
         * 四、币种信息
         *
         * defaultRate 的口径为：
         *   1 单位外币可兑换的人民币金额。
         *
         * 例如 USD.defaultRate = 7.22 表示 1 美元约兑换 7.22 元人民币。
         * 所有汇率均为静态演示值，并非实时银行结汇牌价。
         */
        var CURRENCY_INFO = {
            USD: {
                symbol: '$',
                defaultRate: 7.22,
                label: '美元'
            },
            EUR: {
                symbol: '€',
                defaultRate: 7.85,
                label: '欧元'
            },
            GBP: {
                symbol: '£',
                defaultRate: 9.18,
                label: '英镑'
            }
        };

        /**
         * 六、国际物流线路元数据
         *
         * transitDays：模拟运输时效，单位为天。
         * unitPriceRmbPerKg：模拟公斤运价，单位为人民币元/kg。
         * containerCostRmb：模拟整柜总价，单位为人民币元/柜。
         * pricingMode：计费模式，container 为按柜，weight 为按计费重。
         *
         * 非适用的金额字段统一使用 0，避免表单及计算过程中出现 NaN。
         * sea_fcl 应使用整柜总价，不应再叠加公斤运价。
         *
         * 物流对比采用简化的统一演示口径。
         * 实际拼箱和铁路报价可能按立方米、计费吨或其他规则计算，
         * 目的港杂费、旺季附加费及特殊货物费用也应另行核实。
         */
        var SHIPPING_ROUTES_META = {
            sea_fcl: {
                label: '海运整柜 FCL',
                transitDays: 38,
                unitPriceRmbPerKg: 0,
                containerCostRmb: 24000,
                pricingMode: 'container',
                desc: '整柜发货，适合订单量大、装柜率高且交期充足的货物，通常装得越满，单件分摊成本越低。'
            },

            sea_lcl: {
                label: '海运拼箱 LCL',
                transitDays: 45,
                unitPriceRmbPerKg: 12,
                containerCostRmb: 0,
                pricingMode: 'weight',
                desc: '货量不够一整柜时与其他货主拼箱，适合中小批量发货，费用相对灵活，但要注意拼箱和目的港杂费。'
            },

            rail_qilu: {
                label: '齐鲁号中欧班列',
                transitDays: 18,
                unitPriceRmbPerKg: 16.5,
                containerCostRmb: 0,
                pricingMode: 'weight',
                desc: '山东出口欧洲的铁路运输演示方案，比海运整柜预计快 20 天，适合兼顾交货速度和物流成本的订单。'
            },

            air: {
                label: '国际空运 Air',
                transitDays: 5,
                unitPriceRmbPerKg: 38,
                containerCostRmb: 0,
                pricingMode: 'weight',
                desc: '运输速度快但公斤运价较高，适合高货值、轻小件、紧急补货或对交期要求较高的订单。'
            }
        };

        /**
         * 七、B2C 平台默认费率
         *
         * 切换平台时，可将对应对象中的同名字段写入表单。
         * 平台默认值仅用于帮助用户快速开始测算。
         *
         * platformCommissionRate：平台销售佣金或支付服务费率。
         * creatorCommissionRate：达人或联盟推广佣金率。
         * adCostRate：广告费占总销售额的比例，即模拟 TACOS。
         * returnLossRate：退货造成的预计净损失占销售额的比例。
         * lastMileFeeForeign：每单尾程配送费用，按当前外币计价。
         * firstLegPerKgRmb：头程综合公斤运价，人民币元/kg。
         *
         * DTC 独立站虽然没有传统平台销售佣金，
         * 但通常存在支付通道手续费，因此保留模拟费率。
         */
        var PLATFORM_DEFAULTS = {
            amazon: {
                label: 'Amazon 亚马逊',
                platformCommissionRate: 0.15,
                creatorCommissionRate: 0,
                adCostRate: 0.12,
                returnLossRate: 0.05,
                lastMileFeeForeign: 4.5,
                firstLegPerKgRmb: 18,
                desc: '模拟以平台搜索和站内广告为主的销售模式，重点关注销售佣金、广告效率、仓配费用及退货损失。'
            },

            tiktok: {
                label: 'TikTok Shop',
                platformCommissionRate: 0.06,
                creatorCommissionRate: 0.15,
                adCostRate: 0.12,
                returnLossRate: 0.06,
                lastMileFeeForeign: 6.2,
                firstLegPerKgRmb: 22,
                desc: '模拟短视频及达人带货模式，除了平台佣金，还要关注达人分成、广告投放和履约成本。'
            },

            dtc: {
                label: 'DTC 品牌独立站',
                platformCommissionRate: 0.035,
                creatorCommissionRate: 0,
                adCostRate: 0.25,
                returnLossRate: 0.05,
                lastMileFeeForeign: 6.5,
                firstLegPerKgRmb: 20,
                desc: '模拟品牌自建站销售模式，平台费率代表支付通道等交易服务费，获客通常更依赖站外广告与品牌运营。'
            }
        };

        /**
         * 公开接口。
         *
         * 浏览器：
         *   var presets = window.MarginStudio.Presets;
         *   var firstCase = presets.PRESETS[0];
         *
         * Node.js：
         *   var presets = require('./js/presets.js');
         *
         * 消费方应复制案例后再写入可编辑状态，
         * 避免修改原始预设导致重置功能失效。
         */
        return {
            PRESETS: PRESETS,
            GLOSSARY: GLOSSARY,
            INITIAL_PK_ITEMS: INITIAL_PK_ITEMS,
            CURRENCY_INFO: CURRENCY_INFO,
            SHIPPING_ROUTES_META: SHIPPING_ROUTES_META,
            PLATFORM_DEFAULTS: PLATFORM_DEFAULTS
        };
    }
));