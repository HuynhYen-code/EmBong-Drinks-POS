const db = require('../config/db');
const { hashPin } = require('../utils/authToken');
const { getVietnamDateStr, getVietnamDateTimeStr } = require('../utils/dateHelper');
const { getRawSettings } = require('./settingsController');

function normalizePhone(phone) {
    return String(phone || '').replace(/[\s.\-()]/g, '').trim();
}

function getDefaultRate(role, status, settings) {
    const rateProb = parseFloat(settings.rate_probation) || 17000;
    const rateOff = parseFloat(settings.rate_official) || 18000;
    const rateMgr = parseFloat(settings.rate_manager) || 22000;
    if (role === 'manager') return rateMgr;
    if (status === 'probation') return rateProb;
    return rateOff;
}

exports.getAll = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT
                e.id, e.full_name, e.phone, e.bank_bin, e.bank_short_name,
                e.bank_account_no, e.bank_account_name, e.role, e.employment_status,
                e.primary_branch_id, e.hourly_rate, e.probation_target_shifts,
                DATE_FORMAT(e.start_date, '%Y-%m-%d') as start_date,
                DATE_FORMAT(e.promoted_at, '%Y-%m-%d %H:%i') as promoted_at,
                e.notes,
                b.code as primary_branch_code,
                b.name as primary_branch_name,
                COALESCE(prob.probation_shifts_completed, 0) as probation_shifts_completed,
                COALESCE(tot.total_shifts_completed, 0) as total_shifts_completed
            FROM employees e
            LEFT JOIN branches b ON e.primary_branch_id = b.id
            LEFT JOIN (
                SELECT employee_id, COUNT(*) as probation_shifts_completed
                FROM shift_attendances
                WHERE employment_status_snapshot = 'probation'
                  AND status IN ('completed', 'approved')
                GROUP BY employee_id
            ) prob ON prob.employee_id = e.id
            LEFT JOIN (
                SELECT employee_id, COUNT(*) as total_shifts_completed
                FROM shift_attendances
                WHERE status IN ('completed', 'approved', 'flagged')
                GROUP BY employee_id
            ) tot ON tot.employee_id = e.id
            ORDER BY FIELD(e.employment_status, 'probation', 'official', 'on_leave', 'resigned'), e.id DESC
        `);

        const formatted = rows.map(r => {
            const probCompleted = parseInt(r.probation_shifts_completed, 10) || 0;
            const probTarget = parseInt(r.probation_target_shifts, 10) || 7;
            return {
                ...r,
                hourly_rate: parseFloat(r.hourly_rate) || 0,
                probation_target_shifts: probTarget,
                probation_shifts_completed: probCompleted,
                total_shifts_completed: parseInt(r.total_shifts_completed, 10) || 0,
                needs_promotion_review: r.employment_status === 'probation' && probCompleted >= probTarget
            };
        });

        res.json(formatted);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.create = async (req, res) => {
    const {
        full_name, phone, pin,
        bank_bin, bank_short_name, bank_account_no, bank_account_name,
        role, employment_status, primary_branch_id, hourly_rate,
        probation_target_shifts, start_date, notes
    } = req.body || {};

    const cleanName = String(full_name || '').trim();
    const cleanPhone = normalizePhone(phone);

    if (!cleanName || !cleanPhone) {
        return res.status(400).json({ error: 'Tên nhân viên và Số điện thoại là bắt buộc' });
    }

    try {
        const settings = await getRawSettings();
        const validRole = role === 'manager' ? 'manager' : 'staff';
        const validStatus = ['probation', 'official', 'on_leave', 'resigned'].includes(employment_status)
            ? employment_status
            : 'probation';

        const defaultPin = cleanPhone.slice(-4).padStart(4, '0');
        const rawPin = String(pin || '').trim() || defaultPin;
        if (rawPin.length < 4 || rawPin.length > 8) {
            return res.status(400).json({ error: 'Mã PIN phải từ 4 đến 8 ký tự' });
        }

        const rate = hourly_rate !== undefined && hourly_rate !== null && hourly_rate !== ''
            ? (parseFloat(hourly_rate) || 0)
            : getDefaultRate(validRole, validStatus, settings);

        const targetShifts = Math.max(1, parseInt(probation_target_shifts || settings.probation_target_shifts, 10) || 7);

        const [result] = await db.query(
            `INSERT INTO employees (
                full_name, phone, pin_hash, bank_bin, bank_short_name, bank_account_no, bank_account_name,
                role, employment_status, primary_branch_id, hourly_rate, probation_target_shifts, start_date, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                cleanName.slice(0, 120),
                cleanPhone.slice(0, 20),
                hashPin(rawPin),
                String(bank_bin || '').trim(),
                String(bank_short_name || '').trim(),
                String(bank_account_no || '').trim(),
                String(bank_account_name || '').trim().toUpperCase(),
                validRole,
                validStatus,
                parseInt(primary_branch_id, 10) || 1,
                rate,
                targetShifts,
                start_date || getVietnamDateStr(),
                String(notes || '').trim().slice(0, 255)
            ]
        );

        res.status(201).json({
            id: result.insertId,
            default_pin: pin ? undefined : rawPin,
            message: `Đã thêm nhân viên "${cleanName}" (Mã PIN: ${rawPin})`
        });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ error: 'Số điện thoại này đã thuộc về một nhân viên khác' });
        }
        res.status(500).json({ error: err.message });
    }
};

