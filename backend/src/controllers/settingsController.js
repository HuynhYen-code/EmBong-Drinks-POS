const db = require('../config/db');
const { getCache, setCache, invalidateCache, clearAllCache } = require('../utils/cache');
const { verifyPin } = require('../utils/authToken');
const { getVietnamDateStr, formatDateVN } = require('../utils/dateHelper');

const DEFAULT_SETTINGS = {
    bank_bin: '',
    bank_short_name: 'MBBank',
    account_no: '',
    account_name: '',
    shop_name: 'Em Bông',
    custom_categories: '[]',
    rate_probation: '17000',
    rate_official: '18000',
    rate_manager: '22000',
    probation_target_shifts: '7',
    shift_open_prep_minutes: '15',
    shift_grace_minutes: '15',
    shift_early_window_minutes: '60',
    cup_small_keywords: '700',
    cup_large_keywords: '1000',
    checklist_items: JSON.stringify([
        'Bao bì / Ly / Ống hút / Túi',
        'Cốt rau má',
        'Topping các loại',
        'Cốt trà',
        'Sữa tươi',
        'Sữa đặc',
        'Đường / Siro',
        'Đá bi',
        'Vệ sinh quầy & Bàn ghế'
    ]),
    telegram_bot_token: '',
    telegram_chat_id: ''
};

const BLOCKED_SETTING_KEYS = new Set(['schema_migration_version', 'admin_password_hash']);

async function getRawSettings() {
    const cached = getCache('settings_raw');
    if (cached) return cached;

    const [rows] = await db.query('SELECT setting_key, setting_value FROM shop_settings');
    const result = { ...DEFAULT_SETTINGS };
    for (const r of rows) {
        if (!BLOCKED_SETTING_KEYS.has(r.setting_key)) {
            result[r.setting_key] = r.setting_value;
        }
    }
    return setCache('settings_raw', result, 600000);
}

exports.getRawSettings = getRawSettings;

