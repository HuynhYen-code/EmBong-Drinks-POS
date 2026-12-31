const db = require('../config/db');
const { ensureExpensesColumns } = require('../config/autoMigrate');
const { getVietnamDateStr } = require('../utils/dateHelper');
const { normalizeFundingSource } = require('../utils/expenseCategories');

// Lấy danh sách các khoản chi (theo ngày / tháng / chi nhánh)
exports.getAll = async (req, res) => {
    const { date, month, branch_id } = req.query;
    try {
        await ensureExpensesColumns();
        let query = `
            SELECT e.id, e.branch_id, b.code as branch_code, b.name as branch_name,
                   e.employee_id, emp.full_name as employee_name, e.attendance_id,
                   DATE_FORMAT(e.date, "%Y-%m-%d") as date,
                   e.category, e.amount, e.description,
                   COALESCE(e.funding_source, 'cash_drawer') as funding_source,
                   DATE_FORMAT(e.created_at, "%H:%i:%s") as time
            FROM expenses e
            LEFT JOIN branches b ON e.branch_id = b.id
            LEFT JOIN employees emp ON e.employee_id = emp.id
            WHERE 1=1
        `;
        const params = [];

        if (branch_id && branch_id !== 'all') {
            query += ' AND e.branch_id = ?';
            params.push(parseInt(branch_id, 10) || 1);
        }
        if (date) {
            query += ' AND e.date = ?';
            params.push(date);
        } else if (month) {
            query += ' AND DATE_FORMAT(e.date, "%Y-%m") = ?';
            params.push(month);
        }

        query += ' ORDER BY e.date DESC, e.id DESC';

        const [rows] = await db.query(query, params);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

// Tạo khoản chi mới lấy từ két
exports.create = async (req, res) => {
    const { date, category, amount, description, branch_id, employee_id, attendance_id, funding_source } = req.body;

    if (!category || !amount || parseFloat(amount) <= 0) {
        return res.status(400).json({ error: 'Danh mục và số tiền lớn hơn 0 là bắt buộc' });
    }
    if (branch_id === 'all') {
        return res.status(400).json({ error: 'Vui lòng chọn 1 chi nhánh cụ thể cho khoản chi' });
    }

    const validBranchId = Math.max(1, parseInt(branch_id, 10) || 1);
    const expenseDate = date || getVietnamDateStr();
    const cleanFundingSource = normalizeFundingSource(funding_source);

    try {
        await ensureExpensesColumns();
        const [result] = await db.query(
            'INSERT INTO expenses (branch_id, employee_id, attendance_id, date, category, amount, description, funding_source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [
                validBranchId,
                employee_id ? parseInt(employee_id, 10) : null,
                attendance_id ? parseInt(attendance_id, 10) : null,
                expenseDate,
                category,
                parseFloat(amount),
                description || '',
                cleanFundingSource
            ]
        );

        res.status(201).json({
            id: result.insertId,
            branch_id: validBranchId,
            date: expenseDate,
            category,
            amount: parseFloat(amount),
            description: description || '',
            funding_source: cleanFundingSource,
            message: 'Đã thêm khoản chi thành công'
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

// Sửa khoản chi
exports.update = async (req, res) => {
    const { id } = req.params;
    const { category, amount, description, date, branch_id, funding_source } = req.body;

    if (!category || !amount || parseFloat(amount) <= 0) {
        return res.status(400).json({ error: 'Danh mục và số tiền hợp lệ là bắt buộc' });
    }

    try {
        await ensureExpensesColumns();
        const sets = ['category = ?', 'amount = ?', 'description = ?'];
        const params = [category, parseFloat(amount), description || ''];

        if (date) {
            sets.push('date = ?');
            params.push(date);
        }
        if (branch_id && branch_id !== 'all') {
            sets.push('branch_id = ?');
            params.push(Math.max(1, parseInt(branch_id, 10) || 1));
        }
        if (funding_source !== undefined && funding_source !== null && funding_source !== '') {
            sets.push('funding_source = ?');
            params.push(normalizeFundingSource(funding_source));
        }

        params.push(id);
        await db.query(`UPDATE expenses SET ${sets.join(', ')} WHERE id = ?`, params);
        res.json({ message: 'Đã cập nhật khoản chi thành công' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

// Xóa khoản chi
exports.delete = async (req, res) => {
    const { id } = req.params;
    try {
        await db.query('DELETE FROM expenses WHERE id = ?', [id]);
        res.json({ message: 'Đã xóa khoản chi thành công' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};
