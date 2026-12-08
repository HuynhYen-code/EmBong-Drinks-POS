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
    classifyCupSize
};
