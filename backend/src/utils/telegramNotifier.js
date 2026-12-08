const { formatDateVN } = require('./dateHelper');

function formatMoney(val) {
    return `${Math.round(Number(val) || 0).toLocaleString('vi-VN')}đ`;
}

function parseChecklistAlerts(checklistJson) {
    try {
        const list = typeof checklistJson === 'string' ? JSON.parse(checklistJson) : (checklistJson || []);
        if (!Array.isArray(list)) return [];
        const labelMap = {
            low: 'Sắp hết',
            out: 'Đã hết',
            damaged: 'Hư hỏng'
        };
        return list
            .filter(i => i && i.status && i.status !== 'ok')
            .map(i => `• ${i.name}: ${labelMap[i.status] || i.status}${i.note ? ` (${i.note})` : ''}`);
    } catch (e) {
        return [];
    }
}

async function sendShiftTelegramNotification({ type, attendance, branch, employee, settings }) {
    try {
        const token = (settings?.telegram_bot_token || '').trim();
        const chatId = (settings?.telegram_chat_id || '').trim();
        if (!token || !chatId || typeof fetch !== 'function') return;

        const isCheckin = type === 'checkin';
        const title = isCheckin ? '🟢 BÁO CÁO ĐẦU CA' : '🔴 BÁO CÁO CUỐI CA';
        const branchName = branch?.name || branch?.code || `CN${attendance.branch_id}`;
        const empName = employee?.full_name || 'Nhân viên';
        const dateDisplay = formatDateVN(attendance.work_date);
        const timeStr = isCheckin
            ? String(attendance.checkin_at || '').slice(11, 16)
            : String(attendance.checkout_at || '').slice(11, 16);

        const lines = [
            `${title} — ${branchName}`,
            `👤 NV: ${empName} · 📅 ${dateDisplay} (${timeStr})`,
        ];

        if (isCheckin) {
            lines.push(`💵 Tiền đầu két: ${formatMoney(attendance.open_cash)}`);
            lines.push(`🥤 Ly đầu ca: 700ml (${attendance.open_cup_small}) | 1000ml (${attendance.open_cup_large})`);
            if (attendance.open_distance_m !== null && attendance.open_distance_m !== undefined) {
                lines.push(`📍 GPS cách quán: ${attendance.open_distance_m}m`);
            }
            const alerts = parseChecklistAlerts(attendance.open_checklist_json);
            if (alerts.length > 0) {
                lines.push(`⚠️ Nguyên liệu đầu ca:\n${alerts.join('\n')}`);
            }
            if (attendance.open_note) lines.push(`📝 Ghi chú: ${attendance.open_note}`);
        } else {
            lines.push(`⏱️ Giờ tính lương: ${attendance.payable_minutes} phút (${formatMoney(attendance.calculated_pay)})`);
            lines.push(`💵 Tiền cuối két: ${formatMoney(attendance.close_cash)} (Lệch POS: ${formatMoney(attendance.cash_diff)})`);
            lines.push(`🥤 Ly cuối ca: 700ml (${attendance.close_cup_small}, lệch ${attendance.cup_small_diff ?? 0}) | 1000ml (${attendance.close_cup_large}, lệch ${attendance.cup_large_diff ?? 0})`);
            const alerts = parseChecklistAlerts(attendance.close_checklist_json);
            if (alerts.length > 0) {
                lines.push(`⚠️ Nguyên liệu cuối ca:\n${alerts.join('\n')}`);
            }
            if (attendance.close_note) lines.push(`📝 Ghi chú: ${attendance.close_note}`);
        }

        let flags = [];
        try {
            flags = JSON.parse(attendance.flags_json || '[]');
        } catch (e) {}
        if (flags.length > 0) {
            lines.push(`🚨 Cảnh báo: ${flags.join(', ')}`);
        }

        const caption = lines.join('\n').slice(0, 1000);
        const photoUrl = isCheckin ? attendance.open_photo_url : attendance.close_photo_url;

        if (photoUrl) {
            const resp = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    chat_id: chatId,
                    photo: photoUrl,
                    caption
                })
            });
            if (resp.ok) return;
        }

        await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                chat_id: chatId,
                text: caption
            })
        });
    } catch (err) {
        console.warn('[Telegram Notifier Warning]', err.message);
    }
}

module.exports = {
    sendShiftTelegramNotification
};
