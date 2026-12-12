const db = require('../config/db');
const { getCache, setCache, invalidateCache } = require('../utils/cache');
const { parseBranchShiftTimes, attachBranchTimes } = require('../utils/dateHelper');
const { ensureShiftTemplatesColumns } = require('../config/autoMigrate');

exports.getBranches = async (req, res) => {
    try {
        const includeInactive = req.query.include_inactive === '1';
        const cacheKey = includeInactive ? 'branches_all_inc_inactive' : 'branches_all';
        const cached = getCache(cacheKey);
        if (cached) return res.json(cached);

        const sql = includeInactive
            ? 'SELECT * FROM branches ORDER BY id ASC'
            : 'SELECT * FROM branches WHERE is_active = 1 ORDER BY id ASC';
        const [rows] = await db.query(sql);
        setCache(cacheKey, rows, 300000);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.createBranch = async (req, res) => {
    const {
        code, name, address, latitude, longitude,
        geofence_radius_m, strict_geofence,
        bank_bin, bank_short_name, account_no, account_name
    } = req.body || {};

    if (!code || !name) {
        return res.status(400).json({ error: 'Mã chi nhánh và tên chi nhánh là bắt buộc' });
    }

    try {
        const lat = latitude !== null && latitude !== undefined && latitude !== '' ? Number(latitude) : null;
        const lng = longitude !== null && longitude !== undefined && longitude !== '' ? Number(longitude) : null;
        const radius = Math.max(20, parseInt(geofence_radius_m, 10) || 150);

        const [result] = await db.query(
            `INSERT INTO branches (
                code, name, address, latitude, longitude, geofence_radius_m, strict_geofence,
                bank_bin, bank_short_name, account_no, account_name, is_active
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
            [
                String(code).trim().toUpperCase().slice(0, 20),
                String(name).trim().slice(0, 100),
                String(address || '').trim().slice(0, 255),
                Number.isFinite(lat) ? lat : null,
                Number.isFinite(lng) ? lng : null,
                radius,
                strict_geofence ? 1 : 0,
                String(bank_bin || '').trim(),
                String(bank_short_name || '').trim(),
                String(account_no || '').trim(),
                String(account_name || '').trim().toUpperCase()
            ]
        );
        invalidateCache('branches_all', 'branches_all_inc_inactive');
        res.status(201).json({ id: result.insertId, message: 'Đã thêm chi nhánh thành công' });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ error: 'Mã chi nhánh đã tồn tại' });
        }
        res.status(500).json({ error: err.message });
    }
};

exports.updateBranch = async (req, res) => {
    const { id } = req.params;
    const {
        code, name, address, latitude, longitude,
        geofence_radius_m, strict_geofence,
        bank_bin, bank_short_name, account_no, account_name, is_active
    } = req.body || {};

    if (!name) {
        return res.status(400).json({ error: 'Tên chi nhánh không được để trống' });
    }

    try {
        const lat = latitude !== null && latitude !== undefined && latitude !== '' ? Number(latitude) : null;
        const lng = longitude !== null && longitude !== undefined && longitude !== '' ? Number(longitude) : null;
        const radius = Math.max(20, parseInt(geofence_radius_m, 10) || 150);

        await db.query(
            `UPDATE branches
             SET code = COALESCE(NULLIF(?, ''), code),
                 name = ?,
                 address = ?,
                 latitude = ?,
                 longitude = ?,
                 geofence_radius_m = ?,
                 strict_geofence = ?,
                 bank_bin = ?,
                 bank_short_name = ?,
                 account_no = ?,
                 account_name = ?,
                 is_active = ?
             WHERE id = ?`,
            [
                code ? String(code).trim().toUpperCase().slice(0, 20) : '',
                String(name).trim().slice(0, 100),
                String(address || '').trim().slice(0, 255),
                Number.isFinite(lat) ? lat : null,
                Number.isFinite(lng) ? lng : null,
                radius,
                strict_geofence ? 1 : 0,
                String(bank_bin || '').trim(),
                String(bank_short_name || '').trim(),
                String(account_no || '').trim(),
                String(account_name || '').trim().toUpperCase(),
                is_active === 0 || is_active === false ? 0 : 1,
                id
            ]
        );
        invalidateCache('branches_all', 'branches_all_inc_inactive');
        res.json({ message: 'Đã cập nhật thông tin chi nhánh' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.getShiftTemplates = async (req, res) => {
    try {
        const includeInactive = req.query.include_inactive === '1';
        const cacheKey = includeInactive ? 'shift_templates_inc_inactive' : 'shift_templates_all';
        const cached = getCache(cacheKey);
        if (cached) return res.json(cached);

        const sql = includeInactive
            ? 'SELECT * FROM shift_templates ORDER BY sort_order ASC, id ASC'
            : 'SELECT * FROM shift_templates WHERE is_active = 1 ORDER BY sort_order ASC, id ASC';
        const [rows] = await db.query(sql);
        const formatted = rows.map(attachBranchTimes);
        setCache(cacheKey, formatted, 300000);
        res.json(formatted);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.createShiftTemplate = async (req, res) => {
    const { code, name, start_time, end_time, default_required_staff, sort_order, branch_times } = req.body || {};
    if (!name || !start_time || !end_time) {
        return res.status(400).json({ error: 'Vui lòng nhập tên ca, giờ bắt đầu và giờ kết thúc' });
    }

    try {
        await ensureShiftTemplatesColumns();
        const cleanBranchTimes = parseBranchShiftTimes(branch_times);
        const branchTimesJson = Object.keys(cleanBranchTimes).length > 0 ? JSON.stringify(cleanBranchTimes) : null;

        const [result] = await db.query(
            `INSERT INTO shift_templates (code, name, start_time, end_time, default_required_staff, branch_times_json, sort_order, is_active)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
            [
                String(code || name.slice(0, 2)).trim().toUpperCase().slice(0, 20),
                String(name).trim().slice(0, 80),
                String(start_time).trim().slice(0, 10),
                String(end_time).trim().slice(0, 10),
                Math.max(1, parseInt(default_required_staff, 10) || 1),
                branchTimesJson,
                parseInt(sort_order, 10) || 1
            ]
        );
        invalidateCache('shift_templates_all', 'shift_templates_inc_inactive');
        res.status(201).json({ id: result.insertId, message: 'Đã thêm khung ca mới' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.updateShiftTemplate = async (req, res) => {
    const { id } = req.params;
    const { code, name, start_time, end_time, default_required_staff, sort_order, is_active, branch_times } = req.body || {};
    if (!name || !start_time || !end_time) {
        return res.status(400).json({ error: 'Tên ca và khung giờ là bắt buộc' });
    }

    try {
        await ensureShiftTemplatesColumns();
        const cleanBranchTimes = parseBranchShiftTimes(branch_times);
        const branchTimesJson = Object.keys(cleanBranchTimes).length > 0 ? JSON.stringify(cleanBranchTimes) : null;

        await db.query(
            `UPDATE shift_templates
             SET code = ?, name = ?, start_time = ?, end_time = ?,
                 default_required_staff = ?, branch_times_json = ?, sort_order = ?, is_active = ?
             WHERE id = ?`,
            [
                String(code || name.slice(0, 2)).trim().toUpperCase().slice(0, 20),
                String(name).trim().slice(0, 80),
                String(start_time).trim().slice(0, 10),
                String(end_time).trim().slice(0, 10),
                Math.max(1, parseInt(default_required_staff, 10) || 1),
                branchTimesJson,
                parseInt(sort_order, 10) || 1,
                is_active === 0 || is_active === false ? 0 : 1,
                id
            ]
        );
        invalidateCache('shift_templates_all', 'shift_templates_inc_inactive');
        res.json({ message: 'Đã cập nhật khung ca' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.deleteShiftTemplate = async (req, res) => {
    const { id } = req.params;
    try {
        await db.query('UPDATE shift_templates SET is_active = 0 WHERE id = ?', [id]);
        invalidateCache('shift_templates_all', 'shift_templates_inc_inactive');
        res.json({ message: 'Đã ẩn khung ca thành công' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.testTelegram = async (req, res) => {
    try {
        let token = String(req.body?.telegram_bot_token || '').trim();
        let rawChats = String(req.body?.telegram_chat_id || '').trim();

        if (!token || !rawChats) {
            const [rows] = await db.query(
                "SELECT setting_key, setting_value FROM shop_settings WHERE setting_key IN ('telegram_bot_token', 'telegram_chat_id')"
            );
            for (const r of rows) {
                if (r.setting_key === 'telegram_bot_token' && !token) token = r.setting_value || '';
                if (r.setting_key === 'telegram_chat_id' && !rawChats) rawChats = r.setting_value || '';
            }
        }

        if (!token) token = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
        if (!rawChats) rawChats = String(process.env.TELEGRAM_CHAT_ID || '').trim();

        const chatIds = rawChats.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
        if (!token || chatIds.length === 0) {
            return res.status(400).json({ error: 'Vui lòng nhập Bot Token và Chat ID trước khi gửi thử' });
        }

        const failed = [];
        for (const chatId of chatIds) {
            const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    chat_id: chatId,
                    text: '✅ Kết nối thành công Telegram Bot cho hệ thống Em Bông POS (báo cáo đầu/cuối ca)!'
                })
            });
            const data = await resp.json();
            if (!resp.ok || !data.ok) {
                failed.push(`${chatId}: ${data.description || 'Telegram từ chối'}`);
            }
        }

        if (failed.length > 0) {
            return res.status(400).json({ error: `Không gửi được tới Telegram (${failed.join('; ')})` });
        }

        res.json({ message: `Đã gửi tin nhắn thử nghiệm tới ${chatIds.length} Telegram Chat thành công!` });
    } catch (err) {
        res.status(500).json({ error: 'Lỗi kết nối Telegram: ' + err.message });
    }
};
