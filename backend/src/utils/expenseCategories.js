const SALARY_CATEGORY = 'Lương / Phụ cấp';
const OWNER_DRAW_CATEGORY = 'Nộp tiền về chủ quán';
const BOM_RESTOCK_CATEGORY = 'Nhập nguyên liệu sỉ (đã tính BOM)';

const NON_OPERATING_EXPENSE_CATEGORIES = [
    SALARY_CATEGORY,
    OWNER_DRAW_CATEGORY,
    BOM_RESTOCK_CATEGORY
];

function isOperatingExpenseCategory(category) {
    return !NON_OPERATING_EXPENSE_CATEGORIES.includes(String(category || '').trim());
}

function normalizeFundingSource(raw) {
    return raw === 'external' ? 'external' : 'cash_drawer';
}

module.exports = {
    SALARY_CATEGORY,
    OWNER_DRAW_CATEGORY,
    BOM_RESTOCK_CATEGORY,
    NON_OPERATING_EXPENSE_CATEGORIES,
    isOperatingExpenseCategory,
    normalizeFundingSource
};
