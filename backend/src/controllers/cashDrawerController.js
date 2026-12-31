const db = require('../config/db');
const { ensureExpensesColumns } = require('../config/autoMigrate');
const { getVietnamDateStr } = require('../utils/dateHelper');
const { OWNER_DRAW_CATEGORY } = require('../utils/expenseCategories');

const ROLLOVER_CUTOFF_DATE = '2026-11-06';

async function resolveInitialCashForDate(dateStr, branchId = 1) {
    await ensureExpensesColumns();
    const [cashRows] = await db.query(
        `SELECT DATE_FORMAT(date, '%Y-%m-%d') as date_str, initial_cash, is_manual_initial, actual_ending_cash, notes
         FROM daily_cash
         WHERE branch_id = ?
           AND (date = ? OR (date < ? AND (actual_ending_cash IS NOT NULL OR is_manual_initial = 1)))
         ORDER BY date DESC
         LIMIT 2`,
        [branchId, dateStr, dateStr]
    );

    const currentRow = cashRows.find(r => r.date_str === dateStr) || null;

    if (currentRow && Number(currentRow.is_manual_initial) === 1) {
        return {
            initialCash: parseFloat(currentRow.initial_cash) || 0,
            isAutoRollover: false,
            rolloverFromDate: null,
            currentRow
        };
    }

    const anchor = cashRows.find(r => r.date_str < dateStr) || null;

    let baseAmount = 0;
    let flowStartDate = null;
    let rolloverFromDate = null;

    if (anchor) {
        rolloverFromDate = anchor.date_str;

        if (anchor.actual_ending_cash !== null && anchor.actual_ending_cash !== undefined) {
            baseAmount = parseFloat(anchor.actual_ending_cash) || 0;
            const nextDay = new Date(`${anchor.date_str}T00:00:00Z`);
            nextDay.setUTCDate(nextDay.getUTCDate() + 1);
            flowStartDate = nextDay.toISOString().slice(0, 10);
        } else {
            baseAmount = parseFloat(anchor.initial_cash) || 0;
            flowStartDate = anchor.date_str;
        }
    } else if (dateStr > ROLLOVER_CUTOFF_DATE) {
        flowStartDate = ROLLOVER_CUTOFF_DATE;
        const prev = new Date(`${dateStr}T00:00:00Z`);
        prev.setUTCDate(prev.getUTCDate() - 1);
        rolloverFromDate = prev.toISOString().slice(0, 10);
    } else {
        return {
            initialCash: 0,
            isAutoRollover: false,
            rolloverFromDate: null,
            currentRow
        };
    }

    let deltaCash = 0;
    if (flowStartDate && flowStartDate < dateStr) {
        const [[salesRows], [expRows]] = await Promise.all([
            db.query(
                `SELECT COALESCE(SUM(total_amount), 0) as cash_sales
                 FROM orders
                 WHERE branch_id = ?
                   AND payment_method = 'cash'
                   AND created_at >= CONCAT(?, ' 00:00:00')
                   AND created_at < CONCAT(?, ' 00:00:00')`,
                [branchId, flowStartDate, dateStr]
            ),
            db.query(
                `SELECT COALESCE(SUM(amount), 0) as total_exp
                 FROM expenses
                 WHERE branch_id = ?
                   AND COALESCE(funding_source, 'cash_drawer') = 'cash_drawer'
                   AND date >= ? AND date < ?`,
                [branchId, flowStartDate, dateStr]
            )
        ]);
        deltaCash = (parseFloat(salesRows[0].cash_sales) || 0) - (parseFloat(expRows[0].total_exp) || 0);
    }

    return {
        initialCash: baseAmount + deltaCash,
        isAutoRollover: true,
        rolloverFromDate,
        currentRow
    };
}

