<template>
  <div class="min-h-dvh flex flex-col bg-surface text-textmain font-sans pb-20 sm:pb-6">
    <!-- Top Header -->
    <header class="bg-white border-b border-gray-200 px-2.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-1.5 sm:gap-2 sticky top-0 z-30 shadow-2xs">
      <div class="flex items-center gap-2 sm:gap-2.5 min-w-0">
        <img src="/logo.jpg" alt="Em Bông" class="h-9 sm:h-10 w-auto rounded-xl object-contain shrink-0" />
        <div class="min-w-0">
          <div class="font-extrabold text-sm sm:text-base text-textmain truncate">
            {{ employee?.full_name || 'Nhân viên' }}
          </div>
          <div class="text-[11px] font-bold text-gray-500 flex items-center gap-1.5 truncate">
            <span class="px-1.5 py-0.2 rounded bg-brand-100 text-brand-700 shrink-0">{{ employee?.primary_branch_code || 'CN1' }}</span>
            <span class="truncate">{{ employeeRoleLabel }}</span>
          </div>
        </div>
      </div>

      <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          @click="goToPos"
          class="px-2.5 sm:px-3 py-1.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-semibold text-xs shadow-2xs whitespace-nowrap inline-flex items-center gap-1.5"
        >
          <Store class="w-3.5 h-3.5 shrink-0" />
          <span>Mở POS</span>
        </button>
        <button
          @click="logout"
          class="px-2.5 sm:px-3 py-1.5 rounded-xl bg-red-50 text-red-600 font-semibold text-xs hover:bg-red-100 whitespace-nowrap inline-flex items-center gap-1"
        >
          <LogOut class="w-3.5 h-3.5 shrink-0" />
          <span>Thoát</span>
        </button>
      </div>
    </header>

    <!-- Desktop Tabs -->
    <div class="hidden sm:flex justify-center pt-4 px-4">
      <div class="bg-white p-1.5 rounded-2xl border border-gray-200 shadow-2xs inline-flex gap-1">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          @click="switchTab(tab.id)"
          :class="[
            'px-4 py-2 rounded-xl text-sm font-semibold transition flex items-center gap-1.5 relative',
            activeTab === tab.id ? 'bg-brand-500 text-white shadow-2xs' : 'text-gray-600 hover:bg-gray-50'
          ]"
        >
          <component :is="tab.icon" class="w-4 h-4 shrink-0" />
          <span>{{ tab.label }}</span>
          <span
            v-if="tab.id === 'warnings' && (todayData.unacknowledged_warnings_count || 0) > 0"
            class="ml-0.5 px-1.5 py-0.2 rounded-full bg-red-600 text-white text-[10px] font-bold leading-tight"
          >
            {{ todayData.unacknowledged_warnings_count }}
          </span>
        </button>
      </div>
    </div>

    <!-- Main Container -->
    <main class="max-w-3xl w-full mx-auto p-3 sm:p-5 space-y-5 flex-1">
      <!-- Banner nhắc nhở biên bản chưa xác nhận -->
      <div
        v-if="(todayData.unacknowledged_warnings_count || 0) > 0 && activeTab !== 'warnings'"
        class="bg-red-50 border-2 border-red-200 rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs"
      >
        <div class="flex items-center gap-2.5">
          <div class="w-9 h-9 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
            <AlertTriangle class="w-5 h-5" />
          </div>
          <div>
            <div class="text-xs sm:text-sm font-bold text-red-800">
              Bạn có {{ todayData.unacknowledged_warnings_count }} biên bản cảnh báo / phạt chưa xác nhận!
            </div>
            <div class="text-[11px] font-medium text-red-600">
              Vui lòng mở mục Biên Bản để xem nội dung và bấm xác nhận đã đọc.
            </div>
          </div>
        </div>
        <button
          type="button"
          @click="switchTab('warnings')"
          class="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-xs shrink-0 transition"
        >
          Xem &amp; Xác nhận →
        </button>
      </div>

      <!-- ==================== TAB 1: CHẤM CÔNG ==================== -->
      <template v-if="activeTab === 'attendance'">
        <!-- Bảng Thành Tích & Thưởng KPI Tháng Này (Tạo động lực) -->
        <div
          v-if="todayData.kpi_rules && todayData.kpi_rules.enabled"
          class="rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-emerald-50/70 p-4 sm:p-5 shadow-2xs space-y-3.5"
        >
          <div class="flex flex-wrap items-start justify-between gap-2.5">
            <div class="flex items-start gap-2.5 min-w-0">
              <div class="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Trophy class="w-5 h-5" />
              </div>
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-1.5">
                  <h3 class="font-extrabold text-sm sm:text-base text-textmain">
                    Thành Tích &amp; Thưởng KPI Tháng {{ todayData.kpi_summary?.month_label || '' }}
                  </h3>
                  <span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold inline-flex items-center gap-1">
                    <Sparkles class="w-3 h-3" />
                    <span>+{{ formatPrice(todayData.kpi_rules.topping_bonus_per_unit) }}/topping</span>
                  </span>
                </div>
                <p class="text-[11px] sm:text-xs font-semibold text-gray-600 mt-0.5 leading-snug">
                  {{
                    ((todayData.kpi_summary?.awarded_kpi_total || 0) > 0 || (todayData.kpi_summary?.estimated_pending_kpi_total || 0) > 0)
                      ? 'Tuyệt vời! Nỗ lực mời khách & bán hàng của bạn đang mang lại thưởng nóng tháng này!'
                      : 'Chinh phục thưởng nóng KPI — Nắng hay mưa, mời được phần topping nào là có thưởng phần đó!'
                  }}
                </p>
              </div>
            </div>
            <button
              type="button"
              @click="showKpiRules = !showKpiRules"
              class="px-3 py-1.5 rounded-xl bg-white hover:bg-amber-50 border border-amber-200 text-amber-800 font-bold text-[11px] inline-flex items-center gap-1 shrink-0 transition"
            >
              <span>{{ showKpiRules ? 'Ẩn mốc thưởng' : 'Xem mốc thưởng' }}</span>
              <ChevronDown :class="['w-3.5 h-3.5 transition-transform', showKpiRules ? 'rotate-180' : '']" />
            </button>
          </div>

          <!-- 3 ô thành tích tháng -->
          <div class="grid grid-cols-3 gap-2">
            <div class="bg-white/90 p-2.5 sm:p-3 rounded-2xl border border-emerald-200/70">
              <div class="text-[10px] font-bold uppercase text-gray-400">Thưởng đã nhận</div>
              <div class="font-black text-sm sm:text-lg text-emerald-700 tabular-nums mt-0.5 break-words">
                {{ formatPrice(todayData.kpi_summary?.awarded_kpi_total || 0) }}
              </div>
              <div v-if="(todayData.kpi_summary?.estimated_pending_kpi_total || 0) > 0" class="text-[10px] font-bold text-amber-700 mt-0.5">
                Chờ duyệt: +{{ formatPrice(todayData.kpi_summary.estimated_pending_kpi_total) }}
              </div>
            </div>
            <div class="bg-white/90 p-2.5 sm:p-3 rounded-2xl border border-purple-200/70">
              <div class="text-[10px] font-bold uppercase text-gray-400">Topping đã bán</div>
              <div class="font-black text-sm sm:text-lg text-purple-700 tabular-nums mt-0.5">
                {{ todayData.kpi_summary?.total_toppings_sold || 0 }} <span class="text-[10px] font-bold">phần</span>
              </div>
              <div class="text-[10px] font-semibold text-gray-400 mt-0.5">Trong {{ todayData.kpi_summary?.total_closed_shifts || 0 }} ca đã chốt</div>
            </div>
            <div class="bg-white/90 p-2.5 sm:p-3 rounded-2xl border border-indigo-200/70">
              <div class="text-[10px] font-bold uppercase text-gray-400">Ca vượt mốc</div>
              <div class="font-black text-sm sm:text-lg text-indigo-700 tabular-nums mt-0.5">
                {{ (todayData.kpi_summary?.tier1_shifts_count || 0) + (todayData.kpi_summary?.tier2_shifts_count || 0) }} <span class="text-[10px] font-bold">ca</span>
              </div>
              <div class="text-[10px] font-semibold text-gray-400 mt-0.5">
                M1: {{ todayData.kpi_summary?.tier1_shifts_count || 0 }} · M2: {{ todayData.kpi_summary?.tier2_shifts_count || 0 }}
              </div>
            </div>
          </div>

          <!-- Thành tích các ca gần đây (chỉ ca đã kết ca) -->
          <div v-if="todayData.kpi_summary?.recent_achievements?.length > 0" class="space-y-1.5">
            <div class="text-[11px] font-bold uppercase text-gray-400 inline-flex items-center gap-1">
              <Award class="w-3.5 h-3.5 text-amber-500" />
              <span>Thành tích gần đây của bạn</span>
            </div>
            <div class="space-y-1.5">
              <div
                v-for="ach in todayData.kpi_summary.recent_achievements.slice(0, 5)"
                :key="'ach-' + ach.id"
                class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-gray-100 text-xs"
              >
                <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span class="font-bold text-textmain">{{ formatDateVN(ach.work_date) }}</span>
                  <span class="text-[11px] font-semibold text-gray-500">{{ ach.branch_code }} · {{ ach.shift_name }}</span>
                  <span v-if="ach.revenue_tier > 0" class="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 text-[10px] font-extrabold">
                    Mốc {{ ach.revenue_tier }}
                  </span>
                  <span v-if="ach.toppings_count > 0" class="px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 text-[10px] font-extrabold">
                    {{ ach.toppings_count }} topping
                  </span>
                </div>
                <span
                  v-if="ach.is_awarded"
                  class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-extrabold shrink-0"
                >
                  ✓ +{{ formatPrice(ach.awarded_amount) }}
                </span>
                <span
                  v-else-if="ach.suggested_bonus > 0"
                  class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold shrink-0"
                >
                  Chờ duyệt +{{ formatPrice(ach.suggested_bonus) }}
                </span>
                <span v-else class="text-[10px] font-semibold text-gray-400 shrink-0">
                  {{ ach.eligible ? 'Cố gắng ca tới nhé!' : 'Ca lệch két/ly' }}
                </span>
              </div>
            </div>
          </div>

          <!-- Chi tiết quy định mốc thưởng (đóng/mở gọn trên mobile) -->
          <div v-if="showKpiRules" class="pt-3 border-t border-amber-200/70 space-y-2.5 text-xs">
            <div class="p-3 rounded-2xl bg-purple-50/80 border border-purple-200/70 space-y-1">
              <div class="font-extrabold text-purple-900">Tầng 2 — Thưởng trực tiếp Topping (mọi ca đều tính)</div>
              <p class="text-[11px] font-medium text-purple-800">
                Mỗi phần topping khách gọi thêm được thưởng ngay <strong>+{{ formatPrice(todayData.kpi_rules.topping_bonus_per_unit) }}/phần</strong>.
                Mẹo nhỏ: hỏi nhẹ <em>"Anh/chị thêm thạch dừa hay nha đam 3–4k uống cho đã không ạ?"</em> — 10 phần là có ngay <strong>+{{ formatPrice(todayData.kpi_rules.topping_bonus_per_unit * 10) }}</strong>!
              </p>
            </div>

            <div class="p-3 rounded-2xl bg-indigo-50/70 border border-indigo-200/70 space-y-2">
              <div class="font-extrabold text-indigo-900">
                Tầng 1 — Thưởng chạy đông (doanh thu riêng của ca)
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-[11px] border-collapse">
                  <thead>
                    <tr class="text-indigo-700 font-bold border-b border-indigo-200/70">
                      <th class="py-1 text-left">Chi nhánh</th>
                      <th class="py-1 text-center">Mốc 1 (+{{ formatPrice(todayData.kpi_rules.tier1_bonus) }})</th>
                      <th class="py-1 text-center">Mốc 2 (+{{ formatPrice(todayData.kpi_rules.tier2_bonus) }})</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-indigo-100">
                    <template v-for="br in todayData.branches" :key="'rule-' + br.id">
                      <tr>
                        <td class="py-1.5 font-bold text-textmain">{{ br.code }} · Ca Sáng</td>
                        <td class="py-1.5 text-center font-bold tabular-nums">≥ {{ formatPrice(getBranchKpiTargets(br.id).morning_t1) }}</td>
                        <td class="py-1.5 text-center font-bold tabular-nums">≥ {{ formatPrice(getBranchKpiTargets(br.id).morning_t2) }}</td>
                      </tr>
                      <tr>
                        <td class="py-1.5 font-bold text-textmain">{{ br.code }} · Ca Chiều</td>
                        <td class="py-1.5 text-center font-bold tabular-nums">≥ {{ formatPrice(getBranchKpiTargets(br.id).afternoon_t1) }}</td>
                        <td class="py-1.5 text-center font-bold tabular-nums">≥ {{ formatPrice(getBranchKpiTargets(br.id).afternoon_t2) }}</td>
                      </tr>
                    </template>
                  </tbody>
                </table>
              </div>
            </div>

            <div class="text-[11px] font-medium text-gray-600 bg-white/80 rounded-xl p-2.5 border border-gray-200/70 space-y-1">
              <div v-if="todayData.kpi_rules.require_clean_shift">
                • <strong>Điều kiện:</strong> Kiểm đếm tiền két và số ly cuối ca chính xác, không lệch để được cộng thưởng tự động.
              </div>
              <div v-if="todayData.kpi_rules.sale_day_note">
                • {{ todayData.kpi_rules.sale_day_note }}
              </div>
            </div>
          </div>
        </div>

        <!-- A. ĐANG TRONG CA -> FORM ĐÓNG CA & CHI RÚT KÉT -->
        <template v-if="todayData.active_open_shift">
          <div class="bg-gradient-to-r from-emerald-600 to-brand-600 text-white rounded-3xl p-4 sm:p-5 shadow-md space-y-3">
            <div class="flex flex-wrap items-start justify-between gap-2.5">
              <div class="min-w-0">
                <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-xs font-bold">
                  <span class="w-2 h-2 rounded-full bg-emerald-300 animate-pulse"></span>
                  <span>ĐANG TRONG CA LÀM VIỆC</span>
                </span>
                <h2 class="text-lg sm:text-xl font-bold mt-2 leading-snug">
                  {{ todayData.active_open_shift.branch_name }} · {{ todayData.active_open_shift.shift_name || 'Ca làm việc' }}
                </h2>
                <p class="text-xs text-emerald-100 font-medium mt-0.5">
                  Đã mở ca lúc {{ todayData.active_open_shift.checkin_at.slice(11, 16) }} ({{ formatDateVN(todayData.active_open_shift.work_date) }})
                </p>
              </div>
              <button
                @click="goToPos"
                class="px-3.5 py-2 rounded-xl bg-white text-brand-700 font-bold text-xs shadow-sm shrink-0 whitespace-nowrap inline-flex items-center gap-1.5"
              >
                <Store class="w-3.5 h-3.5 shrink-0" />
                <span>Bán Hàng POS</span>
              </button>
            </div>

            <div class="grid grid-cols-3 gap-2 pt-2 border-t border-white/20 text-[10px] sm:text-xs">
              <div class="min-w-0">
                <div class="text-emerald-100 truncate">Đầu két đã báo</div>
                <div class="font-bold text-xs sm:text-sm break-words tabular-nums">{{ formatPrice(todayData.active_open_shift.open_cash) }}</div>
              </div>
              <div class="min-w-0">
                <div class="text-emerald-100 truncate">Ly 700ml đầu ca</div>
                <div class="font-bold text-xs sm:text-sm tabular-nums">{{ todayData.active_open_shift.open_cup_small }} ly</div>
              </div>
              <div class="min-w-0">
                <div class="text-emerald-100 truncate">Ly 1000ml đầu ca</div>
                <div class="font-bold text-xs sm:text-sm tabular-nums">{{ todayData.active_open_shift.open_cup_large }} ly</div>
              </div>
            </div>
          </div>

          <!-- Ghi khoản chi rút két trong ca -->
          <div class="bg-white rounded-3xl p-4 sm:p-5 border border-gray-100 shadow-2xs space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="font-bold text-sm text-textmain inline-flex items-center gap-2">
                <Wallet class="w-4 h-4 text-amber-600 shrink-0" />
                <span>Chi Rút Két Trong Ca (Mua đá, chanh, sữa...)</span>
              </h3>
              <button @click="showExpenseForm = !showExpenseForm" class="px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-extrabold shrink-0 whitespace-nowrap">
                {{ showExpenseForm ? 'Đóng' : '+ Thêm khoản chi' }}
              </button>
            </div>

            <div v-if="showExpenseForm" class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
              <select v-model="expForm.category" class="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold">
                <option value="Nộp tiền về chủ quán">Nộp tiền về chủ quán (Đưa Yến / My cất)</option>
                <option value="Mua nguyên liệu ngoài">Mua nguyên liệu ngoài</option>
                <option value="Vật dụng & Sửa chữa">Vật dụng &amp; Sửa chữa</option>
                <option value="Chi phí khác">Chi phí khác</option>
              </select>
              <input v-model.number="expForm.amount" type="number" placeholder="Số tiền (VNĐ)..." class="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold" />
              <div class="flex gap-2">
                <input v-model="expForm.description" type="text" placeholder="Mua gì..." class="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium" />
                <button @click="submitShiftExpense" :disabled="isSavingExpense" class="px-3.5 py-2 rounded-xl bg-amber-600 text-white font-extrabold text-xs shrink-0 disabled:opacity-50">
                  {{ isSavingExpense ? 'Đang lưu...' : 'Lưu' }}
                </button>
              </div>
            </div>

            <div v-if="todayData.active_open_expenses.length > 0" class="space-y-1.5 pt-1">
              <div v-for="ex in todayData.active_open_expenses" :key="ex.id" class="flex justify-between text-xs px-3 py-2 rounded-xl bg-amber-50/60 border border-amber-100">
                <span class="font-semibold text-gray-700">{{ ex.time }} · <strong>{{ ex.category }}</strong>: {{ ex.description }}</span>
                <span class="font-black text-amber-700">-{{ formatPrice(ex.amount) }}</span>
              </div>
            </div>
          </div>

          <!-- Ghi nhận châm thêm ly giữa ca -->
          <div class="bg-white rounded-3xl p-4 sm:p-5 border border-gray-100 shadow-2xs space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="min-w-0">
                <h3 class="font-bold text-sm text-textmain inline-flex items-center gap-2">
                  <CupSoda class="w-4 h-4 text-sky-600 shrink-0" />
                  <span>Châm Thêm Ly Giữa Ca (Khi khui cây ly mới)</span>
                </h3>
                <p class="text-[11px] font-semibold text-gray-500">
                  Đã ghi giữa ca: <strong class="text-sky-700">{{ midShiftRestockSummary.small }} ly 700ml</strong> ·
                  <strong class="text-sky-700">{{ midShiftRestockSummary.large }} ly 1000ml</strong>
                </p>
              </div>
              <button @click="showRestockForm = !showRestockForm" class="px-3 py-1.5 rounded-xl bg-sky-50 text-sky-800 border border-sky-200 text-xs font-extrabold shrink-0 whitespace-nowrap">
                {{ showRestockForm ? 'Đóng' : '+ Châm thêm ly' }}
              </button>
            </div>

            <div v-if="showRestockForm" class="space-y-3 pt-2 border-t border-gray-100">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="p-2.5 rounded-2xl bg-sky-50/50 border border-sky-100 space-y-1.5">
                  <label class="block text-[11px] font-bold text-gray-600">Ly 700ml thêm</label>
                  <input v-model.number="restockForm.restocked_small" type="number" min="0" placeholder="0" class="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm font-black" />
                  <div class="flex gap-1.5">
                    <button v-for="q in [25, 50, 100]" :key="'s-'+q" type="button" @click="addQuickRestock('small', q)" class="flex-1 py-1.5 rounded-lg bg-white border border-sky-200 text-sky-700 text-[11px] font-extrabold hover:bg-sky-100">+{{ q }}</button>
                  </div>
                </div>
                <div class="p-2.5 rounded-2xl bg-sky-50/50 border border-sky-100 space-y-1.5">
                  <label class="block text-[11px] font-bold text-gray-600">Ly 1000ml thêm</label>
                  <input v-model.number="restockForm.restocked_large" type="number" min="0" placeholder="0" class="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm font-black" />
                  <div class="flex gap-1.5">
                    <button v-for="q in [25, 50, 100]" :key="'l-'+q" type="button" @click="addQuickRestock('large', q)" class="flex-1 py-1.5 rounded-lg bg-white border border-sky-200 text-sky-700 text-[11px] font-extrabold hover:bg-sky-100">+{{ q }}</button>
                  </div>
                </div>
              </div>
              <div class="flex flex-col sm:flex-row gap-2">
                <input v-model="restockForm.note" type="text" placeholder="Ghi chú (VD: Khui 1 cây 700ml)..." class="flex-1 min-w-0 px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium" />
                <button @click="submitShiftRestock" :disabled="isSavingRestock" class="w-full sm:w-auto px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-extrabold text-xs shrink-0 disabled:opacity-50 whitespace-nowrap">
                  {{ isSavingRestock ? 'Đang lưu...' : 'Lưu châm ly' }}
                </button>
              </div>
            </div>

            <div v-if="(todayData.active_open_restocks || []).length > 0" class="space-y-1.5 pt-1">
              <div v-for="rs in todayData.active_open_restocks" :key="rs.id" class="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-xl bg-sky-50/70 border border-sky-100">
                <span class="font-semibold text-gray-700">
                  {{ rs.time }} ·
                  <strong v-if="rs.restocked_small > 0">+{{ rs.restocked_small }} ly 700ml</strong>
                  <span v-if="rs.restocked_small > 0 && rs.restocked_large > 0"> · </span>
                  <strong v-if="rs.restocked_large > 0">+{{ rs.restocked_large }} ly 1000ml</strong>
                  <span v-if="rs.note" class="text-gray-500"> ({{ rs.note }})</span>
                </span>
                <button
                  type="button"
                  @click="deleteShiftRestock(rs.id)"
                  :disabled="deletingRestockId === rs.id"
                  class="text-red-500 hover:text-red-700 p-1 rounded disabled:opacity-40"
                  title="Xóa lượt châm ly này"
                >
                  <X class="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <!-- Form Báo cáo Cuối Ca -->
          <div class="bg-white rounded-3xl p-4 sm:p-6 border border-gray-100 shadow-2xs space-y-4">
            <div class="flex items-center justify-between gap-2">
              <div>
                <h3 class="font-bold text-lg text-textmain flex items-center gap-2">
                  <span class="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0"></span>
                  <span>Báo Cáo Cuối Ca &amp; Kết Ca</span>
                </h3>
                <p class="text-xs text-gray-500 font-medium">Đếm thực tế tiền mặt trong két và số ly còn lại trên quầy</p>
              </div>
              <button
                type="button"
                @click="requestGps({ showErrorToast: true, forceFresh: true })"
                :class="['px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1', gpsState.lat !== null ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700']"
              >
                <MapPin class="w-3 h-3 shrink-0" />
                <span>{{ gpsStatusText }}</span>
              </button>
            </div>

            <div
              v-if="gpsState.lat === null && (gpsState.code === 'PERMISSION_DENIED' || inAppBrowser)"
              class="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5"
            >
              <div class="font-bold flex items-start gap-1.5">
                <AlertTriangle class="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{{ gpsState.error || `Bạn đang mở trang bằng trình duyệt ${inAppBrowser} — dễ bị chặn GPS.` }}</span>
              </div>
              <p v-if="gpsState.hint || inAppBrowser" class="text-[11px] font-medium text-amber-800 leading-relaxed pl-5">
                {{ gpsState.hint || `Hãy bấm nút chia sẻ / dấu ⋮ và chọn "Mở bằng Safari" (iPhone) hoặc "Mở bằng Chrome" (Android).` }}
              </p>
              <div class="pl-5 pt-0.5">
                <button
                  type="button"
                  @click="requestGps({ showErrorToast: true, forceFresh: true })"
                  class="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px]"
                >
                  {{ gpsState.loading ? 'Đang lấy GPS...' : 'Lấy lại GPS' }}
                </button>
              </div>
            </div>
            <div
              v-else-if="gpsState.lat === null && gpsState.error && !inAppBrowser"
              class="flex justify-end"
            >
              <button
                type="button"
                @click="requestGps({ showErrorToast: true, forceFresh: true })"
                class="px-3 py-1.5 rounded-xl bg-brand-50 hover:bg-brand-100 border border-brand-200 text-brand-700 font-bold text-xs inline-flex items-center gap-1.5"
              >
                <MapPin class="w-3.5 h-3.5 shrink-0" />
                <span>{{ gpsState.loading ? 'Đang lấy GPS...' : 'Cho phép truy cập vị trí (GPS)' }}</span>
              </button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-xs font-semibold text-gray-600 mb-1">Tiền cuối két thực đếm (VNĐ) *</label>
                <input v-model.number="closeForm.close_cash" type="number" min="0" placeholder="VD: 1250000" class="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-bold text-base outline-none focus:border-brand-500 tabular-nums" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-gray-600 mb-1">Số ly 700ml còn lại *</label>
                <input v-model.number="closeForm.close_cup_small" type="number" min="0" placeholder="VD: 35" class="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-bold text-base outline-none focus:border-brand-500 tabular-nums" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-gray-600 mb-1">Số ly 1000ml còn lại *</label>
                <input v-model.number="closeForm.close_cup_large" type="number" min="0" placeholder="VD: 22" class="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-bold text-base outline-none focus:border-brand-500 tabular-nums" />
              </div>
            </div>

            <!-- Thông tin châm ly đã ghi giữa ca (chỉ hiển thị nhắc) -->
            <div class="p-3 rounded-2xl bg-sky-50/60 border border-sky-100 text-xs font-medium text-sky-800 flex items-start gap-2">
              <CupSoda class="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              <div>
                Đã ghi châm ly giữa ca:
                <strong>{{ midShiftRestockSummary.small }} ly 700ml</strong> ·
                <strong>{{ midShiftRestockSummary.large }} ly 1000ml</strong>.
                <span class="text-sky-600">(Nếu có khui thêm ly mới chưa ghi, hãy bấm "+ Châm thêm ly" ở khung phía trên)</span>
              </div>
            </div>

            <!-- Checklist nguyên liệu cuối ca -->
            <div class="space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="text-xs font-bold text-gray-700 uppercase flex items-center gap-1.5">
                  <Package class="w-3.5 h-3.5 text-gray-500" />
                  <span>Kiểm Tra Tình Trạng Nguyên Liệu Cuối Ca</span>
                </div>
                <span :class="[
                  'px-2 py-0.5 rounded-full text-[11px] font-bold',
                  closeChecklistProgress.uncheckedItems.length > 0 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'
                ]">
                  Đã kiểm {{ closeChecklistProgress.checked }}/{{ closeChecklistProgress.total }}
                </span>
              </div>
              <div class="p-2.5 rounded-xl bg-blue-50/80 border border-blue-200/80 text-[11px] font-semibold text-blue-900 leading-relaxed">
                Quy ước: Chỉ chọn <strong>Đủ (+ dự trù)</strong> khi ngoài phần đang mở bán vẫn còn đồ dự trù. Nếu chỉ còn hộp/chai đang dùng dở (hết dự trù) → chọn <strong>Hết dự trù / Sắp hết</strong>.
              </div>
              <div class="space-y-2">
                <div
                  v-for="(chk, idx) in closeForm.checklist"
                  :key="'c-' + idx"
                  :class="[
                    'p-2.5 rounded-2xl border space-y-2 transition',
                    !chk.status ? 'bg-amber-50/35 border-amber-300' : 'bg-gray-50 border-gray-200/80'
                  ]"
                >
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="font-bold text-xs sm:text-sm text-gray-800">{{ chk.name }}</span>
                    <div class="flex flex-wrap gap-1">
                      <button
                        v-for="opt in checklistOptions"
                        :key="opt.id"
                        type="button"
                        @click="chk.status = opt.id"
                        :class="[
                          'px-2.5 py-1 rounded-lg text-[11px] font-extrabold border transition',
                          chk.status === opt.id ? opt.activeClass : 'bg-white text-gray-500 border-gray-200'
                        ]"
                      >
                        {{ opt.label }}
                      </button>
                    </div>
                  </div>
                  <input
                    v-if="chk.status && chk.status !== 'ok'"
                    v-model="chk.note"
                    type="text"
                    :placeholder="chk.status === 'low' ? 'Còn khoảng bao nhiêu? (VD: còn 1/3 hộp đang dùng, 0 hộp dự trù)...' : 'Ghi chú cụ thể (VD: Đã hết / bị hư cần đổi)...'"
                    class="w-full px-3 py-1.5 bg-white border border-amber-300 rounded-xl text-xs font-semibold outline-none"
                  />
                </div>
              </div>
            </div>

            <!-- Chụp ảnh live cuối ca -->
            <LiveCameraCapture
              :photo-url="closeForm.photo_url"
              :photo-source="closeForm.photo_source"
              button-label="Chụp Ảnh Quán Cuối Ca (Bắt buộc)"
              :branch-label="todayData.active_open_shift.branch_code"
              :employee-name="employee?.full_name"
              stage-label="KẾT CA"
              :gps-text="gpsStatusText"
              @captured="onClosePhotoCaptured"
              @cleared="closeForm.photo_url = ''"
            />

            <textarea
              v-model="closeForm.note"
              rows="2"
              placeholder="Ghi chú cuối ca cho Chủ quán hoặc ca sau..."
              class="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium outline-none focus:border-brand-500"
            ></textarea>

            <button
              @click="submitCheckOut(false)"
              :disabled="isSubmitting"
              class="w-full py-3.5 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-bold text-base shadow-md disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              <CheckCircle2 v-if="!isSubmitting" class="w-4 h-4 shrink-0" />
              <span>{{ isSubmitting ? 'Đang gửi báo cáo kết ca...' : 'Gửi Báo Cáo & Kết Ca' }}</span>
            </button>
          </div>
        </template>

        <!-- B. CHƯA MỞ CA -> FORM MỞ CA -->
        <template v-else>
          <div class="bg-white rounded-3xl p-4 sm:p-6 border border-gray-100 shadow-2xs space-y-4">
            <div class="flex items-center justify-between gap-2">
              <div>
                <h2 class="text-xl font-bold text-textmain flex items-center gap-2">
                  <span class="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0"></span>
                  <span>Báo Cáo Đầu Ca &amp; Mở Ca</span>
                </h2>
                <p class="text-xs text-gray-500 font-medium">Điền đúng số tiền đầu két, ly 700ml/1000ml, check nguyên liệu &amp; chụp ảnh quán</p>
              </div>
              <button
                type="button"
                @click="requestGps({ showErrorToast: true, forceFresh: true })"
                :class="['px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1', gpsState.lat !== null ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700']"
              >
                <MapPin class="w-3 h-3 shrink-0" />
                <span>{{ gpsStatusText }}</span>
              </button>
            </div>

            <div
              v-if="gpsState.lat === null && (gpsState.code === 'PERMISSION_DENIED' || inAppBrowser)"
              class="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5"
            >
              <div class="font-bold flex items-start gap-1.5">
                <AlertTriangle class="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{{ gpsState.error || `Bạn đang mở trang bằng trình duyệt ${inAppBrowser} — dễ bị chặn GPS.` }}</span>
              </div>
              <p v-if="gpsState.hint || inAppBrowser" class="text-[11px] font-medium text-amber-800 leading-relaxed pl-5">
                {{ gpsState.hint || `Hãy bấm nút chia sẻ / dấu ⋮ và chọn "Mở bằng Safari" (iPhone) hoặc "Mở bằng Chrome" (Android).` }}
              </p>
              <div class="pl-5 pt-0.5">
                <button
                  type="button"
                  @click="requestGps({ showErrorToast: true, forceFresh: true })"
                  class="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px]"
                >
                  {{ gpsState.loading ? 'Đang lấy GPS...' : 'Lấy lại GPS' }}
                </button>
              </div>
            </div>
            <div
              v-else-if="gpsState.lat === null && gpsState.error && !inAppBrowser"
              class="flex justify-end"
            >
              <button
                type="button"
                @click="requestGps({ showErrorToast: true, forceFresh: true })"
                class="px-3 py-1.5 rounded-xl bg-brand-50 hover:bg-brand-100 border border-brand-200 text-brand-700 font-bold text-xs inline-flex items-center gap-1.5"
              >
                <MapPin class="w-3.5 h-3.5 shrink-0" />
                <span>{{ gpsState.loading ? 'Đang lấy GPS...' : 'Cho phép truy cập vị trí (GPS)' }}</span>
              </button>
            </div>

            <!-- Ca được phân hôm nay (nếu có) -->
            <div v-if="todayData.today_schedules.length > 0" class="p-3.5 rounded-2xl bg-brand-50 border border-brand-200 space-y-2">
              <div class="text-xs font-bold text-brand-800 inline-flex items-center gap-1.5">
                <CalendarDays class="w-3.5 h-3.5 shrink-0" />
                <span>Ca bạn được phân hôm nay:</span>
              </div>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="sc in todayData.today_schedules"
                  :key="sc.id"
                  type="button"
                  @click="selectScheduledShift(sc)"
                  :class="[
                    'px-3 py-2 rounded-xl text-xs font-extrabold border transition',
                    openForm.schedule_id === sc.id ? 'bg-brand-500 text-white border-brand-500' : 'bg-white text-brand-700 border-brand-200'
                  ]"
                >
                  {{ sc.branch_code }} · {{ sc.shift_name }} ({{ sc.start_time }}–{{ sc.end_time }})
                </button>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold text-gray-600 mb-1">Chi nhánh làm việc *</label>
                <select v-model="openForm.branch_id" class="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-bold text-sm">
                  <option v-for="b in todayData.branches" :key="b.id" :value="b.id">{{ b.name }}</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-bold text-gray-600 mb-1">Khung ca làm việc *</label>
                <select v-model="openForm.shift_template_id" class="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-bold text-sm">
                  <option v-for="t in todayData.shift_templates" :key="t.id" :value="t.id">
                    {{ t.name }} ({{ getShiftTimeForBranch(t, openForm.branch_id).start_time }}–{{ getShiftTimeForBranch(t, openForm.branch_id).end_time }})
                  </option>
                </select>
              </div>
            </div>

            <!-- Phát hiện đồng nghiệp đang mở ca cùng chi nhánh -->
            <label v-if="otherOpenSameBranch" class="flex items-center gap-2 p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs font-bold text-blue-900 cursor-pointer">
              <input type="checkbox" v-model="openForm.is_co_worker" />
              <span>{{ otherOpenSameBranch.employee_name }} đang mở ca tại chi nhánh này — Tôi vào làm chung ca (không tính lệch két riêng)</span>
            </label>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-xs font-bold text-gray-600 mb-1">Tiền đầu két (VNĐ) *</label>
                <input v-model.number="openForm.open_cash" type="number" min="0" placeholder="VD: 500000" class="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-black text-base outline-none focus:border-brand-500" />
              </div>
              <div>
                <label class="block text-xs font-bold text-gray-600 mb-1">Số ly 700ml đầu ca *</label>
                <input v-model.number="openForm.open_cup_small" type="number" min="0" placeholder="VD: 50" class="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-black text-base outline-none focus:border-brand-500" />
              </div>
              <div>
                <label class="block text-xs font-bold text-gray-600 mb-1">Số ly 1000ml đầu ca *</label>
                <input v-model.number="openForm.open_cup_large" type="number" min="0" placeholder="VD: 30" class="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-black text-base outline-none focus:border-brand-500" />
              </div>
            </div>

            <!-- Checklist nguyên liệu đầu ca -->
            <div class="space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="text-xs font-bold text-gray-700 uppercase flex items-center gap-1.5">
                  <Package class="w-3.5 h-3.5 text-gray-500" />
                  <span>Kiểm Tra Nguyên Liệu &amp; Quầy Đầu Ca</span>
                </div>
                <span :class="[
                  'px-2 py-0.5 rounded-full text-[11px] font-bold',
                  openChecklistProgress.uncheckedItems.length > 0 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'
                ]">
                  Đã kiểm {{ openChecklistProgress.checked }}/{{ openChecklistProgress.total }}
                </span>
              </div>
              <div class="p-2.5 rounded-xl bg-blue-50/80 border border-blue-200/80 text-[11px] font-semibold text-blue-900 leading-relaxed">
                Quy ước: Chỉ chọn <strong>Đủ (+ dự trù)</strong> khi ngoài phần đang mở bán vẫn còn đồ dự trù. Nếu chỉ còn hộp/chai đang dùng dở (hết dự trù) → chọn <strong>Hết dự trù / Sắp hết</strong>.
              </div>
              <div class="space-y-2">
                <div
                  v-for="(chk, idx) in openForm.checklist"
                  :key="'o-' + idx"
                  :class="[
                    'p-2.5 rounded-2xl border space-y-2 transition',
                    !chk.status ? 'bg-amber-50/35 border-amber-300' : 'bg-gray-50 border-gray-200/80'
                  ]"
                >
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="font-bold text-xs sm:text-sm text-gray-800">{{ chk.name }}</span>
                    <div class="flex flex-wrap gap-1">
                      <button
                        v-for="opt in checklistOptions"
                        :key="opt.id"
                        type="button"
                        @click="chk.status = opt.id"
                        :class="[
                          'px-2.5 py-1 rounded-lg text-[11px] font-extrabold border transition',
                          chk.status === opt.id ? opt.activeClass : 'bg-white text-gray-500 border-gray-200'
                        ]"
                      >
                        {{ opt.label }}
                      </button>
                    </div>
                  </div>
                  <input
                    v-if="chk.status && chk.status !== 'ok'"
                    v-model="chk.note"
                    type="text"
                    :placeholder="chk.status === 'low' ? 'Còn khoảng bao nhiêu? (VD: còn 1/3 hộp đang dùng, 0 hộp dự trù)...' : 'Ghi chú cụ thể (VD: Đã hết / bị hư cần đổi)...'"
                    class="w-full px-3 py-1.5 bg-white border border-amber-300 rounded-xl text-xs font-semibold outline-none"
                  />
                </div>
              </div>
            </div>

            <LiveCameraCapture
              :photo-url="openForm.photo_url"
              :photo-source="openForm.photo_source"
              button-label="Chụp Ảnh Quán Sau Khi Mở (Bắt buộc)"
              :branch-label="selectedOpenBranchCode"
              :employee-name="employee?.full_name"
              stage-label="MỞ CA"
              :gps-text="gpsStatusText"
              @captured="onOpenPhotoCaptured"
              @cleared="openForm.photo_url = ''"
            />

            <textarea
              v-model="openForm.note"
              rows="2"
              placeholder="Ghi chú thêm lúc mở ca (nếu có)..."
              class="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium outline-none focus:border-brand-500"
            ></textarea>

            <button
              @click="submitCheckIn"
              :disabled="isSubmitting"
              class="w-full py-3.5 rounded-2xl bg-brand-500 hover:bg-brand-600 text-white font-bold text-base shadow-md disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              <CheckCircle2 v-if="!isSubmitting" class="w-4 h-4 shrink-0" />
              <span>{{ isSubmitting ? 'Đang mở ca...' : 'Xác Nhận Mở Ca Làm Việc' }}</span>
            </button>
          </div>
        </template>

        <!-- Lịch sử ca gần đây -->
        <div v-if="todayData.recent_attendances.length > 0" class="bg-white rounded-3xl p-4 sm:p-5 border border-gray-100 shadow-2xs space-y-3">
          <h3 class="font-bold text-sm text-textmain inline-flex items-center gap-2">
            <History class="w-4 h-4 text-gray-500 shrink-0" />
            <span>Các Ca Làm Gần Đây Của Bạn</span>
          </h3>
          <div class="space-y-2">
            <div
              v-for="r in todayData.recent_attendances"
              :key="r.id"
              class="p-3 rounded-2xl bg-surface border border-gray-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div>
                <div class="font-bold text-textmain">
                  {{ r.branch_code }} · {{ formatDateVN(r.work_date) }} ({{ r.shift_name || 'Ca' }})
                </div>
                <div class="text-gray-500 font-medium tabular-nums">
                  {{ r.checkin_at.slice(11, 16) }} – {{ r.checkout_at ? r.checkout_at.slice(11, 16) : '' }} · {{ r.payable_minutes }} phút · <strong class="text-emerald-700">{{ formatPrice(r.calculated_pay) }}</strong>
                </div>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <button
                  @click="copyTextToClipboard(r.zalo_report_text)"
                  class="px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 font-semibold hover:bg-blue-100 inline-flex items-center gap-1.5"
                >
                  <Copy class="w-3.5 h-3.5" />
                  <span>Copy Zalo</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- ==================== TAB 2: ĐĂNG KÝ LỊCH RẢNH ==================== -->
      <template v-else-if="activeTab === 'availability'">
        <div class="bg-white rounded-3xl p-4 sm:p-6 border border-gray-100 shadow-2xs space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 class="text-lg sm:text-xl font-bold text-textmain inline-flex items-center gap-2">
                <CalendarPlus class="w-5 h-5 text-brand-600 shrink-0" />
                <span>Đăng Ký Lịch Rảnh Tuần</span>
              </h2>
              <p class="text-xs text-gray-500 font-medium mt-0.5">
                Chọn tất cả các ca bạn có thể đi làm. Chủ quán sẽ ưu tiên xếp nhiều ca hơn cho các bạn đăng ký rảnh nhiều.
              </p>
            </div>
            <div class="flex gap-1.5 shrink-0">
              <button @click="shiftAvailWeek(-7)" class="px-3 py-1.5 rounded-xl bg-gray-100 text-xs font-semibold inline-flex items-center gap-1">
                <ChevronLeft class="w-3.5 h-3.5" />
                <span>Tuần trước</span>
              </button>
              <button @click="shiftAvailWeek(7)" class="px-3 py-1.5 rounded-xl bg-gray-100 text-xs font-semibold inline-flex items-center gap-1">
                <span>Tuần sau</span>
                <ChevronRight class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div class="p-3 rounded-2xl bg-brand-50 border border-brand-200 flex items-center justify-between text-xs font-bold text-brand-800">
            <span class="inline-flex items-center gap-1.5">
              <CalendarDays class="w-4 h-4 shrink-0" />
              <span>Tuần: {{ formatDateVN(availData.week_dates[0]) }} – {{ formatDateVN(availData.week_dates[6]) }}</span>
            </span>
            <span>Đã chọn: {{ selectedAvailKeys.size }} ca rảnh</span>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full min-w-[540px] border-collapse border border-gray-200 rounded-2xl overflow-hidden text-xs">
              <thead>
                <tr class="bg-gray-50 border-b border-gray-200">
                  <th class="p-2.5 text-left font-extrabold text-gray-600">Ca</th>
                  <th v-for="(d, idx) in availData.week_dates" :key="d" class="p-2 text-center font-extrabold border-l border-gray-200">
                    <div>{{ DAY_LABELS[idx] }}</div>
                    <div class="text-[11px] text-gray-400">{{ d.slice(8, 10) }}/{{ d.slice(5, 7) }}</div>
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-200">
                <tr v-for="tpl in availData.shift_templates" :key="tpl.id">
                  <td class="p-2.5 bg-surface font-bold">
                    <div>{{ tpl.name }}</div>
                    <div v-if="availData.branches.some(b => getShiftTimeForBranch(tpl, b.id).is_override)" class="mt-0.5 space-y-0.5">
                      <div v-for="b in availData.branches" :key="b.id" class="text-[10px] font-semibold text-brand-700">
                        {{ b.code }}: {{ getShiftTimeForBranch(tpl, b.id).start_time }}–{{ getShiftTimeForBranch(tpl, b.id).end_time }}
                      </div>
                    </div>
                    <div v-else class="text-[11px] text-gray-400">{{ tpl.start_time }}–{{ tpl.end_time }}</div>
                  </td>
                  <td v-for="d in availData.week_dates" :key="d" class="p-1.5 border-l border-gray-200 text-center">
                    <button
                      type="button"
                      @click="toggleAvail(d, tpl.id)"
                      :class="[
                        'w-full py-3 rounded-xl font-extrabold transition border',
                        selectedAvailKeys.has(`${d}__${tpl.id}`)
                          ? 'bg-emerald-500 text-white border-emerald-600 shadow-2xs'
                          : 'bg-gray-50 text-gray-400 border-gray-200 hover:bg-gray-100'
                      ]"
                    >
                      {{ selectedAvailKeys.has(`${d}__${tpl.id}`) ? '✓ Rảnh' : 'Bận' }}
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <label class="flex items-center gap-2.5 p-3 rounded-2xl bg-blue-50/70 border border-blue-100 text-xs font-bold text-blue-900 cursor-pointer">
            <input type="checkbox" v-model="availAllowOtherBranch" />
            <span>Sẵn sàng hỗ trợ làm ở chi nhánh còn lại (CN1 ↔ CN2) nếu quán cần sắp xếp</span>
          </label>

          <button
            @click="saveAvailability"
            :disabled="isSavingAvail"
            class="w-full py-3.5 rounded-2xl bg-brand-500 hover:bg-brand-600 text-white font-bold text-sm shadow-sm inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Check class="w-4 h-4 shrink-0" />
            <span>{{ isSavingAvail ? 'Đang gửi...' : `Gửi Lịch Rảnh (${selectedAvailKeys.size} ca)` }}</span>
          </button>
        </div>
      </template>

      <!-- ==================== TAB 3: LỊCH LÀM VIỆC ==================== -->
      <template v-else-if="activeTab === 'schedule'">
        <div class="bg-white rounded-3xl p-4 sm:p-6 border border-gray-100 shadow-2xs space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 class="text-lg sm:text-xl font-bold text-textmain inline-flex items-center gap-2">
                <CalendarDays class="w-5 h-5 text-brand-600 shrink-0" />
                <span>Thời Khóa Biểu Tuần Đã Công Bố</span>
              </h2>
              <p class="text-xs text-gray-500 font-medium mt-0.5">
                Tuần: {{ formatDateVN(pubSchedule.week_dates[0]) }} – {{ formatDateVN(pubSchedule.week_dates[6]) }}
              </p>
            </div>
            <div class="flex gap-1.5">
              <button @click="shiftPubWeek(-7)" class="px-3 py-1.5 rounded-xl bg-gray-100 text-xs font-semibold inline-flex items-center gap-1">
                <ChevronLeft class="w-3.5 h-3.5" />
                <span>Tuần trước</span>
              </button>
              <button @click="shiftPubWeek(7)" class="px-3 py-1.5 rounded-xl bg-gray-100 text-xs font-semibold inline-flex items-center gap-1">
                <span>Tuần sau</span>
                <ChevronRight class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div v-if="pubSchedule.schedules.length === 0" class="py-10 text-center text-gray-400 font-bold text-sm bg-gray-50 rounded-2xl border border-dashed border-gray-200">
            Chủ quán chưa công bố lịch làm việc cho tuần này.
          </div>

          <div v-else v-for="br in pubSchedule.branches" :key="br.id" class="space-y-2">
            <div class="flex items-center gap-2">
              <span :class="['px-2.5 py-0.5 rounded-lg text-xs font-black text-white', br.id === 1 ? 'bg-brand-500' : 'bg-indigo-600']">{{ br.code }}</span>
              <h3 class="font-extrabold text-sm text-textmain">{{ br.name }}</h3>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full min-w-[680px] border-collapse border border-gray-200 rounded-xl text-xs">
                <thead>
                  <tr class="bg-gray-50 border-b border-gray-200">
                    <th class="p-2 text-left font-extrabold w-28">Ca</th>
                    <th v-for="(d, idx) in pubSchedule.week_dates" :key="d" class="p-2 text-center font-extrabold border-l border-gray-200">
                      {{ DAY_LABELS[idx] }} ({{ d.slice(8, 10) }}/{{ d.slice(5, 7) }})
                    </th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-200">
                  <tr v-for="tpl in pubSchedule.shift_templates" :key="tpl.id">
                    <td class="p-2 bg-surface font-bold">
                      <div>{{ tpl.name }}</div>
                      <div class="text-[10px] text-gray-400">
                        {{ getShiftTimeForBranch(tpl, br.id).start_time }}–{{ getShiftTimeForBranch(tpl, br.id).end_time }}
                      </div>
                    </td>
                    <td v-for="d in pubSchedule.week_dates" :key="d" class="p-1.5 border-l border-gray-200 text-center">
                      <div
                        v-for="s in getPubSlot(br.id, d, tpl.id)"
                        :key="s.id"
                        :class="[
                          'px-1.5 py-1 rounded-lg font-bold mb-1 last:mb-0',
                          Number(s.employee_id) === Number(pubSchedule.my_employee_id)
                            ? 'bg-emerald-500 text-white shadow-2xs'
                            : 'bg-gray-100 text-gray-700'
                        ]"
                      >
                        {{ s.employee_name }}
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </template>

      <!-- ==================== TAB 4: PHIẾU LƯƠNG CÁ NHÂN ==================== -->
      <template v-else-if="activeTab === 'payroll'">
        <div class="bg-white rounded-3xl p-4 sm:p-6 border border-gray-100 shadow-2xs space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 class="text-lg sm:text-xl font-bold text-textmain inline-flex items-center gap-2">
                <Banknote class="w-5 h-5 text-emerald-600 shrink-0" />
                <span>Phiếu Lương Cá Nhân</span>
              </h2>
              <p class="text-xs text-gray-500 font-semibold">
                Kỳ: {{ formatDateVN(myPayFrom) }} – {{ formatDateVN(myPayTo) }}
              </p>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <button @click="setMyPayPreset('this_week')" class="px-2.5 py-1.5 rounded-xl bg-gray-100 text-xs font-bold">Tuần này</button>
              <button @click="setMyPayPreset('last_week')" class="px-2.5 py-1.5 rounded-xl bg-gray-100 text-xs font-bold">Tuần trước</button>
              <button @click="setMyPayPreset('this_month')" class="px-2.5 py-1.5 rounded-xl bg-gray-100 text-xs font-bold">Tháng này</button>
            </div>
          </div>

          <template v-if="myPayslip">
            <!-- Tiến độ thử việc nếu đang thử việc -->
            <div v-if="myPayslip.employment_status === 'probation'" class="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-1.5">
              <div class="flex justify-between text-xs font-bold text-amber-900">
                <span>Tiến độ Thử việc (Đủ {{ myPayslip.probation_target_shifts }} buổi xét lên Chính thức)</span>
                <span class="tabular-nums">{{ myPayslip.probation_shifts_completed }} / {{ myPayslip.probation_target_shifts }} buổi</span>
              </div>
              <div class="h-2.5 bg-white rounded-full overflow-hidden border border-amber-200">
                <div
                  class="h-full bg-amber-500 rounded-full"
                  :style="{ width: `${Math.min(100, (myPayslip.probation_shifts_completed / myPayslip.probation_target_shifts) * 100)}%` }"
                ></div>
              </div>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div class="p-3.5 rounded-2xl bg-gray-50 border border-gray-200/80">
                <div class="text-[10px] font-bold uppercase text-gray-400">Số ca / Thời gian</div>
                <div class="font-black text-base mt-0.5">{{ myPayslip.shifts_count }} ca</div>
                <div class="text-xs font-semibold text-gray-500">{{ formatMinutesHM(myPayslip.total_minutes) }}</div>
              </div>
              <div class="p-3.5 rounded-2xl bg-gray-50 border border-gray-200/80">
                <div class="text-[10px] font-bold uppercase text-gray-400">Lương ca</div>
                <div class="font-black text-base text-brand-600 mt-0.5">{{ formatPrice(myPayslip.shift_pay) }}</div>
              </div>
              <div class="p-3.5 rounded-2xl bg-gray-50 border border-gray-200/80">
                <div class="text-[10px] font-bold uppercase text-gray-400">Thưởng / Trừ</div>
                <div class="text-xs font-bold text-emerald-600 mt-0.5">+{{ formatPrice(myPayslip.bonus_total) }}</div>
                <div class="text-xs font-bold text-red-500">-{{ formatPrice(myPayslip.deduction_total) }}</div>
              </div>
              <div class="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                <div class="text-[10px] font-bold uppercase text-emerald-700">Thực Lĩnh</div>
                <div class="font-black text-lg text-emerald-700 mt-0.5">{{ formatPrice(myPayslip.net_pay) }}</div>
                <div v-if="myPayslip.is_paid" class="text-[10px] font-bold text-emerald-600">
                  ✓ Đã thanh toán ({{ formatPrice(myPayslip.paid_amount) }})
                </div>
                <div v-else-if="myPayslip.paid_amount > 0" class="text-[10px] font-bold text-indigo-700">
                  Đã nhận: {{ formatPrice(myPayslip.paid_amount) }} · Còn lại: {{ formatPrice(myPayslip.unpaid_amount) }}
                </div>
                <div v-else class="text-[10px] font-bold text-amber-600">
                  Chưa thanh toán
                </div>
              </div>
            </div>

            <div class="space-y-2">
              <div class="font-extrabold text-xs uppercase text-gray-400">Chi tiết các ca trong kỳ</div>
              <div v-if="myPayslip.shifts.length === 0" class="text-center py-6 text-xs text-gray-400 bg-gray-50 rounded-2xl">
                Chưa có ca làm nào trong kỳ này
              </div>
              <div
                v-for="sh in myPayslip.shifts"
                :key="sh.id"
                class="p-3 rounded-2xl bg-surface border border-gray-200/70 flex items-center justify-between text-xs"
              >
                <div>
                  <div class="font-extrabold text-textmain">{{ sh.branch_code }} · {{ formatDateVN(sh.work_date) }} ({{ sh.shift_name || 'Ca' }})</div>
                  <div class="text-gray-500 font-semibold">{{ sh.checkin_time }}–{{ sh.checkout_time }} · {{ sh.payable_minutes }}p × {{ formatPrice(sh.hourly_rate_snapshot) }}/g</div>
                </div>
                <div class="text-right font-black text-emerald-700 text-sm">{{ formatPrice(sh.calculated_pay) }}</div>
              </div>
            </div>
          </template>
        </div>
      </template>

      <!-- ==================== TAB 5: BIÊN BẢN CẢNH BÁO / PHẠT ==================== -->
      <template v-else-if="activeTab === 'warnings'">
        <div class="bg-white rounded-3xl p-4 sm:p-6 border border-gray-100 shadow-2xs space-y-4">
          <div class="flex items-center justify-between gap-2">
            <div>
              <h2 class="text-xl font-bold text-textmain inline-flex items-center gap-2">
                <AlertTriangle class="w-5 h-5 text-amber-600 shrink-0" />
                <span>Biên Bản Cảnh Báo / Phạt</span>
              </h2>
              <p class="text-xs text-gray-500 font-medium">Thông báo nhắc nhở, kỷ luật &amp; khấu trừ từ chủ quán</p>
            </div>
            <button
              type="button"
              @click="loadMyWarnings"
              :disabled="isLoadingWarnings"
              class="px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <RefreshCw class="w-3.5 h-3.5" :class="isLoadingWarnings ? 'animate-spin' : ''" />
              <span>{{ isLoadingWarnings ? 'Đang tải...' : 'Làm mới' }}</span>
            </button>
          </div>

          <div v-if="isLoadingWarnings" class="py-10 text-center text-sm font-semibold text-gray-400">
            Đang tải danh sách biên bản...
          </div>
          <div v-else-if="myWarnings.length === 0" class="py-10 text-center text-sm font-medium text-gray-400 flex flex-col items-center gap-2">
            <CheckCircle2 class="w-8 h-8 text-emerald-400" />
            <span>Bạn chưa có biên bản cảnh báo hay phạt nào. Tiếp tục giữ phong độ nhé!</span>
          </div>
          <div v-else class="space-y-3">
            <div
              v-for="w in myWarnings"
              :key="w.id"
              :class="[
                'rounded-2xl border p-4 space-y-2.5 transition',
                !w.acknowledged_at
                  ? (w.severity === 'fine' ? 'bg-red-50/70 border-red-300' : 'bg-amber-50/70 border-amber-300')
                  : 'bg-gray-50/70 border-gray-200'
              ]"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span
                    :class="[
                      'px-2.5 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1',
                      w.severity === 'fine' ? 'bg-red-600 text-white' : 'bg-amber-500 text-white'
                    ]"
                  >
                    <ShieldAlert v-if="w.severity === 'fine'" class="w-3 h-3" />
                    <AlertTriangle v-else class="w-3 h-3" />
                    <span>{{ w.severity === 'fine' ? 'Biên bản phạt' : 'Cảnh báo' }}</span>
                  </span>
                  <span class="px-2 py-0.5 rounded-full bg-white border border-gray-200 text-[11px] font-semibold text-gray-700">
                    {{ warningCategoryLabel(w.category) }}
                  </span>
                  <span v-if="w.branch_code" class="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
                    {{ w.branch_code }}
                  </span>
                </div>
                <span class="text-xs font-semibold text-gray-500">Ngày sự việc: {{ formatDateVN(w.incident_date) }}</span>
              </div>

              <div class="font-bold text-base text-gray-900">{{ w.title }}</div>
              <p v-if="w.description" class="text-xs sm:text-sm text-gray-700 whitespace-pre-line bg-white/80 rounded-xl p-3 border border-gray-100">
                {{ w.description }}
              </p>

              <div v-if="w.severity === 'fine' && w.fine_amount > 0" class="text-xs font-bold text-red-700 tabular-nums">
                Mức phạt: -{{ formatPrice(w.fine_amount) }}
                <span v-if="w.payroll_adjustment_id" class="font-medium text-red-600">(Đã ghi nhận khấu trừ vào bảng lương)</span>
              </div>

              <div v-if="w.acknowledged_at" class="pt-2 border-t border-gray-200/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span class="font-semibold text-emerald-700 inline-flex items-center gap-1">
                  <CheckCircle2 class="w-3.5 h-3.5" />
                  <span>Đã xác nhận lúc {{ w.acknowledged_at }}</span>
                </span>
                <span v-if="w.employee_reply" class="text-gray-600 italic">Phản hồi của bạn: "{{ w.employee_reply }}"</span>
              </div>
              <div v-else class="pt-2 border-t border-gray-200/70 space-y-2">
                <textarea
                  v-model="warningReplies[w.id]"
                  rows="2"
                  placeholder="Phản hồi / giải trình ngắn cho chủ quán (tùy chọn)..."
                  class="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium outline-none focus:border-brand-500"
                ></textarea>
                <button
                  type="button"
                  @click="acknowledgeWarning(w.id)"
                  :disabled="acknowledgingId === w.id"
                  class="w-full sm:w-auto px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs disabled:opacity-50"
                >
                  {{ acknowledgingId === w.id ? 'Đang gửi xác nhận...' : '✓ Tôi đã đọc và xác nhận' }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </template>
    </main>

    <!-- Bottom Mobile Tab Bar -->
    <nav class="sm:hidden fixed bottom-0 inset-x-0 bg-white border-t border-gray-200 grid grid-cols-5 min-h-16 h-auto py-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] z-40 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
      <button
        v-for="tab in tabs"
        :key="'mob-' + tab.id"
        @click="switchTab(tab.id)"
        :class="[
          'flex flex-col items-center justify-center gap-1 min-w-0 px-0.5 text-[10px] font-semibold transition relative rounded-xl mx-0.5',
          activeTab === tab.id ? 'text-brand-600 bg-brand-50/70' : 'text-gray-500'
        ]"
      >
        <component :is="tab.icon" class="w-4 h-4 shrink-0" />
        <span class="truncate max-w-full leading-tight">{{ tab.shortLabel }}</span>
        <span
          v-if="tab.id === 'warnings' && (todayData.unacknowledged_warnings_count || 0) > 0"
          class="absolute top-1 left-1/2 translate-x-1.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-bold flex items-center justify-center shadow-2xs"
        >
          {{ todayData.unacknowledged_warnings_count }}
        </span>
      </button>
    </nav>

    <!-- Modal Cảnh Báo Lệch Đối Soát Mù Khi Kết Ca -->
    <div
      v-if="discrepancyModal"
      class="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4"
    >
      <div class="bg-white rounded-3xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-4 border-2 border-amber-300">
        <div class="flex items-start gap-3">
          <div class="w-11 h-11 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <AlertTriangle class="w-5 h-5" />
          </div>
          <div>
            <h3 class="font-bold text-lg text-gray-900">Phát Hiện Số Liệu Kết Ca Bị Lệch!</h3>
            <p class="text-xs text-gray-600 font-medium mt-0.5">
              Hệ thống đối chiếu phát hiện số bạn nhập chưa khớp với dữ liệu bán hàng trong ca:
            </p>
          </div>
        </div>

        <div class="space-y-2 text-xs sm:text-sm font-semibold">
          <div v-if="discrepancyModal.has_cash_diff" class="p-3 rounded-2xl bg-red-50 border border-red-200 text-red-800 flex items-center gap-2.5">
            <Banknote class="w-4 h-4 shrink-0 text-red-600" />
            <span>Tiền cuối két thực đếm <strong>đang bị lệch</strong> so với dữ liệu trong ca.</span>
          </div>
          <div v-if="discrepancyModal.has_cup_small_diff" class="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex items-center gap-2.5">
            <CupSoda class="w-4 h-4 shrink-0 text-amber-700" />
            <span>Số ly 700ml thực đếm <strong>đang bị lệch</strong> so với số bán trong ca.</span>
          </div>
          <div v-if="discrepancyModal.has_cup_large_diff" class="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex items-center gap-2.5">
            <CupSoda class="w-4 h-4 shrink-0 text-amber-700" />
            <span>Số ly 1000ml thực đếm <strong>đang bị lệch</strong> so với số bán trong ca.</span>
          </div>
        </div>

        <div class="text-xs text-gray-500 bg-gray-50 rounded-xl p-3 font-medium">
          Vui lòng kiểm tra lại: tiền lẻ trong két, cây ly mới khui đã ghi châm ly chưa, hoặc có quên nhập đơn/nhập dư ly nào không.
        </div>

        <div class="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            @click="recountAfterWarning"
            :disabled="isSubmitting"
            class="flex-1 py-3 rounded-2xl bg-brand-500 hover:bg-brand-600 text-white font-bold text-sm shadow-2xs disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
          >
            <Search class="w-4 h-4 shrink-0" />
            <span>Quay lại kiểm đếm lại</span>
          </button>
          <button
            type="button"
            @click="confirmDiscrepancyCheckout"
            :disabled="isSubmitting"
            class="flex-1 py-3 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold text-xs disabled:opacity-50"
          >
            {{ isSubmitting ? 'Đang gửi...' : 'Vẫn xác nhận gửi kết ca' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import {
  Store,
  LogOut,
  AlertTriangle,
  Wallet,
  CupSoda,
  X,
  MapPin,
  Package,
  CheckCircle2,
  CalendarDays,
  CalendarPlus,
  History,
  Copy,
  ChevronLeft,
  ChevronRight,
  Check,
  Clock,
  Banknote,
  RefreshCw,
  ShieldAlert,
  Search,
  Trophy,
  Sparkles,
  Award,
  ChevronDown
} from 'lucide-vue-next'
import {
  getTodayVN,
  getCurrentMonthVN,
  getWeekStartVN,
  addDaysStr,
  formatDateVN,
  formatMinutesHM,
  formatPrice,
  copyTextToClipboard,
  showToast,
  getShiftTimeForBranch
} from '../../utils/helpers'
import { staffUser, clearStaffSession, staffFetch } from '../../utils/auth'
import { setPosBranch } from '../../utils/branchStore'
import { getCurrentPositionSmart, detectInAppBrowser, queryGeolocationPermission, getPermissionDeniedResult } from '../../utils/geolocation'
import LiveCameraCapture from '../../components/LiveCameraCapture.vue'

const router = useRouter()
const DAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

const tabs = [
  { id: 'attendance', icon: Clock, label: 'Chấm Công', shortLabel: 'Chấm Công' },
  { id: 'availability', icon: CalendarPlus, label: 'Đăng Ký Rảnh', shortLabel: 'ĐK Rảnh' },
  { id: 'schedule', icon: CalendarDays, label: 'Lịch Làm', shortLabel: 'Lịch Làm' },
  { id: 'payroll', icon: Banknote, label: 'Phiếu Lương', shortLabel: 'Lương' },
  { id: 'warnings', icon: AlertTriangle, label: 'Biên Bản', shortLabel: 'Biên Bản' }
]

const checklistOptions = [
  { id: 'ok', label: 'Đủ (+ dự trù)', activeClass: 'bg-emerald-500 text-white border-emerald-600' },
  { id: 'low', label: 'Hết dự trù / Sắp hết', activeClass: 'bg-amber-500 text-white border-amber-600' },
  { id: 'out', label: 'Đã hết', activeClass: 'bg-red-600 text-white border-red-700' },
  { id: 'damaged', label: 'Hư / Lỗi', activeClass: 'bg-purple-600 text-white border-purple-700' }
]

const activeTab = ref('attendance')
const employee = computed(() => staffUser.value)
const employeeRoleLabel = computed(() => {
  if (!employee.value) return ''
  if (employee.value.role === 'manager') return 'Quản lý'
  return employee.value.employment_status === 'probation' ? 'Thử việc' : 'Chính thức'
})

// GPS
const inAppBrowser = detectInAppBrowser()
const gpsState = ref({
  lat: null,
  lng: null,
  accuracy: null,
  loading: false,
  error: '',
  hint: '',
  code: ''
})
let gpsInFlightPromise = null
let gpsRequestSeq = 0

const gpsStatusText = computed(() => {
  if (gpsState.value.loading) return 'Đang lấy GPS...'
  if (gpsState.value.lat !== null && gpsState.value.lng !== null) {
    return gpsState.value.accuracy ? `GPS OK (±${gpsState.value.accuracy}m)` : 'GPS OK'
  }
  if (gpsState.value.error) return 'Chưa có GPS (Bấm thử lại)'
  return 'Bấm để lấy GPS'
})

const requestGps = ({ showErrorToast = false, forceFresh = false } = {}) => {
  if (gpsInFlightPromise && !forceFresh) return gpsInFlightPromise
  const reqId = ++gpsRequestSeq
  gpsState.value.loading = true
  // Gọi getCurrentPositionSmart đồng bộ ngay trong handler để giữ user-gesture cho popup gốc của trình duyệt
  const promise = getCurrentPositionSmart()
    .then(result => {
      if (reqId !== gpsRequestSeq) return result.ok
      if (result.ok) {
        gpsState.value = {
          lat: result.lat,
          lng: result.lng,
          accuracy: result.accuracy,
          loading: false,
          error: '',
          hint: '',
          code: ''
        }
        return true
      }
      gpsState.value = {
        lat: null,
        lng: null,
        accuracy: null,
        loading: false,
        error: result.message || 'Không lấy được vị trí GPS',
        hint: result.hint || '',
        code: result.code || ''
      }
      if (showErrorToast) {
        showToast(gpsState.value.error, 'warning', 4500)
      }
      return false
    })
    .finally(() => {
      if (reqId === gpsRequestSeq) {
        gpsInFlightPromise = null
      }
    })
  gpsInFlightPromise = promise
  return promise
}

const initGpsOnMount = async () => {
  const perm = await queryGeolocationPermission()
  if (perm === 'denied') {
    const denied = getPermissionDeniedResult()
    gpsState.value = {
      lat: null,
      lng: null,
      accuracy: null,
      loading: false,
      error: denied.message,
      hint: denied.hint,
      code: denied.code
    }
    return
  }
  await requestGps({ showErrorToast: false })
}

// Tab 1: Attendance state
const showKpiRules = ref(false)
const todayData = ref({
  branches: [],
  shift_templates: [],
  checklist_items: [],
  kpi_rules: null,
  kpi_summary: null,
  today_schedules: [],
  active_open_shift: null,
  active_open_expenses: [],
  active_open_restocks: [],
  unacknowledged_warnings_count: 0,
  recent_attendances: [],
  other_open_shifts_today: []
})

const getBranchKpiTargets = (branchId) => {
  const rules = todayData.value.kpi_rules
  if (!rules) return { morning_t1: 250000, morning_t2: 350000, afternoon_t1: 350000, afternoon_t2: 450000 }
  return rules.branch_targets?.[String(branchId)] || rules.default_targets || { morning_t1: 250000, morning_t2: 350000, afternoon_t1: 350000, afternoon_t2: 450000 }
}

const openForm = ref({
  branch_id: 1,
  shift_template_id: 1,
  schedule_id: null,
  is_co_worker: false,
  open_cash: '',
  open_cup_small: '',
  open_cup_large: '',
  checklist: [],
  photo_url: '',
  photo_source: 'live_camera',
  note: ''
})

const closeForm = ref({
  close_cash: '',
  close_cup_small: '',
  close_cup_large: '',
  checklist: [],
  photo_url: '',
  photo_source: 'live_camera',
  note: ''
})

const showExpenseForm = ref(false)
const expForm = ref({ category: 'Mua nguyên liệu ngoài', amount: null, description: '' })
const isSavingExpense = ref(false)
const showRestockForm = ref(false)
const restockForm = ref({ restocked_small: 0, restocked_large: 0, note: '' })
const isSavingRestock = ref(false)
const deletingRestockId = ref(null)
const isSubmitting = ref(false)
const discrepancyModal = ref(null)
const hasRecountedAfterWarning = ref(false)

const midShiftRestockSummary = computed(() => {
  const list = todayData.value.active_open_restocks || []
  return {
    small: list.reduce((s, r) => s + (parseInt(r.restocked_small, 10) || 0), 0),
    large: list.reduce((s, r) => s + (parseInt(r.restocked_large, 10) || 0), 0)
  }
})

const selectedOpenBranchCode = computed(() => {
  const b = todayData.value.branches.find(x => Number(x.id) === Number(openForm.value.branch_id))
  return b ? b.code : ''
})

const otherOpenSameBranch = computed(() =>
  todayData.value.other_open_shifts_today.find(o => Number(o.branch_id) === Number(openForm.value.branch_id)) || null
)

const buildChecklistFromTemplate = (items) =>
  (items || []).map(name => ({ name, status: '', note: '' }))

const computeChecklistProgress = (list) => {
  const arr = Array.isArray(list) ? list : []
  const uncheckedItems = arr.filter(i => !i.status)
  return {
    total: arr.length,
    checked: arr.length - uncheckedItems.length,
    uncheckedItems
  }
}

const openChecklistProgress = computed(() => computeChecklistProgress(openForm.value.checklist))
const closeChecklistProgress = computed(() => computeChecklistProgress(closeForm.value.checklist))

const loadTodayAttendance = async () => {
  const res = await staffFetch('/attendance/my-today')
  if (!res.ok) return
  const data = await res.json()
  todayData.value = data

  if (!data.active_open_shift) {
    openForm.value.branch_id = data.today_schedules[0]?.branch_id || employee.value?.primary_branch_id || data.branches[0]?.id || 1
    openForm.value.shift_template_id = data.today_schedules[0]?.shift_template_id || data.shift_templates[0]?.id || 1
    openForm.value.schedule_id = data.today_schedules[0]?.id || null
    if (openForm.value.checklist.length === 0) {
      openForm.value.checklist = buildChecklistFromTemplate(data.checklist_items)
    }
  } else {
    setPosBranch(data.active_open_shift.branch_id)
    if (closeForm.value.checklist.length === 0) {
      closeForm.value.checklist = buildChecklistFromTemplate(data.checklist_items)
    }
  }
}

const selectScheduledShift = (sc) => {
  openForm.value.branch_id = sc.branch_id
  openForm.value.shift_template_id = sc.shift_template_id
  openForm.value.schedule_id = sc.id
}

const onOpenPhotoCaptured = ({ photo_url, photo_source }) => {
  openForm.value.photo_url = photo_url
  openForm.value.photo_source = photo_source
}

const onClosePhotoCaptured = ({ photo_url, photo_source }) => {
  closeForm.value.photo_url = photo_url
  closeForm.value.photo_source = photo_source
}

const submitCheckIn = async () => {
  if (openForm.value.open_cash === '' || openForm.value.open_cup_small === '' || openForm.value.open_cup_large === '') {
    showToast('Vui lòng nhập đầy đủ tiền đầu két, số ly 700ml và 1000ml!', 'warning')
    return
  }
  if (openChecklistProgress.value.uncheckedItems.length > 0) {
    const first = openChecklistProgress.value.uncheckedItems[0]
    showToast(`Vui lòng kiểm tra & chọn tình trạng tất cả nguyên liệu (chưa chọn: "${first.name}")!`, 'warning', 4500)
    return
  }
  if (!openForm.value.photo_url) {
    showToast('Vui lòng chụp ảnh tình trạng quán sau khi mở!', 'warning')
    return
  }

  isSubmitting.value = true
  try {
    if (gpsState.value.lat === null || gpsState.value.lng === null) {
      await requestGps({ showErrorToast: false })
    }
    const openBranch = todayData.value.branches.find(b => Number(b.id) === Number(openForm.value.branch_id))
    const requiresStrictGps = openBranch && Number(openBranch.strict_geofence) === 1 && openBranch.latitude !== null && openBranch.longitude !== null
    if (requiresStrictGps && (gpsState.value.lat === null || gpsState.value.lng === null)) {
      showToast(
        gpsState.value.error || `Chi nhánh ${openBranch.name} yêu cầu bật GPS để mở ca. Vui lòng cấp quyền Vị trí và bấm "Lấy lại GPS".`,
        'warning',
        5000
      )
      return
    }
    const res = await staffFetch('/attendance/check-in', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        branch_id: openForm.value.branch_id,
        shift_template_id: openForm.value.shift_template_id,
        schedule_id: openForm.value.schedule_id,
        is_co_worker: openForm.value.is_co_worker,
        open_cash: openForm.value.open_cash,
        open_cup_small: openForm.value.open_cup_small,
        open_cup_large: openForm.value.open_cup_large,
        open_checklist: openForm.value.checklist,
        open_note: openForm.value.note,
        open_photo_url: openForm.value.photo_url,
        open_photo_source: openForm.value.photo_source,
        lat: gpsState.value.lat,
        lng: gpsState.value.lng
      })
    })
    const data = await res.json()
    if (res.ok) {
      showToast(data.message)
      openForm.value.photo_url = ''
      openForm.value.note = ''
      openForm.value.checklist = buildChecklistFromTemplate(todayData.value.checklist_items)
      await loadTodayAttendance()
    } else {
      showToast(data.error || 'Không thể mở ca', 'error', 4000)
    }
  } finally {
    isSubmitting.value = false
  }
}

