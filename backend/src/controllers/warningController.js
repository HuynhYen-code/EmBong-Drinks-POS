const db = require('../config/db');
const { getVietnamDateStr, getVietnamDateTimeStr } = require('../utils/dateHelper');
const { ensureWarningsTable } = require('../config/autoMigrate');
const { getRawSettings } = require('./settingsController');
const { sendWarningTelegramNotification, WARNING_CATEGORY_LABELS_VI } = require('../utils/telegramNotifier');

const VALID_CATEGORIES = new Set(Object.keys(WARNING_CATEGORY_LABELS_VI));

function formatWarningRow(row) {
    if (!row) return null;
    return {
        ...row,
        fine_amount: parseFloat(row.fine_amount) || 0
    };
}

exports.listAdmin = async (req, res) => {
    const { employee_id, severity, acknowledged, from, to } = req.query;
    try {
        await ensureWarningsTable().catch(() => {});
        let sql = `
            SELECT ew.*,
                   DATE_FORMAT(ew.incident_date, '%Y-%m-%d') as incident_date,
                   DATE_FORMAT(ew.acknowledged_at, '%Y-%m-%d %H:%i:%s') as acknowledged_at,
                   DATE_FORMAT(ew.created_at, '%Y-%m-%d %H:%i:%s') as created_at,
                   e.full_name as employee_name, e.phone as employee_phone,
                   b.code as branch_code, b.name as branch_name
            FROM employee_warnings ew
            JOIN employees e ON ew.employee_id = e.id
            LEFT JOIN branches b ON ew.branch_id = b.id
            WHERE 1=1
        `;
        const params = [];

        if (employee_id && employee_id !== 'all') {
            sql += ' AND ew.employee_id = ?';
            params.push(parseInt(employee_id, 10));
        }
        if (severity && severity !== 'all') {
            sql += ' AND ew.severity = ?';
            params.push(severity);
        }
        if (acknowledged === 'yes') {
            sql += ' AND ew.acknowledged_at IS NOT NULL';
        } else if (acknowledged === 'no') {
            sql += ' AND ew.acknowledged_at IS NULL';
        }
        if (from) {
            sql += ' AND ew.incident_date >= ?';
            params.push(from);
        }
        if (to) {
            sql += ' AND ew.incident_date <= ?';
            params.push(to);
        }

        sql += ' ORDER BY ew.id DESC LIMIT 200';
        const [rows] = await db.query(sql, params);
        res.json(rows.map(formatWarningRow));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.create = async (req, res) => {
    const {
        employee_id,
        branch_id,
        category,
        severity,
        title,
        description,
        incident_date,
        fine_amount,
        auto_deduct_payroll
    } = req.body || {};

    const empId = parseInt(employee_id, 10);
    const cleanTitle = String(title || '').trim().slice(0, 200);
    if (!empId || !cleanTitle) {
        return res.status(400).json({ error: 'Vui lòng chọn nhân viên và nhập tiêu đề biên bản!' });
    }

    try {
        await ensureWarningsTable().catch(() => {});
        const [empRows] = await db.query(
            'SELECT id, primary_branch_id, full_name, phone FROM employees WHERE id = ? LIMIT 1',
            [empId]
        );
        if (empRows.length === 0) {
            return res.status(404).json({ error: 'Không tìm thấy nhân viên' });
        }
        const emp = empRows[0];

        const validSeverity = severity === 'fine' ? 'fine' : 'warning';
        const validCategory = VALID_CATEGORIES.has(category) ? category : 'general';
        const cleanDesc = String(description || '').trim();
        const validDate = incident_date || getVietnamDateStr();
        const parsedBranch = parseInt(branch_id, 10);
        const branchIdVal = parsedBranch > 0 ? parsedBranch : (emp.primary_branch_id || null);
        const fineAmt = validSeverity === 'fine' ? Math.max(0, Math.round(parseFloat(fine_amount) || 0)) : 0;

        let payrollAdjustmentId = null;
        if (validSeverity === 'fine' && fineAmt > 0 && auto_deduct_payroll !== false) {
            const adjReason = `[Biên bản] ${cleanTitle}`.slice(0, 250);
            const [adjRes] = await db.query(
                `INSERT INTO payroll_adjustments (employee_id, branch_id, adjustment_date, type, amount, reason)
                 VALUES (?, ?, ?, 'deduction', ?, ?)`,
                [empId, branchIdVal, validDate, fineAmt, adjReason]
            );
            payrollAdjustmentId = adjRes.insertId;
        }

        const [insertRes] = await db.query(
            `INSERT INTO employee_warnings
                (employee_id, branch_id, category, severity, title, description, incident_date, fine_amount, payroll_adjustment_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [empId, branchIdVal, validCategory, validSeverity, cleanTitle, cleanDesc, validDate, fineAmt, payrollAdjustmentId]
        );

        const [createdRows] = await db.query(
            `SELECT ew.*,
                    DATE_FORMAT(ew.incident_date, '%Y-%m-%d') as incident_date,
                    DATE_FORMAT(ew.acknowledged_at, '%Y-%m-%d %H:%i:%s') as acknowledged_at,
                    DATE_FORMAT(ew.created_at, '%Y-%m-%d %H:%i:%s') as created_at,
                    e.full_name as employee_name, e.phone as employee_phone,
                    b.code as branch_code, b.name as branch_name
             FROM employee_warnings ew
             JOIN employees e ON ew.employee_id = e.id
             LEFT JOIN branches b ON ew.branch_id = b.id
             WHERE ew.id = ? LIMIT 1`,
            [insertRes.insertId]
        );
        const created = formatWarningRow(createdRows[0]);

        let tgResult = { sent: 0 };
        try {
            const settings = await getRawSettings();
            tgResult = await sendWarningTelegramNotification({
                warning: created,
                employee: emp,
                branch: created ? { code: created.branch_code, name: created.branch_name } : null,
                settings
            });
        } catch (tgErr) {
            console.warn('[Warning Telegram Notify]', tgErr.message);
        }

        res.status(201).json({
            warning: created,
            telegram_sent: Boolean(tgResult && tgResult.sent > 0),
            message: validSeverity === 'fine' && payrollAdjustmentId
                ? 'Đã lập biên bản phạt & tự động trừ vào bảng lương!'
                : 'Đã gửi biên bản cho nhân viên!'
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.remove = async (req, res) => {
    const { id } = req.params;
    try {
        await ensureWarningsTable().catch(() => {});
        const [rows] = await db.query(
            'SELECT id, payroll_adjustment_id FROM employee_warnings WHERE id = ? LIMIT 1',
            [id]
        );
        if (rows.length === 0) {
            return res.status(404).json({ error: 'Không tìm thấy biên bản' });
        }
        const warning = rows[0];
        if (warning.payroll_adjustment_id) {
            await db.query('DELETE FROM payroll_adjustments WHERE id = ?', [warning.payroll_adjustment_id]).catch(() => {});
        }
        await db.query('DELETE FROM employee_warnings WHERE id = ?', [id]);
        res.json({ message: 'Đã xóa biên bản!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.getMyWarnings = async (req, res) => {
    try {
        await ensureWarningsTable().catch(() => {});
        const [rows] = await db.query(
            `SELECT ew.*,
                    DATE_FORMAT(ew.incident_date, '%Y-%m-%d') as incident_date,
                    DATE_FORMAT(ew.acknowledged_at, '%Y-%m-%d %H:%i:%s') as acknowledged_at,
                    DATE_FORMAT(ew.created_at, '%Y-%m-%d %H:%i:%s') as created_at,
                    b.code as branch_code, b.name as branch_name
             FROM employee_warnings ew
             LEFT JOIN branches b ON ew.branch_id = b.id
             WHERE ew.employee_id = ?
             ORDER BY ew.id DESC LIMIT 100`,
            [req.employee.id]
        );
        const items = rows.map(formatWarningRow);
        const unacknowledgedCount = items.filter(w => !w.acknowledged_at).length;
        res.json({ items, unacknowledged_count: unacknowledgedCount });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.acknowledge = async (req, res) => {
    const { id } = req.params;
    const { employee_reply } = req.body || {};
    try {
        await ensureWarningsTable().catch(() => {});
        const [rows] = await db.query(
            'SELECT id, employee_id, acknowledged_at FROM employee_warnings WHERE id = ? AND employee_id = ? LIMIT 1',
            [id, req.employee.id]
        );
        if (rows.length === 0) {
            return res.status(404).json({ error: 'Không tìm thấy biên bản của bạn' });
        }

        const nowStr = getVietnamDateTimeStr();
        const cleanReply = String(employee_reply || '').trim().slice(0, 1000);
        await db.query(
            `UPDATE employee_warnings
             SET acknowledged_at = COALESCE(acknowledged_at, ?),
                 employee_reply = CASE WHEN ? <> '' THEN ? ELSE employee_reply END
             WHERE id = ? AND employee_id = ?`,
            [nowStr, cleanReply, cleanReply, id, req.employee.id]
        );

        const [updatedRows] = await db.query(
            `SELECT ew.*,
                    DATE_FORMAT(ew.incident_date, '%Y-%m-%d') as incident_date,
                    DATE_FORMAT(ew.acknowledged_at, '%Y-%m-%d %H:%i:%s') as acknowledged_at,
                    DATE_FORMAT(ew.created_at, '%Y-%m-%d %H:%i:%s') as created_at,
                    b.code as branch_code, b.name as branch_name
             FROM employee_warnings ew
             LEFT JOIN branches b ON ew.branch_id = b.id
             WHERE ew.id = ? LIMIT 1`,
            [id]
        );

        res.json({
            warning: formatWarningRow(updatedRows[0]),
            message: 'Đã xác nhận đã đọc biên bản!'
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};