async function computeBranchCashSummary(dateStr, branchId) {
    await ensureExpensesColumns();
    const [resolved, [orderStats], [expenses], [shiftReports]] = await Promise.all([
        resolveInitialCashForDate(dateStr, branchId),
        db.query(`
            SELECT 
                COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN total_amount ELSE 0 END), 0) as cash_revenue,
                COALESCE(SUM(CASE WHEN payment_method = 'transfer' THEN total_amount ELSE 0 END), 0) as transfer_revenue,
                COALESCE(SUM(total_amount), 0) as total_revenue,
                COUNT(id) as total_orders
            FROM orders
            WHERE branch_id = ?
              AND created_at >= CONCAT(?, ' 00:00:00')
              AND created_at <= CONCAT(?, ' 23:59:59')
        `, [branchId, dateStr, dateStr]),
        db.query(
            `SELECT e.id, e.branch_id, b.code as branch_code, DATE_FORMAT(e.date, "%Y-%m-%d") as date,
                    e.category, e.amount, e.description,
                    COALESCE(e.funding_source, 'cash_drawer') as funding_source,
                    DATE_FORMAT(e.created_at, "%H:%i:%s") as time,
                    emp.full_name as employee_name
             FROM expenses e
             LEFT JOIN branches b ON e.branch_id = b.id
             LEFT JOIN employees emp ON e.employee_id = emp.id
             WHERE e.branch_id = ? AND e.date = ?
             ORDER BY e.id DESC`,
            [branchId, dateStr]
        ),
        db.query(
            `SELECT sa.id, sa.status, sa.is_co_worker, sa.open_cash, sa.close_cash, sa.expected_close_cash, sa.cash_diff,
                    sa.open_cup_small, sa.open_cup_large, sa.close_cup_small, sa.close_cup_large,
                    DATE_FORMAT(sa.checkin_at, '%H:%i') as checkin_time,
                    DATE_FORMAT(sa.checkout_at, '%H:%i') as checkout_time,
                    emp.full_name as employee_name, st.name as shift_name
             FROM shift_attendances sa
             LEFT JOIN employees emp ON sa.employee_id = emp.id
             LEFT JOIN shift_templates st ON sa.shift_template_id = st.id
             WHERE sa.branch_id = ? AND sa.work_date = ?
             ORDER BY sa.checkin_at ASC`,
            [branchId, dateStr]
        )
    ]);

    const initialCash = resolved.initialCash;
    const currentRow = resolved.currentRow;
    const actualEndingCash = currentRow && currentRow.actual_ending_cash !== null
        ? parseFloat(currentRow.actual_ending_cash)
        : null;
    const notes = currentRow ? (currentRow.notes || '') : '';

    const cashRevenue = parseFloat(orderStats[0].cash_revenue) || 0;
    const transferRevenue = parseFloat(orderStats[0].transfer_revenue) || 0;
    const totalRevenue = parseFloat(orderStats[0].total_revenue) || 0;
    const totalOrders = parseInt(orderStats[0].total_orders) || 0;
    const totalExpenses = expenses
        .filter(item => (item.funding_source || 'cash_drawer') !== 'external')
        .reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
    const externalExpensesTotal = expenses
        .filter(item => item.funding_source === 'external')
        .reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
    const ownerDrawTotal = expenses
        .filter(item => String(item.category || '').trim() === OWNER_DRAW_CATEGORY)
        .reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
    const expectedEndingCash = initialCash + cashRevenue - totalExpenses;
    const difference = actualEndingCash !== null ? (actualEndingCash - expectedEndingCash) : null;

    return {
        branch_id: branchId,
        date: dateStr,
        initial_cash: initialCash,
        is_auto_rollover: resolved.isAutoRollover,
        rollover_from_date: resolved.rolloverFromDate,
        cash_revenue: cashRevenue,
        transfer_revenue: transferRevenue,
        total_revenue: totalRevenue,
        total_orders: totalOrders,
        total_expenses: totalExpenses,
        external_expenses_total: externalExpensesTotal,
        owner_draw_total: ownerDrawTotal,
        expected_ending_cash: expectedEndingCash,
        actual_ending_cash: actualEndingCash,
        difference,
        notes,
        expenses,
        shift_reports: shiftReports
    };
}

