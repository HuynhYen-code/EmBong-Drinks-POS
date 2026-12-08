const { getWeekDates } = require('./dateHelper');

/**
 * Xếp ca tự động công bằng theo tỉ lệ số ca rảnh đăng ký của từng nhân viên.
 * Ưu tiên chi nhánh chính của nhân viên, tránh trùng giờ giữa 2 chi nhánh,
 * tối ưu tỉ lệ nhận ca (đăng ký rảnh càng nhiều -> được xếp càng nhiều tương ứng).
 */
function generateFairSchedule({
    branches = [],
    shiftTemplates = [],
    weekStart,
    employees = [],
    availabilityRows = [],
    lockedSchedules = [],
    options = {}
}) {
    const allowDoubleShiftSameDay = Boolean(options.allowDoubleShiftSameDay);
    const allowCrossBranch = options.allowCrossBranch !== false;
    const slotStaffOverrides = options.slotStaffOverrides || {};

    const activeBranches = branches.filter(b => Number(b.is_active) !== 0);
    const activeTemplates = [...shiftTemplates]
        .filter(t => Number(t.is_active) !== 0)
        .sort((a, b) => (a.sort_order - b.sort_order) || (a.id - b.id));
    const weekDates = getWeekDates(weekStart);

    const activeEmployees = employees.filter(
        e => e.employment_status === 'probation' || e.employment_status === 'official'
    );
    const empById = new Map(activeEmployees.map(e => [Number(e.id), e]));

    // 1. Tổng hợp lịch rảnh theo từng nhân viên
    const availByEmp = new Map(); // empId -> Map("YYYY-MM-DD__shiftTplId" -> { allow_other_branch })
    const validDateSet = new Set(weekDates);
    const validTplSet = new Set(activeTemplates.map(t => Number(t.id)));

    for (const row of availabilityRows) {
        const empId = Number(row.employee_id);
        const dateStr = String(row.work_date).slice(0, 10);
        const tplId = Number(row.shift_template_id);
        if (!empById.has(empId) || !validDateSet.has(dateStr) || !validTplSet.has(tplId)) continue;

        if (!availByEmp.has(empId)) availByEmp.set(empId, new Map());
        availByEmp.get(empId).set(`${dateStr}__${tplId}`, {
            allow_other_branch: Number(row.allow_other_branch) !== 0
        });
    }

    // 2. Xử lý các ca đã khóa tay (is_locked = 1) trước
    const lockedCountPerSlot = new Map(); // "date__branch__tpl" -> count
    const empAssignedCount = new Map(); // empId -> total shifts (locked + auto)
    const empTimeBusy = new Set(); // "empId__date__tpl"
    const empDateCount = new Map(); // "empId__date" -> count on that day

    for (const emp of activeEmployees) {
        empAssignedCount.set(Number(emp.id), 0);
    }

    for (const ls of lockedSchedules) {
        const dateStr = String(ls.work_date).slice(0, 10);
        const branchId = Number(ls.branch_id);
        const tplId = Number(ls.shift_template_id);
        const empId = Number(ls.employee_id);
        const slotKey = `${dateStr}__${branchId}__${tplId}`;

        lockedCountPerSlot.set(slotKey, (lockedCountPerSlot.get(slotKey) || 0) + 1);
        empAssignedCount.set(empId, (empAssignedCount.get(empId) || 0) + 1);
        empTimeBusy.add(`${empId}__${dateStr}__${tplId}`);
        empDateCount.set(`${empId}__${dateStr}`, (empDateCount.get(`${empId}__${dateStr}`) || 0) + 1);
    }

    // 3. Xây dựng danh sách tất cả vị trí ca cần xếp
    let totalSlotsNeeded = 0;
    const openPositions = [];

    for (const work_date of weekDates) {
        for (const tpl of activeTemplates) {
            for (const branch of activeBranches) {
                const slotKey = `${work_date}__${branch.id}__${tpl.id}`;
                const required = Math.max(
                    0,
                    parseInt(
                        slotStaffOverrides[slotKey] !== undefined
                            ? slotStaffOverrides[slotKey]
                            : (tpl.default_required_staff ?? 1),
                        10
                    ) || 0
                );
                totalSlotsNeeded += required;
                const locked = lockedCountPerSlot.get(slotKey) || 0;
                const remaining = Math.max(0, required - locked);
                for (let copy = 0; copy < remaining; copy++) {
                    openPositions.push({
                        work_date,
                        branch_id: Number(branch.id),
                        branch_code: branch.code,
                        shift_template_id: Number(tpl.id),
                        shift_name: tpl.name,
                        sort_order: Number(tpl.sort_order) || 1
                    });
                }
            }
        }
    }

    // 4. Tính chỉ tiêu tỉ lệ công bằng T_i = totalSlotsNeeded * (A_i / sumA)
    const availCountByEmp = new Map();
    let totalAvailSum = 0;
    for (const emp of activeEmployees) {
        const empId = Number(emp.id);
        const aCount = availByEmp.has(empId) ? availByEmp.get(empId).size : 0;
        availCountByEmp.set(empId, aCount);
        totalAvailSum += aCount;
    }

    const targetByEmp = new Map();
    for (const emp of activeEmployees) {
        const empId = Number(emp.id);
        const aCount = availCountByEmp.get(empId) || 0;
        const target = totalAvailSum > 0 ? (totalSlotsNeeded * aCount) / totalAvailSum : 0;
        targetByEmp.set(empId, target);
    }

    const isEligible = (emp, slot) => {
        const empId = Number(emp.id);
        const empAvail = availByEmp.get(empId);
        if (!empAvail) return false;
        const slotAvail = empAvail.get(`${slot.work_date}__${slot.shift_template_id}`);
        if (!slotAvail) return false;

        // Không được trùng cùng khung giờ ở bất kỳ chi nhánh nào
        if (empTimeBusy.has(`${empId}__${slot.work_date}__${slot.shift_template_id}`)) {
            return false;
        }

        // Kiểm tra chi nhánh chính vs chi nhánh phụ
        if (Number(emp.primary_branch_id) !== Number(slot.branch_id)) {
            if (!allowCrossBranch || !slotAvail.allow_other_branch) {
                return false;
            }
        }

        // Kiểm tra làm 2 ca/ngày
        if (!allowDoubleShiftSameDay) {
            if ((empDateCount.get(`${empId}__${slot.work_date}`) || 0) >= 1) {
                return false;
            }
        }

        return true;
    };

    const scoreCandidate = (emp, slot) => {
        const empId = Number(emp.id);
        const isPrimary = Number(emp.primary_branch_id) === Number(slot.branch_id) ? 1 : 0;
        const sameDayCount = empDateCount.get(`${empId}__${slot.work_date}`) || 0;
        const assigned = empAssignedCount.get(empId) || 0;
        const target = targetByEmp.get(empId) || 0;
        const aCount = Math.max(1, availCountByEmp.get(empId) || 1);
        const deficit = target - assigned;
        const ratio = assigned / aCount;

        return (isPrimary * 1000) - (sameDayCount * 500) + (deficit * 100) - (ratio * 50);
    };

    // 5. Gán ca theo thứ tự MRV (ca ít người rảnh nhất xếp trước)
    const remainingSlots = [...openPositions];
    const assignments = [];

    while (remainingSlots.length > 0) {
        let bestSlotIdx = -1;
        let bestCandidates = [];

        for (let i = 0; i < remainingSlots.length; i++) {
            const slot = remainingSlots[i];
            const candidates = activeEmployees.filter(emp => isEligible(emp, slot));
            if (candidates.length === 0) continue;

            if (
                bestSlotIdx === -1 ||
                candidates.length < bestCandidates.length ||
                (candidates.length === bestCandidates.length && (
                    slot.work_date < remainingSlots[bestSlotIdx].work_date ||
                    (slot.work_date === remainingSlots[bestSlotIdx].work_date && slot.sort_order < remainingSlots[bestSlotIdx].sort_order)
                ))
            ) {
                bestSlotIdx = i;
                bestCandidates = candidates;
            }
        }

        if (bestSlotIdx === -1) {
            break;
        }

        const chosenSlot = remainingSlots.splice(bestSlotIdx, 1)[0];
        bestCandidates.sort((a, b) => {
            const diff = scoreCandidate(b, chosenSlot) - scoreCandidate(a, chosenSlot);
            if (Math.abs(diff) > 1e-6) return diff;
            const aAssigned = empAssignedCount.get(Number(a.id)) || 0;
            const bAssigned = empAssignedCount.get(Number(b.id)) || 0;
            if (aAssigned !== bAssigned) return aAssigned - bAssigned;
            return Number(a.id) - Number(b.id);
        });

        const winner = bestCandidates[0];
        const winId = Number(winner.id);

        assignments.push({
            ...chosenSlot,
            employee_id: winId
        });

        empAssignedCount.set(winId, (empAssignedCount.get(winId) || 0) + 1);
        empTimeBusy.add(`${winId}__${chosenSlot.work_date}__${chosenSlot.shift_template_id}`);
        empDateCount.set(`${winId}__${chosenSlot.work_date}`, (empDateCount.get(`${winId}__${chosenSlot.work_date}`) || 0) + 1);
    }

    // 6. Tối ưu cục bộ (Fairness Local Swap Pass) để giảm độ lệch bình phương so với chỉ tiêu T_i
    const fairnessError = () => {
        let sum = 0;
        for (const emp of activeEmployees) {
            const empId = Number(emp.id);
            if ((availCountByEmp.get(empId) || 0) <= 0) continue;
            const diff = (empAssignedCount.get(empId) || 0) - (targetByEmp.get(empId) || 0);
            sum += diff * diff;
        }
        return sum;
    };

    let improved = true;
    let iter = 0;
    while (improved && iter < 120) {
        improved = false;
        iter++;
        const currentCost = fairnessError();

        for (let i = 0; i < assignments.length; i++) {
            const a = assignments[i];
            const curEmp = empById.get(a.employee_id);
            if (!curEmp) continue;
            const curIsPrimary = Number(curEmp.primary_branch_id) === Number(a.branch_id) ? 1 : 0;

            // Tạm gỡ trạng thái của a để kiểm tra ứng viên thay thế
            empTimeBusy.delete(`${a.employee_id}__${a.work_date}__${a.shift_template_id}`);
            empDateCount.set(`${a.employee_id}__${a.work_date}`, (empDateCount.get(`${a.employee_id}__${a.work_date}`) || 1) - 1);
            empAssignedCount.set(a.employee_id, (empAssignedCount.get(a.employee_id) || 1) - 1);

            let bestReplacement = null;
            let bestCost = currentCost - 1e-6;

            for (const cand of activeEmployees) {
                const candId = Number(cand.id);
                if (candId === a.employee_id) continue;
                if (!isEligible(cand, a)) continue;

                const candIsPrimary = Number(cand.primary_branch_id) === Number(a.branch_id) ? 1 : 0;
                if (candIsPrimary < curIsPrimary) continue; // Không đẩy người chi nhánh chính ra để thay bằng người chi nhánh phụ

                empAssignedCount.set(candId, (empAssignedCount.get(candId) || 0) + 1);
                const nextCost = fairnessError();
                empAssignedCount.set(candId, (empAssignedCount.get(candId) || 1) - 1);

                if (nextCost < bestCost) {
                    bestCost = nextCost;
                    bestReplacement = candId;
                }
            }

            if (bestReplacement !== null) {
                a.employee_id = bestReplacement;
                empTimeBusy.add(`${bestReplacement}__${a.work_date}__${a.shift_template_id}`);
                empDateCount.set(`${bestReplacement}__${a.work_date}`, (empDateCount.get(`${bestReplacement}__${a.work_date}`) || 0) + 1);
                empAssignedCount.set(bestReplacement, (empAssignedCount.get(bestReplacement) || 0) + 1);
                improved = true;
                break;
            } else {
                // Khôi phục lại a
                empTimeBusy.add(`${a.employee_id}__${a.work_date}__${a.shift_template_id}`);
                empDateCount.set(`${a.employee_id}__${a.work_date}`, (empDateCount.get(`${a.employee_id}__${a.work_date}`) || 0) + 1);
                empAssignedCount.set(a.employee_id, (empAssignedCount.get(a.employee_id) || 0) + 1);
            }
        }
    }

    const employeeStats = activeEmployees.map(emp => {
        const empId = Number(emp.id);
        const available_count = availCountByEmp.get(empId) || 0;
        const assigned_count = empAssignedCount.get(empId) || 0;
        const target_shifts = Number((targetByEmp.get(empId) || 0).toFixed(1));
        const ratio_pct = available_count > 0 ? Math.round((assigned_count / available_count) * 100) : 0;
        return {
            employee_id: empId,
            full_name: emp.full_name,
            primary_branch_id: Number(emp.primary_branch_id),
            role: emp.role,
            employment_status: emp.employment_status,
            available_count,
            target_shifts,
            assigned_count,
            ratio_pct
        };
    });

    return {
        assignments,
        unfilledSlots: remainingSlots,
        employeeStats
    };
}

module.exports = {
    generateFairSchedule
};
