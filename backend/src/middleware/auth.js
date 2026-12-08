const db = require('../config/db');
const { verifyToken } = require('../utils/authToken');

function extractToken(req) {
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
        return authHeader.slice(7).trim();
    }
    if (req.query && req.query.token) {
        return String(req.query.token).trim();
    }
    return '';
}

function parseAuth(req) {
    const token = extractToken(req);
    if (!token) return null;
    return verifyToken(token);
}

function requireAdmin(req, res, next) {
    const payload = parseAuth(req);
    if (!payload) {
        return res.status(401).json({ error: 'Vui lòng đăng nhập quyền Quản trị (Chủ quán)' });
    }
    if (payload.role !== 'admin') {
        return res.status(403).json({ error: 'Chỉ Chủ quán mới có quyền thực hiện thao tác này' });
    }
    req.auth = payload;
    next();
}

async function requireStaff(req, res, next) {
    const payload = parseAuth(req);
    if (!payload) {
        return res.status(401).json({ error: 'Vui lòng đăng nhập tài khoản nhân viên' });
    }
    if (payload.role !== 'staff' || !payload.employee_id) {
        return res.status(403).json({ error: 'Tài khoản không hợp lệ cho cổng nhân viên' });
    }
    try {
        const [rows] = await db.query(
            `SELECT e.*, b.code as primary_branch_code, b.name as primary_branch_name
             FROM employees e
             LEFT JOIN branches b ON e.primary_branch_id = b.id
             WHERE e.id = ? LIMIT 1`,
            [payload.employee_id]
        );
        if (rows.length === 0) {
            return res.status(401).json({ error: 'Nhân viên không tồn tại' });
        }
        const emp = rows[0];
        if (emp.employment_status === 'resigned') {
            return res.status(403).json({ error: 'Tài khoản nhân viên đã nghỉ việc' });
        }
        delete emp.pin_hash;
        req.auth = payload;
        req.employee = emp;
        next();
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

async function requireStaffOrAdmin(req, res, next) {
    const payload = parseAuth(req);
    if (!payload) {
        return res.status(401).json({ error: 'Vui lòng đăng nhập để thực hiện thao tác này' });
    }
    if (payload.role === 'admin') {
        req.auth = payload;
        return next();
    }
    if (payload.role === 'staff' && payload.employee_id) {
        return requireStaff(req, res, next);
    }
    return res.status(403).json({ error: 'Không có quyền truy cập' });
}

function optionalAuth(req, res, next) {
    const payload = parseAuth(req);
    if (payload) {
        req.auth = payload;
    }
    next();
}

module.exports = {
    extractToken,
    parseAuth,
    requireAdmin,
    requireStaff,
    requireStaffOrAdmin,
    optionalAuth
};
