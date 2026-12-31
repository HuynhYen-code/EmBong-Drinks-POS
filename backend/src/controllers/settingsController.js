const db = require('../config/db');
const { getCache, setCache, invalidateCache } = require('../utils/cache');
const { DEFAULT_KPI_RULES } = require('../utils/kpiHelper');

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
    kpi_rules: JSON.stringify(DEFAULT_KPI_RULES),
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
