const db = require('../config/db');
const { ensureOrdersColumns, ensureExpensesColumns } = require('../config/autoMigrate');
const { getCache, setCache } = require('../utils/cache');
const { STYLES, buildXlsxWorkbook } = require('../utils/excelBuilder');
const { summarizePaidPayments } = require('../utils/payrollHelper');
const {
    SALARY_CATEGORY,
    OWNER_DRAW_CATEGORY,
    BOM_RESTOCK_CATEGORY,
    isOperatingExpenseCategory
} = require('../utils/expenseCategories');
const {
    getVietnamDateStr,
    getVietnamMonthStr,
    getVietnamDateTimeDisplay,
    getMonthDateRange,
    getWeekStartMonday,
    addDays
} = require('../utils/dateHelper');

const ROLLOVER_CUTOFF_DATE = '2026-11-06';

// Chống double-submit (click đúp / mạng lag gửi lại cùng 1 đơn hàng) trong vòng 60 giây
const recentCheckouts = new Map();
const inFlightCheckouts = new Map();

function cleanupRecentCheckouts() {
    if (recentCheckouts.size <= 100) return;
    const now = Date.now();
    for (const [k, v] of recentCheckouts.entries()) {
        if (now > v.expiresAt) recentCheckouts.delete(k);
    }
}

function parseBranchFilter(raw) {
    if (!raw || raw === 'all') return null;
    const id = parseInt(raw, 10);
    return Number.isFinite(id) && id > 0 ? id : null;
}

async function getCheckoutCatalog(forceRefresh = false) {
    if (!forceRefresh) {
        const cached = getCache('checkout_catalog');
        if (cached) return cached;
    }

    const [[sizeRows], [toppingRows]] = await Promise.all([
        db.query('SELECT menu_item_id, size_name, price, current_cogs FROM menu_item_sizes WHERE is_active = 1'),
        db.query('SELECT id, price, current_cogs FROM toppings WHERE is_active = 1')
    ]);

    const sizeMap = {};
    for (const s of sizeRows) {
        sizeMap[`${s.menu_item_id}__${s.size_name}`] = {
            price: parseFloat(s.price) || 0,
            cogs: parseFloat(s.current_cogs) || 0
        };
    }

    const toppingMap = {};
    for (const t of toppingRows) {
        toppingMap[t.id] = {
            price: parseFloat(t.price) || 0,
            cogs: parseFloat(t.current_cogs) || 0
        };
    }

    return setCache('checkout_catalog', { sizeMap, toppingMap }, 300000);
}

