// Helper lấy ngày/tháng chuẩn múi giờ Việt Nam (UTC+7)
function getVietnamNow() {
    return new Date(Date.now() + 7 * 3600 * 1000);
}

function getVietnamDateStr() {
    return getVietnamNow().toISOString().slice(0, 10);
}

function getVietnamDateTimeStr() {
    return getVietnamNow().toISOString().slice(0, 19).replace('T', ' ');
}

function getVietnamMonthStr() {
    return getVietnamNow().toISOString().slice(0, 7);
}

function getVietnamDateTimeDisplay() {
    const iso = getVietnamNow().toISOString();
    const [d, t] = iso.split('T');
    const [yyyy, mm, dd] = d.split('-');
    return `${dd}/${mm}/${yyyy} ${t.slice(0, 8)}`;
}

function getMonthDateRange(monthStr) {
    const match = /^(\d{4})-(\d{2})$/.exec(monthStr || '');
    const validMonth = match ? monthStr : getVietnamMonthStr();
    const [yearStr, monStr] = validMonth.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monStr, 10); // 1..12
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const startDate = `${validMonth}-01`;
    const endDate = `${validMonth}-${String(lastDay).padStart(2, '0')}`;
    return {
        month: validMonth,
        year,
        monthNum: month,
        lastDay,
        startDate,
        endDate,
        startDateTime: `${startDate} 00:00:00`,
        endDateTime: `${endDate} 23:59:59`
    };
}

