const { formatDateVN } = require('./dateHelper');

const FLAG_LABELS_VI = {
    outside_gps: 'Ngoài phạm vi GPS',
    gps_denied: 'Không bật GPS',
    file_fallback: 'Ảnh từ thư viện/tệp',
    late_checkin: 'Mở ca trễ',
    early_leave: 'Kết ca sớm',
    late_checkout_ot: 'Kết ca trễ (OT)',
    unscheduled_shift: 'Ngoài lịch phân ca',
    handover_mismatch: 'Lệch bàn giao ca trước',
    cash_mismatch: 'Lệch tiền két POS',
    cup_mismatch: 'Lệch ly POS',
    low_stock_alert: 'Có nguyên liệu hết/sắp hết/hư',
    recounted_after_warning: 'Đã kiểm đếm lại sau cảnh báo',
    manual_entry: 'Nhập thủ công'
};

const WARNING_CATEGORY_LABELS_VI = {
    formula: 'Quên công thức / Pha sai',
    shift_mismatch: 'Lệch két / Lệch ly kết ca',
    lateness: 'Đi trễ / Bỏ ca',
    hygiene: 'Vệ sinh / Thái độ',
    general: 'Vi phạm / Lưu ý khác'
};

function formatMoney(val) {
    return `${Math.round(Number(val) || 0).toLocaleString('vi-VN')}đ`;
}

function formatSignedMoney(val) {
    const n = Math.round(Number(val) || 0);
    return `${n > 0 ? '+' : ''}${n.toLocaleString('vi-VN')}đ`;
}

function formatSignedNum(val) {
    const n = parseInt(val, 10) || 0;
    return `${n > 0 ? '+' : ''}${n}`;
}

function parseChecklistByStatus(checklistJson) {
    const grouped = { out: [], low: [], damaged: [] };
    try {
        const list = typeof checklistJson === 'string' ? JSON.parse(checklistJson) : (checklistJson || []);
        if (!Array.isArray(list)) return grouped;
        for (const item of list) {
            if (!item || !item.name || !item.status || item.status === 'ok') continue;
            const entry = `• ${String(item.name).trim()}${item.note ? ` — ${String(item.note).trim()}` : ''}`;
            if (item.status === 'out') grouped.out.push(entry);
            else if (item.status === 'low') grouped.low.push(entry);
            else if (item.status === 'damaged') grouped.damaged.push(entry);
        }
    } catch (e) {}
    return grouped;
}

