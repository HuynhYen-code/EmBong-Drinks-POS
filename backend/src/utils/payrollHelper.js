function parseUtcDate(dateStr) {
    if (!dateStr || typeof dateStr !== 'string') return 0;
    const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
    if (!y || !m || !d) return 0;
    return Date.UTC(y, m - 1, d);
}

function dateSpanDays(startStr, endStr) {
    const startMs = parseUtcDate(startStr);
    const endMs = parseUtcDate(endStr);
    if (!startMs || !endMs || endMs < startMs) return 0;
    return Math.round((endMs - startMs) / 86400000) + 1;
}

function rangesOverlap(aStart, aEnd, bStart, bEnd) {
    return aStart <= bEnd && aEnd >= bStart;
}

function rangeCovers(outerStart, outerEnd, innerStart, innerEnd) {
    return outerStart <= innerStart && outerEnd >= innerEnd;
}

function dedupeEmployeePayments(rows = []) {
    const normalized = rows.map(r => ({
        ...r,
        net_pay: Math.round(parseFloat(r.net_pay) || 0)
    }));

    // Ưu tiên kỳ có phạm vi rộng hơn (ví dụ tháng phủ tuần), sau đó đến paid_at mới hơn và id lớn hơn
    normalized.sort((a, b) => {
        const spanDiff = dateSpanDays(b.period_start, b.period_end) - dateSpanDays(a.period_start, a.period_end);
        if (spanDiff !== 0) return spanDiff;
        const paidA = a.paid_at || '';
        const paidB = b.paid_at || '';
        if (paidB !== paidA) return paidB.localeCompare(paidA);
        return (Number(b.id) || 0) - (Number(a.id) || 0);
    });

    const effective = [];
    const redundant = [];

    for (const row of normalized) {
        const covering = effective.find(acc =>
            rangeCovers(acc.period_start, acc.period_end, row.period_start, row.period_end)
        );
        if (covering) {
            redundant.push({
                ...row,
                covered_by_id: covering.id
            });
        } else {
            effective.push(row);
        }
    }

    return { effective, redundant };
}

function summarizePaidPayments(rows = []) {
    const byEmployee = new Map();
    for (const row of rows) {
        const empId = row.employee_id;
        if (!byEmployee.has(empId)) byEmployee.set(empId, []);
        byEmployee.get(empId).push(row);
    }

    let total_paid = 0;
    let payment_count = 0;

    for (const empRows of byEmployee.values()) {
        const { effective } = dedupeEmployeePayments(empRows);
        for (const p of effective) {
            total_paid += p.net_pay;
            payment_count += 1;
        }
    }

    return {
        total_paid: Math.round(total_paid),
        payment_count
    };
}

module.exports = {
    dateSpanDays,
    rangesOverlap,
    rangeCovers,
    dedupeEmployeePayments,
    summarizePaidPayments
};