const submitShiftExpense = async () => {
  if (isSavingExpense.value) return
  if (!todayData.value.active_open_shift || !expForm.value.amount || expForm.value.amount <= 0) {
    showToast('Vui lòng nhập số tiền > 0', 'warning')
    return
  }
  isSavingExpense.value = true
  try {
    const res = await staffFetch(`/attendance/${todayData.value.active_open_shift.id}/expenses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(expForm.value)
    })
    const data = await res.json()
    if (res.ok) {
      showToast(data.message)
      expForm.value = { category: 'Mua nguyên liệu ngoài', amount: null, description: '' }
      showExpenseForm.value = false
      await loadTodayAttendance()
    } else {
      showToast(data.error || 'Không thể lưu khoản chi', 'error')
    }
  } finally {
    isSavingExpense.value = false
  }
}

const addQuickRestock = (sizeKey, qty) => {
  if (sizeKey === 'small') {
    restockForm.value.restocked_small = Math.max(0, (parseInt(restockForm.value.restocked_small, 10) || 0) + qty)
  } else {
    restockForm.value.restocked_large = Math.max(0, (parseInt(restockForm.value.restocked_large, 10) || 0) + qty)
  }
}

const submitShiftRestock = async () => {
  if (isSavingRestock.value || !todayData.value.active_open_shift) return
  const s = parseInt(restockForm.value.restocked_small, 10) || 0
  const l = parseInt(restockForm.value.restocked_large, 10) || 0
  if (s <= 0 && l <= 0) {
    showToast('Vui lòng nhập số ly 700ml hoặc 1000ml > 0', 'warning')
    return
  }
  isSavingRestock.value = true
  try {
    const res = await staffFetch(`/attendance/${todayData.value.active_open_shift.id}/restocks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        restocked_small: s,
        restocked_large: l,
        note: restockForm.value.note
      })
    })
    const data = await res.json()
    if (res.ok) {
      showToast(data.message)
      restockForm.value = { restocked_small: 0, restocked_large: 0, note: '' }
      showRestockForm.value = false
      await loadTodayAttendance()
    } else {
      showToast(data.error || 'Không thể ghi nhận châm ly', 'error')
    }
  } finally {
    isSavingRestock.value = false
  }
}

