const db = require('../config/db');
const {
    getVietnamDateStr,
    getVietnamDateTimeStr,
    addDays,
    parseVNDateTimeToMs,
    haversineMeters,
    classifyCupSize,
    formatDateVN,
    parseNonNegInt,
    calculateCheckinLateMinutes,
    calculateShiftMinutes,
    resolveShiftTime,
    attachBranchTimes
} = require('../utils/dateHelper');
const { getRawSettings } = require('./settingsController');
const { sendShiftTelegramNotification } = require('../utils/telegramNotifier');
const { ensureCupRestocksTable, ensureWarningsTable } = require('../config/autoMigrate');

function applyResolvedShiftTime(row) {
    if (!row) return row;
    const resolved = resolveShiftTime(
        {
            start_time: row.start_time,
            end_time: row.end_time,
            branch_times_json: row.branch_times_json
        },
        row.branch_id
    );
    return {
        ...row,
        start_time: resolved.start_time,
        end_time: resolved.end_time
    };
}

function parseChecklist(rawList) {
    if (!Array.isArray(rawList)) return [];
    const allowed = new Set(['ok', 'low', 'out', 'damaged']);
    return rawList
        .filter(item => item && item.name)
        .map(item => ({
            name: String(item.name).trim(),
            status: allowed.has(item.status) ? item.status : 'ok',
            note: String(item.note || '').trim().slice(0, 150)
        }));
}

function hasChecklistIssues(list) {
    return list.some(i => i.status !== 'ok');
}

function parseJsonSafe(str, fallback = []) {
    if (!str) return fallback;
    try {
        return typeof str === 'string' ? JSON.parse(str) : str;
    } catch (e) {
        return fallback;
    }
}

function formatMoneyVN(v) {
    return `${Math.round(Number(v) || 0).toLocaleString('vi-VN')}đ`;
}

function buildChecklistAlertLines(list) {
    const labels = { low: 'Sắp hết', out: 'Đã hết', damaged: 'Hư hỏng' };
    return (list || [])
        .filter(i => i && i.status && i.status !== 'ok')
        .map(i => `- ${i.name}: ${labels[i.status] || i.status}${i.note ? ` (${i.note})` : ''}`);
}

function buildStaffZaloText(att, branchName, empName, shiftName) {
    const lines = [];
    const dateDisp = formatDateVN(att.work_date);
    if (att.status === 'open') {
        lines.push(`🟢 MỞ CA - ${branchName}`);
        lines.push(`NV: ${empName}${shiftName ? ` | ${shiftName}` : ''}`);
        lines.push(`Ngày ${dateDisp} lúc ${String(att.checkin_at).slice(11, 16)}`);
        lines.push(`- Tiền đầu két: ${formatMoneyVN(att.open_cash)}`);
        lines.push(`- Ly 700ml: ${att.open_cup_small} | Ly 1000ml: ${att.open_cup_large}`);
        const alerts = buildChecklistAlertLines(parseJsonSafe(att.open_checklist_json));
        if (alerts.length > 0) {
            lines.push(`- Lưu ý nguyên liệu:\n${alerts.join('\n')}`);
        } else {
            lines.push(`- Nguyên liệu: Đầy đủ`);
        }
        if (att.open_note) lines.push(`- Ghi chú: ${att.open_note}`);
    } else {
        lines.push(`🔴 KẾT CA - ${branchName}`);
        lines.push(`NV: ${empName}${shiftName ? ` | ${shiftName}` : ''}`);
        lines.push(`Ngày ${dateDisp}: ${String(att.checkin_at).slice(11, 16)} -> ${String(att.checkout_at || '').slice(11, 16)} (${att.payable_minutes}p)`);
        lines.push(`- Tiền đầu két: ${formatMoneyVN(att.open_cash)} -> Cuối két: ${formatMoneyVN(att.close_cash)}`);
        lines.push(`- Ly đầu ca: 700ml(${att.open_cup_small}) / 1000ml(${att.open_cup_large})`);
        if (att.restocked_cup_small > 0 || att.restocked_cup_large > 0) {
            lines.push(`- Châm thêm ly: 700ml(+${att.restocked_cup_small}) / 1000ml(+${att.restocked_cup_large})`);
        }
        lines.push(`- Ly cuối ca: 700ml(${att.close_cup_small}) / 1000ml(${att.close_cup_large})`);
        const alerts = buildChecklistAlertLines(parseJsonSafe(att.close_checklist_json));
        if (alerts.length > 0) {
            lines.push(`- Tình trạng nguyên liệu:\n${alerts.join('\n')}`);
        } else {
            lines.push(`- Nguyên liệu: Đầy đủ`);
        }
        if (att.close_note) lines.push(`- Ghi chú: ${att.close_note}`);
    }
    return lines.join('\n');
}

// Ẩn toàn bộ số liệu đối soát bí mật trước khi trả về cho nhân viên (Blind Count)
function sanitizeAttendanceForStaff(row) {
    return {
        id: row.id,
        branch_id: row.branch_id,
        branch_code: row.branch_code,
        branch_name: row.branch_name,
        employee_id: row.employee_id,
        shift_template_id: row.shift_template_id,
        shift_name: row.shift_name,
        start_time: row.start_time,
        end_time: row.end_time,
        schedule_id: row.schedule_id,
        work_date: row.work_date,
        is_co_worker: Number(row.is_co_worker) === 1,
        checkin_at: row.checkin_at,
        checkout_at: row.checkout_at,
        actual_minutes: row.actual_minutes,
        payable_minutes: row.payable_minutes,
        hourly_rate_snapshot: parseFloat(row.hourly_rate_snapshot) || 0,
        calculated_pay: parseFloat(row.calculated_pay) || 0,
        open_cash: parseFloat(row.open_cash) || 0,
        open_cup_small: row.open_cup_small,
        open_cup_large: row.open_cup_large,
        open_checklist: parseJsonSafe(row.open_checklist_json),
        open_photo_url: row.open_photo_url,
        open_note: row.open_note,
        close_cash: row.close_cash !== null ? parseFloat(row.close_cash) : null,
        close_cup_small: row.close_cup_small,
        close_cup_large: row.close_cup_large,
        restocked_cup_small: row.restocked_cup_small || 0,
        restocked_cup_large: row.restocked_cup_large || 0,
        close_checklist: parseJsonSafe(row.close_checklist_json),
        close_photo_url: row.close_photo_url,
        close_note: row.close_note,
        status: row.status,
        admin_note: row.admin_note,
        zalo_report_text: buildStaffZaloText(
            row,
            row.branch_name || row.branch_code || `CN${row.branch_id}`,
            row.employee_name || '',
            row.shift_name || ''
        )
    };
}

