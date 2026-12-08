DROP DATABASE IF EXISTS pos_bom_db;
CREATE DATABASE pos_bom_db;
USE pos_bom_db;

CREATE TABLE branches (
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
);

INSERT INTO branches (id, code, name, address, is_active) VALUES
(1, 'CN1', 'CN1 - Phạm Hùng', 'Đường Phạm Hùng', 1),
(2, 'CN2', 'CN2 - Nguyễn Tri Phương', 'Đường Nguyễn Tri Phương', 1);

CREATE TABLE materials (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    purchase_unit VARCHAR(50) NOT NULL,
    base_unit VARCHAR(50) NOT NULL,
    conversion_rate DECIMAL(10, 4) NOT NULL,
    current_price DECIMAL(12, 2) NOT NULL DEFAULT 0,
    cost_per_base_unit DECIMAL(12, 4) NOT NULL DEFAULT 0,
    stock_quantity DECIMAL(12, 4) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE preps (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    yield_quantity DECIMAL(12, 4) NOT NULL,
    base_unit VARCHAR(50) NOT NULL,
    current_cost_per_unit DECIMAL(12, 4) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE prep_ingredients (
    id INT AUTO_INCREMENT PRIMARY KEY,
    prep_id INT NOT NULL,
    material_id INT NOT NULL,
    quantity DECIMAL(12, 4) NOT NULL,
    FOREIGN KEY (prep_id) REFERENCES preps(id) ON DELETE CASCADE,
    FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE RESTRICT
);

CREATE TABLE menu_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    category VARCHAR(255) NOT NULL DEFAULT 'Khác',
    name VARCHAR(255) NOT NULL,
    image_url VARCHAR(255),
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE menu_item_sizes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    menu_item_id INT NOT NULL,
    size_name VARCHAR(50) NOT NULL,
    price DECIMAL(12, 2) NOT NULL DEFAULT 0,
    current_cogs DECIMAL(12, 2) NOT NULL DEFAULT 0,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    INDEX idx_menu_item_sizes_active (menu_item_id, is_active),
    FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE
);

CREATE TABLE menu_item_size_ingredients (
    id INT AUTO_INCREMENT PRIMARY KEY,
    menu_item_size_id INT NOT NULL,
    ingredient_type ENUM('material', 'prep') NOT NULL,
    ingredient_id INT NOT NULL,
    quantity DECIMAL(12, 4) NOT NULL,
    FOREIGN KEY (menu_item_size_id) REFERENCES menu_item_sizes(id) ON DELETE CASCADE
);

CREATE TABLE toppings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    price DECIMAL(12, 2) NOT NULL DEFAULT 0,
    current_cogs DECIMAL(12, 2) NOT NULL DEFAULT 0,
    is_active TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE topping_ingredients (
    id INT AUTO_INCREMENT PRIMARY KEY,
    topping_id INT NOT NULL,
    ingredient_type ENUM('material', 'prep') NOT NULL,
    ingredient_id INT NOT NULL,
    quantity DECIMAL(12, 4) NOT NULL,
    FOREIGN KEY (topping_id) REFERENCES toppings(id) ON DELETE CASCADE
);

CREATE TABLE orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    branch_id INT NOT NULL DEFAULT 1,
    employee_id INT DEFAULT NULL,
    attendance_id INT DEFAULT NULL,
    subtotal_amount DECIMAL(12, 2) DEFAULT NULL,
    discount_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
    total_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
    total_cogs DECIMAL(12, 2) NOT NULL DEFAULT 0,
    payment_method VARCHAR(20) NOT NULL DEFAULT 'cash',
    order_note VARCHAR(255) DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_orders_created_at (created_at),
    INDEX idx_orders_created_payment (created_at, payment_method, total_amount),
    INDEX idx_orders_branch_created (branch_id, created_at)
);

CREATE TABLE order_details (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT NOT NULL,
    menu_item_id INT NOT NULL,
    size_name VARCHAR(50) NOT NULL,
    quantity INT NOT NULL,
    unit_price DECIMAL(12, 2) NOT NULL,
    unit_cogs DECIMAL(12, 2) NOT NULL,
    note VARCHAR(255) DEFAULT NULL,
    INDEX idx_order_details_order_id (order_id),
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE RESTRICT
);

CREATE TABLE order_detail_toppings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_detail_id INT NOT NULL,
    topping_id INT NOT NULL,
    quantity INT NOT NULL,
    unit_price DECIMAL(12, 2) NOT NULL,
    unit_cogs DECIMAL(12, 2) NOT NULL,
    FOREIGN KEY (order_detail_id) REFERENCES order_details(id) ON DELETE CASCADE,
    FOREIGN KEY (topping_id) REFERENCES toppings(id) ON DELETE RESTRICT
);

CREATE TABLE daily_cash (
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
);

CREATE TABLE expenses (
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
);

CREATE TABLE shop_settings (
    setting_key VARCHAR(100) PRIMARY KEY,
    setting_value TEXT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE employees (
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
);

CREATE TABLE shift_templates (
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
);

INSERT INTO shift_templates (id, code, name, start_time, end_time, default_required_staff, sort_order, is_active) VALUES
(1, 'S', 'Ca Sáng', '09:00', '14:30', 1, 1, 1),
(2, 'C', 'Ca Chiều', '14:30', '20:00', 1, 2, 1);

CREATE TABLE employee_availability (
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
);

CREATE TABLE shift_schedules (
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
);

CREATE TABLE shift_attendances (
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
);

CREATE TABLE payroll_adjustments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    employee_id INT NOT NULL,
    branch_id INT DEFAULT NULL,
    adjustment_date DATE NOT NULL,
    type ENUM('bonus', 'allowance', 'deduction', 'advance') NOT NULL,
    amount DECIMAL(12, 2) NOT NULL,
    reason VARCHAR(255) DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_adj_emp_date (employee_id, adjustment_date)
);

CREATE TABLE payroll_payments (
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
);