const deleteShiftRestock = async (restockId) => {
  if (deletingRestockId.value || !todayData.value.active_open_shift) return
  deletingRestockId.value = restockId
  try {
    const res = await staffFetch(`/attendance/${todayData.value.active_open_shift.id}/restocks/${restockId}`, {
      method: 'DELETE'
    })
    const data = await res.json()
    if (res.ok) {
      showToast(data.message)
      await loadTodayAttendance()
    } else {
      showToast(data.error || 'Không thể xóa lượt châm ly', 'error')
    }
  } finally {
    deletingRestockId.value = null
  }
}

const submitCheckOut = async (confirmDiscrepancy = false) => {
  if (isSubmitting.value || !todayData.value.active_open_shift) return
  if (closeForm.value.close_cash === '' || closeForm.value.close_cup_small === '' || closeForm.value.close_cup_large === '') {
    showToast('Vui lòng nhập đầy đủ tiền cuối két, số ly 700ml và 1000ml!', 'warning')
    return
  }
  if (closeChecklistProgress.value.uncheckedItems.length > 0) {
    const first = closeChecklistProgress.value.uncheckedItems[0]
    showToast(`Vui lòng kiểm tra & chọn tình trạng tất cả nguyên liệu (chưa chọn: "${first.name}")!`, 'warning', 4500)
    return
  }
  if (!closeForm.value.photo_url) {
    showToast('Vui lòng chụp ảnh tình trạng quán cuối ca!', 'warning')
    return
  }

  isSubmitting.value = true
  try {
    if (gpsState.value.lat === null || gpsState.value.lng === null) {
      await requestGps({ showErrorToast: false })
    }
    const activeBranch = todayData.value.branches.find(b => Number(b.id) === Number(todayData.value.active_open_shift.branch_id))
    const requiresStrictGps = activeBranch && Number(activeBranch.strict_geofence) === 1 && activeBranch.latitude !== null && activeBranch.longitude !== null
    if (requiresStrictGps && (gpsState.value.lat === null || gpsState.value.lng === null)) {
      showToast(
        gpsState.value.error || `Chi nhánh ${activeBranch.name} yêu cầu bật GPS để kết ca. Vui lòng cấp quyền Vị trí và bấm "Lấy lại GPS".`,
        'warning',
        5000
      )
      return
    }
    const res = await staffFetch(`/attendance/${todayData.value.active_open_shift.id}/check-out`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        close_cash: closeForm.value.close_cash,
        close_cup_small: closeForm.value.close_cup_small,
        close_cup_large: closeForm.value.close_cup_large,
        close_checklist: closeForm.value.checklist,
        close_note: closeForm.value.note,
        close_photo_url: closeForm.value.photo_url,
        close_photo_source: closeForm.value.photo_source,
        lat: gpsState.value.lat,
        lng: gpsState.value.lng,
        confirm_discrepancy: Boolean(confirmDiscrepancy),
        recounted_after_warning: hasRecountedAfterWarning.value
      })
    })
    const data = await res.json()
    if (res.ok && data.needs_confirmation) {
      discrepancyModal.value = data.discrepancy_warning
      return
    }
    if (res.ok) {
      discrepancyModal.value = null
      hasRecountedAfterWarning.value = false
      showToast(data.message)
      closeForm.value = {
        close_cash: '', close_cup_small: '', close_cup_large: '',
        checklist: buildChecklistFromTemplate(todayData.value.checklist_items),
        photo_url: '', photo_source: 'live_camera', note: ''
      }
      await loadTodayAttendance()
    } else {
      showToast(data.error || 'Không thể kết ca', 'error', 4000)
    }
  } finally {
    isSubmitting.value = false
  }
}

