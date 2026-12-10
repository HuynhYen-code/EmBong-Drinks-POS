const db = require('../config/db');
const { getVietnamDateStr, getWeekStartMonday, getWeekDates, formatDateVN, resolveShiftTime, attachBranchTimes } = require('../utils/dateHelper');
const { generateFairSchedule } = require('../utils/autoScheduler');
const { STYLES, buildXlsxWorkbook } = require('../utils/excelBuilder');

const DAY_LABELS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ Nhật'];

async function buildWeekPayload(weekStartInput) {
    const weekStart = getWeekStartMonday(weekStartInput || getVietnamDateStr());
    const weekDates = getWeekDates(weekStart);

    const [[branches], [shiftTemplates], [employees], [availRows], [scheduleRows]] = await Promise.all([
        db.query('SELECT id, code, name, address, is_active FROM branches WHERE is_active = 1 ORDER BY id ASC'),
        db.query('SELECT * FROM shift_templates WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'),
        db.query(`
            SELECT id, full_name, phone, role, employment_status, primary_branch_id, hourly_rate
            FROM employees
            WHERE employment_status IN ('probation', 'official')
            ORDER BY primary_branch_id ASC, full_name ASC
        `),
        db.query(`
            SELECT id, employee_id, DATE_FORMAT(week_start, '%Y-%m-%d') as week_start,
                   DATE_FORMAT(work_date, '%Y-%m-%d') as work_date,
                   shift_template_id, allow_other_branch, note
            FROM employee_availability
            WHERE week_start = ?
        `, [weekStart]),
        db.query(`
            SELECT s.id, DATE_FORMAT(s.week_start, '%Y-%m-%d') as week_start,
                   DATE_FORMAT(s.work_date, '%Y-%m-%d') as work_date,
                   s.branch_id, s.shift_template_id, s.employee_id,
                   s.is_locked, s.is_published, s.note,
                   e.full_name as employee_name, e.role as employee_role,
                   e.employment_status as employee_status, e.primary_branch_id,
                   b.code as branch_code, st.name as shift_name, st.start_time, st.end_time
            FROM shift_schedules s
            JOIN employees e ON s.employee_id = e.id
            JOIN branches b ON s.branch_id = b.id
            JOIN shift_templates st ON s.shift_template_id = st.id
            WHERE s.week_start = ?
            ORDER BY s.work_date ASC, st.sort_order ASC, s.branch_id ASC, s.id ASC
        `, [weekStart])
    ]);

    // Tính toán thống kê độ công bằng hiện tại
    const availByEmp = new Map();
    for (const a of availRows) {
        if (!availByEmp.has(a.employee_id)) availByEmp.set(a.employee_id, new Set());
        availByEmp.get(a.employee_id).add(`${a.work_date}__${a.shift_template_id}`);
    }

    const assignedByEmp = new Map();
    for (const s of scheduleRows) {
        assignedByEmp.set(s.employee_id, (assignedByEmp.get(s.employee_id) || 0) + 1);
    }

    const totalAvail = Array.from(availByEmp.values()).reduce((sum, set) => sum + set.size, 0);
    const defaultSlotsPerWeek = weekDates.length * branches.length * shiftTemplates.reduce(
        (sum, t) => sum + (parseInt(t.default_required_staff, 10) || 1),
        0
    );
    const baseTargetPool = Math.max(defaultSlotsPerWeek, scheduleRows.length);

    const fairness_stats = employees.map(emp => {
        const available_count = availByEmp.has(emp.id) ? availByEmp.get(emp.id).size : 0;
        const assigned_count = assignedByEmp.get(emp.id) || 0;
        const target_shifts = totalAvail > 0 ? Number(((baseTargetPool * available_count) / totalAvail).toFixed(1)) : 0;
        const ratio_pct = available_count > 0 ? Math.round((assigned_count / available_count) * 100) : 0;
        return {
            employee_id: emp.id,
            full_name: emp.full_name,
            primary_branch_id: emp.primary_branch_id,
            role: emp.role,
            employment_status: emp.employment_status,
            available_count,
            assigned_count,
            target_shifts,
            ratio_pct
        };
    });

    const formattedTemplates = shiftTemplates.map(attachBranchTimes);
    const tplById = new Map(formattedTemplates.map(t => [Number(t.id), t]));
    const formattedSchedules = scheduleRows.map(s => {
        const bt = resolveShiftTime(tplById.get(Number(s.shift_template_id)) || s, s.branch_id);
        return { ...s, start_time: bt.start_time, end_time: bt.end_time };
    });

    const is_published = formattedSchedules.length > 0 && formattedSchedules.every(s => Number(s.is_published) === 1);

    return {
        week_start: weekStart,
        week_dates: weekDates,
        branches,
        shift_templates: formattedTemplates,
        employees,
        availability: availRows,
        schedules: formattedSchedules,
        fairness_stats,
        is_published
    };
}