function addDays(dateStr, days) {
    const d = new Date(`${dateStr}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

function getWeekStartMonday(dateStr) {
    const target = dateStr || getVietnamDateStr();
    const d = new Date(`${target}T00:00:00Z`);
    const day = d.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
    const diffToMonday = day === 0 ? -6 : 1 - day;
    d.setUTCDate(d.getUTCDate() + diffToMonday);
    return d.toISOString().slice(0, 10);
}

function getWeekDates(weekStartStr) {
    const monday = getWeekStartMonday(weekStartStr);
    const dates = [];
    for (let i = 0; i < 7; i++) {
        dates.push(addDays(monday, i));
    }
    return dates;
}

// Chuyển chuỗi 'YYYY-MM-DD HH:mm:ss' hoặc Date (giờ VN UTC+7) sang epoch ms chính xác, không phụ thuộc timezone server
function parseVNDateTimeToMs(val) {
    if (!val) return NaN;
    if (val instanceof Date) {
        return val.getTime();
    }
    const str = String(val).trim();
    if (!str) return NaN;
    if (str.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(str)) {
        return Date.parse(str);
    }
    const normalized = str.includes('T') ? str : str.replace(' ', 'T');
    return Date.parse(`${normalized}+07:00`);
}

function formatDateVN(dateStr) {
    if (!dateStr) return '';
    const s = String(dateStr).slice(0, 10);
    const [y, m, d] = s.split('-');
    if (!y || !m || !d) return s;
    return `${d}/${m}/${y}`;
}

function haversineMeters(lat1, lng1, lat2, lng2) {
    const aLat = Number(lat1);
    const aLng = Number(lng1);
    const bLat = Number(lat2);
    const bLng = Number(lng2);
    if (![aLat, aLng, bLat, bLng].every(Number.isFinite)) return null;

    const R = 6371000;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(bLat - aLat);
    const dLng = toRad(bLng - aLng);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c);
}

function classifyCupSize(sizeName, smallKeywordsCsv = '700', largeKeywordsCsv = '1000') {
    const s = String(sizeName || '').toLowerCase().trim();
    if (!s) return 'other';

    const largeKeywords = String(largeKeywordsCsv || '1000')
        .split(',')
        .map(k => k.trim().toLowerCase())
        .filter(Boolean);
    const smallKeywords = String(smallKeywordsCsv || '700')
        .split(',')
        .map(k => k.trim().toLowerCase())
        .filter(Boolean);

    // Kiểm tra large trước (tránh trường hợp chuỗi chứa '1000' bị match nhầm)
    if (largeKeywords.some(kw => s.includes(kw))) return 'large';
    if (smallKeywords.some(kw => s.includes(kw))) return 'small';
    return 'other';
}

function parseNonNegInt(val, fallback) {
    if (val === null || val === undefined || val === '') return fallback;
    const n = parseInt(val, 10);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
}

// Cộng lùi prepMinutes đầu ca (đếm két/ly + chụp hình) rồi so sánh giờ vào ca chuẩn
function calculateCheckinLateMinutes({ checkinMs, schedStartMs, prepMinutes = 15 }) {
    if (!Number.isFinite(checkinMs) || !Number.isFinite(schedStartMs)) {
        return 0;
    }
    const safePrep = Math.max(0, Number(prepMinutes ?? 15) || 0);
    const creditedStartMs = checkinMs - safePrep * 60000;
    return creditedStartMs > schedStartMs ? Math.round((creditedStartMs - schedStartMs) / 60000) : 0;
}

// Tính số phút thực làm, phút tính lương (cộng lùi prepMinutes đầu ca & kẹp trong [schedStart - prep, schedEnd]), cảnh báo sớm/trễ
function calculateShiftMinutes({ checkinMs, checkoutMs, schedStartMs = null, schedEndMs = null, prepMinutes = 15, graceMinutes = 15 }) {
    const safePrep = Math.max(0, Number(prepMinutes ?? 15) || 0);
    const safeGrace = Math.max(0, Number(graceMinutes ?? 15) || 0);
    const actualMinutes = Math.max(0, Math.round((checkoutMs - checkinMs) / 60000));

    let payableMinutes = actualMinutes + safePrep;
    let earlyLeaveMinutes = 0;
    let overtimeMinutes = 0;
    let flagEarlyLeave = false;
    let flagLateCheckoutOt = false;

    if (Number.isFinite(schedStartMs) && Number.isFinite(schedEndMs)) {
        const prepMs = safePrep * 60000;
        const earliestPaidStartMs = schedStartMs - prepMs;
        const creditedCheckinMs = checkinMs - prepMs;

        if (checkinMs >= schedEndMs || checkoutMs <= earliestPaidStartMs) {
            payableMinutes = 0;
        } else {
            const effStart = Math.max(creditedCheckinMs, earliestPaidStartMs);
            const effEnd = Math.min(checkoutMs, schedEndMs);
            payableMinutes = Math.max(0, Math.round((effEnd - effStart) / 60000));
        }

        if (checkoutMs < schedEndMs) {
            earlyLeaveMinutes = Math.round((schedEndMs - checkoutMs) / 60000);
            flagEarlyLeave = earlyLeaveMinutes > safeGrace;
        } else if (checkoutMs > schedEndMs) {
            overtimeMinutes = Math.round((checkoutMs - schedEndMs) / 60000);
            flagLateCheckoutOt = overtimeMinutes > safeGrace;
        }
    }

    return {
        actualMinutes,
        payableMinutes,
        earlyLeaveMinutes,
        overtimeMinutes,
        flagEarlyLeave,
        flagLateCheckoutOt
    };
}

function normalizeHHMM(val) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(val || '').trim());
    if (!m) return '';
    const hh = parseInt(m[1], 10);
    const mm = parseInt(m[2], 10);
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return '';
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function parseBranchShiftTimes(raw) {
    if (!raw) return {};
    let obj = raw;
    if (typeof raw === 'string') {
        try {
            obj = JSON.parse(raw);
        } catch (e) {
            return {};
        }
    }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
        if (!/^\d+$/.test(String(k)) || Number(k) <= 0 || !v || typeof v !== 'object') continue;
        const start_time = normalizeHHMM(v.start_time);
        const end_time = normalizeHHMM(v.end_time);
        if (start_time && end_time) {
            out[String(parseInt(k, 10))] = { start_time, end_time };
        }
    }
    return out;
}

function resolveShiftTime(tpl, branchId) {
    const defStart = normalizeHHMM(tpl?.start_time) || String(tpl?.start_time || '09:00');
    const defEnd = normalizeHHMM(tpl?.end_time) || String(tpl?.end_time || '14:30');
    if (branchId !== null && branchId !== undefined && branchId !== '') {
        const key = String(parseInt(branchId, 10));
        const map = tpl?.branch_times && typeof tpl.branch_times === 'object'
            ? parseBranchShiftTimes(tpl.branch_times)
            : parseBranchShiftTimes(tpl?.branch_times_json);
        if (map[key]) {
            return {
                start_time: map[key].start_time,
                end_time: map[key].end_time
            };
        }
    }
    return { start_time: defStart, end_time: defEnd };
}

function attachBranchTimes(tpl) {
    if (!tpl) return tpl;
    return {
        ...tpl,
        branch_times: parseBranchShiftTimes(tpl.branch_times || tpl.branch_times_json)
    };
}

module.exports = {
    getVietnamNow,
    getVietnamDateStr,
    getVietnamDateTimeStr,
    getVietnamMonthStr,
    getVietnamDateTimeDisplay,
    getMonthDateRange,
    addDays,
    getWeekStartMonday,
    getWeekDates,
    parseVNDateTimeToMs,
    formatDateVN,
    haversineMeters,
    classifyCupSize,
    parseNonNegInt,
    calculateCheckinLateMinutes,
    calculateShiftMinutes,
    parseBranchShiftTimes,
    resolveShiftTime,
    attachBranchTimes
};