exports.create = async (req, res) => {
    const { cart_items, payment_method, discount_amount, order_note, client_request_id, branch_id } = req.body || {};

    if (!Array.isArray(cart_items) || cart_items.length === 0) {
        return res.status(400).json({ error: 'Giỏ hàng đang trống!' });
    }

    const validBranchId = Math.max(1, parseInt(branch_id, 10) || 1);
    const reqKey = client_request_id ? String(client_request_id).trim() : '';
    if (reqKey) {
        const done = recentCheckouts.get(reqKey);
        if (done && Date.now() <= done.expiresAt) {
            return res.status(201).json(done.response);
        }
        const pending = inFlightCheckouts.get(reqKey);
        if (pending) {
            try {
                const resultPayload = await pending;
                return res.status(201).json(resultPayload);
            } catch (e) {
                return res.status(500).json({ error: e.message });
            }
        }
    }

    const validPaymentMethod = payment_method === 'transfer' ? 'transfer' : 'cash';

    const processCheckout = async () => {
        // 1. Tra cứu giá & COGS từ RAM cache (0 RTT) hoặc đồng bộ 1 lượt nếu chưa có
        let { sizeMap, toppingMap } = await getCheckoutCatalog(false);

        const missingItem = cart_items.some(i => !sizeMap[`${i.id}__${i.size}`]);
        const missingTopping = cart_items.some(i =>
            Array.isArray(i.toppings) && i.toppings.some(t => !toppingMap[t.id])
        );
        if (missingItem || missingTopping) {
            ({ sizeMap, toppingMap } = await getCheckoutCatalog(true));
        }

        // Gắn employee_id & attendance_id đang mở ca (nếu nhân viên đăng nhập ở POS)
        let staffEmployeeId = null;
        let staffAttendanceId = null;
        if (req.auth && req.auth.role === 'staff' && req.auth.employee_id) {
            staffEmployeeId = req.auth.employee_id;
            try {
                const [openRows] = await db.query(
                    `SELECT id FROM shift_attendances
                     WHERE employee_id = ? AND branch_id = ? AND status = 'open'
                     ORDER BY id DESC LIMIT 1`,
                    [staffEmployeeId, validBranchId]
                );
                if (openRows.length > 0) {
                    staffAttendanceId = openRows[0].id;
                }
            } catch (ignore) {}
        }

        let subtotalAmount = 0;
        let totalCogs = 0;
        const details = [];
        const detailsToppings = [];

        for (const item of cart_items) {
            const cupQty = Math.max(1, parseInt(item.quantity, 10) || 1);
            const sizeInfo = sizeMap[`${item.id}__${item.size}`];
            if (!sizeInfo) {
                throw new Error(`Không tìm thấy size "${item.size}" cho món ID ${item.id}`);
            }

            const unitPrice = sizeInfo.price;
            const unitCogs = sizeInfo.cogs;

            let itemTotalAmount = unitPrice * cupQty;
            let itemTotalCogs = unitCogs * cupQty;

            const detIndex = details.length;
            const itemToppings = [];

            if (Array.isArray(item.toppings) && item.toppings.length > 0) {
                for (const t of item.toppings) {
                    const topInfo = toppingMap[t.id];
                    const perCupQty = Math.max(1, parseInt(t.quantity, 10) || 1);
                    if (topInfo && perCupQty > 0) {
                        const totalTopPortions = perCupQty * cupQty;
                        itemTotalAmount += topInfo.price * totalTopPortions;
                        itemTotalCogs += topInfo.cogs * totalTopPortions;

                        const topEntry = {
                            detIndex,
                            topping_id: t.id,
                            quantity: totalTopPortions,
                            unit_price: topInfo.price,
                            unit_cogs: topInfo.cogs
                        };
                        detailsToppings.push(topEntry);
                        itemToppings.push(topEntry);
                    }
                }
            }

            details.push({
                menu_item_id: item.id,
                size_name: item.size,
                quantity: cupQty,
                unit_price: unitPrice,
                unit_cogs: unitCogs,
                note: item.note ? String(item.note).trim().slice(0, 255) : null,
                itemToppings
            });

            subtotalAmount += itemTotalAmount;
            totalCogs += itemTotalCogs;
        }

        const cleanDiscount = Math.max(0, Math.min(subtotalAmount, parseFloat(discount_amount) || 0));
        const finalTotalAmount = subtotalAmount - cleanDiscount;
        const cleanOrderNote = order_note ? String(order_note).trim().slice(0, 255) : null;

        const runOrderTransaction = async () => {
            const connection = await db.getConnection();
            try {
                await connection.beginTransaction();

                const [orderResult] = await connection.query(
                    `INSERT INTO orders (branch_id, employee_id, attendance_id, subtotal_amount, discount_amount, total_amount, total_cogs, payment_method, order_note)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [validBranchId, staffEmployeeId, staffAttendanceId, subtotalAmount, cleanDiscount, finalTotalAmount, totalCogs, validPaymentMethod, cleanOrderNote]
                );
                const orderId = orderResult.insertId;

                const noToppingRows = [];
                const withToppingDetails = [];

                for (const det of details) {
                    if (det.itemToppings.length === 0) {
                        noToppingRows.push([orderId, det.menu_item_id, det.size_name, det.quantity, det.unit_price, det.unit_cogs, det.note]);
                    } else {
                        withToppingDetails.push(det);
                    }
                }

                const insertDetailTasks = [];

                if (noToppingRows.length > 0) {
                    insertDetailTasks.push(
                        connection.query(
                            'INSERT INTO order_details (order_id, menu_item_id, size_name, quantity, unit_price, unit_cogs, note) VALUES ?',
                            [noToppingRows]
                        )
                    );
                }

                const toppingInsertRows = [];
                const withToppingTasks = withToppingDetails.map(det =>
                    connection.query(
                        `INSERT INTO order_details (order_id, menu_item_id, size_name, quantity, unit_price, unit_cogs, note)
                         VALUES (?, ?, ?, ?, ?, ?, ?)`,
                        [orderId, det.menu_item_id, det.size_name, det.quantity, det.unit_price, det.unit_cogs, det.note]
                    ).then(([detResult]) => {
                        const detailId = detResult.insertId;
                        for (const rt of det.itemToppings) {
                            toppingInsertRows.push([detailId, rt.topping_id, rt.quantity, rt.unit_price, rt.unit_cogs]);
                        }
                    })
                );

                await Promise.all([...insertDetailTasks, ...withToppingTasks]);

                if (toppingInsertRows.length > 0) {
                    await connection.query(
                        'INSERT INTO order_detail_toppings (order_detail_id, topping_id, quantity, unit_price, unit_cogs) VALUES ?',
                        [toppingInsertRows]
                    );
                }

                await connection.commit();
                connection.release();

                return {
                    id: orderId,
                    branch_id: validBranchId,
                    subtotal_amount: subtotalAmount,
                    discount_amount: cleanDiscount,
                    total_amount: finalTotalAmount,
                    payment_method: validPaymentMethod,
                    message: 'Thanh toán đơn hàng thành công'
                };
            } catch (err) {
                try {
                    await connection.rollback();
                } catch (ignore) {}
                connection.release();
                throw err;
            }
        };

        try {
            return await runOrderTransaction();
        } catch (err) {
            const isMissingOrderCol =
                err.code === 'ER_BAD_FIELD_ERROR' ||
                err.errno === 1054 ||
                /Unknown column/i.test(err.message || '');

            if (isMissingOrderCol) {
                console.warn('[Checkout Self-Heal] Missing column on orders, ensuring schema and retrying once...');
                await ensureOrdersColumns(true);
                return await runOrderTransaction();
            }
            throw err;
        }
    };

    const checkoutPromise = processCheckout();
    if (reqKey) {
        inFlightCheckouts.set(reqKey, checkoutPromise);
    }

    try {
        const responsePayload = await checkoutPromise;
        if (reqKey) {
            cleanupRecentCheckouts();
            recentCheckouts.set(reqKey, {
                response: responsePayload,
                expiresAt: Date.now() + 60000
            });
        }
        res.status(201).json(responsePayload);
    } catch (err) {
        console.error('[Checkout Error]', err.code || '', err.message);
        res.status(500).json({ error: err.message });
    } finally {
        if (reqKey) {
            inFlightCheckouts.delete(reqKey);
        }
    }
};

exports.getStats = async (req, res) => {
    const selectedDate = req.query.date || getVietnamDateStr();
    const targetMonth = req.query.month || selectedDate.slice(0, 7) || getVietnamMonthStr();
    const monthRange = getMonthDateRange(targetMonth);
    const branchId = parseBranchFilter(req.query.branch_id);

    const branchSqlO = branchId ? ' AND o.branch_id = ?' : '';
    const branchSqlRaw = branchId ? ' AND branch_id = ?' : '';
    const branchParam = branchId ? [branchId] : [];

    const dayStart = `${selectedDate} 00:00:00`;
    const dayEnd = `${selectedDate} 23:59:59`;
    const cutoffDate = new Date(`${getVietnamDateStr()}T00:00:00Z`);
    cutoffDate.setUTCDate(cutoffDate.getUTCDate() - 120);
    const trendStart = `${cutoffDate.toISOString().slice(0, 10)} 00:00:00`;

    try {
        const queries = [
            db.query(`
                SELECT 
                    COUNT(id) as total_orders,
                    COALESCE(SUM(total_amount), 0) as revenue,
                    COALESCE(SUM(discount_amount), 0) as discount,
                    COALESCE(SUM(CASE WHEN payment_method = 'transfer' THEN total_amount ELSE 0 END), 0) as transfer_revenue,
                    COALESCE(SUM(CASE WHEN payment_method = 'transfer' THEN 0 ELSE total_amount END), 0) as cash_revenue,
                    COALESCE(SUM(total_cogs), 0) as cogs,
                    (COALESCE(SUM(total_amount), 0) - COALESCE(SUM(total_cogs), 0)) as profit
                FROM orders
                WHERE created_at >= ? AND created_at <= ? ${branchSqlRaw}
            `, [dayStart, dayEnd, ...branchParam]),

            db.query(`
                SELECT COALESCE(SUM(od.quantity), 0) as cups
                FROM order_details od
                JOIN orders o ON od.order_id = o.id
                WHERE o.created_at >= ? AND o.created_at <= ? ${branchSqlO}
            `, [dayStart, dayEnd, ...branchParam]),

            db.query(`
                SELECT 
                    DATE_FORMAT(created_at, '%Y-%m-%d') as date,
                    COUNT(id) as total_orders,
                    SUM(total_amount) as revenue,
                    SUM(CASE WHEN payment_method = 'transfer' THEN total_amount ELSE 0 END) as transfer_revenue,
                    SUM(CASE WHEN payment_method = 'transfer' THEN 0 ELSE total_amount END) as cash_revenue,
                    SUM(total_cogs) as cogs,
                    (SUM(total_amount) - SUM(total_cogs)) as profit
                FROM orders
                WHERE created_at >= ? ${branchSqlRaw}
                GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')
                ORDER BY date DESC
                LIMIT 30
            `, [trendStart, ...branchParam]),

            db.query(`
                SELECT 
                    DATE_FORMAT(o.created_at, '%Y-%m-%d') as date,
                    SUM(od.quantity) as cups
                FROM order_details od
                JOIN orders o ON od.order_id = o.id
                WHERE o.created_at >= ? ${branchSqlO}
                GROUP BY DATE_FORMAT(o.created_at, '%Y-%m-%d')
                ORDER BY date DESC
                LIMIT 30
            `, [trendStart, ...branchParam]),

            db.query(`
                SELECT 
                    COUNT(id) as total_orders,
                    COALESCE(SUM(total_amount), 0) as month_revenue,
                    COALESCE(SUM(discount_amount), 0) as month_discount,
                    COALESCE(SUM(CASE WHEN payment_method = 'transfer' THEN total_amount ELSE 0 END), 0) as month_transfer_revenue,
                    COALESCE(SUM(CASE WHEN payment_method = 'transfer' THEN 0 ELSE total_amount END), 0) as month_cash_revenue,
                    COALESCE(SUM(total_cogs), 0) as month_cogs,
                    (COALESCE(SUM(total_amount), 0) - COALESCE(SUM(total_cogs), 0)) as month_profit
                FROM orders
                WHERE created_at >= ? AND created_at <= ? ${branchSqlRaw}
            `, [monthRange.startDateTime, monthRange.endDateTime, ...branchParam]),

            db.query(`
                SELECT COALESCE(SUM(od.quantity), 0) as month_cups
                FROM order_details od
                JOIN orders o ON od.order_id = o.id
                WHERE o.created_at >= ? AND o.created_at <= ? ${branchSqlO}
            `, [monthRange.startDateTime, monthRange.endDateTime, ...branchParam]),

            db.query(`
                SELECT COALESCE(SUM(amount), 0) as total_expenses,
                       COALESCE(SUM(CASE WHEN COALESCE(category, '') NOT IN (?, ?, ?) THEN amount ELSE 0 END), 0) as non_salary_expenses,
                       COALESCE(SUM(CASE WHEN COALESCE(category, '') = ? THEN amount ELSE 0 END), 0) as owner_cash_collected,
                       COALESCE(SUM(CASE WHEN COALESCE(category, '') = ? THEN amount ELSE 0 END), 0) as bom_restock_expenses
                FROM expenses
                WHERE date >= ? AND date <= ? ${branchSqlRaw}
            `, [
                SALARY_CATEGORY,
                OWNER_DRAW_CATEGORY,
                BOM_RESTOCK_CATEGORY,
                OWNER_DRAW_CATEGORY,
                BOM_RESTOCK_CATEGORY,
                monthRange.startDate,
                monthRange.endDate,
                ...branchParam
            ]),

            db.query(`
                SELECT 
                    m.id as menu_item_id,
                    m.name,
                    od.size_name,
                    SUM(od.quantity) as total_sold,
                    SUM(od.unit_price * od.quantity) as total_sales,
                    SUM(od.unit_cogs * od.quantity) as total_cogs
                FROM order_details od
                JOIN menu_items m ON od.menu_item_id = m.id
                JOIN orders o ON od.order_id = o.id
                WHERE o.created_at >= ? AND o.created_at <= ? ${branchSqlO}
                GROUP BY m.id, m.name, od.size_name
                ORDER BY total_sold DESC
            `, [dayStart, dayEnd, ...branchParam]),

            db.query(`
                SELECT 
                    m.id as menu_item_id,
                    m.name,
                    od.size_name,
                    SUM(od.quantity) as total_sold,
                    SUM(od.unit_price * od.quantity) as total_sales,
                    SUM(od.unit_cogs * od.quantity) as total_cogs
                FROM order_details od
                JOIN menu_items m ON od.menu_item_id = m.id
                JOIN orders o ON od.order_id = o.id
                WHERE o.created_at >= ? AND o.created_at <= ? ${branchSqlO}
                GROUP BY m.id, m.name, od.size_name
                ORDER BY total_sold DESC
            `, [monthRange.startDateTime, monthRange.endDateTime, ...branchParam]),

            db.query(`
                SELECT m.name, SUM(od.quantity) as total_sold
                FROM order_details od
                JOIN menu_items m ON od.menu_item_id = m.id
                JOIN orders o ON od.order_id = o.id
                WHERE 1=1 ${branchSqlO}
                GROUP BY m.id, m.name
                ORDER BY total_sold DESC
                LIMIT 5
            `, branchParam)
        ];

        // Nếu đang xem Tất cả chi nhánh -> trả về bảng so sánh CN1 vs CN2
        if (!branchId) {
            queries.push(
                db.query(`
                    SELECT b.id as branch_id, b.code, b.name,
                           COUNT(o.id) as total_orders,
                           COALESCE(SUM(o.total_amount), 0) as revenue,
                           COALESCE(SUM(o.total_cogs), 0) as cogs,
                           (COALESCE(SUM(o.total_amount), 0) - COALESCE(SUM(o.total_cogs), 0)) as profit
                    FROM branches b
                    LEFT JOIN orders o ON o.branch_id = b.id AND o.created_at >= ? AND o.created_at <= ?
                    WHERE b.is_active = 1
                    GROUP BY b.id, b.code, b.name
                    ORDER BY b.id ASC
                `, [dayStart, dayEnd]),
                db.query(`
                    SELECT b.id as branch_id, b.code, b.name,
                           COUNT(o.id) as total_orders,
                           COALESCE(SUM(o.total_amount), 0) as revenue,
                           COALESCE(SUM(o.total_cogs), 0) as cogs,
                           (COALESCE(SUM(o.total_amount), 0) - COALESCE(SUM(o.total_cogs), 0)) as profit
                    FROM branches b
                    LEFT JOIN orders o ON o.branch_id = b.id AND o.created_at >= ? AND o.created_at <= ?
                    WHERE b.is_active = 1
                    GROUP BY b.id, b.code, b.name
                    ORDER BY b.id ASC
                `, [monthRange.startDateTime, monthRange.endDateTime]),
                db.query(`
                    SELECT o.branch_id, COALESCE(SUM(od.quantity), 0) as cups
                    FROM order_details od
                    JOIN orders o ON od.order_id = o.id
                    WHERE o.created_at >= ? AND o.created_at <= ?
                    GROUP BY o.branch_id
                `, [dayStart, dayEnd]),
                db.query(`
                    SELECT o.branch_id, COALESCE(SUM(od.quantity), 0) as cups
                    FROM order_details od
                    JOIN orders o ON od.order_id = o.id
                    WHERE o.created_at >= ? AND o.created_at <= ?
                    GROUP BY o.branch_id
                `, [monthRange.startDateTime, monthRange.endDateTime])
            );
        }

        const weekStart = getWeekStartMonday(selectedDate);
        const weekEnd = addDays(weekStart, 6);
        const salaryBranchSql = branchId ? ' AND e.primary_branch_id = ?' : '';

        const weekSalaryPromise = db.query(`
            SELECT pp.id, pp.employee_id,
                   DATE_FORMAT(pp.period_start, '%Y-%m-%d') as period_start,
                   DATE_FORMAT(pp.period_end, '%Y-%m-%d') as period_end,
                   pp.net_pay,
                   DATE_FORMAT(pp.paid_at, '%Y-%m-%d %H:%i') as paid_at
            FROM payroll_payments pp
            JOIN employees e ON pp.employee_id = e.id
            WHERE pp.paid_at IS NOT NULL
              AND pp.paid_at >= ? AND pp.paid_at <= ? ${salaryBranchSql}
        `, [`${weekStart} 00:00:00`, `${weekEnd} 23:59:59`, ...branchParam])
            .catch(() => [[]]);

        const monthSalaryPromise = db.query(`
            SELECT pp.id, pp.employee_id,
                   DATE_FORMAT(pp.period_start, '%Y-%m-%d') as period_start,
                   DATE_FORMAT(pp.period_end, '%Y-%m-%d') as period_end,
                   pp.net_pay,
                   DATE_FORMAT(pp.paid_at, '%Y-%m-%d %H:%i') as paid_at
            FROM payroll_payments pp
            JOIN employees e ON pp.employee_id = e.id
            WHERE pp.paid_at IS NOT NULL
              AND pp.paid_at >= ? AND pp.paid_at <= ? ${salaryBranchSql}
        `, [monthRange.startDateTime, monthRange.endDateTime, ...branchParam])
            .catch(() => [[]]);

        const monthShiftSalaryPromise = db.query(`
            SELECT COALESCE(SUM(sa.calculated_pay), 0) AS shift_pay,
                   COUNT(sa.id) AS shift_count
            FROM shift_attendances sa
            WHERE sa.work_date >= ? AND sa.work_date <= ?
              AND sa.status IN ('completed', 'approved', 'flagged')
              ${branchId ? ' AND sa.branch_id = ?' : ''}
        `, [monthRange.startDate, monthRange.endDate, ...branchParam])
            .catch(() => [[{ shift_pay: 0, shift_count: 0 }]]);

        const monthSalaryAdjPromise = db.query(`
            SELECT COALESCE(SUM(
                CASE
                    WHEN pa.type IN ('bonus', 'allowance') THEN pa.amount
                    WHEN pa.type = 'deduction' THEN -pa.amount
                    ELSE 0
                END
            ), 0) AS adj_cost
            FROM payroll_adjustments pa
            LEFT JOIN employees e ON pa.employee_id = e.id
            WHERE pa.adjustment_date >= ? AND pa.adjustment_date <= ?
              ${branchId ? ' AND COALESCE(pa.branch_id, e.primary_branch_id) = ?' : ''}
        `, [monthRange.startDate, monthRange.endDate, ...branchParam])
            .catch(() => [[{ adj_cost: 0 }]]);

        const [results, [weekSalaryRows], [monthSalaryRows], [monthShiftSalaryRows], [monthSalaryAdjRows]] = await Promise.all([
            Promise.all(queries),
            weekSalaryPromise,
            monthSalaryPromise,
            monthShiftSalaryPromise,
            monthSalaryAdjPromise
        ]);
        const [
            [dayStatsRows],
            [dayCupsRows],
            [dailyRev],
            [dailyCups],
            [monthStats],
            [monthCupsData],
            [monthExpensesData],
            [dateItemsRows],
            [monthItemsRows],
            [topItems]
        ] = results;

        let branchBreakdown = null;
        if (!branchId) {
            const [dayBranchRows] = results[10];
            const [monthBranchRows] = results[11];
            const [dayBranchCups] = results[12];
            const [monthBranchCups] = results[13];

            const dayCupMap = new Map(dayBranchCups.map(r => [Number(r.branch_id), parseInt(r.cups, 10) || 0]));
            const monthCupMap = new Map(monthBranchCups.map(r => [Number(r.branch_id), parseInt(r.cups, 10) || 0]));
            const monthById = new Map(monthBranchRows.map(r => [Number(r.branch_id), r]));

            branchBreakdown = dayBranchRows.map(dbRow => {
                const bid = Number(dbRow.branch_id);
                const mRow = monthById.get(bid) || {};
                return {
                    branch_id: bid,
                    code: dbRow.code,
                    name: dbRow.name,
                    day: {
                        total_orders: parseInt(dbRow.total_orders, 10) || 0,
                        revenue: parseFloat(dbRow.revenue) || 0,
                        cogs: parseFloat(dbRow.cogs) || 0,
                        profit: parseFloat(dbRow.profit) || 0,
                        cups: dayCupMap.get(bid) || 0
                    },
                    month: {
                        total_orders: parseInt(mRow.total_orders, 10) || 0,
                        revenue: parseFloat(mRow.revenue) || 0,
                        cogs: parseFloat(mRow.cogs) || 0,
                        profit: parseFloat(mRow.profit) || 0,
                        cups: monthCupMap.get(bid) || 0
                    }
                };
            });
        }

        const selectedDayStats = {
            total_orders: parseInt(dayStatsRows[0].total_orders, 10) || 0,
            revenue: parseFloat(dayStatsRows[0].revenue) || 0,
            discount: parseFloat(dayStatsRows[0].discount) || 0,
            transfer_revenue: parseFloat(dayStatsRows[0].transfer_revenue) || 0,
            cash_revenue: parseFloat(dayStatsRows[0].cash_revenue) || 0,
            cogs: parseFloat(dayStatsRows[0].cogs) || 0,
            profit: parseFloat(dayStatsRows[0].profit) || 0,
            cups: parseInt(dayCupsRows[0].cups, 10) || 0
        };

        const cupsMap = {};
        dailyCups.forEach(row => {
            cupsMap[row.date] = parseInt(row.cups, 10) || 0;
        });

        const revenue30Days = dailyRev.map(row => ({
            date: row.date,
            total_orders: parseInt(row.total_orders, 10) || 0,
            revenue: parseFloat(row.revenue) || 0,
            transfer_revenue: parseFloat(row.transfer_revenue) || 0,
            cash_revenue: parseFloat(row.cash_revenue) || 0,
            cogs: parseFloat(row.cogs) || 0,
            profit: parseFloat(row.profit) || 0,
            cups: cupsMap[row.date] || 0
        }));

        const monthProfit = parseFloat(monthStats[0].month_profit) || 0;
        const monthExpensesTotal = parseFloat(monthExpensesData[0].total_expenses) || 0;
        const monthNonSalaryExpenses = parseFloat(monthExpensesData[0].non_salary_expenses ?? monthExpensesData[0].total_expenses) || 0;
        const monthOwnerCashCollected = parseFloat(monthExpensesData[0].owner_cash_collected) || 0;
        const monthBomRestockExpenses = parseFloat(monthExpensesData[0].bom_restock_expenses) || 0;
        const monthSalarySummary = summarizePaidPayments(monthSalaryRows || []);
        const weekSalarySummary = summarizePaidPayments(weekSalaryRows || []);
        const monthPaidSalary = monthSalarySummary.total_paid;
        const monthPaidSalaryCount = monthSalarySummary.payment_count;
        const monthAccruedSalary = Math.max(0, Math.round(
            (parseFloat(monthShiftSalaryRows?.[0]?.shift_pay) || 0) +
            (parseFloat(monthSalaryAdjRows?.[0]?.adj_cost) || 0)
        ));
        const monthUnpaidSalary = Math.max(0, monthAccruedSalary - monthPaidSalary);
        const weekPaidSalary = weekSalarySummary.total_paid;
        const weekPaidSalaryCount = weekSalarySummary.payment_count;
        const monthNetProfit = monthProfit - monthNonSalaryExpenses - monthAccruedSalary;

        res.json({
            branch_id: branchId || 'all',
            branch_breakdown: branchBreakdown,
            selected_day: selectedDayStats,
            revenue: revenue30Days,
            selected_month: monthRange.month,
            week_salary: {
                week_start: weekStart,
                week_end: weekEnd,
                paid_salary: weekPaidSalary,
                payment_count: weekPaidSalaryCount
            },
            this_month: {
                month: monthRange.month,
                total_orders: parseInt(monthStats[0].total_orders, 10) || 0,
                revenue: parseFloat(monthStats[0].month_revenue) || 0,
                discount: parseFloat(monthStats[0].month_discount) || 0,
                cash_revenue: parseFloat(monthStats[0].month_cash_revenue) || 0,
                transfer_revenue: parseFloat(monthStats[0].month_transfer_revenue) || 0,
                cogs: parseFloat(monthStats[0].month_cogs) || 0,
                profit: monthProfit,
                expenses: monthExpensesTotal,
                non_salary_expenses: monthNonSalaryExpenses,
                owner_cash_collected: monthOwnerCashCollected,
                bom_restock_expenses: monthBomRestockExpenses,
                accrued_salary: monthAccruedSalary,
                unpaid_salary: monthUnpaidSalary,
                paid_salary: monthPaidSalary,
                paid_salary_count: monthPaidSalaryCount,
                net_profit: monthNetProfit,
                cups: parseInt(monthCupsData[0].month_cups, 10) || 0
            },
            top_items: topItems,
            date_items_breakdown: dateItemsRows.map(r => ({
                id: r.menu_item_id,
                name: r.name,
                size_name: r.size_name,
                total_sold: parseInt(r.total_sold, 10) || 0,
                total_sales: parseFloat(r.total_sales) || 0,
                total_cogs: parseFloat(r.total_cogs) || 0
            })),
            month_items_breakdown: monthItemsRows.map(r => ({
                id: r.menu_item_id,
                name: r.name,
                size_name: r.size_name,
                total_sold: parseInt(r.total_sold, 10) || 0,
                total_sales: parseFloat(r.total_sales) || 0,
                total_cogs: parseFloat(r.total_cogs) || 0
            }))
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

function assembleOrderDetails(details, toppings) {
    const toppingsByDetail = {};
    for (const t of toppings) {
        if (!toppingsByDetail[t.od_id]) toppingsByDetail[t.od_id] = [];
        toppingsByDetail[t.od_id].push(t);
    }

    const detailsByOrder = {};
    for (const d of details) {
        if (!detailsByOrder[d.order_id]) detailsByOrder[d.order_id] = [];
        const cupQty = Math.max(1, parseInt(d.quantity, 10) || 1);
        const itemToppings = (toppingsByDetail[d.order_detail_id] || []).map(t => {
            const totalTopQty = parseInt(t.quantity, 10) || cupQty;
            return {
                ...t,
                quantity: totalTopQty,
                per_cup_qty: Math.max(1, Math.round(totalTopQty / cupQty))
            };
        });
        detailsByOrder[d.order_id].push({
            ...d,
            toppings: itemToppings
        });
    }
    return detailsByOrder;
}

exports.getDailyHistory = async (req, res) => {
    const dateStr = req.query.date;
    if (!dateStr) return res.status(400).json({ error: 'Date is required' });

    const branchId = parseBranchFilter(req.query.branch_id);
    const branchSqlO = branchId ? ' AND o.branch_id = ?' : '';
    const branchParam = branchId ? [branchId] : [];

    const dayStart = `${dateStr} 00:00:00`;
    const dayEnd = `${dateStr} 23:59:59`;

    try {
        const [[orders], [details], [toppings]] = await Promise.all([
            db.query(`
                SELECT o.id, o.branch_id, b.code as branch_code, b.name as branch_name,
                       o.subtotal_amount, o.discount_amount, o.total_amount, o.total_cogs,
                       o.payment_method, o.order_note,
                       DATE_FORMAT(o.created_at, '%H:%i:%s') as time
                FROM orders o
                LEFT JOIN branches b ON o.branch_id = b.id
                WHERE o.created_at >= ? AND o.created_at <= ? ${branchSqlO}
                ORDER BY o.created_at DESC
            `, [dayStart, dayEnd, ...branchParam]),

            db.query(`
                SELECT od.id as order_detail_id, od.order_id, m.name, od.size_name, od.quantity, od.unit_price, od.note
                FROM order_details od
                JOIN menu_items m ON od.menu_item_id = m.id
                JOIN orders o ON od.order_id = o.id
                WHERE o.created_at >= ? AND o.created_at <= ? ${branchSqlO}
            `, [dayStart, dayEnd, ...branchParam]),

            db.query(`
                SELECT od.order_id, od.id as od_id, t.name, odt.quantity, odt.unit_price
                FROM order_detail_toppings odt
                JOIN toppings t ON odt.topping_id = t.id
                JOIN order_details od ON odt.order_detail_id = od.id
                JOIN orders o ON od.order_id = o.id
                WHERE o.created_at >= ? AND o.created_at <= ? ${branchSqlO}
            `, [dayStart, dayEnd, ...branchParam])
        ]);

        const detailsByOrder = assembleOrderDetails(details, toppings);

        const history = orders.map(o => ({
            id: o.id,
            branch_id: o.branch_id,
            branch_code: o.branch_code || `CN${o.branch_id}`,
            branch_name: o.branch_name || '',
            time: o.time,
            subtotal_amount: o.subtotal_amount !== null ? parseFloat(o.subtotal_amount) : parseFloat(o.total_amount),
            discount_amount: parseFloat(o.discount_amount) || 0,
            total_amount: parseFloat(o.total_amount) || 0,
            order_note: o.order_note || '',
            payment_method: o.payment_method || 'cash',
            items: detailsByOrder[o.id] || []
        }));

        res.json(history);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

// Xuất báo cáo Excel (.xlsx) chi tiết toàn diện theo tháng (Hỗ trợ lọc từng chi nhánh hoặc Tất cả)
exports.exportMonthlyExcel = async (req, res) => {
    const monthParam = req.query.month || getVietnamMonthStr();
    const range = getMonthDateRange(monthParam);
    const [yyyy, mm] = range.month.split('-');
    const todayStr = getVietnamDateStr();
    const branchId = parseBranchFilter(req.query.branch_id);

    const branchSqlO = branchId ? ' AND o.branch_id = ?' : '';
    const branchSqlRaw = branchId ? ' AND branch_id = ?' : '';
    const branchParam = branchId ? [branchId] : [];

    try {
        await ensureExpensesColumns();
        const [
            [branchRows],
            [orders],
            [details],
            [toppings],
            [expenses],
            [dailyCashRows],
            [monthShiftSalaryRows],
            [monthSalaryAdjRows]
        ] = await Promise.all([
            branchId
                ? db.query('SELECT id, code, name FROM branches WHERE id = ?', [branchId])
                : db.query('SELECT id, code, name FROM branches WHERE is_active = 1 ORDER BY id ASC'),

            db.query(`
                SELECT o.id, o.branch_id, b.code as branch_code, o.subtotal_amount, o.discount_amount,
                       o.total_amount, o.total_cogs, o.payment_method, o.order_note,
                       DATE_FORMAT(o.created_at, '%Y-%m-%d') as date_str,
                       DATE_FORMAT(o.created_at, '%H:%i:%s') as time_str
                FROM orders o
                LEFT JOIN branches b ON o.branch_id = b.id
                WHERE o.created_at >= ? AND o.created_at <= ? ${branchSqlO}
                ORDER BY o.created_at ASC
            `, [range.startDateTime, range.endDateTime, ...branchParam]),

            db.query(`
                SELECT od.id as order_detail_id, od.order_id, od.menu_item_id, m.name, m.category,
                       od.size_name, od.quantity, od.unit_price, od.unit_cogs, od.note
                FROM order_details od
                JOIN menu_items m ON od.menu_item_id = m.id
                JOIN orders o ON od.order_id = o.id
                WHERE o.created_at >= ? AND o.created_at <= ? ${branchSqlO}
                ORDER BY od.id ASC
            `, [range.startDateTime, range.endDateTime, ...branchParam]),

            db.query(`
                SELECT odt.order_detail_id, od.order_id, odt.topping_id, t.name,
                       odt.quantity, odt.unit_price, odt.unit_cogs
                FROM order_detail_toppings odt
                JOIN toppings t ON odt.topping_id = t.id
                JOIN order_details od ON odt.order_detail_id = od.id
                JOIN orders o ON od.order_id = o.id
                WHERE o.created_at >= ? AND o.created_at <= ? ${branchSqlO}
            `, [range.startDateTime, range.endDateTime, ...branchParam]),

            db.query(`
                SELECT e.id, e.branch_id, b.code as branch_code, DATE_FORMAT(e.date, '%Y-%m-%d') as date_str,
                       e.category, e.amount, e.description,
                       COALESCE(e.funding_source, 'cash_drawer') as funding_source,
                       DATE_FORMAT(e.created_at, '%H:%i:%s') as time_str
                FROM expenses e
                LEFT JOIN branches b ON e.branch_id = b.id
                WHERE e.date >= ? AND e.date <= ? ${branchId ? 'AND e.branch_id = ?' : ''}
                ORDER BY e.date ASC, e.id ASC
            `, [range.startDate, range.endDate, ...branchParam]),

            db.query(`
                SELECT branch_id, DATE_FORMAT(date, '%Y-%m-%d') as date_str, initial_cash, is_manual_initial, actual_ending_cash, notes
                FROM daily_cash
                WHERE date >= ? AND date <= ? ${branchSqlRaw}
            `, [range.startDate, range.endDate, ...branchParam]),

            db.query(`
                SELECT COALESCE(SUM(sa.calculated_pay), 0) AS shift_pay
                FROM shift_attendances sa
                WHERE sa.work_date >= ? AND sa.work_date <= ?
                  AND sa.status IN ('completed', 'approved', 'flagged')
                  ${branchId ? ' AND sa.branch_id = ?' : ''}
            `, [range.startDate, range.endDate, ...branchParam]).catch(() => [[{ shift_pay: 0 }]]),

            db.query(`
                SELECT COALESCE(SUM(
                    CASE
                        WHEN pa.type IN ('bonus', 'allowance') THEN pa.amount
                        WHEN pa.type = 'deduction' THEN -pa.amount
                        ELSE 0
                    END
                ), 0) AS adj_cost
                FROM payroll_adjustments pa
                LEFT JOIN employees e ON pa.employee_id = e.id
                WHERE pa.adjustment_date >= ? AND pa.adjustment_date <= ?
                  ${branchId ? ' AND COALESCE(pa.branch_id, e.primary_branch_id) = ?' : ''}
            `, [range.startDate, range.endDate, ...branchParam]).catch(() => [[{ adj_cost: 0 }]])
        ]);

        const scopeLabel = branchId && branchRows[0]
            ? `${branchRows[0].name}`
            : 'TẤT CẢ CHI NHÁNH';
        const scopeFilePart = branchId && branchRows[0]
            ? `${branchRows[0].code}_`
            : 'TatCaCN_';

        // Tính carryOver ban đầu cho từng chi nhánh trong phạm vi báo cáo
        const targetBranches = branchRows.length > 0 ? branchRows : [{ id: branchId || 1, code: 'CN1', name: 'CN1' }];
        const branchCarryState = {};

        await Promise.all(targetBranches.map(async (br) => {
            const bid = br.id;
            const [priorRows] = await db.query(
                `SELECT DATE_FORMAT(date, '%Y-%m-%d') as date_str, initial_cash, is_manual_initial, actual_ending_cash
                 FROM daily_cash
                 WHERE branch_id = ? AND date < ? AND (actual_ending_cash IS NOT NULL OR is_manual_initial = 1)
                 ORDER BY date DESC
                 LIMIT 1`,
                [bid, range.startDate]
            );

            let carry = 0;
            let hasAnchor = false;
            let flowStart = null;
            let base = 0;

            if (priorRows.length > 0) {
                const anchor = priorRows[0];
                hasAnchor = true;
                if (anchor.actual_ending_cash !== null && anchor.actual_ending_cash !== undefined) {
                    base = parseFloat(anchor.actual_ending_cash) || 0;
                    const nextDay = new Date(`${anchor.date_str}T00:00:00Z`);
                    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
                    flowStart = nextDay.toISOString().slice(0, 10);
                } else {
                    base = parseFloat(anchor.initial_cash) || 0;
                    flowStart = anchor.date_str;
                }
            } else if (range.startDate > ROLLOVER_CUTOFF_DATE) {
                hasAnchor = true;
                flowStart = ROLLOVER_CUTOFF_DATE;
            }

            if (flowStart && flowStart < range.startDate) {
                const [[pSales], [pExp]] = await Promise.all([
                    db.query(
                        `SELECT COALESCE(SUM(total_amount), 0) as s
                         FROM orders
                         WHERE branch_id = ? AND payment_method = 'cash'
                           AND created_at >= CONCAT(?, ' 00:00:00')
                           AND created_at < CONCAT(?, ' 00:00:00')`,
                        [bid, flowStart, range.startDate]
                    ),
                    db.query(
                        `SELECT COALESCE(SUM(amount), 0) as e
                         FROM expenses
                         WHERE branch_id = ?
                           AND COALESCE(funding_source, 'cash_drawer') = 'cash_drawer'
                           AND date >= ? AND date < ?`,
                        [bid, flowStart, range.startDate]
                    )
                ]);
                carry = base + (parseFloat(pSales[0].s) || 0) - (parseFloat(pExp[0].e) || 0);
            } else {
                carry = base;
            }

            branchCarryState[bid] = { carry, hasAnchor };
        }));

        const formatVNDate = (dStr) => {
            const [y, m, d] = dStr.split('-');
            return `${d}/${m}/${y}`;
        };

        const toppingsByDetail = {};
        const toppingAgg = {};
        for (const t of toppings) {
            if (!toppingsByDetail[t.order_detail_id]) toppingsByDetail[t.order_detail_id] = [];
            toppingsByDetail[t.order_detail_id].push(t);

            if (!toppingAgg[t.topping_id]) {
                toppingAgg[t.topping_id] = { name: t.name, qty: 0, sales: 0, cogs: 0 };
            }
            const q = parseInt(t.quantity, 10) || 0;
            toppingAgg[t.topping_id].qty += q;
            toppingAgg[t.topping_id].sales += q * (parseFloat(t.unit_price) || 0);
            toppingAgg[t.topping_id].cogs += q * (parseFloat(t.unit_cogs) || 0);
        }

        const detailsByOrder = {};
        const itemAgg = {};
        let totalCupsMonth = 0;

        for (const d of details) {
            if (!detailsByOrder[d.order_id]) detailsByOrder[d.order_id] = [];
            detailsByOrder[d.order_id].push(d);

            const q = parseInt(d.quantity, 10) || 0;
            totalCupsMonth += q;

            const key = `${d.menu_item_id}__${d.size_name}`;
            if (!itemAgg[key]) {
                itemAgg[key] = {
                    category: d.category || 'Khác',
                    name: d.name,
                    size: d.size_name,
                    qty: 0,
                    sales: 0,
                    cogs: 0
                };
            }
            itemAgg[key].qty += q;
            itemAgg[key].sales += q * (parseFloat(d.unit_price) || 0);
            itemAgg[key].cogs += q * (parseFloat(d.unit_cogs) || 0);
        }

        const ordersByDate = {};
        const branchOrdersStats = {};
        let totalOrdersMonth = orders.length;
        let totalSubtotalMonth = 0;
        let totalDiscountMonth = 0;
        let totalRevenueMonth = 0;
        let totalCashRevenueMonth = 0;
        let totalTransferRevenueMonth = 0;
        let totalCogsMonth = 0;

        for (const o of orders) {
            if (!ordersByDate[o.date_str]) ordersByDate[o.date_str] = [];
            ordersByDate[o.date_str].push(o);

            const rev = parseFloat(o.total_amount) || 0;
            const disc = parseFloat(o.discount_amount) || 0;
            const sub = o.subtotal_amount !== null ? (parseFloat(o.subtotal_amount) || rev) : (rev + disc);
            const cg = parseFloat(o.total_cogs) || 0;

            totalSubtotalMonth += sub;
            totalDiscountMonth += disc;
            totalRevenueMonth += rev;
            totalCogsMonth += cg;
            if (o.payment_method === 'transfer') totalTransferRevenueMonth += rev;
            else totalCashRevenueMonth += rev;

            const bid = o.branch_id || 1;
            if (!branchOrdersStats[bid]) branchOrdersStats[bid] = { orders: 0, revenue: 0, cogs: 0, expenses: 0 };
            branchOrdersStats[bid].orders++;
            branchOrdersStats[bid].revenue += rev;
            branchOrdersStats[bid].cogs += cg;
        }

        const expensesByDate = {};
        const expensesByCat = {};
        let totalExpensesMonth = 0;
        let operatingExpensesMonth = 0;
        let ownerCashCollectedMonth = 0;
        for (const ex of expenses) {
            if (!expensesByDate[ex.date_str]) expensesByDate[ex.date_str] = [];
            expensesByDate[ex.date_str].push(ex);
            const amt = parseFloat(ex.amount) || 0;
            totalExpensesMonth += amt;
            if (isOperatingExpenseCategory(ex.category)) {
                operatingExpensesMonth += amt;
            }
            if (String(ex.category || '').trim() === OWNER_DRAW_CATEGORY) {
                ownerCashCollectedMonth += amt;
            }
            expensesByCat[ex.category] = (expensesByCat[ex.category] || 0) + amt;

            const bid = ex.branch_id || 1;
            if (!branchOrdersStats[bid]) branchOrdersStats[bid] = { orders: 0, revenue: 0, cogs: 0, expenses: 0 };
            branchOrdersStats[bid].expenses += amt;
        }

        const cashByBranchDate = {};
        for (const c of dailyCashRows) {
            cashByBranchDate[`${c.branch_id}__${c.date_str}`] = c;
        }

        const grossProfitMonth = totalRevenueMonth - totalCogsMonth;
        const accruedSalaryMonth = Math.max(0, Math.round(
            (parseFloat(monthShiftSalaryRows?.[0]?.shift_pay) || 0) +
            (parseFloat(monthSalaryAdjRows?.[0]?.adj_cost) || 0)
        ));
        const netOperatingProfitMonth = grossProfitMonth - operatingExpensesMonth - accruedSalaryMonth;
        const avgOrderValue = totalOrdersMonth > 0 ? Math.round(totalRevenueMonth / totalOrdersMonth) : 0;
        const foodCostRatio = totalRevenueMonth > 0 ? (totalCogsMonth / totalRevenueMonth) : 0;
        const exportTimestamp = getVietnamDateTimeDisplay();

        // SHEET 1: 1. Tổng Quan Tháng
        const sheet1Rows = [
            { height: 30, cells: [{ v: `BÁO CÁO KINH DOANH THÁNG ${mm}/${yyyy} (${scopeLabel}) — EM BÔNG`, s: STYLES.TITLE }] },
            { height: 20, cells: [{ v: `Thời điểm xuất: ${exportTimestamp} (UTC+7)`, s: STYLES.SUBTITLE }] },
            [],
            {
                height: 24,
                cells: [
                    { v: 'CHỈ TIÊU DOANH THU & LỢI NHUẬN BÁN HÀNG', s: STYLES.HEADER_LEFT },
                    { v: 'GIÁ TRỊ', s: STYLES.HEADER_RIGHT },
                    { v: 'GHI CHÚ / DIỄN GIẢI', s: STYLES.HEADER_LEFT }
                ]
            },
            { cells: [{ v: 'Tổng số đơn hàng đã phục vụ', s: STYLES.TEXT }, { v: totalOrdersMonth, s: STYLES.INT }, { v: 'Tổng số hóa đơn phát sinh trong tháng', s: STYLES.TEXT }] },
            { cells: [{ v: 'Tổng số ly bán ra', s: STYLES.TEXT }, { v: totalCupsMonth, s: STYLES.INT }, { v: 'Tổng số lượng tất cả các món & size', s: STYLES.TEXT }] },
            { cells: [{ v: 'Giá trị đơn hàng trung bình (AOV)', s: STYLES.TEXT }, { v: avgOrderValue, s: STYLES.CURRENCY }, { v: 'Doanh thu thuần / Tổng số đơn', s: STYLES.TEXT }] },
            { cells: [{ v: 'Tổng tiền hàng tạm tính (Trước giảm giá)', s: STYLES.TEXT }, { v: totalSubtotalMonth, s: STYLES.CURRENCY }, { v: 'Bao gồm giá món + topping thêm', s: STYLES.TEXT }] },
            { cells: [{ v: 'Tổng giảm giá / khuyến mãi', s: STYLES.TEXT }, { v: totalDiscountMonth, s: STYLES.CURRENCY }, { v: 'Chiết khấu trực tiếp trên hóa đơn', s: STYLES.TEXT }] },
            { cells: [{ v: 'TỔNG DOANH THU THUẦN (THỰC THU)', s: STYLES.TOTAL_LABEL }, { v: totalRevenueMonth, s: STYLES.TOTAL_CURRENCY }, { v: 'Tiền mặt + Chuyển khoản thực nhận', s: STYLES.TOTAL_LABEL }] },
            { cells: [{ v: '  • Doanh thu Tiền mặt (TM)', s: STYLES.TEXT }, { v: totalCashRevenueMonth, s: STYLES.CURRENCY }, { v: totalRevenueMonth > 0 ? `Chiếm ${((totalCashRevenueMonth / totalRevenueMonth) * 100).toFixed(1)}% doanh thu` : '0%', s: STYLES.TEXT }] },
            { cells: [{ v: '  • Doanh thu Chuyển khoản (CK)', s: STYLES.TEXT }, { v: totalTransferRevenueMonth, s: STYLES.CURRENCY }, { v: totalRevenueMonth > 0 ? `Chiếm ${((totalTransferRevenueMonth / totalRevenueMonth) * 100).toFixed(1)}% doanh thu` : '0%', s: STYLES.TEXT }] },
            { cells: [{ v: 'Tổng giá vốn nguyên liệu & topping (COGS)', s: STYLES.TEXT }, { v: totalCogsMonth, s: STYLES.CURRENCY }, { v: 'Tính theo định mức công thức BOM lúc bán', s: STYLES.TEXT }] },
            { cells: [{ v: 'Tỷ lệ Giá vốn / Doanh thu (Food Cost %)', s: STYLES.TEXT }, { v: foodCostRatio, s: STYLES.PERCENT }, { v: 'Mức chuẩn ngành đồ uống: 25% - 35%', s: STYLES.TEXT }] },
            { cells: [{ v: 'LỢI NHUẬN GỘP BÁN HÀNG (DOANH THU - COGS)', s: STYLES.TOTAL_LABEL }, { v: grossProfitMonth, s: STYLES.TOTAL_CURRENCY }, { v: 'Lợi nhuận trước chi phí mặt bằng & vận hành ngoài', s: STYLES.TOTAL_LABEL }] },
            [],
            {
                height: 24,
                cells: [
                    { v: 'TỔNG HỢP CHI PHÍ KÉT & LỢI NHUẬN RÒNG', s: STYLES.HEADER_LEFT },
                    { v: 'SỐ TIỀN', s: STYLES.HEADER_RIGHT },
                    { v: 'GHI CHÚ', s: STYLES.HEADER_LEFT }
                ]
            },
            { cells: [{ v: 'Tổng các khoản chi tiền mặt từ két trong tháng', s: STYLES.TEXT }, { v: totalExpensesMonth, s: STYLES.CURRENCY }, { v: `${expenses.length} phiếu chi trong tháng`, s: STYLES.TEXT }] }
        ];

        for (const [catName, catAmt] of Object.entries(expensesByCat)) {
            sheet1Rows.push({
                cells: [
                    { v: `  • Chi: ${catName}`, s: STYLES.TEXT },
                    { v: catAmt, s: STYLES.CURRENCY },
                    { v: totalExpensesMonth > 0 ? `${((catAmt / totalExpensesMonth) * 100).toFixed(1)}% tổng chi` : '', s: STYLES.TEXT }
                ]
            });
        }

        if (ownerCashCollectedMonth > 0) {
            sheet1Rows.push({
                cells: [
                    { v: 'Tiền mặt đã nộp về chủ quán (Không trừ vào lợi nhuận)', s: STYLES.TEXT },
                    { v: ownerCashCollectedMonth, s: STYLES.CURRENCY },
                    { v: 'Chuyển quỹ nội bộ từ két về chủ', s: STYLES.TEXT }
                ]
            });
        }

        sheet1Rows.push({
            cells: [
                { v: 'Tổng lương phát sinh trong tháng (theo ca + thưởng − phạt)', s: STYLES.TEXT },
                { v: accruedSalaryMonth, s: STYLES.CURRENCY },
                { v: 'Tính toàn bộ lương ca phát sinh trong tháng', s: STYLES.TEXT }
            ]
        });

        sheet1Rows.push({
            height: 24,
            cells: [
                { v: 'LÃI RÒNG THỰC TẾ THÁNG (LN GỘP − CHI VẬN HÀNH − LƯƠNG PHÁT SINH)', s: STYLES.TOTAL_LABEL },
                { v: netOperatingProfitMonth, s: STYLES.TOTAL_CURRENCY },
                { v: 'Đã loại trừ tiền nộp về chủ, nhập sỉ BOM và dòng lương trong sổ chi', s: STYLES.TOTAL_LABEL }
            ]
        });

        if (!branchId && targetBranches.length > 1) {
            sheet1Rows.push([], {
                height: 24,
                cells: [
                    { v: 'SO SÁNH THEO CHI NHÁNH', s: STYLES.HEADER_LEFT },
                    { v: 'DOANH THU', s: STYLES.HEADER_RIGHT },
                    { v: 'CHI TIẾT (ĐƠN · LỢI NHUẬN GỘP · CHI KÉT)', s: STYLES.HEADER_LEFT }
                ]
            });
            for (const br of targetBranches) {
                const st = branchOrdersStats[br.id] || { orders: 0, revenue: 0, cogs: 0, expenses: 0 };
                const gp = st.revenue - st.cogs;
                sheet1Rows.push({
                    cells: [
                        { v: br.name, s: STYLES.TEXT },
                        { v: st.revenue, s: STYLES.CURRENCY },
                        { v: `${st.orders} đơn · LN gộp ${Math.round(gp).toLocaleString('vi-VN')}đ · Chi két ${Math.round(st.expenses).toLocaleString('vi-VN')}đ`, s: STYLES.TEXT }
                    ]
                });
            }
        }

        // SHEET 2: 2. Theo Ngày
        const sheet2Rows = [
            { height: 28, cells: [{ v: `BẢNG KÊ DOANH THU, SỐ LY & ĐỐI SOÁT KÉT THEO NGÀY (${scopeLabel}) — THÁNG ${mm}/${yyyy}`, s: STYLES.TITLE }] },
            { height: 18, cells: [{ v: 'Bao gồm toàn bộ các ngày trong tháng tính đến hiện tại (tự động tính chuyển tiếp tiền két đầu ngày)', s: STYLES.SUBTITLE }] },
            [],
            {
                height: 26,
                cells: [
                    { v: 'Ngày', s: STYLES.HEADER_CENTER },
                    { v: 'Số đơn', s: STYLES.HEADER_RIGHT },
                    { v: 'Số ly', s: STYLES.HEADER_RIGHT },
                    { v: 'Giảm giá', s: STYLES.HEADER_RIGHT },
                    { v: 'Doanh thu thuần', s: STYLES.HEADER_RIGHT },
                    { v: 'Tiền mặt (TM)', s: STYLES.HEADER_RIGHT },
                    { v: 'Chuyển khoản (CK)', s: STYLES.HEADER_RIGHT },
                    { v: 'Giá vốn (COGS)', s: STYLES.HEADER_RIGHT },
                    { v: 'Lợi nhuận gộp', s: STYLES.HEADER_RIGHT },
                    { v: 'Chi phí két', s: STYLES.HEADER_RIGHT },
                    { v: 'Két đầu ngày', s: STYLES.HEADER_RIGHT },
                    { v: 'Két kết ca (LT)', s: STYLES.HEADER_RIGHT },
                    { v: 'Két thực đếm', s: STYLES.HEADER_RIGHT },
                    { v: 'Lệch két', s: STYLES.HEADER_RIGHT },
                    { v: 'Ghi chú két', s: STYLES.HEADER_LEFT }
                ]
            }
        ];

        for (let day = 1; day <= range.lastDay; day++) {
            const dStr = `${range.month}-${String(day).padStart(2, '0')}`;
            const dayOrders = ordersByDate[dStr] || [];
            const dayExps = expensesByDate[dStr] || [];
            const hasCashRow = targetBranches.some(br => Boolean(cashByBranchDate[`${br.id}__${dStr}`]));

            if (dStr > todayStr && dayOrders.length === 0 && dayExps.length === 0 && !hasCashRow) {
                continue;
            }

            let dOrdersCount = dayOrders.length;
            let dCups = 0;
            let dDiscount = 0;
            let dRevenue = 0;
            let dCash = 0;
            let dTransfer = 0;
            let dCogs = 0;

            for (const o of dayOrders) {
                const rev = parseFloat(o.total_amount) || 0;
                dDiscount += parseFloat(o.discount_amount) || 0;
                dRevenue += rev;
                dCogs += parseFloat(o.total_cogs) || 0;
                if (o.payment_method === 'transfer') dTransfer += rev;
                else dCash += rev;

                const oDets = detailsByOrder[o.id] || [];
                for (const od of oDets) dCups += parseInt(od.quantity, 10) || 0;
            }

            const dExpTotal = dayExps.reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);

            let dInitialSum = 0;
            let dExpectedEndingSum = 0;
            let dActualEndingSum = 0;
            let hasAnyActual = false;
            const noteParts = [];

            for (const br of targetBranches) {
                const bid = br.id;
                const state = branchCarryState[bid];
                const cRow = cashByBranchDate[`${bid}__${dStr}`] || null;
                const bCash = dayOrders.filter(o => (o.branch_id || 1) === bid && o.payment_method !== 'transfer')
                    .reduce((s, o) => s + (parseFloat(o.total_amount) || 0), 0);
                const bExp = dayExps.filter(e => (e.branch_id || 1) === bid && (e.funding_source || 'cash_drawer') !== 'external')
                    .reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);

                let bInit = 0;
                if (cRow && Number(cRow.is_manual_initial) === 1) {
                    bInit = parseFloat(cRow.initial_cash) || 0;
                    state.hasAnchor = true;
                } else if (state.hasAnchor || dStr > ROLLOVER_CUTOFF_DATE) {
                    bInit = state.carry;
                }

                const bExpEnd = bInit + bCash - bExp;
                const bActual = cRow && cRow.actual_ending_cash !== null && cRow.actual_ending_cash !== undefined
                    ? parseFloat(cRow.actual_ending_cash)
                    : null;

                if (bActual !== null) {
                    hasAnyActual = true;
                    dActualEndingSum += bActual;
                    state.carry = bActual;
                    state.hasAnchor = true;
                } else {
                    dActualEndingSum += bExpEnd; // fallback when summing across branches where one didn't close
                    if (state.hasAnchor || dStr >= ROLLOVER_CUTOFF_DATE) {
                        state.carry = bExpEnd;
                    }
                }

                dInitialSum += bInit;
                dExpectedEndingSum += bExpEnd;
                if (cRow?.notes) noteParts.push(targetBranches.length > 1 ? `${br.code}: ${cRow.notes}` : cRow.notes);
            }

            const dActualDisplay = hasAnyActual
                ? (targetBranches.length === 1 ? dActualEndingSum : dActualEndingSum)
                : null;
            const dDiff = dActualDisplay !== null ? (dActualDisplay - dExpectedEndingSum) : null;

            sheet2Rows.push({
                cells: [
                    { v: formatVNDate(dStr), s: STYLES.CENTER },
                    { v: dOrdersCount, s: STYLES.INT },
                    { v: dCups, s: STYLES.INT },
                    { v: dDiscount, s: STYLES.CURRENCY },
                    { v: dRevenue, s: STYLES.CURRENCY },
                    { v: dCash, s: STYLES.CURRENCY },
                    { v: dTransfer, s: STYLES.CURRENCY },
                    { v: dCogs, s: STYLES.CURRENCY },
                    { v: dRevenue - dCogs, s: STYLES.CURRENCY },
                    { v: dExpTotal, s: STYLES.CURRENCY },
                    { v: dInitialSum, s: STYLES.CURRENCY },
                    { v: dExpectedEndingSum, s: STYLES.CURRENCY },
                    dActualDisplay !== null ? { v: dActualDisplay, s: STYLES.CURRENCY } : { v: '', s: STYLES.CENTER },
                    dDiff !== null ? { v: dDiff, s: STYLES.CURRENCY } : { v: '', s: STYLES.CENTER },
                    { v: noteParts.join(' | '), s: STYLES.TEXT }
                ]
            });
        }

        sheet2Rows.push({
            height: 24,
            cells: [
                { v: 'TỔNG THÁNG', s: STYLES.TOTAL_LABEL },
                { v: totalOrdersMonth, s: STYLES.TOTAL_INT },
                { v: totalCupsMonth, s: STYLES.TOTAL_INT },
                { v: totalDiscountMonth, s: STYLES.TOTAL_CURRENCY },
                { v: totalRevenueMonth, s: STYLES.TOTAL_CURRENCY },
                { v: totalCashRevenueMonth, s: STYLES.TOTAL_CURRENCY },
                { v: totalTransferRevenueMonth, s: STYLES.TOTAL_CURRENCY },
                { v: totalCogsMonth, s: STYLES.TOTAL_CURRENCY },
                { v: grossProfitMonth, s: STYLES.TOTAL_CURRENCY },
                { v: totalExpensesMonth, s: STYLES.TOTAL_CURRENCY },
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: '', s: STYLES.TOTAL_LABEL }
            ]
        });

        // SHEET 3: 3. Chi Tiết Món & Topping
        const sortedItems = Object.values(itemAgg).sort((a, b) => b.qty - a.qty || b.sales - a.sales);
        const sortedToppings = Object.values(toppingAgg).sort((a, b) => b.qty - a.qty || b.sales - a.sales);

        const sheet3Rows = [
            { height: 28, cells: [{ v: `THỐNG KÊ MÓN & TOPPING (${scopeLabel}) — THÁNG ${mm}/${yyyy}`, s: STYLES.TITLE }] },
            [],
            { height: 22, cells: [{ v: 'I. DANH SÁCH MÓN NƯỚC BÁN RA TRONG THÁNG (CHƯA BAO GỒM TOPPING GỌI THÊM)', s: STYLES.SECTION }] },
            {
                height: 25,
                cells: [
                    { v: 'STT', s: STYLES.HEADER_CENTER },
                    { v: 'Phân loại', s: STYLES.HEADER_LEFT },
                    { v: 'Tên món', s: STYLES.HEADER_LEFT },
                    { v: 'Size', s: STYLES.HEADER_CENTER },
                    { v: 'Số ly bán', s: STYLES.HEADER_RIGHT },
                    { v: 'Tỷ trọng ly', s: STYLES.HEADER_RIGHT },
                    { v: 'Doanh thu món', s: STYLES.HEADER_RIGHT },
                    { v: 'Giá vốn (COGS)', s: STYLES.HEADER_RIGHT },
                    { v: 'Lợi nhuận gộp', s: STYLES.HEADER_RIGHT },
                    { v: 'Food Cost %', s: STYLES.HEADER_RIGHT }
                ]
            }
        ];

        let sumItemSales = 0;
        let sumItemCogs = 0;
        sortedItems.forEach((it, idx) => {
            sumItemSales += it.sales;
            sumItemCogs += it.cogs;
            const share = totalCupsMonth > 0 ? it.qty / totalCupsMonth : 0;
            const fc = it.sales > 0 ? it.cogs / it.sales : 0;
            sheet3Rows.push({
                cells: [
                    { v: idx + 1, s: STYLES.CENTER },
                    { v: it.category, s: STYLES.TEXT },
                    { v: it.name, s: STYLES.TEXT },
                    { v: it.size, s: STYLES.CENTER },
                    { v: it.qty, s: STYLES.INT },
                    { v: share, s: STYLES.PERCENT },
                    { v: it.sales, s: STYLES.CURRENCY },
                    { v: it.cogs, s: STYLES.CURRENCY },
                    { v: it.sales - it.cogs, s: STYLES.CURRENCY },
                    { v: fc, s: STYLES.PERCENT }
                ]
            });
        });

        sheet3Rows.push({
            height: 24,
            cells: [
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: 'TỔNG CỘNG MÓN NƯỚC', s: STYLES.TOTAL_LABEL },
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: totalCupsMonth, s: STYLES.TOTAL_INT },
                { v: totalCupsMonth > 0 ? 1 : 0, s: STYLES.TOTAL_PERCENT },
                { v: sumItemSales, s: STYLES.TOTAL_CURRENCY },
                { v: sumItemCogs, s: STYLES.TOTAL_CURRENCY },
                { v: sumItemSales - sumItemCogs, s: STYLES.TOTAL_CURRENCY },
                { v: sumItemSales > 0 ? sumItemCogs / sumItemSales : 0, s: STYLES.TOTAL_PERCENT }
            ]
        });

        sheet3Rows.push([], { height: 22, cells: [{ v: 'II. DANH SÁCH TOPPING BÁN KÈM TRONG THÁNG', s: STYLES.SECTION }] });
        sheet3Rows.push({
            height: 25,
            cells: [
                { v: 'STT', s: STYLES.HEADER_CENTER },
                { v: 'Tên Topping', s: STYLES.HEADER_LEFT },
                { v: 'Số phần bán', s: STYLES.HEADER_RIGHT },
                { v: 'Doanh thu Topping', s: STYLES.HEADER_RIGHT },
                { v: 'Giá vốn Topping', s: STYLES.HEADER_RIGHT },
                { v: 'Lợi nhuận Topping', s: STYLES.HEADER_RIGHT }
            ]
        });

        let sumTopQty = 0;
        let sumTopSales = 0;
        let sumTopCogs = 0;
        sortedToppings.forEach((tp, idx) => {
            sumTopQty += tp.qty;
            sumTopSales += tp.sales;
            sumTopCogs += tp.cogs;
            sheet3Rows.push({
                cells: [
                    { v: idx + 1, s: STYLES.CENTER },
                    { v: tp.name, s: STYLES.TEXT },
                    { v: tp.qty, s: STYLES.INT },
                    { v: tp.sales, s: STYLES.CURRENCY },
                    { v: tp.cogs, s: STYLES.CURRENCY },
                    { v: tp.sales - tp.cogs, s: STYLES.CURRENCY }
                ]
            });
        });

        sheet3Rows.push({
            height: 24,
            cells: [
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: 'TỔNG CỘNG TOPPING', s: STYLES.TOTAL_LABEL },
                { v: sumTopQty, s: STYLES.TOTAL_INT },
                { v: sumTopSales, s: STYLES.TOTAL_CURRENCY },
                { v: sumTopCogs, s: STYLES.TOTAL_CURRENCY },
                { v: sumTopSales - sumTopCogs, s: STYLES.TOTAL_CURRENCY }
            ]
        });

        // SHEET 4: 4. Sổ Chi & Hóa Đơn
        const sheet4Rows = [
            { height: 28, cells: [{ v: `SỔ CHI & NHẬT KÝ HÓA ĐƠN (${scopeLabel}) — THÁNG ${mm}/${yyyy}`, s: STYLES.TITLE }] },
            [],
            { height: 22, cells: [{ v: 'I. DANH SÁCH CÁC KHOẢN CHI TỪ KÉT TRONG THÁNG', s: STYLES.SECTION }] },
            {
                height: 25,
                cells: [
                    { v: 'STT', s: STYLES.HEADER_CENTER },
                    { v: 'Chi nhánh', s: STYLES.HEADER_CENTER },
                    { v: 'Ngày chi', s: STYLES.HEADER_CENTER },
                    { v: 'Giờ nhập', s: STYLES.HEADER_CENTER },
                    { v: 'Danh mục chi', s: STYLES.HEADER_LEFT },
                    { v: 'Diễn giải / Ghi chú', s: STYLES.HEADER_LEFT },
                    { v: 'Số tiền chi', s: STYLES.HEADER_RIGHT }
                ]
            }
        ];

        expenses.forEach((ex, idx) => {
            sheet4Rows.push({
                cells: [
                    { v: idx + 1, s: STYLES.CENTER },
                    { v: ex.branch_code || `CN${ex.branch_id || 1}`, s: STYLES.CENTER },
                    { v: formatVNDate(ex.date_str), s: STYLES.CENTER },
                    { v: ex.time_str || '', s: STYLES.CENTER },
                    { v: ex.category, s: STYLES.TEXT },
                    { v: ex.description || '', s: STYLES.TEXT },
                    { v: parseFloat(ex.amount) || 0, s: STYLES.CURRENCY }
                ]
            });
        });

        sheet4Rows.push({
            height: 24,
            cells: [
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: 'TỔNG CHI PHÍ THÁNG', s: STYLES.TOTAL_LABEL },
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: totalExpensesMonth, s: STYLES.TOTAL_CURRENCY }
            ]
        });

        sheet4Rows.push([], { height: 22, cells: [{ v: 'II. NHẬT KÝ TẤT CẢ HÓA ĐƠN BÁN HÀNG TRONG THÁNG', s: STYLES.SECTION }] });
        sheet4Rows.push({
            height: 25,
            cells: [
                { v: 'Mã đơn', s: STYLES.HEADER_CENTER },
                { v: 'Chi nhánh', s: STYLES.HEADER_CENTER },
                { v: 'Ngày', s: STYLES.HEADER_CENTER },
                { v: 'Giờ', s: STYLES.HEADER_CENTER },
                { v: 'Thanh toán', s: STYLES.HEADER_CENTER },
                { v: 'Số ly', s: STYLES.HEADER_RIGHT },
                { v: 'Chi tiết món gọi', s: STYLES.HEADER_LEFT },
                { v: 'Giảm giá', s: STYLES.HEADER_RIGHT },
                { v: 'Thực thu', s: STYLES.HEADER_RIGHT },
                { v: 'Giá vốn', s: STYLES.HEADER_RIGHT },
                { v: 'Lợi nhuận gộp', s: STYLES.HEADER_RIGHT },
                { v: 'Ghi chú đơn', s: STYLES.HEADER_LEFT }
            ]
        });

        for (const o of orders) {
            const oDets = detailsByOrder[o.id] || [];
            let orderCups = 0;
            const summaryParts = oDets.map(d => {
                const cupQ = parseInt(d.quantity, 10) || 1;
                orderCups += cupQ;
                const dTops = toppingsByDetail[d.order_detail_id] || [];
                const topText = dTops.length > 0
                    ? ` [+ ${dTops.map(t => {
                        const perCup = Math.max(1, Math.round((parseInt(t.quantity, 10) || cupQ) / cupQ));
                        return `${perCup > 1 ? perCup + 'x ' : ''}${t.name}`;
                    }).join(', ')}]`
                    : '';
                const noteText = d.note ? ` (${d.note})` : '';
                return `${cupQ}x ${d.name} (${d.size_name})${topText}${noteText}`;
            });

            const rev = parseFloat(o.total_amount) || 0;
            const disc = parseFloat(o.discount_amount) || 0;
            const cg = parseFloat(o.total_cogs) || 0;

            sheet4Rows.push({
                cells: [
                    { v: `#${o.id}`, s: STYLES.CENTER },
                    { v: o.branch_code || `CN${o.branch_id || 1}`, s: STYLES.CENTER },
                    { v: formatVNDate(o.date_str), s: STYLES.CENTER },
                    { v: o.time_str, s: STYLES.CENTER },
                    { v: o.payment_method === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt', s: STYLES.CENTER },
                    { v: orderCups, s: STYLES.INT },
                    { v: summaryParts.join(' | '), s: STYLES.TEXT_WRAP },
                    { v: disc, s: STYLES.CURRENCY },
                    { v: rev, s: STYLES.CURRENCY },
                    { v: cg, s: STYLES.CURRENCY },
                    { v: rev - cg, s: STYLES.CURRENCY },
                    { v: o.order_note || '', s: STYLES.TEXT }
                ]
            });
        }

        sheet4Rows.push({
            height: 24,
            cells: [
                { v: 'TỔNG', s: STYLES.TOTAL_LABEL },
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: `${totalOrdersMonth} đơn`, s: STYLES.TOTAL_LABEL },
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: totalCupsMonth, s: STYLES.TOTAL_INT },
                { v: '', s: STYLES.TOTAL_LABEL },
                { v: totalDiscountMonth, s: STYLES.TOTAL_CURRENCY },
                { v: totalRevenueMonth, s: STYLES.TOTAL_CURRENCY },
                { v: totalCogsMonth, s: STYLES.TOTAL_CURRENCY },
                { v: grossProfitMonth, s: STYLES.TOTAL_CURRENCY },
                { v: '', s: STYLES.TOTAL_LABEL }
            ]
        });

        const xlsxBuffer = buildXlsxWorkbook([
            {
                name: '1. Tổng Quan Tháng',
                columns: [46, 22, 46],
                merges: ['A1:C1', 'A2:C2'],
                rows: sheet1Rows
            },
            {
                name: '2. Theo Ngày',
                columns: [13, 9, 9, 14, 17, 16, 16, 15, 16, 15, 16, 16, 16, 15, 28],
                merges: ['A1:O1', 'A2:O2'],
                rows: sheet2Rows
            },
            {
                name: '3. Chi Tiết Món & Topping',
                columns: [7, 20, 28, 12, 12, 13, 18, 18, 18, 13],
                merges: ['A1:J1'],
                rows: sheet3Rows
            },
            {
                name: '4. Sổ Chi & Hóa Đơn',
                columns: [10, 11, 13, 11, 16, 10, 50, 14, 16, 15, 16, 24],
                merges: ['A1:L1'],
                rows: sheet4Rows
            }
        ]);

        const filename = `Bao_Cao_EmBong_${scopeFilePart}Thang_${mm}_${yyyy}.xlsx`;
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(xlsxBuffer);
    } catch (err) {
        console.error('[Export Excel Error]:', err);
        res.status(500).json({ error: 'Lỗi khi tạo file Excel: ' + err.message });
    }
};