function buildShiftTelegramMessage({ type, attendance, branch, employee }) {
    const isCheckin = type === 'checkin';
    const title = isCheckin ? '🟢 BÁO CÁO ĐẦU CA' : '🔴 BÁO CÁO CUỐI CA';
    const branchName = branch?.name || branch?.code || `CN${attendance.branch_id}`;
    const empName = employee?.full_name || attendance.employee_name || 'Nhân viên';
    const shiftLabel = attendance.shift_name
        ? (attendance.start_time && attendance.end_time
            ? `${attendance.shift_name} (${attendance.start_time}–${attendance.end_time})`
            : attendance.shift_name)
        : '';
    const dateDisplay = formatDateVN(attendance.work_date);
    const checkinTime = String(attendance.checkin_at || '').slice(11, 16);
    const checkoutTime = String(attendance.checkout_at || '').slice(11, 16);
    const timeLine = isCheckin
        ? `📅 ${dateDisplay} · 🕒 ${checkinTime}`
        : `📅 ${dateDisplay} · 🕒 ${checkinTime} → ${checkoutTime}`;

    const lines = [
        `${title} — ${branchName}`,
        `👤 NV: ${empName}${shiftLabel ? ` · ${shiftLabel}` : ''}`,
        timeLine
    ];

    if (isCheckin) {
        lines.push(`💵 Tiền đầu két: ${formatMoney(attendance.open_cash)}`);
        lines.push(`🥤 Ly đầu ca: 700ml (${attendance.open_cup_small ?? 0}) | 1000ml (${attendance.open_cup_large ?? 0})`);
        const hCash = Number(attendance.handover_cash_diff) || 0;
        const hSmall = Number(attendance.handover_cup_small_diff) || 0;
        const hLarge = Number(attendance.handover_cup_large_diff) || 0;
        if (hCash !== 0 || hSmall !== 0 || hLarge !== 0) {
            lines.push(`🔄 Bàn giao ca trước: lệch két ${formatSignedMoney(hCash)}, lệch ly 700ml (${formatSignedNum(hSmall)}) / 1000ml (${formatSignedNum(hLarge)})`);
        }
        if (attendance.open_distance_m !== null && attendance.open_distance_m !== undefined) {
            lines.push(`📍 GPS cách quán: ${attendance.open_distance_m}m`);
        }
    } else {
        lines.push(`⏱️ Giờ tính lương: ${attendance.payable_minutes ?? 0}p (Thực tế ${attendance.actual_minutes ?? 0}p) · Lương ca: ${formatMoney(attendance.calculated_pay)}`);

        let cashLine = `💵 Tiền két: Đầu ${formatMoney(attendance.open_cash)} → Cuối ${formatMoney(attendance.close_cash)} | Thu TM POS: ${formatMoney(attendance.pos_cash_sales)}`;
        if ((Number(attendance.shift_expenses_total) || 0) > 0) {
            cashLine += ` | Chi ca: ${formatMoney(attendance.shift_expenses_total)}`;
        }
        if (attendance.cash_diff !== null && attendance.cash_diff !== undefined) {
            cashLine += ` | Lệch POS: ${formatSignedMoney(attendance.cash_diff)}`;
        }
        lines.push(cashLine);

        const rSmall = Number(attendance.restocked_cup_small) || 0;
        const rLarge = Number(attendance.restocked_cup_large) || 0;
        const smallParts = [];
        if (rSmall > 0) smallParts.push(`châm +${rSmall}`);
        if (attendance.cup_small_diff !== null && attendance.cup_small_diff !== undefined) {
            smallParts.push(`lệch ${formatSignedNum(attendance.cup_small_diff)}`);
        }
        const largeParts = [];
        if (rLarge > 0) largeParts.push(`châm +${rLarge}`);
        if (attendance.cup_large_diff !== null && attendance.cup_large_diff !== undefined) {
            largeParts.push(`lệch ${formatSignedNum(attendance.cup_large_diff)}`);
        }
        lines.push(
            `🥤 Ly cuối ca: 700ml (${attendance.close_cup_small ?? 0}${smallParts.length ? ', ' + smallParts.join(', ') : ''}) | 1000ml (${attendance.close_cup_large ?? 0}${largeParts.length ? ', ' + largeParts.join(', ') : ''})`
        );
        if (attendance.close_distance_m !== null && attendance.close_distance_m !== undefined) {
            lines.push(`📍 GPS cách quán: ${attendance.close_distance_m}m`);
        }
    }

    const checklistRaw = isCheckin ? attendance.open_checklist_json : attendance.close_checklist_json;
    const grouped = parseChecklistByStatus(checklistRaw);
    const issueTotal = grouped.out.length + grouped.low.length + grouped.damaged.length;

    if (issueTotal === 0) {
        lines.push('📦 Nguyên liệu: ✅ Đầy đủ');
    } else {
        lines.push(`📦 LƯU Ý NGUYÊN LIỆU (${isCheckin ? 'ĐẦU CA' : 'CUỐI CA'}):`);
        if (grouped.out.length > 0) {
            lines.push(`🔴 ĐÃ HẾT (${grouped.out.length}):\n${grouped.out.join('\n')}`);
        }
        if (grouped.low.length > 0) {
            lines.push(`🟡 HẾT DỰ TRÙ / SẮP HẾT (${grouped.low.length}):\n${grouped.low.join('\n')}`);
        }
        if (grouped.damaged.length > 0) {
            lines.push(`🟣 HƯ HỎNG (${grouped.damaged.length}):\n${grouped.damaged.join('\n')}`);
        }
    }

    const noteText = isCheckin ? attendance.open_note : attendance.close_note;
    if (noteText) {
        lines.push(`📝 Ghi chú: ${noteText}`);
    }

    let flags = [];
    try {
        flags = typeof attendance.flags_json === 'string'
            ? JSON.parse(attendance.flags_json || '[]')
            : (attendance.flags_json || []);
    } catch (e) {}
    if (Array.isArray(flags) && flags.length > 0) {
        lines.push(`🚨 Cảnh báo: ${flags.map(f => FLAG_LABELS_VI[f] || f).join(', ')}`);
    }

    return lines.join('\n');
}