const recountAfterWarning = () => {
  hasRecountedAfterWarning.value = true
  discrepancyModal.value = null
  showToast('Hãy kiểm đếm lại tiền két / số ly rồi bấm Gửi Báo Cáo & Kết Ca.', 'info', 3500)
}

const confirmDiscrepancyCheckout = () => {
  submitCheckOut(true)
}

// Tab 2: Availability
const availWeekStart = ref(addDaysStr(getWeekStartVN(getTodayVN()), 7))
const availData = ref({ week_dates: [], shift_templates: [], slots: [] })
const selectedAvailKeys = ref(new Set())
const availAllowOtherBranch = ref(true)
const isSavingAvail = ref(false)

const loadAvailability = async () => {
  const res = await staffFetch(`/schedule/my-availability?week_start=${availWeekStart.value}`)
  if (!res.ok) return
  const data = await res.json()
  availData.value = data
  const s = new Set()
  let allowOther = true
  for (const sl of (data.slots || [])) {
    s.add(`${sl.work_date}__${sl.shift_template_id}`)
    allowOther = Number(sl.allow_other_branch) !== 0
  }
  selectedAvailKeys.value = s
  availAllowOtherBranch.value = allowOther
}

const shiftAvailWeek = (delta) => {
  availWeekStart.value = addDaysStr(availWeekStart.value, delta)
  loadAvailability()
}