exports.update = async (req, res) => {
    const { id } = req.params;
    const {
        full_name, phone, new_pin,
        bank_bin, bank_short_name, bank_account_no, bank_account_name,
        role, employment_status, primary_branch_id, hourly_rate,
        probation_target_shifts, start_date, notes
    } = req.body || {};

    const cleanName = String(full_name || '').trim();
    const cleanPhone = normalizePhone(phone);

    if (!cleanName || !cleanPhone) {
        return res.status(400).json({ error: 'Tên nhân viên và Số điện thoại là bắt buộc' });
    }

    try {
        const validRole = role === 'manager' ? 'manager' : 'staff';
        const validStatus = ['probation', 'official', 'on_leave', 'resigned'].includes(employment_status)
            ? employment_status
            : 'probation';

        const updates = [
            'full_name = ?',
            'phone = ?',
            'bank_bin = ?',
            'bank_short_name = ?',
            'bank_account_no = ?',
            'bank_account_name = ?',
            'role = ?',
            'employment_status = ?',
            'primary_branch_id = ?',
            'hourly_rate = ?',
            'probation_target_shifts = ?',
            'start_date = ?',
            'notes = ?'
        ];
        const params = [
            cleanName.slice(0, 120),
            cleanPhone.slice(0, 20),
            String(bank_bin || '').trim(),
            String(bank_short_name || '').trim(),
            String(bank_account_no || '').trim(),
            String(bank_account_name || '').trim().toUpperCase(),
            validRole,
            validStatus,
            parseInt(primary_branch_id, 10) || 1,
            parseFloat(hourly_rate) || 0,
            Math.max(1, parseInt(probation_target_shifts, 10) || 7),
            start_date || null,
            String(notes || '').trim().slice(0, 255)
        ];

        if (new_pin && String(new_pin).trim()) {
            const rawPin = String(new_pin).trim();
            if (rawPin.length < 4 || rawPin.length > 8) {
                return res.status(400).json({ error: 'Mã PIN mới phải từ 4 đến 8 ký tự' });
            }
            updates.push('pin_hash = ?');
            params.push(hashPin(rawPin));
        }

        params.push(id);
        await db.query(`UPDATE employees SET ${updates.join(', ')} WHERE id = ?`, params);

        res.json({ message: 'Đã cập nhật thông tin nhân viên thành công' });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ error: 'Số điện thoại đã tồn tại ở nhân viên khác' });
        }
        res.status(500).json({ error: err.message });
    }
};

exports.promote = async (req, res) => {
    const { id } = req.params;
    try {
        const [rows] = await db.query('SELECT * FROM employees WHERE id = ? LIMIT 1', [id]);
        if (rows.length === 0) {
            return res.status(404).json({ error: 'Không tìm thấy nhân viên' });
        }
        const emp = rows[0];
        const settings = await getRawSettings();

        const targetRate = req.body?.hourly_rate
            ? parseFloat(req.body.hourly_rate)
            : getDefaultRate(emp.role, 'official', settings);

        await db.query(
            `UPDATE employees
             SET employment_status = 'official',
                 hourly_rate = ?,
                 promoted_at = ?
             WHERE id = ?`,
            [targetRate, getVietnamDateTimeStr(), id]
        );

        res.json({
            message: `Đã thăng chức "${emp.full_name}" lên Chính thức (${targetRate.toLocaleString('vi-VN')}đ/giờ)!`,
            hourly_rate: targetRate
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.delete = async (req, res) => {
    const { id } = req.params;
    try {
        const [[attCount], [schedCount]] = await Promise.all([
            db.query('SELECT COUNT(*) as c FROM shift_attendances WHERE employee_id = ?', [id]),
            db.query('SELECT COUNT(*) as c FROM shift_schedules WHERE employee_id = ?', [id])
        ]);

        if ((attCount[0]?.c || 0) > 0 || (schedCount[0]?.c || 0) > 0) {
            await db.query("UPDATE employees SET employment_status = 'resigned' WHERE id = ?", [id]);
            return res.json({
                soft_deleted: true,
                message: 'Nhân viên đã có lịch sử chấm công/xếp ca nên đã chuyển sang trạng thái Nghỉ làm'
            });
        }

        await db.query('DELETE FROM employee_availability WHERE employee_id = ?', [id]);
        await db.query('DELETE FROM employees WHERE id = ?', [id]);
        res.json({ soft_deleted: false, message: 'Đã xóa nhân viên khỏi hệ thống' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};
