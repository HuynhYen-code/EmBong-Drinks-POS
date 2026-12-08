const db = require('../config/db');
const { hashPin, verifyPin, signToken } = require('../utils/authToken');
const { getVietnamDateStr, getVietnamDateTimeStr, getVietnamDateTimeDisplay } = require('../utils/dateHelper');
const { parseAuth } = require('../middleware/auth');
const { invalidateCache } = require('../utils/cache');

function normalizePhone(phone) {
    return String(phone || '').replace(/[\s.\-()]/g, '').trim();
}

exports.adminLogin = async (req, res) => {
    const { password } = req.body || {};
    if (!password) {
        return res.status(400).json({ error: 'Vui lòng nhập mật khẩu quản trị' });
    }

    try {
        const [rows] = await db.query(
            "SELECT setting_value FROM shop_settings WHERE setting_key = 'admin_password_hash' LIMIT 1"
        );
        let isValid = false;
        if (rows.length > 0 && rows[0].setting_value) {
            isValid = verifyPin(password, rows[0].setting_value);
        } else {
            const envPass = process.env.ADMIN_PASSWORD || 'embong123';
            isValid = String(password) === String(envPass);
        }

        if (!isValid) {
            return res.status(401).json({ error: 'Mật khẩu quản trị không đúng!' });
        }

        const token = signToken({ role: 'admin' });
        res.json({
            token,
            user: { role: 'admin', name: 'Chủ Quán Em Bông' }
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.changeAdminPassword = async (req, res) => {
    const { current_password, new_password } = req.body || {};
    if (!new_password || String(new_password).trim().length < 4) {
        return res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 4 ký tự' });
    }

    try {
        const [rows] = await db.query(
            "SELECT setting_value FROM shop_settings WHERE setting_key = 'admin_password_hash' LIMIT 1"
        );
        let curValid = false;
        if (rows.length > 0 && rows[0].setting_value) {
            curValid = verifyPin(current_password, rows[0].setting_value);
        } else {
            const envPass = process.env.ADMIN_PASSWORD || 'embong123';
            curValid = String(current_password || '') === String(envPass);
        }

        if (!curValid) {
            return res.status(400).json({ error: 'Mật khẩu hiện tại không đúng' });
        }

        const hashed = hashPin(String(new_password).trim());
        await db.query(
            `INSERT INTO shop_settings (setting_key, setting_value)
             VALUES ('admin_password_hash', ?)
             ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
            [hashed]
        );
        invalidateCache('settings_raw');
        res.json({ message: 'Đã đổi mật khẩu quản trị thành công!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.staffLogin = async (req, res) => {
    const cleanPhone = normalizePhone(req.body?.phone);
    const rawPin = String(req.body?.pin || '').trim();

    if (!cleanPhone || !rawPin) {
        return res.status(400).json({ error: 'Vui lòng nhập đầy đủ Số điện thoại và Mã PIN' });
    }

    try {
        const [rows] = await db.query(
            `SELECT e.*, b.code as primary_branch_code, b.name as primary_branch_name
             FROM employees e
             LEFT JOIN branches b ON e.primary_branch_id = b.id
             WHERE e.phone = ? LIMIT 1`,
            [cleanPhone]
        );

        if (rows.length === 0) {
            return res.status(401).json({ error: 'Số điện thoại chưa được đăng ký trên hệ thống' });
        }

        const emp = rows[0];
        if (emp.employment_status === 'resigned') {
            return res.status(403).json({ error: 'Tài khoản này đã ngừng làm việc' });
        }

        if (!verifyPin(rawPin, emp.pin_hash)) {
            return res.status(401).json({ error: 'Mã PIN không đúng!' });
        }

        const token = signToken({
            role: 'staff',
            employee_id: emp.id
        });

        delete emp.pin_hash;
        res.json({
            token,
            employee: emp
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.me = async (req, res) => {
    const payload = parseAuth(req);
    if (!payload) {
        return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn' });
    }

    if (payload.role === 'admin') {
        return res.json({ role: 'admin', user: { role: 'admin', name: 'Chủ Quán Em Bông' } });
    }

    if (payload.role === 'staff' && payload.employee_id) {
        try {
            const [rows] = await db.query(
                `SELECT e.id, e.full_name, e.phone, e.role, e.employment_status, e.primary_branch_id,
                        e.hourly_rate, e.probation_target_shifts, e.bank_bin, e.bank_short_name,
                        e.bank_account_no, e.bank_account_name, e.start_date,
                        b.code as primary_branch_code, b.name as primary_branch_name
                 FROM employees e
                 LEFT JOIN branches b ON e.primary_branch_id = b.id
                 WHERE e.id = ? LIMIT 1`,
                [payload.employee_id]
            );
            if (rows.length === 0 || rows[0].employment_status === 'resigned') {
                return res.status(401).json({ error: 'Tài khoản nhân viên không còn hoạt động' });
            }
            return res.json({ role: 'staff', employee: rows[0] });
        } catch (err) {
            return res.status(500).json({ error: err.message });
        }
    }

    res.status(401).json({ error: 'Token không hợp lệ' });
};

exports.getServerTime = (req, res) => {
    res.json({
        date: getVietnamDateStr(),
        datetime: getVietnamDateTimeStr(),
        display: getVietnamDateTimeDisplay(),
        timezone: 'UTC+7'
    });
};