const toggleAvail = (dateStr, tplId) => {
  const key = `${dateStr}__${tplId}`
  const next = new Set(selectedAvailKeys.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  selectedAvailKeys.value = next
}

const saveAvailability = async () => {
  isSavingAvail.value = true
  try {
    const slots = Array.from(selectedAvailKeys.value).map(k => {
      const [work_date, shift_template_id] = k.split('__')
      return { work_date, shift_template_id: Number(shift_template_id) }
    })
    const res = await staffFetch('/schedule/my-availability', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        week_start: availWeekStart.value,
        allow_other_branch: availAllowOtherBranch.value,
        slots
      })
    })
    const data = await res.json()
    if (res.ok) showToast(data.message)
    else showToast(data.error || 'Lỗi lưu lịch rảnh', 'error')
  } finally {
    isSavingAvail.value = false
  }
}

// Tab 3: Published Schedule
const pubWeekStart = ref(getWeekStartVN(getTodayVN()))
const pubSchedule = ref({ week_dates: [], branches: [], shift_templates: [], schedules: [], my_employee_id: null })

const loadPublishedSchedule = async () => {
  const res = await staffFetch(`/schedule/published?week_start=${pubWeekStart.value}`)
  if (res.ok) pubSchedule.value = await res.json()
}

const shiftPubWeek = (delta) => {
  pubWeekStart.value = addDaysStr(pubWeekStart.value, delta)
  loadPublishedSchedule()
}

