const db = require('../config/db');
const { getVietnamDateStr, getVietnamDateTimeStr, getWeekStartMonday, addDays, formatDateVN } = require('../utils/dateHelper');
const { STYLES, buildXlsxWorkbook } = require('../utils/excelBuilder');
const { rangeCovers, dedupeEmployeePayments } = require('../utils/payrollHelper');

async function computePayroll({ fromDate, toDate, branchId = null, employeeId = null }) {
    const empFilter = employeeId ? ' AND e.id = ?' : '';
    const empParams = employeeId ? [employeeId] : [];

    const attBranchFilter = branchId ? ' AND sa.branch_id = ?' : '';
    const attEmpFilter = employeeId ? ' AND sa.employee_id = ?' : '';
    const attParams = [fromDate, toDate];
    if (branchId) attParams.push(branchId);
    if (employeeId) attParams.push(employeeId);

    const adjBranchFilter = branchId ? ' AND (pa.branch_id = ? OR pa.branch_id IS NULL)' : '';
    const adjEmpFilter = employeeId ? ' AND pa.employee_id = ?' : '';
    const adjParams = [fromDate, toDate];
    if (branchId) adjParams.push(branchId);
    if (employeeId) adjParams.push(employeeId);

    const payEmpFilter = employeeId ? ' AND employee_id = ?' : '';
    const payParams = [toDate, fromDate];
    if (employeeId) payParams.push(employeeId);

    const [[employees], [attendances], [adjustments], [overlappingPayments]] = await Promise.all([
        db.query(`
            SELECT e.id, e.full_name, e.phone, e.role, e.employment_status,
                   e.primary_branch_id, e.hourly_rate, e.probation_target_shifts,
                   e.bank_bin, e.bank_short_name, e.bank_account_no, e.bank_account_name,
                   b.code as primary_branch_code, b.name as primary_branch_name,
                   COALESCE(prob.cnt, 0) as probation_shifts_completed
            FROM employees e
            LEFT JOIN branches b ON e.primary_branch_id = b.id
            LEFT JOIN (
                SELECT employee_id, COUNT(*) as cnt
                FROM shift_attendances
                WHERE employment_status_snapshot = 'probation'
                  AND status IN ('completed', 'approved')
                GROUP BY employee_id
            ) prob ON prob.employee_id = e.id
            WHERE 1=1 ${empFilter}
            ORDER BY FIELD(e.employment_status, 'probation', 'official', 'on_leave', 'resigned'), e.full_name ASC
        `, empParams),

        db.query(`
            SELECT sa.id, sa.branch_id, b.code as branch_code, b.name as branch_name,
                   sa.employee_id, DATE_FORMAT(sa.work_date, '%Y-%m-%d') as work_date,
                   DATE_FORMAT(sa.checkin_at, '%H:%i') as checkin_time,
                   DATE_FORMAT(sa.checkout_at, '%H:%i') as checkout_time,
                   sa.actual_minutes, sa.payable_minutes, sa.hourly_rate_snapshot,
                   sa.employment_status_snapshot, sa.calculated_pay, sa.status,
                   sa.cash_diff, sa.cup_small_diff, sa.cup_large_diff, sa.flags_json,
                   st.name as shift_name
            FROM shift_attendances sa
            LEFT JOIN branches b ON sa.branch_id = b.id
            LEFT JOIN shift_templates st ON sa.shift_template_id = st.id
            WHERE sa.work_date >= ? AND sa.work_date <= ?
              AND sa.status IN ('completed', 'approved', 'flagged')
              ${attBranchFilter} ${attEmpFilter}
            ORDER BY sa.work_date ASC, sa.checkin_at ASC
        `, attParams),

        db.query(`
            SELECT pa.id, pa.employee_id, pa.branch_id,
                   DATE_FORMAT(pa.adjustment_date, '%Y-%m-%d') as adjustment_date,
                   pa.type, pa.amount, pa.reason
            FROM payroll_adjustments pa
            WHERE pa.adjustment_date >= ? AND pa.adjustment_date <= ?
              ${adjBranchFilter} ${adjEmpFilter}
            ORDER BY pa.adjustment_date ASC, pa.id ASC
        `, adjParams),

        db.query(`
            SELECT id, employee_id,
                   DATE_FORMAT(period_start, '%Y-%m-%d') as period_start,
                   DATE_FORMAT(period_end, '%Y-%m-%d') as period_end,
                   net_pay,
                   DATE_FORMAT(paid_at, '%Y-%m-%d %H:%i') as paid_at,
                   note
            FROM payroll_payments
            WHERE paid_at IS NOT NULL
              AND period_start <= ? AND period_end >= ? ${payEmpFilter}
            ORDER BY period_start ASC, period_end ASC, id DESC
        `, payParams).catch(() => [[]])
    ]);

    const attByEmp = new Map();
    for (const a of attendances) {
        if (!attByEmp.has(a.employee_id)) attByEmp.set(a.employee_id, []);
        attByEmp.get(a.employee_id).push({
            ...a,
            hourly_rate_snapshot: parseFloat(a.hourly_rate_snapshot) || 0,
            calculated_pay: parseFloat(a.calculated_pay) || 0,
            cash_diff: a.cash_diff !== null ? parseFloat(a.cash_diff) : null
        });
    }

    const adjByEmp = new Map();
    for (const ad of adjustments) {
        if (!adjByEmp.has(ad.employee_id)) adjByEmp.set(ad.employee_id, []);
        adjByEmp.get(ad.employee_id).push({
            ...ad,
            amount: parseFloat(ad.amount) || 0
        });
    }

    const paymentsByEmp = new Map();
    for (const p of (overlappingPayments || [])) {
        if (!paymentsByEmp.has(p.employee_id)) paymentsByEmp.set(p.employee_id, []);
        paymentsByEmp.get(p.employee_id).push({
            ...p,
            net_pay: Math.round(parseFloat(p.net_pay) || 0)
        });
    }

    const items = [];
    for (const emp of employees) {
        const shifts = attByEmp.get(emp.id) || [];
        const adjs = adjByEmp.get(emp.id) || [];
        const empOverlaps = paymentsByEmp.get(emp.id) || [];
        const includeBranchPaid = !branchId || Number(emp.primary_branch_id) === Number(branchId) || shifts.length > 0 || adjs.length > 0;

        const exactPayment = empOverlaps.find(p => p.period_start === fromDate && p.period_end === toDate) || null;
        const coveringPayment = empOverlaps.find(p =>
            !(p.period_start === fromDate && p.period_end === toDate) &&
            rangeCovers(p.period_start, p.period_end, fromDate, toDate)
        ) || null;
        const containedRows = empOverlaps.filter(p => rangeCovers(fromDate, toDate, p.period_start, p.period_end));
        const { effective, redundant } = dedupeEmployeePayments(containedRows);
        const redundantIdSet = new Set(redundant.map(r => r.id));
        if (exactPayment && coveringPayment) {
            redundantIdSet.add(exactPayment.id);
        }
        const hasDuplicatePayments = redundant.length > 0 || Boolean(exactPayment && coveringPayment);

        // Bỏ qua nhân viên đã nghỉ việc nếu không có ca/điều chỉnh/phiếu trả nào trong kỳ
        if (emp.employment_status === 'resigned' && shifts.length === 0 && adjs.length === 0 && empOverlaps.length === 0) {
            continue;
        }

        const totalMinutes = shifts.reduce((s, sh) => s + (parseInt(sh.payable_minutes, 10) || 0), 0);
        const shiftPay = shifts.reduce((s, sh) => s + (parseFloat(sh.calculated_pay) || 0), 0);
        const flaggedCount = shifts.filter(sh => sh.status === 'flagged').length;

        let bonusTotal = 0;
        let deductionTotal = 0;
        for (const ad of adjs) {
            if (ad.type === 'bonus' || ad.type === 'allowance') bonusTotal += ad.amount;
            else deductionTotal += ad.amount;
        }

        const netPay = Math.round(shiftPay + bonusTotal - deductionTotal);

        let isPaid = false;
        let paidAmount = 0;
        let unpaidAmount = Math.max(0, netPay);
        let paidCount = 0;
        let paidAt = null;
        let paymentNote = '';

        if (includeBranchPaid) {
            if (exactPayment) {
                isPaid = true;
                paidAmount = exactPayment.net_pay;
                unpaidAmount = Math.max(0, netPay - paidAmount);
                paidCount = 1;
                paidAt = exactPayment.paid_at || null;
                paymentNote = exactPayment.note || '';
            } else if (coveringPayment) {
                isPaid = true;
                paidAmount = Math.max(0, netPay);
                unpaidAmount = 0;
                paidCount = 1;
                paidAt = coveringPayment.paid_at || null;
                paymentNote = coveringPayment.note || '';
            } else {
                paidAmount = effective.reduce((s, p) => s + p.net_pay, 0);
                unpaidAmount = Math.max(0, netPay - paidAmount);
                paidCount = effective.length;
                isPaid = netPay > 0 && unpaidAmount === 0;
            }
        }

        const paymentsInPeriod = empOverlaps.map(p => {
            let relation = 'partial';
            if (p.period_start === fromDate && p.period_end === toDate) {
                relation = 'exact';
            } else if (rangeCovers(p.period_start, p.period_end, fromDate, toDate)) {
                relation = 'covering';
            } else if (rangeCovers(fromDate, toDate, p.period_start, p.period_end)) {
                relation = 'sub';
            }
            return {
                id: p.id,
                period_start: p.period_start,
                period_end: p.period_end,
                net_pay: p.net_pay,
                paid_at: p.paid_at,
                note: p.note || '',
                relation,
                is_redundant: redundantIdSet.has(p.id)
            };
        });

        items.push({
            employee_id: emp.id,
            full_name: emp.full_name,
            phone: emp.phone,
            role: emp.role,
            employment_status: emp.employment_status,
            primary_branch_id: emp.primary_branch_id,
            primary_branch_code: emp.primary_branch_code,
            primary_branch_name: emp.primary_branch_name,
            hourly_rate: parseFloat(emp.hourly_rate) || 0,
            probation_target_shifts: parseInt(emp.probation_target_shifts, 10) || 7,
            probation_shifts_completed: parseInt(emp.probation_shifts_completed, 10) || 0,
            bank_bin: emp.bank_bin || '',
            bank_short_name: emp.bank_short_name || '',
            bank_account_no: emp.bank_account_no || '',
            bank_account_name: emp.bank_account_name || '',
            period_start: fromDate,
            period_end: toDate,
            shifts_count: shifts.length,
            flagged_shifts_count: flaggedCount,
            total_minutes: totalMinutes,
            shift_pay: shiftPay,
            bonus_total: bonusTotal,
            deduction_total: deductionTotal,
            net_pay: netPay,
            is_paid: isPaid,
            exact_paid: Boolean(exactPayment),
            covered_by_payment: coveringPayment ? {
                id: coveringPayment.id,
                period_start: coveringPayment.period_start,
                period_end: coveringPayment.period_end,
                net_pay: coveringPayment.net_pay,
                paid_at: coveringPayment.paid_at
            } : null,
            has_duplicate_payments: hasDuplicatePayments,
            payments_in_period: paymentsInPeriod,
            paid_at: paidAt,
            paid_amount: paidAmount,
            unpaid_amount: unpaidAmount,
            paid_payments_count: paidCount,
            payment_note: paymentNote,
            shifts,
            adjustments: adjs
        });
    }

    const totals = {
        total_employees: items.length,
        total_shifts: items.reduce((s, i) => s + i.shifts_count, 0),
        total_minutes: items.reduce((s, i) => s + i.total_minutes, 0),
        total_shift_pay: items.reduce((s, i) => s + i.shift_pay, 0),
        total_bonus: items.reduce((s, i) => s + i.bonus_total, 0),
        total_deduction: items.reduce((s, i) => s + i.deduction_total, 0),
        total_net_pay: items.reduce((s, i) => s + i.net_pay, 0),
        total_paid_pay: items.reduce((s, i) => s + i.paid_amount, 0),
        total_unpaid_pay: items.reduce((s, i) => s + i.unpaid_amount, 0),
        paid_payments_count: items.reduce((s, i) => s + i.paid_payments_count, 0),
        paid_employees_count: items.filter(i => i.is_paid || (i.net_pay > 0 && i.paid_amount >= i.net_pay)).length,
        total_flagged_shifts: items.reduce((s, i) => s + i.flagged_shifts_count, 0)
    };

    return {
        period_start: fromDate,
        period_end: toDate,
        branch_id: branchId || 'all',
        totals,
        items
    };
}