exports.getSummary = async (req, res) => {
    const dateStr = req.query.date || getVietnamDateStr();
    const rawBranch = req.query.branch_id;

    try {
        if (rawBranch === 'all') {
            const [branches] = await db.query('SELECT id, code, name FROM branches WHERE is_active = 1 ORDER BY id ASC');
            const perBranch = await Promise.all(
                branches.map(async b => ({
                    code: b.code,
                    name: b.name,
                    ...(await computeBranchCashSummary(dateStr, b.id))
                }))
            );

            const sum = (key) => perBranch.reduce((acc, b) => acc + (Number(b[key]) || 0), 0);
            const allExpenses = perBranch
                .flatMap(b => b.expenses)
                .sort((a, b) => b.id - a.id);

            return res.json({
                branch_id: 'all',
                date: dateStr,
                initial_cash: sum('initial_cash'),
                is_auto_rollover: false,
                cash_revenue: sum('cash_revenue'),
                transfer_revenue: sum('transfer_revenue'),
                total_revenue: sum('total_revenue'),
                total_orders: sum('total_orders'),
                total_expenses: sum('total_expenses'),
                external_expenses_total: sum('external_expenses_total'),
                owner_draw_total: sum('owner_draw_total'),
                expected_ending_cash: sum('expected_ending_cash'),
                actual_ending_cash: null,
                difference: null,
                notes: '',
                expenses: allExpenses,
                branches_summary: perBranch
            });
        }

        const branchId = Math.max(1, parseInt(rawBranch, 10) || 1);
        const summary = await computeBranchCashSummary(dateStr, branchId);
        res.json(summary);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.setInitialCash = async (req, res) => {
    const { date, initial_cash, reset_auto, branch_id } = req.body;
    if (!date) return res.status(400).json({ error: 'Date is required' });
    if (branch_id === 'all') return res.status(400).json({ error: 'Vui lòng chọn 1 chi nhánh cụ thể để sửa két tiền' });

    const branchId = Math.max(1, parseInt(branch_id, 10) || 1);

    try {
        if (reset_auto) {
            await db.query(
                `INSERT INTO daily_cash (branch_id, date, initial_cash, is_manual_initial)
                 VALUES (?, ?, 0, 0)
                 ON DUPLICATE KEY UPDATE initial_cash = 0, is_manual_initial = 0`,
                [branchId, date]
            );
            const resolved = await resolveInitialCashForDate(date, branchId);
            return res.json({
                message: 'Đã chuyển về chế độ tự động lấy tiền kết két hôm trước',
                initial_cash: resolved.initialCash,
                is_auto_rollover: resolved.isAutoRollover
            });
        }

        const amount = parseFloat(initial_cash) || 0;
        await db.query(`
            INSERT INTO daily_cash (branch_id, date, initial_cash, is_manual_initial)
            VALUES (?, ?, ?, 1)
            ON DUPLICATE KEY UPDATE initial_cash = VALUES(initial_cash), is_manual_initial = 1
        `, [branchId, date, amount]);

        res.json({ message: 'Cập nhật tiền két đầu ngày thành công', initial_cash: amount, is_auto_rollover: false });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.closeShift = async (req, res) => {
    const { date, actual_ending_cash, notes, branch_id } = req.body;
    if (!date) return res.status(400).json({ error: 'Date is required' });
    if (branch_id === 'all') return res.status(400).json({ error: 'Vui lòng chọn 1 chi nhánh cụ thể để chốt két' });

    const branchId = Math.max(1, parseInt(branch_id, 10) || 1);

    try {
        const actual = actual_ending_cash !== null && actual_ending_cash !== undefined && actual_ending_cash !== ''
            ? parseFloat(actual_ending_cash)
            : null;

        await db.query(`
            INSERT INTO daily_cash (branch_id, date, actual_ending_cash, notes)
            VALUES (?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE 
                actual_ending_cash = VALUES(actual_ending_cash),
                notes = VALUES(notes)
        `, [branchId, date, actual, notes || '']);

        res.json({ message: 'Chốt két thành công! Số tiền này sẽ tự động chuyển làm tiền đầu ngày hôm sau.', actual_ending_cash: actual });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.resolveInitialCashForDate = resolveInitialCashForDate;