function splitMessageChunks(text, maxLen = 4000) {
    const str = String(text || '');
    if (str.length <= maxLen) return [str];
    const chunks = [];
    let current = '';
    for (const line of str.split('\n')) {
        if ((current ? current.length + 1 : 0) + line.length <= maxLen) {
            current = current ? `${current}\n${line}` : line;
        } else {
            if (current) chunks.push(current);
            if (line.length <= maxLen) {
                current = line;
            } else {
                for (let i = 0; i < line.length; i += maxLen) {
                    chunks.push(line.slice(i, i + maxLen));
                }
                current = '';
            }
        }
    }
    if (current) chunks.push(current);
    return chunks;
}

async function telegramApiCall(token, method, bodyObj, timeoutMs = 8000) {
    const url = `https://api.telegram.org/bot${token}/${method}`;
    const fetchOpts = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyObj)
    };
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
        fetchOpts.signal = AbortSignal.timeout(timeoutMs);
    }
    const resp = await fetch(url, fetchOpts);
    let data = null;
    try {
        data = await resp.json();
    } catch (e) {}
    if (!resp.ok || (data && data.ok === false)) {
        const desc = (data && data.description) || `HTTP ${resp.status}`;
        throw new Error(`Telegram ${method} lỗi: ${desc}`);
    }
    return data;
}