function resolvePeriodDates(query) {
    const today = getVietnamDateStr();
    const weekStart = getWeekStartMonday(today);
    const fromDate = query.from || weekStart;
    const toDate = query.to || addDays(fromDate, 6);
    const branchId = query.branch_id && query.branch_id !== 'all' ? (parseInt(query.branch_id, 10) || null) : null;
    return { fromDate, toDate, branchId };
}

exports.getSummary = async (req, res) => {
    try {
        const { fromDate, toDate, branchId } = resolvePeriodDates(req.query);
        const data = await computePayroll({ fromDate, toDate, branchId });
        res.json(data);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.getPayslip = async (req, res) => {
    try {
        const { fromDate, toDate, branchId } = resolvePeriodDates(req.query);
        const empId = parseInt(req.params.employeeId, 10);
        const data = await computePayroll({ fromDate, toDate, branchId, employeeId: empId });
        if (data.items.length === 0) {
            return res.status(404).json({ error: 'Không tìm thấy phiếu lương nhân viên' });
        }
        res.json(data.items[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.getMyPayslip = async (req, res) => {
    try {
        const { fromDate, toDate } = resolvePeriodDates(req.query);
        const data = await computePayroll({ fromDate, toDate, employeeId: req.employee.id });
        if (data.items.length === 0) {
            return res.status(404).json({ error: 'Không tìm thấy phiếu lương' });
        }
        // Ẩn thông tin đối soát nội bộ trong từng dòng ca
        const item = data.items[0];
        delete item.has_duplicate_payments;
        delete item.payments_in_period;
        item.shifts = item.shifts.map(s => ({
            id: s.id,
            branch_code: s.branch_code,
            branch_name: s.branch_name,
            work_date: s.work_date,
            checkin_time: s.checkin_time,
            checkout_time: s.checkout_time,
            payable_minutes: s.payable_minutes,
            hourly_rate_snapshot: s.hourly_rate_snapshot,
            employment_status_snapshot: s.employment_status_snapshot,
            calculated_pay: s.calculated_pay,
            status: s.status,
            shift_name: s.shift_name
        }));
        res.json(item);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.addAdjustment = async (req, res) => {
    const { employee_id, branch_id, adjustment_date, type, amount, reason } = req.body || {};
    const validTypes = ['bonus', 'allowance', 'deduction', 'advance'];

    if (!employee_id || !validTypes.includes(type) || !amount || parseFloat(amount) <= 0) {
        return res.status(400).json({ error: 'Nhân viên, loại điều chỉnh và số tiền > 0 là bắt buộc' });
    }

    try {
        const [result] = await db.query(
            `INSERT INTO payroll_adjustments (employee_id, branch_id, adjustment_date, type, amount, reason)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
                parseInt(employee_id, 10),
                branch_id && branch_id !== 'all' ? parseInt(branch_id, 10) : null,
                adjustment_date || getVietnamDateStr(),
                type,
                parseFloat(amount),
                String(reason || '').trim().slice(0, 255)
            ]
        );
        res.status(201).json({ id: result.insertId, message: 'Đã thêm khoản thưởng/phạt/ứng lương' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.deleteAdjustment = async (req, res) => {
    try {
        await db.query('DELETE FROM payroll_adjustments WHERE id = ?', [req.params.id]);
        res.json({ message: 'Đã xóa khoản điều chỉnh' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.markPaid = async (req, res) => {
    const {
        employee_id,
        period_start,
        period_end,
        note,
        log_expense,
        expense_branch_id,
        consolidate_sub_periods
    } = req.body || {};
    if (!employee_id || !period_start || !period_end) {
        return res.status(400).json({ error: 'Thiếu thông tin nhân viên hoặc kỳ lương' });
    }

    const empId = parseInt(employee_id, 10);
    try {
        const data = await computePayroll({
            fromDate: period_start,
            toDate: period_end,
            employeeId: empId
        });
        const item = data.items[0];
        if (!item) return res.status(404).json({ error: 'Không tìm thấy nhân viên' });

        const [existingRows] = await db.query(
            `SELECT id,
                    DATE_FORMAT(period_start, '%Y-%m-%d') as period_start,
                    DATE_FORMAT(period_end, '%Y-%m-%d') as period_end,
                    net_pay,
                    DATE_FORMAT(paid_at, '%Y-%m-%d %H:%i') as paid_at,
                    note
             FROM payroll_payments
             WHERE employee_id = ?
               AND paid_at IS NOT NULL
               AND period_start <= ? AND period_end >= ?
             ORDER BY period_start ASC, period_end ASC, id DESC`,
            [empId, period_end, period_start]
        );

        const normalizedRows = existingRows.map(r => ({
            ...r,
            net_pay: Math.round(parseFloat(r.net_pay) || 0)
        }));

        const exactRow = normalizedRows.find(r => r.period_start === period_start && r.period_end === period_end) || null;
        const coveringRows = normalizedRows.filter(r =>
            !(r.period_start === period_start && r.period_end === period_end) &&
            rangeCovers(r.period_start, r.period_end, period_start, period_end)
        );
        const subRows = normalizedRows.filter(r =>
            !(r.period_start === period_start && r.period_end === period_end) &&
            rangeCovers(period_start, period_end, r.period_start, r.period_end)
        );
        const partialRows = normalizedRows.filter(r =>
            !(r.period_start === period_start && r.period_end === period_end) &&
            !rangeCovers(r.period_start, r.period_end, period_start, period_end) &&
            !rangeCovers(period_start, period_end, r.period_start, r.period_end)
        );

        if (coveringRows.length > 0) {
            const c = coveringRows[0];
            return res.status(409).json({
                code: 'COVERED_BY_PARENT_PAYMENT',
                error: `Kỳ lương này đã nằm trong phiếu thanh toán lớn hơn (${formatDateVN(c.period_start)} – ${formatDateVN(c.period_end)}, ${c.net_pay.toLocaleString('vi-VN')} đ). Không cần xác nhận trả trùng.`,
                overlapping_payments: coveringRows
            });
        }

        if (partialRows.length > 0) {
            const p = partialRows[0];
            return res.status(409).json({
                code: 'PARTIAL_OVERLAP_PAYMENT',
                error: `Kỳ lương bị giao một phần với phiếu đã thanh toán (${formatDateVN(p.period_start)} – ${formatDateVN(p.period_end)}, ${p.net_pay.toLocaleString('vi-VN')} đ). Vui lòng kiểm tra hoặc hủy phiếu cũ trước.`,
                overlapping_payments: partialRows
            });
        }

        if (subRows.length > 0 && !consolidate_sub_periods) {
            const alreadyPaid = dedupeEmployeePayments(subRows).effective.reduce((s, p) => s + p.net_pay, 0);
            const remaining = Math.max(0, item.net_pay - alreadyPaid);
            return res.status(409).json({
                code: 'OVERLAPPING_SUB_PAYMENTS',
                error: `Đã có ${subRows.length} phiếu trả lương kỳ con nằm trong khoảng này (đã trả ${alreadyPaid.toLocaleString('vi-VN')} đ). Số còn lại cần trả thêm là ${remaining.toLocaleString('vi-VN')} đ.`,
                overlapping_payments: subRows,
                already_paid_amount: alreadyPaid,
                remaining_amount: remaining
            });
        }

        const previouslyPaid = exactRow
            ? exactRow.net_pay
            : (consolidate_sub_periods && subRows.length > 0
                ? dedupeEmployeePayments(subRows).effective.reduce((s, p) => s + p.net_pay, 0)
                : 0);

        const nowStr = getVietnamDateTimeStr();
        const conn = await db.getConnection();
        try {
            await conn.beginTransaction();

            if (consolidate_sub_periods && subRows.length > 0) {
                const subIds = subRows.map(r => r.id);
                await conn.query('DELETE FROM payroll_payments WHERE id IN (?)', [subIds]);
            }

            await conn.query(
                `INSERT INTO payroll_payments (employee_id, period_start, period_end, shift_pay, bonus_total, deduction_total, net_pay, paid_at, note)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                    shift_pay = VALUES(shift_pay),
                    bonus_total = VALUES(bonus_total),
                    deduction_total = VALUES(deduction_total),
                    net_pay = VALUES(net_pay),
                    paid_at = VALUES(paid_at),
                    note = VALUES(note)`,
                [
                    item.employee_id,
                    period_start,
                    period_end,
                    item.shift_pay,
                    item.bonus_total,
                    item.deduction_total,
                    item.net_pay,
                    nowStr,
                    String(note || '').trim().slice(0, 255)
                ]
            );

            if (log_expense) {
                const expenseAmount = Math.max(0, item.net_pay - previouslyPaid);
                if (expenseAmount > 0) {
                    const expBranch = parseInt(expense_branch_id || item.primary_branch_id, 10) || 1;
                    const descSuffix = previouslyPaid > 0 ? ' - Phần chênh lệch còn lại' : '';
                    await conn.query(
                        `INSERT INTO expenses (branch_id, employee_id, date, category, amount, description)
                         VALUES (?, ?, ?, 'Lương / Phụ cấp', ?, ?)`,
                        [
                            expBranch,
                            item.employee_id,
                            getVietnamDateStr(),
                            expenseAmount,
                            `Trả lương ${item.full_name} (${formatDateVN(period_start)} - ${formatDateVN(period_end)})${descSuffix}`
                        ]
                    );
                }
            }

            await conn.commit();
        } catch (txErr) {
            await conn.rollback();
            throw txErr;
        } finally {
            conn.release();
        }

        const msg = consolidate_sub_periods && subRows.length > 0
            ? `Đã gộp ${subRows.length} phiếu kỳ con và xác nhận thanh toán đủ kỳ lương cho ${item.full_name}!`
            : `Đã xác nhận thanh toán lương cho ${item.full_name}!`;
        res.json({ message: msg });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.deletePayment = async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ error: 'ID phiếu thanh toán không hợp lệ' });

    try {
        const [result] = await db.query('DELETE FROM payroll_payments WHERE id = ?', [id]);
        if (!result || result.affectedRows === 0) {
            return res.status(404).json({ error: 'Không tìm thấy phiếu thanh toán lương' });
        }
        res.json({ message: 'Đã hủy phiếu xác nhận thanh toán lương!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.exportExcel = async (req, res) => {
    try {
        const { fromDate, toDate, branchId } = resolvePeriodDates(req.query);
        const data = await computePayroll({ fromDate, toDate, branchId });
        const periodLabel = `${formatDateVN(fromDate)} – ${formatDateVN(toDate)}`;

        const formatMins = (m) => {
            const h = Math.floor((m || 0) / 60);
            const r = (m || 0) % 60;
            return `${h}g ${r}p`;
        };

        const sheet1Rows = [
            { height: 28, cells: [{ v: `BẢNG TỔNG HỢP LƯƠNG NHÂN VIÊN (${periodLabel}) — EM BÔNG`, s: STYLES.TITLE }] },
            [],
            {
                height: 25,
                cells: [
                    { v: 'STT', s: STYLES.HEADER_CENTER },
                    { v: 'Họ Tên', s: STYLES.HEADER_LEFT },
                    { v: 'SĐT', s: STYLES.HEADER_CENTER },
                    { v: 'CN Chính', s: STYLES.HEADER_CENTER },
                    { v: 'Chức vụ / Trạng thái', s: STYLES.HEADER_CENTER },
                    { v: 'Số ca', s: STYLES.HEADER_RIGHT },
                    { v: 'Tổng thời gian', s: STYLES.HEADER_CENTER },
                    { v: 'Lương theo ca', s: STYLES.HEADER_RIGHT },
                    { v: 'Thưởng / Phụ cấp', s: STYLES.HEADER_RIGHT },
                    { v: 'Phạt / Ứng', s: STYLES.HEADER_RIGHT },
                    { v: 'Thực Lĩnh', s: STYLES.HEADER_RIGHT },
                    { v: 'Tài khoản NH', s: STYLES.HEADER_LEFT },
                    { v: 'Trạng thái trả', s: STYLES.HEADER_CENTER }
                ]
            }
        ];

        data.items.forEach((it, idx) => {
            const roleLabel = it.role === 'manager'
                ? 'Quản lý'
                : (it.employment_status === 'probation' ? 'Thử việc' : 'Chính thức');
            const bankStr = it.bank_account_no
                ? `${it.bank_short_name || ''} ${it.bank_account_no} (${it.bank_account_name || ''})`
                : '';

            sheet1Rows.push({
                cells: [
                    { v: idx + 1, s: STYLES.CENTER },
                    { v: it.full_name, s: STYLES.TEXT },
                    { v: it.phone, s: STYLES.CENTER },
                    { v: it.primary_branch_code || `CN${it.primary_branch_id}`, s: STYLES.CENTER },
                    { v: roleLabel, s: STYLES.CENTER },
                    { v: it.shifts_count, s: STYLES.INT },
                    { v: formatMins(it.total_minutes), s: STYLES.CENTER },
                    { v: it.shift_pay, s: STYLES.CURRENCY },
                    { v: it.bonus_total, s: STYLES.CURRENCY },
                    { v: it.deduction_total, s: STYLES.CURRENCY },
                    { v: it.net_pay, s: STYLES.CURRENCY },
                    { v: bankStr, s: STYLES.TEXT },
                    { v: it.is_paid ? 'Đã trả' : 'Chưa trả', s: STYLES.CENTER }
                ]
            });
        });

        sheet1Rows.push({
            height: 24,
            cells: [
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: 'TỔNG CỘNG', s: STYLES.TOTAL_LABEL },
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: data.totals.total_shifts, s: STYLES.TOTAL_INT },
                { v: formatMins(data.totals.total_minutes), s: STYLES.TOTAL_LABEL },
                { v: data.totals.total_shift_pay, s: STYLES.TOTAL_CURRENCY },
                { v: data.totals.total_bonus, s: STYLES.TOTAL_CURRENCY },
                { v: data.totals.total_deduction, s: STYLES.TOTAL_CURRENCY },
                { v: data.totals.total_net_pay, s: STYLES.TOTAL_CURRENCY },
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: '', s: STYLES.TOTAL_LABEL }
            ]
        });

        const sheet2Rows = [
            { height: 28, cells: [{ v: `CHI TIẾT CA LÀM & KHOẢN ĐIỀU CHỈNH (${periodLabel})`, s: STYLES.TITLE }] },
            [],
            {
                height: 25,
                cells: [
                    { v: 'Nhân viên', s: STYLES.HEADER_LEFT },
                    { v: 'Ngày', s: STYLES.HEADER_CENTER },
                    { v: 'Chi nhánh', s: STYLES.HEADER_CENTER },
                    { v: 'Loại / Ca', s: STYLES.HEADER_LEFT },
                    { v: 'Vào – Ra', s: STYLES.HEADER_CENTER },
                    { v: 'Số phút', s: STYLES.HEADER_RIGHT },
                    { v: 'Đơn giá/giờ', s: STYLES.HEADER_RIGHT },
                    { v: 'Thành tiền', s: STYLES.HEADER_RIGHT },
                    { v: 'Ghi chú', s: STYLES.HEADER_LEFT }
                ]
            }
        ];

        const adjLabel = { bonus: 'Thưởng', allowance: 'Phụ cấp', deduction: 'Phạt / Trừ', advance: 'Ứng lương' };
        for (const it of data.items) {
            for (const sh of it.shifts) {
                sheet2Rows.push({
                    cells: [
                        { v: it.full_name, s: STYLES.TEXT },
                        { v: formatDateVN(sh.work_date), s: STYLES.CENTER },
                        { v: sh.branch_code || `CN${sh.branch_id}`, s: STYLES.CENTER },
                        { v: sh.shift_name || 'Ca tự do', s: STYLES.TEXT },
                        { v: `${sh.checkin_time || ''} – ${sh.checkout_time || ''}`, s: STYLES.CENTER },
                        { v: sh.payable_minutes, s: STYLES.INT },
                        { v: sh.hourly_rate_snapshot, s: STYLES.CURRENCY },
                        { v: sh.calculated_pay, s: STYLES.CURRENCY },
                        { v: sh.status === 'flagged' ? 'Cần duyệt' : 'Hợp lệ', s: STYLES.TEXT }
                    ]
                });
            }
            for (const ad of it.adjustments) {
                const signed = ad.type === 'deduction' || ad.type === 'advance' ? -ad.amount : ad.amount;
                sheet2Rows.push({
                    cells: [
                        { v: it.full_name, s: STYLES.TEXT },
                        { v: formatDateVN(ad.adjustment_date), s: STYLES.CENTER },
                        { v: '', s: STYLES.CENTER },
                        { v: adjLabel[ad.type] || ad.type, s: STYLES.TEXT },
                        { v: '—', s: STYLES.CENTER },
                        { v: 0, s: STYLES.INT },
                        { v: 0, s: STYLES.CURRENCY },
                        { v: signed, s: STYLES.CURRENCY },
                        { v: ad.reason || '', s: STYLES.TEXT }
                    ]
                });
            }
        }

        const xlsxBuffer = buildXlsxWorkbook([
            {
                name: '1. Bang Luong Tong Hop',
                columns: [6, 24, 14, 11, 20, 9, 14, 16, 16, 15, 16, 30, 14],
                merges: ['A1:M1'],
                rows: sheet1Rows
            },
            {
                name: '2. Chi Tiet Ca',
                columns: [24, 13, 12, 18, 16, 10, 15, 16, 26],
                merges: ['A1:I1'],
                rows: sheet2Rows
            }
        ]);

        const filename = `Bang_Luong_EmBong_${fromDate}_den_${toDate}.xlsx`;
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(xlsxBuffer);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};