exports.getMyToday = async (req, res) => {
    const todayStr = getVietnamDateStr();
    const empId = req.employee.id;

    try {
        const settings = await getRawSettings();
        const checklistItems = parseJsonSafe(settings.checklist_items, []);

        const [[branches], [shiftTemplates], [todaySchedules], [openAttendances], [recentAttendances], [todayOpenOthers]] = await Promise.all([
            db.query('SELECT id, code, name, address, latitude, longitude, geofence_radius_m, strict_geofence FROM branches WHERE is_active = 1 ORDER BY id ASC'),
            db.query('SELECT * FROM shift_templates WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'),
            db.query(`
                SELECT s.id, DATE_FORMAT(s.work_date, '%Y-%m-%d') as work_date,
                       s.branch_id, s.shift_template_id, s.note,
                       b.code as branch_code, b.name as branch_name,
                       st.name as shift_name, st.start_time, st.end_time, st.branch_times_json
                FROM shift_schedules s
                JOIN branches b ON s.branch_id = b.id
                JOIN shift_templates st ON s.shift_template_id = st.id
                WHERE s.employee_id = ? AND s.work_date = ?
                ORDER BY st.sort_order ASC
            `, [empId, todayStr]),
            db.query(`
                SELECT sa.*, DATE_FORMAT(sa.work_date, '%Y-%m-%d') as work_date,
                       DATE_FORMAT(sa.checkin_at, '%Y-%m-%d %H:%i:%s') as checkin_at,
                       DATE_FORMAT(sa.checkout_at, '%Y-%m-%d %H:%i:%s') as checkout_at,
                       b.code as branch_code, b.name as branch_name,
                       st.name as shift_name, st.start_time, st.end_time, st.branch_times_json,
                       e.full_name as employee_name
                FROM shift_attendances sa
                LEFT JOIN branches b ON sa.branch_id = b.id
                LEFT JOIN shift_templates st ON sa.shift_template_id = st.id
                LEFT JOIN employees e ON sa.employee_id = e.id
                WHERE sa.employee_id = ? AND sa.status = 'open'
                ORDER BY sa.id DESC LIMIT 1
            `, [empId]),
            db.query(`
                SELECT sa.*, DATE_FORMAT(sa.work_date, '%Y-%m-%d') as work_date,
                       DATE_FORMAT(sa.checkin_at, '%Y-%m-%d %H:%i:%s') as checkin_at,
                       DATE_FORMAT(sa.checkout_at, '%Y-%m-%d %H:%i:%s') as checkout_at,
                       b.code as branch_code, b.name as branch_name,
                       st.name as shift_name, st.start_time, st.end_time, st.branch_times_json,
                       e.full_name as employee_name
                FROM shift_attendances sa
                LEFT JOIN branches b ON sa.branch_id = b.id
                LEFT JOIN shift_templates st ON sa.shift_template_id = st.id
                LEFT JOIN employees e ON sa.employee_id = e.id
                WHERE sa.employee_id = ? AND sa.status <> 'open'
                ORDER BY sa.id DESC LIMIT 10
            `, [empId]),
            db.query(`
                SELECT sa.branch_id, sa.shift_template_id, e.full_name as employee_name
                FROM shift_attendances sa
                JOIN employees e ON sa.employee_id = e.id
                WHERE sa.work_date = ? AND sa.status = 'open' AND sa.employee_id <> ?
            `, [todayStr, empId])
        ]);

        const activeOpen = openAttendances[0] ? sanitizeAttendanceForStaff(applyResolvedShiftTime(openAttendances[0])) : null;
        let openShiftExpenses = [];
        let openShiftRestocks = [];
        if (activeOpen) {
            await ensureCupRestocksTable().catch(() => {});
            const [[expRows], [restockRows]] = await Promise.all([
                db.query(
                    `SELECT id, category, amount, description, DATE_FORMAT(created_at, '%H:%i') as time
                     FROM expenses WHERE attendance_id = ? ORDER BY id DESC`,
                    [activeOpen.id]
                ),
                db.query(
                    `SELECT id, restocked_small, restocked_large, note, DATE_FORMAT(created_at, '%H:%i') as time
                     FROM shift_cup_restocks WHERE attendance_id = ? ORDER BY id DESC`,
                    [activeOpen.id]
                ).catch(() => [[]])
            ]);
            openShiftExpenses = expRows;
            openShiftRestocks = restockRows;
        }

        await ensureWarningsTable().catch(() => {});
        const [warnCountRows] = await db.query(
            'SELECT COUNT(*) as cnt FROM employee_warnings WHERE employee_id = ? AND acknowledged_at IS NULL',
            [empId]
        ).catch(() => [[{ cnt: 0 }]]);
        const unacknowledgedWarningsCount = parseInt(warnCountRows[0]?.cnt, 10) || 0;

        res.json({
            today: todayStr,
            server_datetime: getVietnamDateTimeStr(),
            employee: req.employee,
            branches,
            shift_templates: shiftTemplates.map(attachBranchTimes),
            checklist_items: checklistItems,
            today_schedules: todaySchedules.map(applyResolvedShiftTime),
            active_open_shift: activeOpen,
            active_open_expenses: openShiftExpenses,
            active_open_restocks: openShiftRestocks,
            unacknowledged_warnings_count: unacknowledgedWarningsCount,
            recent_attendances: recentAttendances.map(r => sanitizeAttendanceForStaff(applyResolvedShiftTime(r))),
            other_open_shifts_today: todayOpenOthers
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.checkIn = async (req, res) => {
    const emp = req.employee;
    const {
        branch_id,
        shift_template_id,
        schedule_id,
        is_co_worker,
        open_cash,
        open_cup_small,
        open_cup_large,
        open_checklist,
        open_note,
        open_photo_url,
        open_photo_source,
        lat,
        lng
    } = req.body || {};

    const validBranchId = parseInt(branch_id, 10);
    if (!Number.isFinite(validBranchId) || validBranchId <= 0) {
        return res.status(400).json({ error: 'Vui lòng chọn chi nhánh làm việc' });
    }
    if (!open_photo_url) {
        return res.status(400).json({ error: 'Vui lòng chụp ảnh tình trạng quán sau khi mở ca!' });
    }

    try {
        // Không cho mở ca mới nếu đang có ca chưa kết thúc
        const [existingOpen] = await db.query(
            "SELECT id FROM shift_attendances WHERE employee_id = ? AND status = 'open' LIMIT 1",
            [emp.id]
        );
        if (existingOpen.length > 0) {
            return res.status(400).json({ error: 'Bạn đang có 1 ca chưa báo cáo kết ca. Vui lòng kết ca cũ trước!' });
        }

        const [[branchRows], [tplRows], settings] = await Promise.all([
            db.query('SELECT * FROM branches WHERE id = ? LIMIT 1', [validBranchId]),
            shift_template_id
                ? db.query('SELECT * FROM shift_templates WHERE id = ? LIMIT 1', [shift_template_id])
                : Promise.resolve([[]]),
            getRawSettings()
        ]);

        if (branchRows.length === 0) {
            return res.status(404).json({ error: 'Chi nhánh không tồn tại' });
        }
        const branch = branchRows[0];
        const todayStr = getVietnamDateStr();
        const nowStr = getVietnamDateTimeStr();
        const nowMs = parseVNDateTimeToMs(nowStr);
        const flags = [];

        // Kiểm tra GPS
        let distanceM = null;
        const hasLatLng = lat !== null && lat !== undefined && lng !== null && lng !== undefined && lat !== '' && lng !== '' && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));
        if (branch.latitude !== null && branch.longitude !== null) {
            if (hasLatLng) {
                distanceM = haversineMeters(lat, lng, branch.latitude, branch.longitude);
                if (distanceM !== null && distanceM > (branch.geofence_radius_m || 150)) {
                    if (Number(branch.strict_geofence) === 1) {
                        return res.status(400).json({
                            error: `Vị trí hiện tại cách ${branch.name} ${distanceM}m (giới hạn ${branch.geofence_radius_m}m). Vui lòng đến tại quán để chấm công!`
                        });
                    }
                    flags.push('outside_gps');
                }
            } else {
                if (Number(branch.strict_geofence) === 1) {
                    return res.status(400).json({
                        error: `Chi nhánh ${branch.name} yêu cầu bật GPS để xác thực vị trí khi mở ca. Vui lòng bật Dịch vụ định vị trên điện thoại, cấp quyền Vị trí cho Safari/Chrome và bấm "Lấy lại GPS"!`
                    });
                }
                flags.push('gps_denied');
            }
        }

        // Nguồn ảnh
        const photoSource = open_photo_source === 'live_camera' ? 'live_camera' : 'file_fallback';
        if (photoSource !== 'live_camera') {
            flags.push('file_fallback');
        }

        // Tìm lịch ca được phân
        let matchedSchedule = null;
        if (schedule_id) {
            const [sRows] = await db.query(
                'SELECT * FROM shift_schedules WHERE id = ? AND employee_id = ? LIMIT 1',
                [schedule_id, emp.id]
            );
            matchedSchedule = sRows[0] || null;
        } else {
            const sql = shift_template_id
                ? 'SELECT * FROM shift_schedules WHERE employee_id = ? AND work_date = ? AND branch_id = ? AND shift_template_id = ? LIMIT 1'
                : 'SELECT * FROM shift_schedules WHERE employee_id = ? AND work_date = ? AND branch_id = ? LIMIT 1';
            const params = shift_template_id
                ? [emp.id, todayStr, validBranchId, shift_template_id]
                : [emp.id, todayStr, validBranchId];
            const [sRows] = await db.query(sql, params);
            matchedSchedule = sRows[0] || null;
        }

        let tpl = tplRows[0] || null;
        if (!tpl && matchedSchedule) {
            const [tRows] = await db.query('SELECT * FROM shift_templates WHERE id = ? LIMIT 1', [matchedSchedule.shift_template_id]);
            tpl = tRows[0] || null;
        }

        if (!matchedSchedule) {
            flags.push('unscheduled_shift');
        }

        let scheduledStartStr = null;
        let scheduledEndStr = null;
        let lateMinutes = 0;

        if (tpl) {
            const resolvedTime = resolveShiftTime(tpl, validBranchId);
            scheduledStartStr = `${todayStr} ${resolvedTime.start_time}:00`;
            const endDateStr = resolvedTime.end_time <= resolvedTime.start_time ? addDays(todayStr, 1) : todayStr;
            scheduledEndStr = `${endDateStr} ${resolvedTime.end_time}:00`;

            const startMs = parseVNDateTimeToMs(scheduledStartStr);
            const prepMinutes = parseNonNegInt(settings.shift_open_prep_minutes, 15);
            lateMinutes = calculateCheckinLateMinutes({
                checkinMs: nowMs,
                schedStartMs: startMs,
                prepMinutes
            });
            if (lateMinutes > 0) flags.push('late_checkin');
        }

        // Checklist
        const cleanChecklist = parseChecklist(open_checklist);
        if (hasChecklistIssues(cleanChecklist)) {
            flags.push('low_stock_alert');
        }

        const isCoWorker = is_co_worker ? 1 : 0;
        const cleanOpenCash = Math.max(0, parseFloat(open_cash) || 0);
        const cleanCupSmall = Math.max(0, parseInt(open_cup_small, 10) || 0);
        const cleanCupLarge = Math.max(0, parseInt(open_cup_large, 10) || 0);

        // Đối chiếu bàn giao với ca đóng gần nhất cùng chi nhánh (Blind Count)
        let handoverCashDiff = null;
        let handoverCupSmallDiff = null;
        let handoverCupLargeDiff = null;

        if (!isCoWorker) {
            const [prevRows] = await db.query(
                `SELECT close_cash, close_cup_small, close_cup_large
                 FROM shift_attendances
                 WHERE branch_id = ? AND is_co_worker = 0 AND status IN ('completed', 'approved', 'flagged')
                   AND close_cash IS NOT NULL
                 ORDER BY checkout_at DESC, id DESC
                 LIMIT 1`,
                [validBranchId]
            );
            if (prevRows.length > 0) {
                const prev = prevRows[0];
                handoverCashDiff = cleanOpenCash - (parseFloat(prev.close_cash) || 0);
                handoverCupSmallDiff = cleanCupSmall - (parseInt(prev.close_cup_small, 10) || 0);
                handoverCupLargeDiff = cleanCupLarge - (parseInt(prev.close_cup_large, 10) || 0);

                if (handoverCashDiff !== 0 || handoverCupSmallDiff !== 0 || handoverCupLargeDiff !== 0) {
                    flags.push('handover_mismatch');
                }
            }
        }

        const [insertRes] = await db.query(
            `INSERT INTO shift_attendances (
                branch_id, employee_id, shift_template_id, schedule_id, work_date, is_co_worker,
                scheduled_start, scheduled_end, checkin_at, late_minutes,
                hourly_rate_snapshot, employment_status_snapshot, role_snapshot,
                open_cash, open_cup_small, open_cup_large, open_checklist_json,
                open_photo_url, open_photo_source, open_lat, open_lng, open_distance_m, open_note,
                handover_cash_diff, handover_cup_small_diff, handover_cup_large_diff,
                flags_json, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open')`,
            [
                validBranchId,
                emp.id,
                tpl ? tpl.id : (shift_template_id || null),
                matchedSchedule ? matchedSchedule.id : null,
                todayStr,
                isCoWorker,
                scheduledStartStr,
                scheduledEndStr,
                nowStr,
                lateMinutes,
                parseFloat(emp.hourly_rate) || 17000,
                emp.employment_status,
                emp.role,
                cleanOpenCash,
                cleanCupSmall,
                cleanCupLarge,
                JSON.stringify(cleanChecklist),
                String(open_photo_url).trim(),
                photoSource,
                hasLatLng ? Number(lat) : null,
                hasLatLng ? Number(lng) : null,
                distanceM,
                String(open_note || '').trim(),
                handoverCashDiff,
                handoverCupSmallDiff,
                handoverCupLargeDiff,
                JSON.stringify(flags)
            ]
        );

        const [createdRows] = await db.query(
            `SELECT sa.*, DATE_FORMAT(sa.work_date, '%Y-%m-%d') as work_date,
                    DATE_FORMAT(sa.checkin_at, '%Y-%m-%d %H:%i:%s') as checkin_at,
                    b.code as branch_code, b.name as branch_name,
                    st.name as shift_name, st.start_time, st.end_time, st.branch_times_json,
                    e.full_name as employee_name
             FROM shift_attendances sa
             LEFT JOIN branches b ON sa.branch_id = b.id
             LEFT JOIN shift_templates st ON sa.shift_template_id = st.id
             LEFT JOIN employees e ON sa.employee_id = e.id
             WHERE sa.id = ? LIMIT 1`,
            [insertRes.insertId]
        );
        const created = applyResolvedShiftTime(createdRows[0]);

        // Gửi thông báo Telegram (chờ gửi xong để đảm bảo serverless/Render không cắt ngang request)
        const tgResult = await sendShiftTelegramNotification({
            type: 'checkin',
            attendance: created,
            branch,
            employee: emp,
            settings
        });

        res.status(201).json({
            attendance: sanitizeAttendanceForStaff(created),
            telegram_sent: Boolean(tgResult && tgResult.sent > 0),
            message: 'Mở ca & báo cáo đầu ca thành công!'
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.addShiftExpense = async (req, res) => {
    const { id } = req.params;
    const { category, amount, description } = req.body || {};

    if (!category || !amount || parseFloat(amount) <= 0) {
        return res.status(400).json({ error: 'Danh mục và số tiền > 0 là bắt buộc' });
    }

    try {
        const [rows] = await db.query(
            "SELECT id, branch_id, employee_id, status FROM shift_attendances WHERE id = ? LIMIT 1",
            [id]
        );
        if (rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy ca làm' });
        const shift = rows[0];
        if (shift.employee_id !== req.employee.id) {
            return res.status(403).json({ error: 'Không có quyền ghi chi tiêu cho ca của người khác' });
        }
        if (shift.status !== 'open') {
            return res.status(400).json({ error: 'Ca làm đã đóng, không thể thêm khoản chi' });
        }

        const todayStr = getVietnamDateStr();
        const [result] = await db.query(
            'INSERT INTO expenses (branch_id, employee_id, attendance_id, date, category, amount, description) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [shift.branch_id, req.employee.id, shift.id, todayStr, category, parseFloat(amount), String(description || '').trim()]
        );

        res.status(201).json({
            id: result.insertId,
            message: 'Đã ghi nhận khoản chi từ két trong ca!'
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.getShiftExpenses = async (req, res) => {
    const { id } = req.params;
    try {
        const [rows] = await db.query(
            'SELECT id, employee_id FROM shift_attendances WHERE id = ? LIMIT 1',
            [id]
        );
        if (rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy ca làm' });
        if (rows[0].employee_id !== req.employee.id) {
            return res.status(403).json({ error: 'Không có quyền xem' });
        }

        const [expRows] = await db.query(
            "SELECT id, category, amount, description, DATE_FORMAT(created_at, '%H:%i') as time FROM expenses WHERE attendance_id = ? ORDER BY id DESC",
            [id]
        );
        res.json(expRows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.addShiftRestock = async (req, res) => {
    const { id } = req.params;
    const { restocked_small, restocked_large, note } = req.body || {};
    const smallQty = Math.max(0, parseInt(restocked_small, 10) || 0);
    const largeQty = Math.max(0, parseInt(restocked_large, 10) || 0);

    if (smallQty === 0 && largeQty === 0) {
        return res.status(400).json({ error: 'Vui lòng nhập số lượng ly 700ml hoặc 1000ml > 0' });
    }

    try {
        await ensureCupRestocksTable().catch(() => {});
        const [rows] = await db.query(
            'SELECT id, branch_id, employee_id, status FROM shift_attendances WHERE id = ? LIMIT 1',
            [id]
        );
        if (rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy ca làm' });
        const shift = rows[0];
        if (shift.employee_id !== req.employee.id) {
            return res.status(403).json({ error: 'Không có quyền ghi nhận châm ly cho ca của người khác' });
        }
        if (shift.status !== 'open') {
            return res.status(400).json({ error: 'Ca làm đã đóng, không thể thêm lượt châm ly' });
        }

        const cleanNote = String(note || '').trim().slice(0, 250);
        const [result] = await db.query(
            'INSERT INTO shift_cup_restocks (attendance_id, branch_id, employee_id, restocked_small, restocked_large, note) VALUES (?, ?, ?, ?, ?, ?)',
            [shift.id, shift.branch_id, req.employee.id, smallQty, largeQty, cleanNote]
        );

        res.status(201).json({
            id: result.insertId,
            restocked_small: smallQty,
            restocked_large: largeQty,
            note: cleanNote,
            message: 'Đã ghi nhận lượt châm thêm ly giữa ca!'
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.deleteShiftRestock = async (req, res) => {
    const { id, restockId } = req.params;
    try {
        await ensureCupRestocksTable().catch(() => {});
        const [rows] = await db.query(
            'SELECT id, employee_id, status FROM shift_attendances WHERE id = ? LIMIT 1',
            [id]
        );
        if (rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy ca làm' });
        const shift = rows[0];
        if (shift.employee_id !== req.employee.id) {
            return res.status(403).json({ error: 'Không có quyền xóa dữ liệu ca của người khác' });
        }
        if (shift.status !== 'open') {
            return res.status(400).json({ error: 'Ca làm đã đóng, không thể xóa lượt châm ly' });
        }

        const [delRes] = await db.query(
            'DELETE FROM shift_cup_restocks WHERE id = ? AND attendance_id = ? AND employee_id = ?',
            [restockId, id, req.employee.id]
        );
        if (delRes.affectedRows === 0) {
            return res.status(404).json({ error: 'Không tìm thấy lượt châm ly cần xóa' });
        }
        res.json({ message: 'Đã xóa lượt châm ly!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.checkOut = async (req, res) => {
    const { id } = req.params;
    const emp = req.employee;
    const {
        close_cash,
        close_cup_small,
        close_cup_large,
        close_checklist,
        close_note,
        close_photo_url,
        close_photo_source,
        lat,
        lng,
        confirm_discrepancy,
        recounted_after_warning
    } = req.body || {};

    if (!close_photo_url) {
        return res.status(400).json({ error: 'Vui lòng chụp ảnh tình trạng quán cuối ca!' });
    }

    try {
        const [rows] = await db.query(
            `SELECT sa.*, DATE_FORMAT(sa.work_date, '%Y-%m-%d') as work_date_str,
                    DATE_FORMAT(sa.checkin_at, '%Y-%m-%d %H:%i:%s') as checkin_at_str,
                    DATE_FORMAT(sa.scheduled_start, '%Y-%m-%d %H:%i:%s') as scheduled_start_str,
                    DATE_FORMAT(sa.scheduled_end, '%Y-%m-%d %H:%i:%s') as scheduled_end_str
             FROM shift_attendances sa
             WHERE sa.id = ? LIMIT 1`,
            [id]
        );
        if (rows.length === 0) {
            return res.status(404).json({ error: 'Không tìm thấy ca chấm công' });
        }
        const shift = rows[0];
        if (shift.employee_id !== emp.id) {
            return res.status(403).json({ error: 'Bạn không thể kết ca hộ người khác' });
        }
        if (shift.status !== 'open') {
            return res.status(400).json({ error: 'Ca này đã được kết ca trước đó' });
        }

        const [[branchRows], settings] = await Promise.all([
            db.query('SELECT * FROM branches WHERE id = ? LIMIT 1', [shift.branch_id]),
            getRawSettings()
        ]);
        const branch = branchRows[0] || { id: shift.branch_id, code: `CN${shift.branch_id}`, name: `CN${shift.branch_id}` };

        const nowStr = getVietnamDateTimeStr();
        const checkoutMs = parseVNDateTimeToMs(nowStr);
        const checkinMs = parseVNDateTimeToMs(shift.checkin_at_str);

        const flags = new Set(parseJsonSafe(shift.flags_json, []));

        // Kiểm tra GPS cuối ca
        let distanceM = null;
        const hasLatLng = lat !== null && lat !== undefined && lng !== null && lng !== undefined && lat !== '' && lng !== '' && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));
        if (branch.latitude !== null && branch.longitude !== null) {
            if (hasLatLng) {
                distanceM = haversineMeters(lat, lng, branch.latitude, branch.longitude);
                if (distanceM !== null && distanceM > (branch.geofence_radius_m || 150)) {
                    if (Number(branch.strict_geofence) === 1) {
                        return res.status(400).json({
                            error: `Vị trí hiện tại cách ${branch.name} ${distanceM}m (giới hạn ${branch.geofence_radius_m}m). Vui lòng kết ca tại quán!`
                        });
                    }
                    flags.add('outside_gps');
                }
            } else {
                if (Number(branch.strict_geofence) === 1) {
                    return res.status(400).json({
                        error: `Chi nhánh ${branch.name} yêu cầu bật GPS để xác thực vị trí khi kết ca. Vui lòng bật Dịch vụ định vị trên điện thoại, cấp quyền Vị trí cho Safari/Chrome và bấm "Lấy lại GPS"!`
                    });
                }
                flags.add('gps_denied');
            }
        }

        const photoSource = close_photo_source === 'live_camera' ? 'live_camera' : 'file_fallback';
        if (photoSource !== 'live_camera') {
            flags.add('file_fallback');
        }

        // Checklist cuối ca
        const cleanChecklist = parseChecklist(close_checklist);
        if (hasChecklistIssues(cleanChecklist)) {
            flags.add('low_stock_alert');
        }

        // Tính phút làm việc (cộng lùi phút chuẩn bị đầu ca & kẹp giờ theo khung ca)
        const prepMinutes = parseNonNegInt(settings.shift_open_prep_minutes, 15);
        const graceMinutes = parseNonNegInt(settings.shift_grace_minutes, 15);
        const schedStartMs = shift.scheduled_start_str ? parseVNDateTimeToMs(shift.scheduled_start_str) : null;
        const schedEndMs = shift.scheduled_end_str ? parseVNDateTimeToMs(shift.scheduled_end_str) : null;
        const {
            actualMinutes,
            payableMinutes,
            earlyLeaveMinutes,
            overtimeMinutes,
            flagEarlyLeave,
            flagLateCheckoutOt
        } = calculateShiftMinutes({
            checkinMs,
            checkoutMs,
            schedStartMs,
            schedEndMs,
            prepMinutes,
            graceMinutes
        });

        if (flagEarlyLeave) flags.add('early_leave');
        if (flagLateCheckoutOt) flags.add('late_checkout_ot');

        const hourlyRate = parseFloat(shift.hourly_rate_snapshot) || 17000;
        const calculatedPay = Math.round((payableMinutes / 60) * hourlyRate);

        // Truy vấn POS + chi két + châm ly giữa ca trong thời gian ca [checkin_at, checkout_at]
        await ensureCupRestocksTable().catch(() => {});
        const [[posSalesRows], [posDetailRows], [shiftExpRows], [midRestockRows]] = await Promise.all([
            db.query(`
                SELECT
                    COUNT(id) as order_count,
                    COALESCE(SUM(CASE WHEN payment_method = 'transfer' THEN 0 ELSE total_amount END), 0) as cash_sales,
                    COALESCE(SUM(CASE WHEN payment_method = 'transfer' THEN total_amount ELSE 0 END), 0) as transfer_sales
                FROM orders
                WHERE branch_id = ? AND created_at >= ? AND created_at <= ?
            `, [shift.branch_id, shift.checkin_at_str, nowStr]),
            db.query(`
                SELECT od.size_name, COALESCE(SUM(od.quantity), 0) as qty
                FROM order_details od
                JOIN orders o ON od.order_id = o.id
                WHERE o.branch_id = ? AND o.created_at >= ? AND o.created_at <= ?
                GROUP BY od.size_name
            `, [shift.branch_id, shift.checkin_at_str, nowStr]),
            db.query(`
                SELECT COALESCE(SUM(amount), 0) as total_exp
                FROM expenses
                WHERE branch_id = ?
                  AND (attendance_id = ? OR (attendance_id IS NULL AND created_at >= ? AND created_at <= ?))
            `, [shift.branch_id, shift.id, shift.checkin_at_str, nowStr]),
            db.query(`
                SELECT COALESCE(SUM(restocked_small), 0) as sum_small,
                       COALESCE(SUM(restocked_large), 0) as sum_large
                FROM shift_cup_restocks
                WHERE attendance_id = ?
            `, [shift.id]).catch(() => [[{ sum_small: 0, sum_large: 0 }]])
        ]);

        const posOrderCount = parseInt(posSalesRows[0]?.order_count, 10) || 0;
        const posCashSales = parseFloat(posSalesRows[0]?.cash_sales) || 0;
        const posTransferSales = parseFloat(posSalesRows[0]?.transfer_sales) || 0;
        const shiftExpensesTotal = parseFloat(shiftExpRows[0]?.total_exp) || 0;

        let posCupSmall = 0;
        let posCupLarge = 0;
        for (const d of posDetailRows) {
            const cat = classifyCupSize(d.size_name, settings.cup_small_keywords, settings.cup_large_keywords);
            const q = parseInt(d.qty, 10) || 0;
            if (cat === 'small') posCupSmall += q;
            else if (cat === 'large') posCupLarge += q;
        }

        const cleanCloseCash = Math.max(0, parseFloat(close_cash) || 0);
        const cleanCloseCupSmall = Math.max(0, parseInt(close_cup_small, 10) || 0);
        const cleanCloseCupLarge = Math.max(0, parseInt(close_cup_large, 10) || 0);
        const midRestockSmall = Math.max(0, parseInt(midRestockRows[0]?.sum_small, 10) || 0);
        const midRestockLarge = Math.max(0, parseInt(midRestockRows[0]?.sum_large, 10) || 0);
        const cleanRestockSmall = midRestockSmall;
        const cleanRestockLarge = midRestockLarge;

        let expectedCloseCash = null;
        let cashDiff = null;
        let cupSmallDiff = null;
        let cupLargeDiff = null;

        if (Number(shift.is_co_worker) === 0) {
            expectedCloseCash = (parseFloat(shift.open_cash) || 0) + posCashSales - shiftExpensesTotal;
            cashDiff = cleanCloseCash - expectedCloseCash;
            cupSmallDiff = ((parseInt(shift.open_cup_small, 10) || 0) + cleanRestockSmall - cleanCloseCupSmall) - posCupSmall;
            cupLargeDiff = ((parseInt(shift.open_cup_large, 10) || 0) + cleanRestockLarge - cleanCloseCupLarge) - posCupLarge;

            // Đối soát mù tuyệt đối: chỉ báo mục nào bị lệch, không lộ số dự kiến hay chiều hướng ít/nhiều
            if (!confirm_discrepancy && (Math.abs(cashDiff) > 0 || cupSmallDiff !== 0 || cupLargeDiff !== 0)) {
                return res.status(200).json({
                    needs_confirmation: true,
                    discrepancy_warning: {
                        has_cash_diff: Math.abs(cashDiff) > 0,
                        has_cup_small_diff: cupSmallDiff !== 0,
                        has_cup_large_diff: cupLargeDiff !== 0
                    }
                });
            }

            if (Math.abs(cashDiff) > 0) flags.add('cash_mismatch');
            if (cupSmallDiff !== 0 || cupLargeDiff !== 0) flags.add('cup_mismatch');
        }

        if (recounted_after_warning) {
            flags.add('recounted_after_warning');
        }

        const finalFlags = Array.from(flags);
        const finalStatus = finalFlags.length > 0 ? 'flagged' : 'completed';

        await db.query(
            `UPDATE shift_attendances SET
                checkout_at = ?,
                actual_minutes = ?,
                payable_minutes = ?,
                early_leave_minutes = ?,
                overtime_minutes = ?,
                calculated_pay = ?,
                close_cash = ?,
                close_cup_small = ?,
                close_cup_large = ?,
                restocked_cup_small = ?,
                restocked_cup_large = ?,
                close_checklist_json = ?,
                close_photo_url = ?,
                close_photo_source = ?,
                close_lat = ?,
                close_lng = ?,
                close_distance_m = ?,
                close_note = ?,
                pos_order_count = ?,
                pos_cash_sales = ?,
                pos_transfer_sales = ?,
                shift_expenses_total = ?,
                expected_close_cash = ?,
                cash_diff = ?,
                pos_cup_small = ?,
                pos_cup_large = ?,
                cup_small_diff = ?,
                cup_large_diff = ?,
                flags_json = ?,
                status = ?
             WHERE id = ?`,
            [
                nowStr,
                actualMinutes,
                payableMinutes,
                earlyLeaveMinutes,
                overtimeMinutes,
                calculatedPay,
                cleanCloseCash,
                cleanCloseCupSmall,
                cleanCloseCupLarge,
                cleanRestockSmall,
                cleanRestockLarge,
                JSON.stringify(cleanChecklist),
                String(close_photo_url).trim(),
                photoSource,
                hasLatLng ? Number(lat) : null,
                hasLatLng ? Number(lng) : null,
                distanceM,
                String(close_note || '').trim(),
                posOrderCount,
                posCashSales,
                posTransferSales,
                shiftExpensesTotal,
                expectedCloseCash,
                cashDiff,
                posCupSmall,
                posCupLarge,
                cupSmallDiff,
                cupLargeDiff,
                JSON.stringify(finalFlags),
                finalStatus,
                id
            ]
        );

        const [updatedRows] = await db.query(
            `SELECT sa.*, DATE_FORMAT(sa.work_date, '%Y-%m-%d') as work_date,
                    DATE_FORMAT(sa.checkin_at, '%Y-%m-%d %H:%i:%s') as checkin_at,
                    DATE_FORMAT(sa.checkout_at, '%Y-%m-%d %H:%i:%s') as checkout_at,
                    b.code as branch_code, b.name as branch_name,
                    st.name as shift_name, st.start_time, st.end_time, st.branch_times_json,
                    e.full_name as employee_name
             FROM shift_attendances sa
             LEFT JOIN branches b ON sa.branch_id = b.id
             LEFT JOIN shift_templates st ON sa.shift_template_id = st.id
             LEFT JOIN employees e ON sa.employee_id = e.id
             WHERE sa.id = ? LIMIT 1`,
            [id]
        );
        const updated = applyResolvedShiftTime(updatedRows[0]);

        const tgResult = await sendShiftTelegramNotification({
            type: 'checkout',
            attendance: updated,
            branch,
            employee: emp,
            settings
        });

        res.json({
            attendance: sanitizeAttendanceForStaff(updated),
            telegram_sent: Boolean(tgResult && tgResult.sent > 0),
            message: prepMinutes > 0 && payableMinutes > 0
                ? `Kết ca thành công! Ghi nhận ${payableMinutes} phút tính lương (đã cộng +${prepMinutes}p đầu ca).`
                : `Kết ca thành công! Ghi nhận ${payableMinutes} phút làm việc.`
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

// === API dành cho Chủ Quán (Admin) ===

exports.getAdminList = async (req, res) => {
    const { from, to, branch_id, employee_id, status } = req.query;
    const today = getVietnamDateStr();
    const fromDate = from || addDays(today, -6);
    const toDate = to || today;

    try {
        let sql = `
            SELECT sa.*,
                   DATE_FORMAT(sa.work_date, '%Y-%m-%d') as work_date,
                   DATE_FORMAT(sa.scheduled_start, '%Y-%m-%d %H:%i:%s') as scheduled_start,
                   DATE_FORMAT(sa.scheduled_end, '%Y-%m-%d %H:%i:%s') as scheduled_end,
                   DATE_FORMAT(sa.checkin_at, '%Y-%m-%d %H:%i:%s') as checkin_at,
                   DATE_FORMAT(sa.checkout_at, '%Y-%m-%d %H:%i:%s') as checkout_at,
                   DATE_FORMAT(sa.reviewed_at, '%Y-%m-%d %H:%i:%s') as reviewed_at,
                   b.code as branch_code, b.name as branch_name,
                   e.full_name as employee_name, e.phone as employee_phone,
                   st.name as shift_name, st.start_time, st.end_time, st.branch_times_json
            FROM shift_attendances sa
            LEFT JOIN branches b ON sa.branch_id = b.id
            LEFT JOIN employees e ON sa.employee_id = e.id
            LEFT JOIN shift_templates st ON sa.shift_template_id = st.id
            WHERE sa.work_date >= ? AND sa.work_date <= ?
        `;
        const params = [fromDate, toDate];

        if (branch_id && branch_id !== 'all') {
            sql += ' AND sa.branch_id = ?';
            params.push(parseInt(branch_id, 10) || 1);
        }
        if (employee_id && employee_id !== 'all') {
            sql += ' AND sa.employee_id = ?';
            params.push(parseInt(employee_id, 10));
        }
        if (status && status !== 'all') {
            sql += ' AND sa.status = ?';
            params.push(status);
        }

        sql += ' ORDER BY sa.work_date DESC, sa.checkin_at DESC';

        const [rows] = await db.query(sql, params);

        const attIds = rows.map(r => r.id);
        let expByAtt = {};
        let restockByAtt = {};
        if (attIds.length > 0) {
            const placeholders = attIds.map(() => '?').join(',');
            const [[expRows], [restockRows]] = await Promise.all([
                db.query(
                    `SELECT id, attendance_id, category, amount, description, DATE_FORMAT(created_at, '%H:%i') as time
                     FROM expenses WHERE attendance_id IN (${placeholders})`,
                    attIds
                ),
                db.query(
                    `SELECT id, attendance_id, restocked_small, restocked_large, note, DATE_FORMAT(created_at, '%H:%i') as time
                     FROM shift_cup_restocks WHERE attendance_id IN (${placeholders}) ORDER BY id ASC`,
                    attIds
                ).catch(() => [[]])
            ]);
            for (const ex of expRows) {
                if (!expByAtt[ex.attendance_id]) expByAtt[ex.attendance_id] = [];
                expByAtt[ex.attendance_id].push(ex);
            }
            for (const rs of restockRows) {
                if (!restockByAtt[rs.attendance_id]) restockByAtt[rs.attendance_id] = [];
                restockByAtt[rs.attendance_id].push(rs);
            }
        }

        const formatted = rows.map(r => {
            const resolvedRow = applyResolvedShiftTime(r);
            return {
                ...resolvedRow,
                hourly_rate_snapshot: parseFloat(resolvedRow.hourly_rate_snapshot) || 0,
                calculated_pay: parseFloat(resolvedRow.calculated_pay) || 0,
                open_cash: parseFloat(resolvedRow.open_cash) || 0,
                close_cash: resolvedRow.close_cash !== null ? parseFloat(resolvedRow.close_cash) : null,
                expected_close_cash: resolvedRow.expected_close_cash !== null ? parseFloat(resolvedRow.expected_close_cash) : null,
                cash_diff: resolvedRow.cash_diff !== null ? parseFloat(resolvedRow.cash_diff) : null,
                pos_cash_sales: parseFloat(resolvedRow.pos_cash_sales) || 0,
                pos_transfer_sales: parseFloat(resolvedRow.pos_transfer_sales) || 0,
                shift_expenses_total: parseFloat(resolvedRow.shift_expenses_total) || 0,
                handover_cash_diff: resolvedRow.handover_cash_diff !== null ? parseFloat(resolvedRow.handover_cash_diff) : null,
                open_checklist: parseJsonSafe(resolvedRow.open_checklist_json),
                close_checklist: parseJsonSafe(resolvedRow.close_checklist_json),
                flags: parseJsonSafe(resolvedRow.flags_json),
                expenses: expByAtt[resolvedRow.id] || [],
                cup_restocks: restockByAtt[resolvedRow.id] || []
            };
        });

        res.json(formatted);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.adminUpdate = async (req, res) => {
    const { id } = req.params;
    const { payable_minutes, hourly_rate_snapshot, status, admin_note } = req.body || {};

    try {
        const [rows] = await db.query('SELECT * FROM shift_attendances WHERE id = ? LIMIT 1', [id]);
        if (rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy bản ghi chấm công' });
        const cur = rows[0];

        const validStatuses = ['open', 'completed', 'flagged', 'approved', 'rejected'];
        const nextStatus = validStatuses.includes(status) ? status : cur.status;
        let nextMins = payable_minutes !== undefined
            ? Math.max(0, parseInt(payable_minutes, 10) || 0)
            : cur.payable_minutes;
        if (nextStatus === 'open' && !cur.checkout_at) {
            nextMins = 0;
        }
        const nextRate = hourly_rate_snapshot !== undefined
            ? Math.max(0, parseFloat(hourly_rate_snapshot) || 0)
            : (parseFloat(cur.hourly_rate_snapshot) || 0);
        const nextPay = (nextStatus === 'rejected' || nextStatus === 'open')
            ? 0
            : Math.round((nextMins / 60) * nextRate);

        await db.query(
            `UPDATE shift_attendances
             SET payable_minutes = ?,
                 hourly_rate_snapshot = ?,
                 calculated_pay = ?,
                 status = ?,
                 admin_note = ?,
                 reviewed_at = ?
             WHERE id = ?`,
            [
                nextMins,
                nextRate,
                nextPay,
                nextStatus,
                admin_note !== undefined ? String(admin_note).trim() : cur.admin_note,
                getVietnamDateTimeStr(),
                id
            ]
        );

        res.json({
            payable_minutes: nextMins,
            hourly_rate_snapshot: nextRate,
            calculated_pay: nextPay,
            status: nextStatus,
            message: nextStatus === 'open'
                ? 'Đã chuyển ca về trạng thái Đang mở ca'
                : 'Đã cập nhật & duyệt ca chấm công thành công'
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.adminManualCreate = async (req, res) => {
    const {
        branch_id, employee_id, shift_template_id, work_date,
        checkin_time, checkout_time, payable_minutes, hourly_rate, admin_note
    } = req.body || {};

    if (!branch_id || !employee_id || !work_date || !checkin_time || !checkout_time) {
        return res.status(400).json({ error: 'Vui lòng nhập đầy đủ chi nhánh, nhân viên, ngày và giờ vào/ra' });
    }

    try {
        const [empRows] = await db.query('SELECT * FROM employees WHERE id = ? LIMIT 1', [employee_id]);
        if (empRows.length === 0) return res.status(404).json({ error: 'Nhân viên không tồn tại' });
        const emp = empRows[0];

        const checkinAt = `${work_date} ${checkin_time}:00`;
        const endDate = checkout_time <= checkin_time ? addDays(work_date, 1) : work_date;
        const checkoutAt = `${endDate} ${checkout_time}:00`;

        const actualMins = Math.max(0, Math.round((parseVNDateTimeToMs(checkoutAt) - parseVNDateTimeToMs(checkinAt)) / 60000));
        const finalMins = payable_minutes !== undefined && payable_minutes !== ''
            ? Math.max(0, parseInt(payable_minutes, 10) || 0)
            : actualMins;
        const finalRate = hourly_rate !== undefined && hourly_rate !== ''
            ? Math.max(0, parseFloat(hourly_rate) || 0)
            : (parseFloat(emp.hourly_rate) || 17000);
        const calcPay = Math.round((finalMins / 60) * finalRate);

        const [result] = await db.query(
            `INSERT INTO shift_attendances (
                branch_id, employee_id, shift_template_id, work_date, is_co_worker,
                checkin_at, checkout_at, actual_minutes, payable_minutes,
                hourly_rate_snapshot, employment_status_snapshot, role_snapshot, calculated_pay,
                open_cash, open_cup_small, open_cup_large, close_cash, close_cup_small, close_cup_large,
                flags_json, status, admin_note, reviewed_at
            ) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, 0, 0, '["manual_entry"]', 'approved', ?, ?)`,
            [
                branch_id,
                employee_id,
                shift_template_id || null,
                work_date,
                checkinAt,
                checkoutAt,
                actualMins,
                finalMins,
                finalRate,
                emp.employment_status,
                emp.role,
                calcPay,
                String(admin_note || 'Chủ quán nhập bù ca').trim(),
                getVietnamDateTimeStr()
            ]
        );

        res.status(201).json({ id: result.insertId, message: 'Đã thêm bản ghi chấm công thủ công thành công!' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.adminDelete = async (req, res) => {
    const { id } = req.params;
    try {
        await db.query('UPDATE expenses SET attendance_id = NULL WHERE attendance_id = ?', [id]);
        await db.query('UPDATE orders SET attendance_id = NULL WHERE attendance_id = ?', [id]);
        await db.query('DELETE FROM shift_attendances WHERE id = ?', [id]);
        res.json({ message: 'Đã xóa bản ghi chấm công' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};