function resolveTelegramConfig(settings) {
    const token = String(settings?.telegram_bot_token || process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const rawChats = String(settings?.telegram_chat_id || process.env.TELEGRAM_CHAT_ID || '').trim();
    const chatIds = rawChats.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
    return { token, chatIds };
}

async function sendShiftTelegramNotification({ type, attendance, branch, employee, settings }) {
    const { token, chatIds } = resolveTelegramConfig(settings);

    if (!token || chatIds.length === 0 || typeof fetch !== 'function') {
        return { sent: 0, failed: 0, skipped: true, errors: [] };
    }

    const isCheckin = type === 'checkin';
    const branchName = branch?.name || branch?.code || `CN${attendance.branch_id}`;
    const empName = employee?.full_name || attendance.employee_name || 'Nhân viên';
    const dateDisplay = formatDateVN(attendance.work_date);
    const checkinTime = String(attendance.checkin_at || '').slice(11, 16);
    const checkoutTime = String(attendance.checkout_at || '').slice(11, 16);
    const timeStr = isCheckin ? checkinTime : `${checkinTime} → ${checkoutTime}`;
    const shortPhotoCaption = `${isCheckin ? '🟢 BÁO CÁO ĐẦU CA' : '🔴 BÁO CÁO CUỐI CA'} — ${branchName}\n👤 ${empName} · 📅 ${dateDisplay} (${timeStr})`;

    const fullText = buildShiftTelegramMessage({ type, attendance, branch, employee });
    const photoUrl = String((isCheckin ? attendance.open_photo_url : attendance.close_photo_url) || '').trim();

    let sent = 0;
    let failed = 0;
    const errors = [];

    for (const chatId of chatIds) {
        try {
            if (photoUrl && fullText.length <= 1000) {
                try {
                    await telegramApiCall(token, 'sendPhoto', {
                        chat_id: chatId,
                        photo: photoUrl,
                        caption: fullText
                    });
                    sent++;
                    continue;
                } catch (photoErr) {
                    console.warn(`[Telegram sendPhoto fallback chat=${chatId}]`, photoErr.message);
                    for (const chunk of splitMessageChunks(`${fullText}\n🖼️ Ảnh báo cáo: ${photoUrl}`, 4000)) {
                        await telegramApiCall(token, 'sendMessage', { chat_id: chatId, text: chunk });
                    }
                    sent++;
                    continue;
                }
            }

            let photoSent = false;
            if (photoUrl) {
                try {
                    await telegramApiCall(token, 'sendPhoto', {
                        chat_id: chatId,
                        photo: photoUrl,
                        caption: shortPhotoCaption.slice(0, 1000)
                    });
                    photoSent = true;
                } catch (photoErr) {
                    console.warn(`[Telegram sendPhoto warning chat=${chatId}]`, photoErr.message);
                }
            }

            const textToSend = (!photoUrl || photoSent)
                ? fullText
                : `${fullText}\n🖼️ Ảnh báo cáo: ${photoUrl}`;
            for (const chunk of splitMessageChunks(textToSend, 4000)) {
                await telegramApiCall(token, 'sendMessage', { chat_id: chatId, text: chunk });
            }
            sent++;
        } catch (err) {
            failed++;
            errors.push({ chatId, error: err.message });
            console.error(`[Telegram Notifier Error] type=${type} chat=${chatId}:`, err.message);
        }
    }

    return { sent, failed, skipped: false, errors };
}

async function sendWarningTelegramNotification({ warning, employee, branch, settings }) {
    const { token, chatIds } = resolveTelegramConfig(settings);
    if (!token || chatIds.length === 0 || typeof fetch !== 'function') {
        return { sent: 0, failed: 0, skipped: true, errors: [] };
    }

    const isFine = warning?.severity === 'fine';
    const header = isFine ? '🚨 BIÊN BẢN PHẠT NHÂN VIÊN' : '⚠️ BIÊN BẢN CẢNH BÁO NHÂN VIÊN';
    const empName = employee?.full_name || warning?.employee_name || 'Nhân viên';
    const branchLabel = branch?.name || branch?.code || warning?.branch_name || warning?.branch_code || '';
    const catLabel = WARNING_CATEGORY_LABELS_VI[warning?.category] || warning?.category || 'Lưu ý khác';
    const dateDisplay = formatDateVN(warning?.incident_date);

    const lines = [
        branchLabel ? `${header} — ${branchLabel}` : header,
        `👤 Nhân viên: ${empName}${employee?.phone ? ` (${employee.phone})` : ''}`,
        `📅 Ngày sự việc: ${dateDisplay}`,
        `🏷️ Phân loại: ${catLabel}`,
        `📌 Tiêu đề: ${warning?.title || ''}`
    ];

    if (warning?.description) {
        lines.push(`📝 Chi tiết: ${String(warning.description).trim()}`);
    }
    if (isFine && Number(warning?.fine_amount) > 0) {
        const autoDeduct = warning?.payroll_adjustment_id ? ' (Đã tự động trừ vào kỳ lương)' : '';
        lines.push(`💸 Mức phạt: ${formatMoney(warning.fine_amount)}${autoDeduct}`);
    }
    lines.push('🔔 Nhân viên cần vào mục "Biên Bản" trên cổng nhân viên để xem và xác nhận.');

    const text = lines.join('\n');
    let sent = 0;
    let failed = 0;
    const errors = [];

    for (const chatId of chatIds) {
        try {
            for (const chunk of splitMessageChunks(text, 4000)) {
                await telegramApiCall(token, 'sendMessage', { chat_id: chatId, text: chunk });
            }
            sent++;
        } catch (err) {
            failed++;
            errors.push({ chatId, error: err.message });
            console.error(`[Telegram Warning Notifier Error] chat=${chatId}:`, err.message);
        }
    }

    return { sent, failed, skipped: false, errors };
}

module.exports = {
    sendShiftTelegramNotification,
    sendWarningTelegramNotification,
    buildShiftTelegramMessage,
    parseChecklistByStatus,
    WARNING_CATEGORY_LABELS_VI
};
