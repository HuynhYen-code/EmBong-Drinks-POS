const db = require('./db');

const CURRENT_SCHEMA_VERSION = '2026_12_09_v2_branches_hr';

async function autoMigrate() {
    try {
        // Kiểm tra nhanh phiên bản migration để tránh chạy truy vấn INFORMATION_SCHEMA mỗi lần cold start
        try {
            const [verRows] = await db.query(
                "SELECT setting_value FROM shop_settings WHERE setting_key = 'schema_migration_version' LIMIT 1"
            );
            if (verRows.length > 0 && verRows[0].setting_value === CURRENT_SCHEMA_VERSION) {
                console.log('[Migration] Schema already up to date (fast path).');
                return;
            }
        } catch (ignoreErr) {
            // Bảng shop_settings chưa tồn tại -> chạy migration đầy đủ bên dưới
        }

        console.log('[Migration] Checking database schema updates...');

        const targetTables = [
            'daily_cash',
            'expenses',
            'shop_settings',
            'branches',
            'employees',
            'shift_templates',
            'employee_availability',
            'shift_schedules',
            'shift_attendances',
            'payroll_adjustments',
            'payroll_payments'
        ];

        const colCheckTables = [
            'orders',
            'order_details',
            'menu_items',
            'menu_item_sizes',
            'toppings',
            'daily_cash',
            'expenses',
            'branches',
            'employees',
            'shift_templates',
            'shift_attendances'
        ];

        const idxCheckTables = [
            'orders',
            'order_details',
            'expenses',
            'menu_item_sizes',
            'daily_cash'
        ];

        const [[tableRows], [colRows], [idxRows]] = await Promise.all([
            db.query(
                `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES
                 WHERE TABLE_SCHEMA = DATABASE()
                   AND TABLE_NAME IN (${targetTables.map(() => '?').join(',')})`,
                targetTables
            ),
            db.query(
                `SELECT TABLE_NAME, COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
                 WHERE TABLE_SCHEMA = DATABASE()
                   AND TABLE_NAME IN (${colCheckTables.map(() => '?').join(',')})`,
                colCheckTables
            ),
            db.query(
                `SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, COLUMN_NAME
                 FROM INFORMATION_SCHEMA.STATISTICS
                 WHERE TABLE_SCHEMA = DATABASE()
                   AND TABLE_NAME IN (${idxCheckTables.map(() => '?').join(',')})`,
                idxCheckTables
            )
        ]);

        const existingTables = new Set(tableRows.map(r => r.TABLE_NAME));
        const hasCol = (table, col) => colRows.some(r => r.TABLE_NAME === table && r.COLUMN_NAME === col);
        const hasIdx = (table, idx) => idxRows.some(r => r.TABLE_NAME === table && r.INDEX_NAME === idx);

        const ensureCol = async (table, col, def) => {
            if (!hasCol(table, col)) {
                console.log(`[Migration] Adding ${table}.${col}...`);
                await db.query(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
                return true;
            }
            return false;
        };

        const ensureIdx = async (table, idx, colsDef, unique = false) => {
            if (!hasIdx(table, idx)) {
                console.log(`[Migration] Adding ${unique ? 'unique ' : ''}index ${idx} on ${table}...`);
                await db.query(`ALTER TABLE ${table} ADD ${unique ? 'UNIQUE INDEX' : 'INDEX'} ${idx} (${colsDef})`);
            }
        };

        // 1. Bảng orders & order_details
        await ensureCol('orders', 'payment_method', "VARCHAR(20) NOT NULL DEFAULT 'cash'");
        await ensureCol('orders', 'subtotal_amount', 'DECIMAL(12, 2) DEFAULT NULL');
        await ensureCol('orders', 'discount_amount', 'DECIMAL(12, 2) NOT NULL DEFAULT 0');
        await ensureCol('orders', 'order_note', 'VARCHAR(255) DEFAULT NULL');
        await ensureCol('orders', 'branch_id', 'INT NOT NULL DEFAULT 1');
        await ensureCol('orders', 'employee_id', 'INT DEFAULT NULL');
        await ensureCol('orders', 'attendance_id', 'INT DEFAULT NULL');
        await ensureIdx('orders', 'idx_orders_created_at', 'created_at');
        await ensureIdx('orders', 'idx_orders_created_payment', 'created_at, payment_method, total_amount');
        await ensureIdx('orders', 'idx_orders_branch_created', 'branch_id, created_at');

        await ensureCol('order_details', 'note', 'VARCHAR(255) DEFAULT NULL');
        await ensureIdx('order_details', 'idx_order_details_order_id', 'order_id');

        // 2. Soft-delete (is_active) & index
        await ensureCol('menu_items', 'is_active', 'TINYINT(1) NOT NULL DEFAULT 1');
        await ensureCol('menu_item_sizes', 'is_active', 'TINYINT(1) NOT NULL DEFAULT 1');
        await ensureIdx('menu_item_sizes', 'idx_menu_item_sizes_active', 'menu_item_id, is_active');
        await ensureCol('toppings', 'is_active', 'TINYINT(1) NOT NULL DEFAULT 1');

        // 3. Bảng daily_cash, expenses, shop_settings
        if (!existingTables.has('daily_cash')) {
            await db.query(`
                CREATE TABLE IF NOT EXISTS daily_cash (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    branch_id INT NOT NULL DEFAULT 1,
                    date DATE NOT NULL,
                    initial_cash DECIMAL(12, 2) NOT NULL DEFAULT 0,
                    is_manual_initial TINYINT(1) NOT NULL DEFAULT 0,
                    actual_ending_cash DECIMAL(12, 2) DEFAULT NULL,
                    notes TEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    UNIQUE INDEX uniq_daily_cash_branch_date (branch_id, date)
                )
            `);
        } else {
            const addedManualFlag = await ensureCol('daily_cash', 'is_manual_initial', 'TINYINT(1) NOT NULL DEFAULT 0');
            if (addedManualFlag) {
                await db.query('UPDATE daily_cash SET is_manual_initial = 1 WHERE initial_cash > 0');
            }
            await ensureCol('daily_cash', 'branch_id', 'INT NOT NULL DEFAULT 1');

            // Gỡ bỏ UNIQUE cũ chỉ trên cột date (nếu có) để cho phép mỗi chi nhánh có 1 bản ghi/ngày
            const dailyCashUniqueGroups = new Map();
            for (const r of idxRows) {
                if (r.TABLE_NAME === 'daily_cash' && Number(r.NON_UNIQUE) === 0 && r.INDEX_NAME !== 'PRIMARY') {
                    if (!dailyCashUniqueGroups.has(r.INDEX_NAME)) {
                        dailyCashUniqueGroups.set(r.INDEX_NAME, []);
                    }
                    dailyCashUniqueGroups.get(r.INDEX_NAME).push(r.COLUMN_NAME);
                }
            }
            for (const [idxName, cols] of dailyCashUniqueGroups.entries()) {
                if (cols.length === 1 && cols[0] === 'date') {
                    console.log(`[Migration] Dropping old single-column unique index ${idxName} on daily_cash...`);
                    await db.query(`ALTER TABLE daily_cash DROP INDEX \`${idxName}\``);
                }
            }
            if (!hasIdx('daily_cash', 'uniq_daily_cash_branch_date')) {
                console.log('[Migration] Adding uniq_daily_cash_branch_date on daily_cash...');
                await db.query('ALTER TABLE daily_cash ADD UNIQUE INDEX uniq_daily_cash_branch_date (branch_id, date)');
            }
        }

        if (!existingTables.has('expenses')) {
            await db.query(`
                CREATE TABLE IF NOT EXISTS expenses (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    branch_id INT NOT NULL DEFAULT 1,
                    employee_id INT DEFAULT NULL,
                    attendance_id INT DEFAULT NULL,
                    date DATE NOT NULL,
                    category VARCHAR(100) NOT NULL,
                    amount DECIMAL(12, 2) NOT NULL,
                    description VARCHAR(255),
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    INDEX idx_expenses_date (date),
                    INDEX idx_expenses_branch_date (branch_id, date)
                )
            `);
        } else {
            await ensureCol('expenses', 'branch_id', 'INT NOT NULL DEFAULT 1');
            await ensureCol('expenses', 'employee_id', 'INT DEFAULT NULL');
            await ensureCol('expenses', 'attendance_id', 'INT DEFAULT NULL');
            await ensureIdx('expenses', 'idx_expenses_date', 'date');
            await ensureIdx('expenses', 'idx_expenses_branch_date', 'branch_id, date');
        }

        if (!existingTables.has('shop_settings')) {
            await db.query(`
                CREATE TABLE IF NOT EXISTS shop_settings (
                    setting_key VARCHAR(100) PRIMARY KEY,
                    setting_value TEXT,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                )
            `);
        }

        // 4. Bảng branches (Chi nhánh) & dữ liệu khởi tạo CN1, CN2
        if (!existingTables.has('branches')) {
            await db.query(`
                CREATE TABLE IF NOT EXISTS branches (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    code VARCHAR(20) NOT NULL UNIQUE,
                    name VARCHAR(100) NOT NULL,
                    address VARCHAR(255) DEFAULT '',
                    latitude DECIMAL(10, 7) DEFAULT NULL,
                    longitude DECIMAL(10, 7) DEFAULT NULL,
                    geofence_radius_m INT NOT NULL DEFAULT 150,
                    strict_geofence TINYINT(1) NOT NULL DEFAULT 0,
                    bank_bin VARCHAR(20) DEFAULT '',
                    bank_short_name VARCHAR(50) DEFAULT '',
                    account_no VARCHAR(50) DEFAULT '',
                    account_name VARCHAR(100) DEFAULT '',
                    is_active TINYINT(1) NOT NULL DEFAULT 1,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                )
            `);
        }
        await db.query(`
            INSERT IGNORE INTO branches (id, code, name, address, is_active) VALUES
            (1, 'CN1', 'CN1 - Phạm Hùng', 'Đường Phạm Hùng', 1),
            (2, 'CN2', 'CN2 - Nguyễn Tri Phương', 'Đường Nguyễn Tri Phương', 1)
        `);

        // 5. Bảng employees (Nhân viên)
        if (!existingTables.has('employees')) {
            await db.query(`
                CREATE TABLE IF NOT EXISTS employees (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    full_name VARCHAR(120) NOT NULL,
                    phone VARCHAR(20) NOT NULL UNIQUE,
                    pin_hash VARCHAR(255) NOT NULL,
                    bank_bin VARCHAR(20) DEFAULT '',
                    bank_short_name VARCHAR(50) DEFAULT '',
                    bank_account_no VARCHAR(50) DEFAULT '',
                    bank_account_name VARCHAR(100) DEFAULT '',
                    role ENUM('staff', 'manager') NOT NULL DEFAULT 'staff',
                    employment_status ENUM('probation', 'official', 'on_leave', 'resigned') NOT NULL DEFAULT 'probation',
                    primary_branch_id INT NOT NULL DEFAULT 1,
                    hourly_rate DECIMAL(12, 2) NOT NULL DEFAULT 17000,
                    probation_target_shifts INT NOT NULL DEFAULT 7,
                    start_date DATE DEFAULT NULL,
                    promoted_at DATETIME DEFAULT NULL,
                    notes VARCHAR(255) DEFAULT '',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                )
            `);
        }

        // 6. Bảng shift_templates (Khung ca mặc định)
        if (!existingTables.has('shift_templates')) {
            await db.query(`
                CREATE TABLE IF NOT EXISTS shift_templates (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    code VARCHAR(20) NOT NULL,
                    name VARCHAR(80) NOT NULL,
                    start_time VARCHAR(10) NOT NULL,
                    end_time VARCHAR(10) NOT NULL,
                    default_required_staff INT NOT NULL DEFAULT 1,
                    sort_order INT NOT NULL DEFAULT 1,
                    is_active TINYINT(1) NOT NULL DEFAULT 1,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                )
            `);
        }
        const [existingTemplates] = await db.query('SELECT COUNT(*) as cnt FROM shift_templates');
        if ((existingTemplates[0]?.cnt || 0) === 0) {
            await db.query(`
                INSERT INTO shift_templates (id, code, name, start_time, end_time, default_required_staff, sort_order, is_active) VALUES
                (1, 'S', 'Ca Sáng', '09:00', '14:30', 1, 1, 1),
                (2, 'C', 'Ca Chiều', '14:30', '20:00', 1, 2, 1)
            `);
        }

        // 7. Bảng employee_availability (Đăng ký lịch rảnh tuần)
        if (!existingTables.has('employee_availability')) {
            await db.query(`
                CREATE TABLE IF NOT EXISTS employee_availability (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    employee_id INT NOT NULL,
                    week_start DATE NOT NULL,
                    work_date DATE NOT NULL,
                    shift_template_id INT NOT NULL,
                    allow_other_branch TINYINT(1) NOT NULL DEFAULT 1,
                    note VARCHAR(255) DEFAULT '',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE INDEX uniq_avail_emp_date_shift (employee_id, work_date, shift_template_id),
                    INDEX idx_avail_week (week_start)
                )
            `);
        }

        // 8. Bảng shift_schedules (Lịch phân ca tuần)
        if (!existingTables.has('shift_schedules')) {
            await db.query(`
                CREATE TABLE IF NOT EXISTS shift_schedules (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    week_start DATE NOT NULL,
                    work_date DATE NOT NULL,
                    branch_id INT NOT NULL,
                    shift_template_id INT NOT NULL,
                    employee_id INT NOT NULL,
                    is_locked TINYINT(1) NOT NULL DEFAULT 0,
                    is_published TINYINT(1) NOT NULL DEFAULT 0,
                    note VARCHAR(255) DEFAULT '',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    UNIQUE INDEX uniq_sched_emp_date_shift_branch (work_date, shift_template_id, branch_id, employee_id),
                    INDEX idx_sched_week_branch (week_start, branch_id),
                    INDEX idx_sched_emp_date (employee_id, work_date)
                )
            `);
        }

        // 9. Bảng shift_attendances (Chấm công & Báo cáo đầu/cuối ca)
        if (!existingTables.has('shift_attendances')) {
            await db.query(`
                CREATE TABLE IF NOT EXISTS shift_attendances (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    branch_id INT NOT NULL,
                    employee_id INT NOT NULL,
                    shift_template_id INT DEFAULT NULL,
                    schedule_id INT DEFAULT NULL,
                    work_date DATE NOT NULL,
                    is_co_worker TINYINT(1) NOT NULL DEFAULT 0,
                    scheduled_start DATETIME DEFAULT NULL,
                    scheduled_end DATETIME DEFAULT NULL,
                    checkin_at DATETIME NOT NULL,
                    checkout_at DATETIME DEFAULT NULL,
                    actual_minutes INT NOT NULL DEFAULT 0,
                    payable_minutes INT NOT NULL DEFAULT 0,
                    late_minutes INT NOT NULL DEFAULT 0,
                    early_leave_minutes INT NOT NULL DEFAULT 0,
                    overtime_minutes INT NOT NULL DEFAULT 0,
                    hourly_rate_snapshot DECIMAL(12, 2) NOT NULL DEFAULT 17000,
                    employment_status_snapshot VARCHAR(20) NOT NULL DEFAULT 'probation',
                    role_snapshot VARCHAR(20) NOT NULL DEFAULT 'staff',
                    calculated_pay DECIMAL(12, 2) NOT NULL DEFAULT 0,
                    open_cash DECIMAL(12, 2) NOT NULL DEFAULT 0,
                    open_cup_small INT NOT NULL DEFAULT 0,
                    open_cup_large INT NOT NULL DEFAULT 0,
                    open_checklist_json TEXT,
                    open_photo_url VARCHAR(500) DEFAULT '',
                    open_photo_source VARCHAR(30) DEFAULT 'live_camera',
                    open_lat DECIMAL(10, 7) DEFAULT NULL,
                    open_lng DECIMAL(10, 7) DEFAULT NULL,
                    open_distance_m INT DEFAULT NULL,
                    open_note TEXT,
                    handover_cash_diff DECIMAL(12, 2) DEFAULT NULL,
                    handover_cup_small_diff INT DEFAULT NULL,
                    handover_cup_large_diff INT DEFAULT NULL,
                    close_cash DECIMAL(12, 2) DEFAULT NULL,
                    close_cup_small INT DEFAULT NULL,
                    close_cup_large INT DEFAULT NULL,
                    restocked_cup_small INT NOT NULL DEFAULT 0,
                    restocked_cup_large INT NOT NULL DEFAULT 0,
                    close_checklist_json TEXT,
                    close_photo_url VARCHAR(500) DEFAULT '',
                    close_photo_source VARCHAR(30) DEFAULT 'live_camera',
                    close_lat DECIMAL(10, 7) DEFAULT NULL,
                    close_lng DECIMAL(10, 7) DEFAULT NULL,
                    close_distance_m INT DEFAULT NULL,
                    close_note TEXT,
                    pos_order_count INT NOT NULL DEFAULT 0,
                    pos_cash_sales DECIMAL(12, 2) NOT NULL DEFAULT 0,
                    pos_transfer_sales DECIMAL(12, 2) NOT NULL DEFAULT 0,
                    shift_expenses_total DECIMAL(12, 2) NOT NULL DEFAULT 0,
                    expected_close_cash DECIMAL(12, 2) DEFAULT NULL,
                    cash_diff DECIMAL(12, 2) DEFAULT NULL,
                    pos_cup_small INT NOT NULL DEFAULT 0,
                    pos_cup_large INT NOT NULL DEFAULT 0,
                    cup_small_diff INT DEFAULT NULL,
                    cup_large_diff INT DEFAULT NULL,
                    flags_json TEXT,
                    status ENUM('open', 'completed', 'flagged', 'approved', 'rejected') NOT NULL DEFAULT 'open',
                    admin_note TEXT,
                    reviewed_at DATETIME DEFAULT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    INDEX idx_att_work_branch (work_date, branch_id),
                    INDEX idx_att_emp_date (employee_id, work_date),
                    INDEX idx_att_status (status)
                )
            `);
        }

        // 10. Bảng payroll_adjustments (Thưởng / Phụ cấp / Phạt / Ứng lương)
        if (!existingTables.has('payroll_adjustments')) {
            await db.query(`
                CREATE TABLE IF NOT EXISTS payroll_adjustments (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    employee_id INT NOT NULL,
                    branch_id INT DEFAULT NULL,
                    adjustment_date DATE NOT NULL,
                    type ENUM('bonus', 'allowance', 'deduction', 'advance') NOT NULL,
                    amount DECIMAL(12, 2) NOT NULL,
                    reason VARCHAR(255) DEFAULT '',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    INDEX idx_adj_emp_date (employee_id, adjustment_date)
                )
            `);
        }

        // 11. Bảng payroll_payments (Lịch sử thanh toán lương theo kỳ)
        if (!existingTables.has('payroll_payments')) {
            await db.query(`
                CREATE TABLE IF NOT EXISTS payroll_payments (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    employee_id INT NOT NULL,
                    period_start DATE NOT NULL,
                    period_end DATE NOT NULL,
                    shift_pay DECIMAL(12, 2) NOT NULL DEFAULT 0,
                    bonus_total DECIMAL(12, 2) NOT NULL DEFAULT 0,
                    deduction_total DECIMAL(12, 2) NOT NULL DEFAULT 0,
                    net_pay DECIMAL(12, 2) NOT NULL DEFAULT 0,
                    paid_at DATETIME DEFAULT NULL,
                    note VARCHAR(255) DEFAULT '',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE INDEX uniq_pay_emp_period (employee_id, period_start, period_end)
                )
            `);
        }

        // 12. Cấu hình mặc định cho HR, Chấm công & Checklist nguyên liệu
        const defaultChecklist = JSON.stringify([
            'Bao bì / Ly / Ống hút / Túi',
            'Cốt rau má',
            'Topping các loại',
            'Cốt trà',
            'Sữa tươi',
            'Sữa đặc',
            'Đường / Siro',
            'Đá bi',
            'Vệ sinh quầy & Bàn ghế'
        ]);
        const defaultSettingsPairs = [
            ['rate_probation', '17000'],
            ['rate_official', '18000'],
            ['rate_manager', '22000'],
            ['probation_target_shifts', '7'],
            ['shift_grace_minutes', '15'],
            ['shift_early_window_minutes', '60'],
            ['cup_small_keywords', '700'],
            ['cup_large_keywords', '1000'],
            ['checklist_items', defaultChecklist],
            ['telegram_bot_token', ''],
            ['telegram_chat_id', '']
        ];
        await db.query(
            'INSERT IGNORE INTO shop_settings (setting_key, setting_value) VALUES ?',
            [defaultSettingsPairs]
        );

        // 13. Chuẩn hóa phân loại thực đơn
        await db.query(`
            UPDATE menu_items 
            SET category = 'Cà Phê - Cacao'
            WHERE category IN ('Cà Phê', 'Cà phê', 'Ca phe', 'Cafe', 'cà phê', 'ca phe')
               OR LOWER(name) LIKE '%cà phê%' 
               OR LOWER(name) LIKE '%ca phe%' 
               OR LOWER(name) LIKE '%cacao%' 
               OR LOWER(name) LIKE '%ca cao%' 
               OR LOWER(name) LIKE '%bạc xỉu%' 
               OR LOWER(name) LIKE '%bac xiu%'
        `);

        await db.query(`
            UPDATE menu_items 
            SET category = 'Trà Trái Cây'
            WHERE (
                category IN ('Trà / Trà Sữa', 'Trà / Trà sữa', 'Trà/Trà Sữa', 'Trà/Trà sữa', 'Trà', 'Khác')
                OR category LIKE '%Trà%'
            )
            AND (
                LOWER(name) LIKE '%trà đào%' OR LOWER(name) LIKE '%tra dao%'
                OR LOWER(name) LIKE '%trà dâu%' OR LOWER(name) LIKE '%tra dau%'
                OR LOWER(name) LIKE '%trà nho%' OR LOWER(name) LIKE '%tra nho%'
                OR LOWER(name) LIKE '%trà kiwi%' OR LOWER(name) LIKE '%tra kiwi%'
                OR LOWER(name) LIKE '%trà ổi%' OR LOWER(name) LIKE '%tra oi%'
                OR LOWER(name) LIKE '%trà chanh%' OR LOWER(name) LIKE '%tra chanh%'
                OR LOWER(name) LIKE '%trà tắc%' OR LOWER(name) LIKE '%tra tac%'
                OR LOWER(name) LIKE '%trà việt quất%' OR LOWER(name) LIKE '%tra viet quat%'
                OR LOWER(name) LIKE '%trà mãng cầu%' OR LOWER(name) LIKE '%tra mang cau%'
                OR LOWER(name) LIKE '%trà vải%' OR LOWER(name) LIKE '%tra vai%'
                OR LOWER(name) LIKE '%trà xoài%' OR LOWER(name) LIKE '%tra xoai%'
                OR LOWER(name) LIKE '%trà bưởi%' OR LOWER(name) LIKE '%tra buoi%'
                OR LOWER(name) LIKE '%trà thơm%' OR LOWER(name) LIKE '%trà dứa%'
                OR LOWER(name) LIKE '%trà táo%' OR LOWER(name) LIKE '%trà lựu%'
                OR LOWER(name) LIKE '%trà dưa lưới%' OR LOWER(name) LIKE '%trà thanh long%'
                OR LOWER(name) LIKE '%trà sen%' OR LOWER(name) LIKE '%trà trái cây%'
                OR LOWER(name) LIKE '%trà hoa quả%'
            )
            AND LOWER(name) NOT LIKE '%sữa%'
            AND LOWER(name) NOT LIKE '%sua%'
            AND LOWER(name) NOT LIKE '%latte%'
        `);

        await db.query(`
            UPDATE menu_items 
            SET category = 'Trà Sữa - Sữa Tươi'
            WHERE category IN ('Trà / Trà Sữa', 'Trà / Trà sữa', 'Trà/Trà Sữa', 'Trà/Trà sữa', 'Trà Sữa', 'Trà sữa', 'Sữa tươi', 'Sua tuoi')
        `);

        await db.query(`
            UPDATE menu_items 
            SET category = 'Trà Sữa - Sữa Tươi'
            WHERE (LOWER(name) LIKE '%olong lài sữa%' OR LOWER(name) LIKE '%sữa tươi trân châu%' OR LOWER(name) LIKE '%sữa dừa sương sáo%')
              AND category NOT IN ('Trà Sữa - Sữa Tươi')
        `);

        // Lưu lại phiên bản đã migrate để các lần cold start sau chỉ tốn 1 query
        await db.query(
            `INSERT INTO shop_settings (setting_key, setting_value)
             VALUES ('schema_migration_version', ?)
             ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
            [CURRENT_SCHEMA_VERSION]
        );

        console.log('[Migration] Database schema, branches, and HR tables are up to date.');
    } catch (err) {
        console.error('[Migration Warning]', err.message);
    }
}

module.exports = autoMigrate;