const getPubSlot = (branchId, workDate, tplId) =>
  pubSchedule.value.schedules.filter(
    s => Number(s.branch_id) === Number(branchId) && s.work_date === workDate && Number(s.shift_template_id) === Number(tplId)
  )

// Tab 4: My Payslip
const myPayFrom = ref(getWeekStartVN(getTodayVN()))
const myPayTo = ref(addDaysStr(myPayFrom.value, 6))
const myPayslip = ref(null)

const loadMyPayslip = async () => {
  const res = await staffFetch(`/payroll/my-payslip?from=${myPayFrom.value}&to=${myPayTo.value}`)
  if (res.ok) myPayslip.value = await res.json()
}

const setMyPayPreset = (p) => {
  const today = getTodayVN()
  const mon = getWeekStartVN(today)
  if (p === 'this_week') {
    myPayFrom.value = mon
    myPayTo.value = addDaysStr(mon, 6)
  } else if (p === 'last_week') {
    myPayFrom.value = addDaysStr(mon, -7)
    myPayTo.value = addDaysStr(mon, -1)
  } else if (p === 'this_month') {
    const ym = getCurrentMonthVN()
    const [y, m] = ym.split('-').map(Number)
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
    myPayFrom.value = `${ym}-01`
    myPayTo.value = `${ym}-${String(lastDay).padStart(2, '0')}`
  }
  loadMyPayslip()
}