// Danh sách đơn hàng chỉ đọc trong ca đang mở (Nhân viên chỉ xem tối đa 5 đơn gần nhất, ẩn hoàn toàn tiền & doanh thu; Chủ quán xem đầy đủ)
exports.getPosShiftOrders = async (req, res) => {
    try {
        await ensureOrdersColumns().catch(() => {});
        const isAdmin = Boolean(req.auth && req.auth.role === 'admin');
        const validBranchId = Math.max(1, parseInt(req.query.branch_id, 10) || req.employee?.primary_branch_id || 1);
        const todayStr = getVietnamDateStr();

        let openShift = null;
        if (!isAdmin && req.auth && req.auth.role === 'staff' && req.auth.employee_id) {
            const [openRows] = await db.query(
                `SELECT id, DATE_FORMAT(checkin_at, '%Y-%m-%d %H:%i:%s') as checkin_at, DATE_FORMAT(work_date, '%Y-%m-%d') as work_date
                 FROM shift_attendances
                 WHERE employee_id = ? AND branch_id = ? AND status = 'open'
                 ORDER BY id DESC LIMIT 1`,
                [req.auth.employee_id, validBranchId]
            );
            if (openRows.length > 0) openShift = openRows[0];
        }

        let scopeWhere = '';
        let scopeParams = [];
        let scope = 'today';

        if (openShift) {
            scope = 'shift';
            const checkInStr = openShift.checkin_at || `${todayStr} 00:00:00`;
            scopeWhere = 'o.branch_id = ? AND (o.attendance_id = ? OR o.created_at >= ?)';
            scopeParams = [validBranchId, openShift.id, checkInStr];
        } else {
            scope = 'today';
            scopeWhere = 'o.branch_id = ? AND o.created_at >= ? AND o.created_at <= ?';
            scopeParams = [validBranchId, `${todayStr} 00:00:00`, `${todayStr} 23:59:59`];
        }

        if (!isAdmin) {
            // Phương án 2: Nhân viên chỉ xem 5 đơn gần nhất gồm mã đơn, giờ, món/size/topping/ghi chú; ẩn toàn bộ tổng tiền & số ly
            const [orders] = await db.query(`
                SELECT o.id, o.branch_id, b.code AS branch_code, b.name AS branch_name,
                       o.order_note,
                       DATE_FORMAT(o.created_at, '%H:%i:%s') AS time,
                       o.created_at
                FROM orders o
                LEFT JOIN branches b ON o.branch_id = b.id
                WHERE ${scopeWhere}
                ORDER BY o.created_at DESC
                LIMIT 5
            `, scopeParams);

            const orderIds = orders.map(o => o.id);
            let details = [];
            let toppings = [];
            if (orderIds.length > 0) {
                const ph = orderIds.map(() => '?').join(',');
                [[details], [toppings]] = await Promise.all([
                    db.query(`
                        SELECT od.id AS order_detail_id, od.order_id, m.name, od.size_name, od.quantity, od.note
                        FROM order_details od
                        JOIN menu_items m ON od.menu_item_id = m.id
                        WHERE od.order_id IN (${ph})
                    `, orderIds),
                    db.query(`
                        SELECT od.order_id, od.id AS od_id, t.name, odt.quantity
                        FROM order_detail_toppings odt
                        JOIN toppings t ON odt.topping_id = t.id
                        JOIN order_details od ON odt.order_detail_id = od.id
                        WHERE od.order_id IN (${ph})
                    `, orderIds)
                ]);
            }

            const rawDetailsByOrder = assembleOrderDetails(details, toppings);
            const sanitizedOrders = orders.map(o => ({
                id: o.id,
                branch_id: o.branch_id,
                branch_code: o.branch_code || `CN${o.branch_id}`,
                branch_name: o.branch_name || '',
                time: o.time,
                order_note: o.order_note || '',
                items: (rawDetailsByOrder[o.id] || []).map(d => ({
                    order_detail_id: d.order_detail_id,
                    order_id: d.order_id,
                    name: d.name,
                    size_name: d.size_name,
                    quantity: d.quantity,
                    note: d.note || '',
                    toppings: (d.toppings || []).map(t => ({
                        name: t.name,
                        quantity: t.quantity,
                        per_cup_qty: t.per_cup_qty
                    }))
                }))
            }));

            return res.json({
                restricted: true,
                max_orders: 5,
                scope,
                branch_id: validBranchId,
                attendance_id: openShift ? openShift.id : null,
                checkin_at: openShift ? openShift.checkin_at : null,
                summary: null,
                orders: sanitizedOrders
            });
        }

        const [[orders], [details], [toppings]] = await Promise.all([
            db.query(`
                SELECT o.id, o.branch_id, b.code AS branch_code, b.name AS branch_name,
                       o.subtotal_amount, o.discount_amount, o.total_amount,
                       o.payment_method, o.order_note,
                       DATE_FORMAT(o.created_at, '%H:%i:%s') AS time,
                       o.created_at
                FROM orders o
                LEFT JOIN branches b ON o.branch_id = b.id
                WHERE ${scopeWhere}
                ORDER BY o.created_at DESC
                LIMIT 200
            `, scopeParams),
            db.query(`
                SELECT od.id AS order_detail_id, od.order_id, m.name, od.size_name, od.quantity, od.unit_price, od.note
                FROM order_details od
                JOIN menu_items m ON od.menu_item_id = m.id
                JOIN orders o ON od.order_id = o.id
                WHERE ${scopeWhere}
            `, scopeParams),
            db.query(`
                SELECT od.order_id, od.id AS od_id, t.name, odt.quantity, odt.unit_price
                FROM order_detail_toppings odt
                JOIN toppings t ON odt.topping_id = t.id
                JOIN order_details od ON odt.order_detail_id = od.id
                JOIN orders o ON od.order_id = o.id
                WHERE ${scopeWhere}
            `, scopeParams)
        ]);

        const detailsByOrder = assembleOrderDetails(details, toppings);
        const totalCups = details.reduce((s, d) => s + (parseInt(d.quantity, 10) || 0), 0);
        let revenue = 0;
        let cashRevenue = 0;
        let transferRevenue = 0;

        const formattedOrders = orders.map(o => {
            const totalAmt = parseFloat(o.total_amount) || 0;
            revenue += totalAmt;
            if ((o.payment_method || 'cash') === 'transfer') {
                transferRevenue += totalAmt;
            } else {
                cashRevenue += totalAmt;
            }
            return {
                id: o.id,
                branch_id: o.branch_id,
                branch_code: o.branch_code || `CN${o.branch_id}`,
                branch_name: o.branch_name || '',
                time: o.time,
                subtotal_amount: o.subtotal_amount !== null ? parseFloat(o.subtotal_amount) : totalAmt,
                discount_amount: parseFloat(o.discount_amount) || 0,
                total_amount: totalAmt,
                payment_method: o.payment_method || 'cash',
                order_note: o.order_note || '',
                items: detailsByOrder[o.id] || []
            };
        });

        res.json({
            restricted: false,
            scope,
            branch_id: validBranchId,
            attendance_id: null,
            checkin_at: null,
            summary: {
                total_orders: formattedOrders.length,
                total_cups: totalCups,
                revenue,
                cash_revenue: cashRevenue,
                transfer_revenue: transferRevenue
            },
            orders: formattedOrders
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};