exports.getWeekData = async (req, res) => {
    try {
        const payload = await buildWeekPayload(req.query.week_start);
        res.json(payload);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.autoGenerate = async (req, res) => {
    const { week_start, allow_double_shift, allow_cross_branch, slot_staff_overrides } = req.body || {};
    const weekStart = getWeekStartMonday(week_start || getVietnamDateStr());

    try {
        const current = await buildWeekPayload(weekStart);
        const lockedSchedules = current.schedules.filter(s => Number(s.is_locked) === 1);

        const result = generateFairSchedule({
            branches: current.branches,
            shiftTemplates: current.shift_templates,
            weekStart,
            employees: current.employees,
            availabilityRows: current.availability,
            lockedSchedules,
            options: {
                allowDoubleShiftSameDay: Boolean(allow_double_shift),
                allowCrossBranch: allow_cross_branch !== false,
                slotStaffOverrides: slot_staff_overrides || {}
            }
        });

        const connection = await db.getConnection();
        try {
            await connection.beginTransaction();
            await connection.query(
                'DELETE FROM shift_schedules WHERE week_start = ? AND is_locked = 0',
                [weekStart]
            );

            if (result.assignments.length > 0) {
                const insertRows = result.assignments.map(a => [
                    weekStart,
                    a.work_date,
                    a.branch_id,
                    a.shift_template_id,
                    a.employee_id,
                    0,
                    0,
                    ''
                ]);
                await connection.query(
                    `INSERT IGNORE INTO shift_schedules
                     (week_start, work_date, branch_id, shift_template_id, employee_id, is_locked, is_published, note)
                     VALUES ?`,
                    [insertRows]
                );
            }

            await connection.commit();
            connection.release();
        } catch (err) {
            await connection.rollback();
            connection.release();
            throw err;
        }

        const updated = await buildWeekPayload(weekStart);
        res.json({
            ...updated,
            unfilled_slots: result.unfilledSlots,
            generated_count: result.assignments.length,
            message: result.unfilledSlots.length === 0
                ? `Đã xếp tự động ${result.assignments.length} ca công bằng theo lịch rảnh!`
                : `Đã xếp ${result.assignments.length} ca (còn ${result.unfilledSlots.length} ca chưa có người đăng ký rảnh).`
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.assignSingle = async (req, res) => {
    const { week_start, work_date, branch_id, shift_template_id, employee_id, is_locked, note } = req.body || {};
    if (!work_date || !branch_id || !shift_template_id || !employee_id) {
        return res.status(400).json({ error: 'Thiếu thông tin ngày, chi nhánh, khung ca hoặc nhân viên' });
    }

    const weekStart = week_start ? getWeekStartMonday(week_start) : getWeekStartMonday(work_date);

    try {
        // Kiểm tra trùng ca ở chi nhánh khác trong cùng khung giờ
        const [conflicts] = await db.query(
            `SELECT s.id, s.branch_id, b.code as branch_code
             FROM shift_schedules s
             JOIN branches b ON s.branch_id = b.id
             WHERE s.work_date = ? AND s.shift_template_id = ? AND s.employee_id = ?`,
            [work_date, shift_template_id, employee_id]
        );

        if (conflicts.length > 0) {
            const c = conflicts[0];
            if (Number(c.branch_id) === Number(branch_id)) {
                return res.status(400).json({ error: 'Nhân viên này đã có tên trong ca làm này rồi' });
            }
            return res.status(400).json({
                error: `Nhân viên đã được xếp cùng giờ tại ${c.branch_code}, không thể làm 2 chi nhánh cùng lúc!`
            });
        }

        // Kiểm tra xem tuần này đã công bố chưa để đồng bộ trạng thái
        const [pubCheck] = await db.query(
            'SELECT MAX(is_published) as pub FROM shift_schedules WHERE week_start = ?',
            [weekStart]
        );
        const weekPub = Number(pubCheck[0]?.pub) === 1 ? 1 : 0;

        const [result] = await db.query(
            `INSERT INTO shift_schedules
             (week_start, work_date, branch_id, shift_template_id, employee_id, is_locked, is_published, note)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                weekStart,
                work_date,
                branch_id,
                shift_template_id,
                employee_id,
                is_locked === 0 || is_locked === false ? 0 : 1,
                weekPub,
                String(note || '').trim().slice(0, 255)
            ]
        );

        res.status(201).json({ id: result.insertId, message: 'Đã xếp ca cho nhân viên thành công' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.updateAssignment = async (req, res) => {
    const { id } = req.params;
    const { is_locked, note } = req.body || {};
    try {
        await db.query(
            'UPDATE shift_schedules SET is_locked = COALESCE(?, is_locked), note = COALESCE(?, note) WHERE id = ?',
            [
                is_locked !== undefined ? (is_locked ? 1 : 0) : null,
                note !== undefined ? String(note).trim().slice(0, 255) : null,
                id
            ]
        );
        res.json({ message: 'Đã cập nhật ca xếp' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.deleteAssignment = async (req, res) => {
    const { id } = req.params;
    try {
        await db.query('DELETE FROM shift_schedules WHERE id = ?', [id]);
        res.json({ message: 'Đã gỡ nhân viên khỏi ca' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.publishWeek = async (req, res) => {
    const weekStart = getWeekStartMonday(req.body?.week_start || getVietnamDateStr());
    const isPublished = req.body?.is_published === 0 || req.body?.is_published === false ? 0 : 1;
    try {
        await db.query(
            'UPDATE shift_schedules SET is_published = ? WHERE week_start = ?',
            [isPublished, weekStart]
        );
        res.json({
            is_published: Boolean(isPublished),
            message: isPublished
                ? 'Đã công bố lịch làm việc tuần! Nhân viên có thể xem ngay trên cổng cá nhân.'
                : 'Đã chuyển lịch tuần về trạng thái Nháp.'
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.exportWeekExcel = async (req, res) => {
    try {
        const data = await buildWeekPayload(req.query.week_start);
        const startDisp = formatDateVN(data.week_dates[0]);
        const endDisp = formatDateVN(data.week_dates[6]);

        const sheet1Rows = [
            { height: 28, cells: [{ v: `THỜI KHÓA BIỂU LÀM VIỆC TUẦN (${startDisp} – ${endDisp}) — EM BÔNG`, s: STYLES.TITLE }] },
            []
        ];

        for (const branch of data.branches) {
            sheet1Rows.push({
                height: 22,
                cells: [{ v: `CHI NHÁNH: ${branch.name} (${branch.address || ''})`, s: STYLES.SECTION }]
            });
            sheet1Rows.push({
                height: 24,
                cells: [
                    { v: 'Ca làm việc', s: STYLES.HEADER_LEFT },
                    ...data.week_dates.map((d, i) => ({
                        v: `${DAY_LABELS[i]} (${d.slice(8, 10)}/${d.slice(5, 7)})`,
                        s: STYLES.HEADER_CENTER
                    }))
                ]
            });

            for (const tpl of data.shift_templates) {
                const bt = resolveShiftTime(tpl, branch.id);
                const rowCells = [{ v: `${tpl.name}\n(${bt.start_time}-${bt.end_time})`, s: STYLES.TEXT_WRAP }];
                for (const d of data.week_dates) {
                    const matched = data.schedules.filter(
                        s => Number(s.branch_id) === Number(branch.id) &&
                             s.work_date === d &&
                             Number(s.shift_template_id) === Number(tpl.id)
                    );
                    const text = matched.length > 0
                        ? matched.map(m => `${m.employee_name}${m.note ? ` (${m.note})` : ''}`).join(', ')
                        : '— Trống —';
                    rowCells.push({ v: text, s: STYLES.TEXT_WRAP });
                }
                sheet1Rows.push({ height: 34, cells: rowCells });
            }
            sheet1Rows.push([]);
        }

        const sheet2Rows = [
            { height: 28, cells: [{ v: `TỔNG HỢP LỊCH RẢNH & PHÂN BỔ CÔNG BẰNG (${startDisp} – ${endDisp})`, s: STYLES.TITLE }] },
            [],
            {
                height: 24,
                cells: [
                    { v: 'Nhân viên', s: STYLES.HEADER_LEFT },
                    { v: 'CN Chính', s: STYLES.HEADER_CENTER },
                    { v: 'Trạng thái', s: STYLES.HEADER_CENTER },
                    { v: 'Số ca rảnh ĐK', s: STYLES.HEADER_RIGHT },
                    { v: 'Chỉ tiêu tỉ lệ', s: STYLES.HEADER_RIGHT },
                    { v: 'Số ca được xếp', s: STYLES.HEADER_RIGHT },
                    { v: 'Tỉ lệ nhận ca', s: STYLES.HEADER_RIGHT }
                ]
            }
        ];

        const branchCodeMap = new Map(data.branches.map(b => [Number(b.id), b.code]));
        for (const st of data.fairness_stats) {
            sheet2Rows.push({
                cells: [
                    { v: st.full_name, s: STYLES.TEXT },
                    { v: branchCodeMap.get(Number(st.primary_branch_id)) || `CN${st.primary_branch_id}`, s: STYLES.CENTER },
                    { v: st.role === 'manager' ? 'Quản lý' : (st.employment_status === 'probation' ? 'Thử việc' : 'Chính thức'), s: STYLES.CENTER },
                    { v: st.available_count, s: STYLES.INT },
                    { v: st.target_shifts, s: STYLES.TEXT },
                    { v: st.assigned_count, s: STYLES.INT },
                    { v: st.available_count > 0 ? st.assigned_count / st.available_count : 0, s: STYLES.PERCENT }
                ]
            });
        }

        const xlsxBuffer = buildXlsxWorkbook([
            {
                name: 'Lich Lam Viec Tuan',
                columns: [22, 22, 22, 22, 22, 22, 22, 22],
                merges: ['A1:H1'],
                rows: sheet1Rows
            },
            {
                name: 'Ti Le Phan Ca',
                columns: [26, 12, 14, 15, 16, 16, 15],
                merges: ['A1:G1'],
                rows: sheet2Rows
            }
        ]);

        const filename = `Lich_Lam_Viec_EmBong_${data.week_start}.xlsx`;
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(xlsxBuffer);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

// === API dành cho Nhân Viên ===

exports.getMyAvailability = async (req, res) => {
    const weekStart = getWeekStartMonday(req.query.week_start || getVietnamDateStr());
    const weekDates = getWeekDates(weekStart);

    try {
        const [[branches], [shiftTemplates], [slots]] = await Promise.all([
            db.query('SELECT id, code, name, address FROM branches WHERE is_active = 1 ORDER BY id ASC'),
            db.query('SELECT * FROM shift_templates WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'),
            db.query(`
                SELECT DATE_FORMAT(work_date, '%Y-%m-%d') as work_date,
                       shift_template_id, allow_other_branch, note
                FROM employee_availability
                WHERE employee_id = ? AND week_start = ?
            `, [req.employee.id, weekStart])
        ]);

        res.json({
            week_start: weekStart,
            week_dates: weekDates,
            branches,
            shift_templates: shiftTemplates.map(attachBranchTimes),
            slots
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.saveMyAvailability = async (req, res) => {
    const { week_start, slots, allow_other_branch, note } = req.body || {};
    const weekStart = getWeekStartMonday(week_start || getVietnamDateStr());
    const weekDates = new Set(getWeekDates(weekStart));

    if (!Array.isArray(slots)) {
        return res.status(400).json({ error: 'Danh sách ca rảnh không hợp lệ' });
    }

    const cleanSlots = [];
    const seen = new Set();
    const allowOther = allow_other_branch === 0 || allow_other_branch === false ? 0 : 1;

    for (const s of slots) {
        const workDate = String(s.work_date || '').slice(0, 10);
        const tplId = parseInt(s.shift_template_id, 10);
        if (!weekDates.has(workDate) || !Number.isFinite(tplId)) continue;
        const key = `${workDate}__${tplId}`;
        if (seen.has(key)) continue;
        seen.add(key);

        cleanSlots.push([
            req.employee.id,
            weekStart,
            workDate,
            tplId,
            s.allow_other_branch !== undefined ? (s.allow_other_branch ? 1 : 0) : allowOther,
            String(s.note ?? note ?? '').trim().slice(0, 255)
        ]);
    }

    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        await connection.query(
            'DELETE FROM employee_availability WHERE employee_id = ? AND week_start = ?',
            [req.employee.id, weekStart]
        );
        if (cleanSlots.length > 0) {
            await connection.query(
                `INSERT INTO employee_availability
                 (employee_id, week_start, work_date, shift_template_id, allow_other_branch, note)
                 VALUES ?`,
                [cleanSlots]
            );
        }
        await connection.commit();
        connection.release();
        res.json({
            count: cleanSlots.length,
            message: `Đã gửi lịch rảnh (${cleanSlots.length} ca) cho tuần ${formatDateVN(weekStart)}!`
        });
    } catch (err) {
        await connection.rollback();
        connection.release();
        res.status(500).json({ error: err.message });
    }
};

exports.getPublishedSchedule = async (req, res) => {
    const weekStart = getWeekStartMonday(req.query.week_start || getVietnamDateStr());
    const weekDates = getWeekDates(weekStart);

    try {
        const [[branches], [shiftTemplates], [schedules]] = await Promise.all([
            db.query('SELECT id, code, name, address FROM branches WHERE is_active = 1 ORDER BY id ASC'),
            db.query('SELECT * FROM shift_templates WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'),
            db.query(`
                SELECT s.id, DATE_FORMAT(s.work_date, '%Y-%m-%d') as work_date,
                       s.branch_id, s.shift_template_id, s.employee_id, s.note,
                       e.full_name as employee_name,
                       b.code as branch_code, st.name as shift_name, st.start_time, st.end_time
                FROM shift_schedules s
                JOIN employees e ON s.employee_id = e.id
                JOIN branches b ON s.branch_id = b.id
                JOIN shift_templates st ON s.shift_template_id = st.id
                WHERE s.week_start = ? AND s.is_published = 1
                ORDER BY s.work_date ASC, st.sort_order ASC, s.branch_id ASC
            `, [weekStart])
        ]);

        const formattedTemplates = shiftTemplates.map(attachBranchTimes);
        const tplById = new Map(formattedTemplates.map(t => [Number(t.id), t]));
        const formattedSchedules = schedules.map(s => {
            const bt = resolveShiftTime(tplById.get(Number(s.shift_template_id)) || s, s.branch_id);
            return { ...s, start_time: bt.start_time, end_time: bt.end_time };
        });

        res.json({
            week_start: weekStart,
            week_dates: weekDates,
            branches,
            shift_templates: formattedTemplates,
            schedules: formattedSchedules,
            my_employee_id: req.employee.id
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};