// Tab 5: Warnings
const myWarnings = ref([])
const isLoadingWarnings = ref(false)
const acknowledgingId = ref(null)
const warningReplies = ref({})

const warningCategoryLabel = (cat) => ({
  formula: 'Quên công thức / Pha sai',
  shift_mismatch: 'Lệch két / Lệch ly kết ca',
  lateness: 'Đi trễ / Bỏ ca',
  hygiene: 'Vệ sinh / Thái độ',
  general: 'Vi phạm / Lưu ý khác'
}[cat] || cat || 'Lưu ý khác')

const loadMyWarnings = async () => {
  isLoadingWarnings.value = true
  try {
    const res = await staffFetch('/warnings/my')
    if (res.ok) {
      const data = await res.json()
      myWarnings.value = data.items || []
      todayData.value.unacknowledged_warnings_count = data.unacknowledged_count || 0
    }
  } finally {
    isLoadingWarnings.value = false
  }
}

const acknowledgeWarning = async (warningId) => {
  if (acknowledgingId.value) return
  acknowledgingId.value = warningId
  try {
    const res = await staffFetch(`/warnings/${warningId}/acknowledge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employee_reply: warningReplies.value[warningId] || '' })
    })
    const data = await res.json()
    if (res.ok) {
      showToast(data.message)
      await loadMyWarnings()
    } else {
      showToast(data.error || 'Không thể xác nhận biên bản', 'error')
    }
  } finally {
    acknowledgingId.value = null
  }
}

const switchTab = (tabId) => {
  activeTab.value = tabId
  if (tabId === 'attendance') loadTodayAttendance()
  else if (tabId === 'availability') loadAvailability()
  else if (tabId === 'schedule') loadPublishedSchedule()
  else if (tabId === 'payroll') loadMyPayslip()
  else if (tabId === 'warnings') loadMyWarnings()
}

const goToPos = () => {
  if (todayData.value.active_open_shift?.branch_id) {
    setPosBranch(todayData.value.active_open_shift.branch_id)
  } else if (employee.value?.primary_branch_id) {
    setPosBranch(employee.value.primary_branch_id)
  }
  router.push('/pos')
}

const logout = () => {
  clearStaffSession()
  router.push('/staff/login')
}

onMounted(() => {
  initGpsOnMount()
  loadTodayAttendance()
})
</script>
