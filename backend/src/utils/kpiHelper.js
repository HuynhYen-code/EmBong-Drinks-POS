const DEFAULT_KPI_RULES = {
    enabled: true,
    topping_bonus_per_unit: 500,
    tier1_bonus: 5000,
    tier2_bonus: 10000,
    require_clean_shift: true,
    branch_targets: {
        '1': { morning_t1: 250000, morning_t2: 350000, afternoon_t1: 500000, afternoon_t2: 650000 },
        '2': { morning_t1: 250000, morning_t2: 350000, afternoon_t1: 300000, afternoon_t2: 400000 }
    },
    default_targets: { morning_t1: 250000, morning_t2: 350000, afternoon_t1: 350000, afternoon_t2: 450000 },
    sale_day_note: 'Ngày chạy Sale lớn (VD: Mua 2 Tặng 1) áp dụng thưởng nóng riêng theo thông báo của chủ quán.'
};

function toNonNegInt(val, fallback = 0) {
    const n = parseInt(val, 10);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function normalizeTargets(raw, fallback) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const fb = fallback || DEFAULT_KPI_RULES.default_targets;
    return {
        morning_t1: toNonNegInt(src.morning_t1, fb.morning_t1),
        morning_t2: toNonNegInt(src.morning_t2, fb.morning_t2),
        afternoon_t1: toNonNegInt(src.afternoon_t1, fb.afternoon_t1),
        afternoon_t2: toNonNegInt(src.afternoon_t2, fb.afternoon_t2)
    };
}

function parseKpiRules(settings) {
    let raw = null;
    if (settings && settings.kpi_rules) {
        if (typeof settings.kpi_rules === 'string') {
            try {
                raw = JSON.parse(settings.kpi_rules);
            } catch {
                raw = null;
            }
        } else if (typeof settings.kpi_rules === 'object') {
            raw = settings.kpi_rules;
        }
    }

    const src = raw && typeof raw === 'object' ? raw : {};
    const defaultTargets = normalizeTargets(src.default_targets, DEFAULT_KPI_RULES.default_targets);
    const branchTargets = {};

    for (const [bid, fb] of Object.entries(DEFAULT_KPI_RULES.branch_targets)) {
        branchTargets[bid] = normalizeTargets(src.branch_targets?.[bid], fb);
    }
    if (src.branch_targets && typeof src.branch_targets === 'object') {
        for (const [bid, val] of Object.entries(src.branch_targets)) {
            if (!branchTargets[bid]) {
                branchTargets[bid] = normalizeTargets(val, defaultTargets);
            }
        }
    }

    return {
        enabled: src.enabled !== undefined ? Boolean(src.enabled) : DEFAULT_KPI_RULES.enabled,
        topping_bonus_per_unit: toNonNegInt(src.topping_bonus_per_unit, DEFAULT_KPI_RULES.topping_bonus_per_unit),
        tier1_bonus: toNonNegInt(src.tier1_bonus, DEFAULT_KPI_RULES.tier1_bonus),
        tier2_bonus: toNonNegInt(src.tier2_bonus, DEFAULT_KPI_RULES.tier2_bonus),
        require_clean_shift: src.require_clean_shift !== undefined ? Boolean(src.require_clean_shift) : DEFAULT_KPI_RULES.require_clean_shift,
        branch_targets: branchTargets,
        default_targets: defaultTargets,
        sale_day_note: typeof src.sale_day_note === 'string' && src.sale_day_note.trim()
            ? src.sale_day_note.trim().slice(0, 300)
            : DEFAULT_KPI_RULES.sale_day_note
    };
}

function detectShiftSlot(shift) {
    const name = String(shift?.shift_name || '').toLowerCase();
    if (name.includes('sáng') || name.includes('morning')) return 'morning';
    if (name.includes('chiều') || name.includes('tối') || name.includes('afternoon') || name.includes('evening')) return 'afternoon';

    const startTime = String(shift?.start_time || '');
    if (/^\d{1,2}:\d{2}/.test(startTime)) {
        const hour = parseInt(startTime.split(':')[0], 10);
        if (Number.isFinite(hour)) return hour < 13 ? 'morning' : 'afternoon';
    }

    const checkin = String(shift?.checkin_at || '');
    if (checkin.length >= 13) {
        const hour = parseInt(checkin.slice(11, 13), 10);
        if (Number.isFinite(hour)) return hour < 13 ? 'morning' : 'afternoon';
    }

    return 'morning';
}

function evaluateShiftKpi({ shift, toppingsCount = 0, rules, awardedAdjustment = null }) {
    const cfg = rules || DEFAULT_KPI_RULES;
    const posRevenue = Math.round((parseFloat(shift?.pos_cash_sales) || 0) + (parseFloat(shift?.pos_transfer_sales) || 0));
    const slot = detectShiftSlot(shift);
    const branchKey = String(shift?.branch_id ?? '');
    const targets = cfg.branch_targets?.[branchKey] || cfg.default_targets;
    const tier1Target = slot === 'morning' ? targets.morning_t1 : targets.afternoon_t1;
    const tier2Target = slot === 'morning' ? targets.morning_t2 : targets.afternoon_t2;

    let revenueTier = 0;
    let revenueBonus = 0;
    if (tier2Target > 0 && posRevenue >= tier2Target) {
        revenueTier = 2;
        revenueBonus = cfg.tier2_bonus;
    } else if (tier1Target > 0 && posRevenue >= tier1Target) {
        revenueTier = 1;
        revenueBonus = cfg.tier1_bonus;
    }

    const cleanToppings = toNonNegInt(toppingsCount, 0);
    const toppingBonus = cleanToppings * cfg.topping_bonus_per_unit;
    const rawBonus = revenueBonus + toppingBonus;

    const isCoWorker = Number(shift?.is_co_worker) === 1;
    const hasCashMismatch = !isCoWorker && shift?.cash_diff !== null && shift?.cash_diff !== undefined && Math.abs(Number(shift.cash_diff)) > 0;
    const hasCupMismatch = !isCoWorker && (
        (shift?.cup_small_diff !== null && shift?.cup_small_diff !== undefined && Number(shift.cup_small_diff) !== 0) ||
        (shift?.cup_large_diff !== null && shift?.cup_large_diff !== undefined && Number(shift.cup_large_diff) !== 0)
    );
    const hasMismatch = hasCashMismatch || hasCupMismatch;
    const eligible = !cfg.require_clean_shift || !hasMismatch;
    const isClosedPayable = shift?.status !== 'open' && shift?.status !== 'rejected';
    const suggestedBonus = (cfg.enabled && eligible && isClosedPayable) ? rawBonus : 0;

    return {
        enabled: cfg.enabled,
        slot,
        pos_revenue: posRevenue,
        toppings_count: cleanToppings,
        tier1_target: tier1Target,
        tier2_target: tier2Target,
        revenue_tier: revenueTier,
        revenue_bonus: revenueBonus,
        topping_bonus: toppingBonus,
        raw_bonus: rawBonus,
        suggested_bonus: suggestedBonus,
        has_mismatch: hasMismatch,
        eligible,
        is_co_worker: isCoWorker,
        awarded_adjustment_id: awardedAdjustment?.id || null,
        awarded_amount: awardedAdjustment ? Math.round(parseFloat(awardedAdjustment.amount) || 0) : 0
    };
}

module.exports = {
    DEFAULT_KPI_RULES,
    parseKpiRules,
    detectShiftSlot,
    evaluateShiftKpi
};