exports.getSettings = async (req, res) => {
    try {
        const raw = await getRawSettings();
        const safeResult = { ...raw };
        safeResult.has_telegram_token = Boolean(safeResult.telegram_bot_token);
        delete safeResult.telegram_bot_token;
        res.json(safeResult);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.getAdminSettings = async (req, res) => {
    try {
        const raw = await getRawSettings();
        res.json({ ...raw });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.updateSettings = async (req, res) => {
    const payload = req.body || {};
    const keys = Object.keys(payload).filter(k => !BLOCKED_SETTING_KEYS.has(k));
    if (keys.length === 0) {
        return res.json({ message: 'Không có thay đổi' });
    }

    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        for (const key of keys) {
            const rawVal = payload[key];
            const strVal = typeof rawVal === 'object' && rawVal !== null ? JSON.stringify(rawVal) : String(rawVal ?? '');
            await connection.query(
                `INSERT INTO shop_settings (setting_key, setting_value)
                 VALUES (?, ?)
                 ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
                [key.slice(0, 100), strVal]
            );
        }
        await connection.commit();
        connection.release();
        invalidateCache('settings_raw', 'settings_all');
        res.json({ message: 'Đã lưu cấu hình cửa hàng thành công' });
    } catch (err) {
        await connection.rollback();
        connection.release();
        res.status(500).json({ error: err.message });
    }
};

exports.cleanupTestData = async (req, res) => {
    const {
        password,
        confirm_text,
        target_date,
        delete_orders = true,
        delete_attendances = true,
        availability_scope = 'all',
        schedule_scope = 'all',
        delete_cash_and_expenses = true,
        delete_payroll = true
    } = req.body || {};

    if (!password) {
        return res.status(400).json({ error: 'Vui lòng nhập mật khẩu Chủ quán để xác thực' });
    }
    if (String(confirm_text || '').trim().toUpperCase() !== 'XOA') {
        return res.status(400).json({ error: 'Vui lòng nhập chính xác chữ XOA để xác nhận xóa dữ liệu test' });
    }

    const targetDate = target_date ? String(target_date).trim() : getVietnamDateStr();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
        return res.status(400).json({ error: 'Ngày cần dọn không hợp lệ (YYYY-MM-DD)' });
    }

    const validScopes = new Set(['all', 'today', 'none']);
    const availScope = validScopes.has(availability_scope) ? availability_scope : 'all';
    const schedScope = validScopes.has(schedule_scope) ? schedule_scope : 'all';

    try {
        const [pwRows] = await db.query(
            "SELECT setting_value FROM shop_settings WHERE setting_key = 'admin_password_hash' LIMIT 1"
        );
        let pwValid = false;
        if (pwRows.length > 0 && pwRows[0].setting_value) {
            pwValid = verifyPin(password, pwRows[0].setting_value);
        } else {
            const envPass = process.env.ADMIN_PASSWORD || 'embong123';
            pwValid = String(password) === String(envPass);
        }
        if (!pwValid) {
            return res.status(401).json({ error: 'Mật khẩu Chủ quán không đúng!' });
        }

        const dayStart = `${targetDate} 00:00:00`;
        const dayEnd = `${targetDate} 23:59:59`;
        const deleted = {
            orders: 0,
            attendances: 0,
            availability: 0,
            schedules: 0,
            expenses: 0,
            daily_cash: 0,
            payroll_adjustments: 0,
            payroll_payments: 0
        };

        const connection = await db.getConnection();
        try {
            await connection.beginTransaction();

            // 1. Hóa đơn bán hàng trong ngày cần dọn (bảo toàn 100% các ngày trước)
            if (delete_orders) {
                const [ordRows] = await connection.query(
                    'SELECT id FROM orders WHERE created_at >= ? AND created_at <= ?',
                    [dayStart, dayEnd]
                );
                if (ordRows.length > 0) {
                    const ordIds = ordRows.map(r => r.id);
                    const ordPlaceholders = ordIds.map(() => '?').join(',');
                    const [detRows] = await connection.query(
                        `SELECT id FROM order_details WHERE order_id IN (${ordPlaceholders})`,
                        ordIds
                    );
                    if (detRows.length > 0) {
                        const detIds = detRows.map(r => r.id);
                        const detPlaceholders = detIds.map(() => '?').join(',');
                        await connection.query(
                            `DELETE FROM order_detail_toppings WHERE order_detail_id IN (${detPlaceholders})`,
                            detIds
                        );
                        await connection.query(
                            `DELETE FROM order_details WHERE id IN (${detPlaceholders})`,
                            detIds
                        );
                    }
                    const [delOrd] = await connection.query(
                        `DELETE FROM orders WHERE id IN (${ordPlaceholders})`,
                        ordIds
                    );
                    deleted.orders = delOrd.affectedRows || 0;
                }
            }

            // 2. Chấm công & báo cáo ca
            if (delete_attendances) {
                await connection.query(
                    `UPDATE orders o
                     JOIN shift_attendances sa ON o.attendance_id = sa.id
                     SET o.attendance_id = NULL
                     WHERE sa.work_date = ? OR (sa.created_at >= ? AND sa.created_at <= ?)`,
                    [targetDate, dayStart, dayEnd]
                );
                await connection.query(
                    `UPDATE expenses ex
                     JOIN shift_attendances sa ON ex.attendance_id = sa.id
                     SET ex.attendance_id = NULL
                     WHERE sa.work_date = ? OR (sa.created_at >= ? AND sa.created_at <= ?)`,
                    [targetDate, dayStart, dayEnd]
                );
                const [delAtt] = await connection.query(
                    'DELETE FROM shift_attendances WHERE work_date = ? OR (created_at >= ? AND created_at <= ?)',
                    [targetDate, dayStart, dayEnd]
                );
                deleted.attendances = delAtt.affectedRows || 0;
            }

            // 3. Đăng ký lịch rảnh
            if (availScope === 'all') {
                const [delAvail] = await connection.query('DELETE FROM employee_availability');
                deleted.availability = delAvail.affectedRows || 0;
            } else if (availScope === 'today') {
                const [delAvail] = await connection.query(
                    'DELETE FROM employee_availability WHERE created_at >= ? AND created_at <= ?',
                    [dayStart, dayEnd]
                );
                deleted.availability = delAvail.affectedRows || 0;
            }

            // 4. Lịch phân ca
            if (schedScope === 'all') {
                const [delSched] = await connection.query('DELETE FROM shift_schedules');
                deleted.schedules = delSched.affectedRows || 0;
            } else if (schedScope === 'today') {
                const [delSched] = await connection.query(
                    'DELETE FROM shift_schedules WHERE work_date = ? OR (created_at >= ? AND created_at <= ?)',
                    [targetDate, dayStart, dayEnd]
                );
                deleted.schedules = delSched.affectedRows || 0;
            }

            // 5. Thu chi & Két tiền ngày
            if (delete_cash_and_expenses) {
                const [delExp] = await connection.query('DELETE FROM expenses WHERE date = ?', [targetDate]);
                const [delCash] = await connection.query('DELETE FROM daily_cash WHERE date = ?', [targetDate]);
                deleted.expenses = delExp.affectedRows || 0;
                deleted.daily_cash = delCash.affectedRows || 0;
            }

            // 6. Điều chỉnh & Thanh toán lương thử nghiệm
            if (delete_payroll) {
                const [delAdj] = await connection.query(
                    'DELETE FROM payroll_adjustments WHERE adjustment_date = ? OR (created_at >= ? AND created_at <= ?)',
                    [targetDate, dayStart, dayEnd]
                );
                const [delPay] = await connection.query(
                    'DELETE FROM payroll_payments WHERE created_at >= ? AND created_at <= ?',
                    [dayStart, dayEnd]
                );
                deleted.payroll_adjustments = delAdj.affectedRows || 0;
                deleted.payroll_payments = delPay.affectedRows || 0;
            }

            await connection.commit();
        } catch (txErr) {
            await connection.rollback();
            throw txErr;
        } finally {
            connection.release();
        }

        clearAllCache();

        res.json({
            target_date: targetDate,
            deleted,
            message: `Đã dọn dữ liệu test ngày ${formatDateVN(targetDate)} thành công! Danh sách nhân viên và thực đơn được giữ nguyên.`
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};
