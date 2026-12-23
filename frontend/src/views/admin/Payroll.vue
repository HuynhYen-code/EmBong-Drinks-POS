<template>
  <div class="space-y-5 pb-12">
    <!-- Header & Period Controls -->
    <div class="bg-white rounded-3xl p-4 sm:p-6 shadow-2xs border border-gray-100 space-y-4">
      <div class="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h2 class="text-xl sm:text-2xl font-extrabold text-textmain">Tính Lương & Phiếu Lương Cá Nhân</h2>
          <p class="text-xs sm:text-sm text-gray-500 font-medium mt-0.5">
            Tính chính xác theo từng phút làm việc & đơn giá chốt tại thời điểm ca · Tạo mã VietQR trả lương & xuất ảnh PNG gửi từng nhân viên
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button @click="setPreset('this_week')" :class="presetBtnClass('this_week')">Tuần này</button>
          <button @click="setPreset('last_week')" :class="presetBtnClass('last_week')">Tuần trước</button>
          <button @click="setPreset('this_month')" :class="presetBtnClass('this_month')">Tháng này</button>
          <button @click="setPreset('last_month')" :class="presetBtnClass('last_month')">Tháng trước</button>
        </div>
      </div>

      <div class="flex flex-wrap items-end justify-between gap-3 pt-3 border-t border-gray-100">
        <div class="flex flex-wrap items-end gap-3">
          <div>
            <label class="block text-[11px] font-bold text-gray-400 uppercase mb-1">Từ ngày</label>
            <input v-model="fromDate" @change="activePreset = 'custom'; fetchPayroll()" type="date" class="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-gray-400 uppercase mb-1">Đến ngày</label>
            <input v-model="toDate" @change="activePreset = 'custom'; fetchPayroll()" type="date" class="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
          </div>
        </div>

        <button
          @click="exportExcel"
          class="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm shadow-sm inline-flex items-center gap-1.5"
        >
          <FileSpreadsheet class="w-4 h-4 shrink-0" />
          <span>Xuất Excel Bảng Lương</span>
        </button>
      </div>
    </div>

    <!-- Cảnh báo ca còn đang Flag chưa duyệt -->
    <div v-if="payroll.totals.total_flagged_shifts > 0" class="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-amber-900">
      <span class="inline-flex items-center gap-2">
        <AlertTriangle class="w-4 h-4 text-amber-600 shrink-0" />
        <span>Có {{ payroll.totals.total_flagged_shifts }} ca có cảnh báo chưa duyệt trong kỳ lương này. Bạn nên kiểm tra ở mục Chấm công trước khi chốt trả lương.</span>
      </span>
      <router-link to="/admin/attendance" class="text-brand-700 underline font-bold">Kiểm tra ngay →</router-link>
    </div>

    <!-- KPI Cards -->
    <div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
      <div class="bg-white p-4 rounded-2xl border border-gray-100 shadow-2xs">
        <div class="text-[11px] font-bold text-gray-400 uppercase">Tổng số ca &amp; giờ</div>
        <div class="text-base sm:text-xl font-black text-textmain mt-0.5 break-words">
          {{ payroll.totals.total_shifts }} ca · {{ formatMinutesHM(payroll.totals.total_minutes) }}
        </div>
      </div>
      <div class="bg-white p-4 rounded-2xl border border-gray-100 shadow-2xs">
        <div class="text-[11px] font-bold text-gray-400 uppercase">Tổng lương theo ca</div>
        <div class="text-base sm:text-xl font-black text-brand-600 mt-0.5 break-words">{{ formatPrice(payroll.totals.total_shift_pay) }}</div>
      </div>
      <div class="bg-white p-4 rounded-2xl border border-gray-100 shadow-2xs">
        <div class="text-[11px] font-bold text-gray-400 uppercase">Thưởng / Phụ cấp − Phạt / Ứng</div>
        <div class="text-sm sm:text-lg font-black text-gray-700 mt-0.5 break-words">
          <span class="text-emerald-600">+{{ formatPrice(payroll.totals.total_bonus) }}</span>
          <span class="mx-1 text-gray-300">/</span>
          <span class="text-red-500">-{{ formatPrice(payroll.totals.total_deduction) }}</span>
        </div>
      </div>
      <div class="p-4 rounded-2xl border border-brand-200 bg-brand-50/50 shadow-2xs">
        <div class="text-[11px] font-bold text-brand-700 uppercase">Tổng Thực Chi Lương</div>
        <div class="text-lg sm:text-2xl font-black text-emerald-700 mt-0.5 break-words">{{ formatPrice(payroll.totals.total_net_pay) }}</div>
      </div>
      <div class="col-span-2 md:col-span-1 p-4 rounded-2xl border border-indigo-200 bg-indigo-50/60 shadow-2xs">
        <div class="text-[11px] font-bold text-indigo-700 uppercase inline-flex items-center gap-1">
          <Banknote class="w-3.5 h-3.5 shrink-0" />
          <span>Lương Đã Trả Trong Kỳ</span>
        </div>
        <div class="text-lg sm:text-2xl font-black text-indigo-700 mt-0.5 break-words">{{ formatPrice(payroll.totals.total_paid_pay || 0) }}</div>
        <div class="text-[11px] font-semibold text-indigo-600 mt-0.5">
          {{ payroll.totals.paid_payments_count || 0 }} phiếu đã trả · Còn chưa trả: <strong>{{ formatPrice(payroll.totals.total_unpaid_pay || 0) }}</strong>
        </div>
      </div>
    </div>

    <!-- Desktop Table -->
    <div v-if="payroll.items.length === 0" class="bg-white rounded-3xl p-12 text-center border border-dashed border-gray-200 text-gray-400 font-bold">
      Chưa có dữ liệu nhân viên trong kỳ này.
    </div>

    <div v-else class="hidden lg:block bg-white rounded-3xl p-6 shadow-2xs border border-gray-100 overflow-x-auto">
      <table class="w-full text-left border-collapse text-sm">
        <thead>
          <tr class="text-xs font-extrabold uppercase tracking-wider text-gray-400 border-b border-gray-200">
            <th class="py-3 px-3">Nhân Viên</th>
            <th class="py-3 px-3">Chức vụ / CN</th>
            <th class="py-3 px-3 text-center">Số Ca</th>
            <th class="py-3 px-3 text-center">Thời Gian</th>
            <th class="py-3 px-3 text-right">Lương Ca</th>
            <th class="py-3 px-3 text-right">Thưởng / Trừ</th>
            <th class="py-3 px-3 text-right">Thực Lĩnh</th>
            <th class="py-3 px-3 text-center">Thanh Toán</th>
            <th class="py-3 px-3 text-right">Phiếu Lương</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-for="it in payroll.items" :key="it.employee_id" class="hover:bg-gray-50/70">
            <td class="py-3.5 px-3">
              <div class="font-extrabold text-textmain">{{ it.full_name }}</div>
              <div class="text-xs text-gray-400 font-semibold">{{ it.phone }} · {{ formatPrice(it.hourly_rate) }}/g</div>
            </td>
            <td class="py-3.5 px-3 text-xs font-bold">
              <span class="px-2 py-0.5 rounded bg-gray-100 text-gray-700 mr-1">{{ it.primary_branch_code }}</span>
              <span>{{ roleStatusLabel(it) }}</span>
            </td>
            <td class="py-3.5 px-3 text-center font-bold">
              {{ it.shifts_count }}
              <span v-if="it.flagged_shifts_count > 0" class="ml-1 px-1.5 py-0.5 rounded bg-red-100 text-red-600 text-[10px]">
                {{ it.flagged_shifts_count }} cờ
              </span>
            </td>
            <td class="py-3.5 px-3 text-center font-bold text-gray-700">{{ formatMinutesHM(it.total_minutes) }}</td>
            <td class="py-3.5 px-3 text-right font-bold text-gray-800">{{ formatPrice(it.shift_pay) }}</td>
            <td class="py-3.5 px-3 text-right text-xs font-bold">
              <span v-if="it.bonus_total > 0" class="text-emerald-600 block">+{{ formatPrice(it.bonus_total) }}</span>
              <span v-if="it.deduction_total > 0" class="text-red-500 block">-{{ formatPrice(it.deduction_total) }}</span>
              <span v-if="it.bonus_total === 0 && it.deduction_total === 0" class="text-gray-300">—</span>
            </td>
            <td class="py-3.5 px-3 text-right font-black text-emerald-700 text-base">{{ formatPrice(it.net_pay) }}</td>
            <td class="py-3.5 px-3 text-center">
              <div v-if="it.is_paid" class="space-y-0.5">
                <span class="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-extrabold inline-block">
                  {{ it.covered_by_payment && !it.exact_paid ? '✓ Đã trả (gộp kỳ)' : '✓ Đã trả' }}
                </span>
                <div v-if="it.covered_by_payment && !it.exact_paid" class="text-[10px] font-semibold text-emerald-700">
                  Trong kỳ {{ formatDateVN(it.covered_by_payment.period_start) }} – {{ formatDateVN(it.covered_by_payment.period_end) }}
                </div>
                <div v-else class="text-[11px] font-bold text-emerald-700">{{ formatPrice(it.paid_amount) }}</div>
              </div>
              <div v-else-if="it.paid_amount > 0" class="space-y-0.5">
                <span class="px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-extrabold inline-block">
                  Đã trả {{ formatPrice(it.paid_amount) }}
                </span>
                <div class="text-[10px] font-semibold text-amber-700">Còn {{ formatPrice(it.unpaid_amount) }}</div>
              </div>
              <span v-else class="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-bold">
                Chưa trả
              </span>
              <div v-if="it.has_duplicate_payments" class="mt-1">
                <span class="px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200 text-[10px] font-extrabold inline-flex items-center gap-1">
                  <AlertTriangle class="w-3 h-3" />
                  <span>Trùng phiếu</span>
                </span>
              </div>
            </td>
            <td class="py-3.5 px-3 text-right">
              <button
                @click="openPayslipModal(it)"
                class="px-3.5 py-1.5 rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 font-semibold text-xs inline-flex items-center gap-1.5"
              >
                <FileText class="w-3.5 h-3.5" />
                <span>Xem &amp; Xuất</span>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Mobile Cards -->
    <div v-if="payroll.items.length > 0" class="lg:hidden grid grid-cols-1 gap-3">
      <div v-for="it in payroll.items" :key="'mob-' + it.employee_id" class="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100 space-y-2.5">
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="font-extrabold text-base text-textmain">{{ it.full_name }}</div>
            <div class="text-xs text-gray-500 font-semibold">{{ it.primary_branch_code }} · {{ roleStatusLabel(it) }} · {{ it.shifts_count }} ca ({{ formatMinutesHM(it.total_minutes) }})</div>
          </div>
          <div class="flex flex-col items-end gap-1 shrink-0">
            <span :class="[
              'px-2.5 py-0.5 rounded-full text-[11px] font-extrabold shrink-0',
              it.is_paid ? 'bg-emerald-100 text-emerald-700' : (it.paid_amount > 0 ? 'bg-indigo-100 text-indigo-700' : 'bg-amber-50 text-amber-700')
            ]">
              {{ it.is_paid ? (it.covered_by_payment && !it.exact_paid ? '✓ Đã trả (gộp kỳ)' : `✓ Đã trả ${formatPrice(it.paid_amount)}`) : (it.paid_amount > 0 ? `Đã trả ${formatPrice(it.paid_amount)}` : 'Chưa trả') }}
            </span>
            <span v-if="it.covered_by_payment && !it.exact_paid" class="text-[10px] font-semibold text-emerald-700">
              {{ formatDateVN(it.covered_by_payment.period_start) }} – {{ formatDateVN(it.covered_by_payment.period_end) }}
            </span>
            <span v-if="it.has_duplicate_payments" class="px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200 text-[10px] font-extrabold inline-flex items-center gap-1">
              <AlertTriangle class="w-3 h-3" />
              <span>Trùng phiếu</span>
            </span>
          </div>
        </div>

        <div class="flex items-center justify-between pt-2 border-t border-gray-100">
          <div>
            <div class="text-[11px] text-gray-400 font-bold">Thực lĩnh</div>
            <div class="text-lg font-black text-emerald-700">{{ formatPrice(it.net_pay) }}</div>
            <div v-if="it.paid_amount > 0 && !it.is_paid" class="text-[11px] font-bold text-amber-700">
              Còn chưa trả: {{ formatPrice(it.unpaid_amount) }}
            </div>
          </div>
          <button @click="openPayslipModal(it)" class="px-4 py-2 rounded-xl bg-brand-500 text-white font-semibold text-xs inline-flex items-center gap-1.5">
            <FileText class="w-3.5 h-3.5" />
            <span>Phiếu lương</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Phiếu Lương Chi Tiết + VietQR + Xuất PNG -->
    <div v-if="activePayslip" class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4">
      <div class="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-4xl max-h-[92dvh] overflow-hidden flex flex-col shadow-2xl">
        <div class="px-5 py-4 border-b border-gray-100 flex justify-between items-center bg-surface shrink-0">
          <div>
            <h3 class="font-extrabold text-lg text-textmain">Phiếu Lương: {{ activePayslip.full_name }}</h3>
            <p class="text-xs text-gray-500 font-semibold">
              Kỳ: {{ formatDateVN(activePayslip.period_start) }} – {{ formatDateVN(activePayslip.period_end) }} · {{ roleStatusLabel(activePayslip) }}
            </p>
          </div>
          <button @click="closePayslip" class="w-9 h-9 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center">
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="p-5 space-y-5 overflow-y-auto">
          <!-- Tóm tắt & VietQR -->
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div class="md:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div class="p-3.5 rounded-2xl bg-gray-50 border border-gray-200/80">
                <div class="text-[10px] font-bold uppercase text-gray-400">Số ca / Thời gian</div>
                <div class="font-black text-base text-textmain mt-1">{{ activePayslip.shifts_count }} ca</div>
                <div class="text-xs font-bold text-gray-500">{{ formatMinutesHM(activePayslip.total_minutes) }}</div>
              </div>
              <div class="p-3.5 rounded-2xl bg-gray-50 border border-gray-200/80">
                <div class="text-[10px] font-bold uppercase text-gray-400">Lương ca</div>
                <div class="font-black text-base text-brand-600 mt-1">{{ formatPrice(activePayslip.shift_pay) }}</div>
              </div>
              <div class="p-3.5 rounded-2xl bg-gray-50 border border-gray-200/80">
                <div class="text-[10px] font-bold uppercase text-gray-400">Thưởng / Trừ</div>
                <div class="font-bold text-xs text-emerald-600 mt-1">+{{ formatPrice(activePayslip.bonus_total) }}</div>
                <div class="font-bold text-xs text-red-500">-{{ formatPrice(activePayslip.deduction_total) }}</div>
              </div>
              <div class="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                <div class="text-[10px] font-bold uppercase text-emerald-700">Thực Lĩnh</div>
                <div class="font-black text-lg text-emerald-700 mt-1">{{ formatPrice(activePayslip.net_pay) }}</div>
              </div>
            </div>

            <!-- VietQR trả lương -->
            <div class="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-100 flex flex-col items-center justify-center text-center">
              <template v-if="activeVietQrUrl">
                <button
                  type="button"
                  @click="showQrZoom = true"
                  class="group flex flex-col items-center focus:outline-none"
                  title="Bấm để phóng to mã QR"
                >
                  <img
                    :src="activeVietQrUrl"
                    alt="VietQR Lương"
                    class="w-48 h-48 sm:w-56 sm:h-56 rounded-2xl object-contain bg-white p-1.5 border border-blue-200 shadow-2xs cursor-zoom-in group-hover:scale-[1.02] transition"
                  />
                  <span class="mt-2 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-blue-200 text-[11px] font-bold text-blue-700 shadow-2xs group-hover:bg-blue-600 group-hover:text-white transition">
                    <ZoomIn class="w-3.5 h-3.5" />
                    <span>Phóng to mã QR</span>
                  </span>
                </button>
                <div class="text-[11px] font-bold text-blue-900 mt-1.5">
                  {{ activePayslip.bank_short_name }} · {{ activePayslip.bank_account_no }}
                </div>
              </template>
              <div v-else class="text-xs font-semibold text-gray-400 py-4">
                {{ activePayslip.net_pay <= 0 ? 'Chưa phát sinh tiền lương' : 'Nhân viên chưa có thông tin STK VietQR' }}
              </div>
            </div>
          </div>

          <!-- Bảng chi tiết từng ca -->
          <div class="space-y-2">
            <h4 class="font-extrabold text-sm text-textmain">⏰ Chi Tiết Từng Ca Làm Việc</h4>
            <div v-if="activePayslip.shifts.length === 0" class="text-xs text-gray-400 italic p-4 bg-gray-50 rounded-xl text-center">
              Không có ca làm việc nào trong kỳ này
            </div>
            <div v-else class="overflow-x-auto border border-gray-200 rounded-2xl">
              <table class="w-full text-left border-collapse text-xs">
                <thead>
                  <tr class="bg-gray-50 text-gray-500 font-extrabold border-b border-gray-200">
                    <th class="py-2.5 px-3">Ngày</th>
                    <th class="py-2.5 px-3">CN / Ca</th>
                    <th class="py-2.5 px-3">Vào – Ra</th>
                    <th class="py-2.5 px-3 text-right">Phút tính lương</th>
                    <th class="py-2.5 px-3 text-right">Đơn giá</th>
                    <th class="py-2.5 px-3 text-right">Thành tiền</th>
                    <th class="py-2.5 px-3 text-center">Trạng thái</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-100">
                  <tr v-for="sh in activePayslip.shifts" :key="sh.id">
                    <td class="py-2 px-3 font-bold">{{ formatDateVN(sh.work_date) }}</td>
                    <td class="py-2 px-3 font-bold">{{ sh.branch_code }} · {{ sh.shift_name || 'Ca' }}</td>
                    <td class="py-2 px-3">{{ sh.checkin_time }} – {{ sh.checkout_time }}</td>
                    <td class="py-2 px-3 text-right font-extrabold text-brand-600">{{ sh.payable_minutes }}p</td>
                    <td class="py-2 px-3 text-right">{{ formatPrice(sh.hourly_rate_snapshot) }}</td>
                    <td class="py-2 px-3 text-right font-black text-emerald-700">{{ formatPrice(sh.calculated_pay) }}</td>
                    <td class="py-2 px-3 text-center">
                      <span :class="['px-2 py-0.5 rounded text-[10px] font-extrabold', sh.status === 'flagged' ? 'bg-red-100 text-red-600' : 'bg-emerald-50 text-emerald-700']">
                        {{ sh.status === 'flagged' ? 'Cần duyệt' : 'Hợp lệ' }}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Thưởng / Phụ cấp / Phạt / Ứng lương -->
          <div class="p-4 rounded-2xl bg-surface border border-gray-200/80 space-y-3">
            <h4 class="font-bold text-sm text-textmain inline-flex items-center gap-1.5">
              <Plus class="w-4 h-4 text-brand-600" />
              <span>Thưởng / Phụ Cấp / Phạt / Ứng Lương Trong Kỳ</span>
            </h4>
            <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select v-model="adjForm.type" class="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-bold">
                <option value="bonus">+ Thưởng</option>
                <option value="allowance">+ Phụ cấp</option>
                <option value="deduction">- Phạt / Trừ lệch két</option>
                <option value="advance">- Đã ứng lương</option>
              </select>
              <input v-model.number="adjForm.amount" type="number" placeholder="Số tiền (VNĐ)..." class="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-bold" />
              <input v-model="adjForm.reason" type="text" placeholder="Lý do (VD: Thưởng chuyên cần...)" class="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium" />
              <button @click="addAdjustment" :disabled="isAddingAdj" class="py-2 rounded-xl bg-brand-500 text-white font-extrabold text-xs hover:bg-brand-600 disabled:opacity-50">
                {{ isAddingAdj ? 'Đang thêm...' : '+ Thêm khoản này' }}
              </button>
            </div>

            <div v-if="activePayslip.adjustments.length > 0" class="space-y-1.5">
              <div
                v-for="ad in activePayslip.adjustments"
                :key="ad.id"
                class="flex items-center justify-between px-3 py-2 rounded-xl bg-white border border-gray-100 text-xs"
              >
                <div>
                  <span class="font-extrabold mr-2">{{ adjLabel(ad.type) }}</span>
                  <span class="text-gray-500">{{ formatDateVN(ad.adjustment_date) }} · {{ ad.reason || 'Không ghi chú' }}</span>
                </div>
                <div class="flex items-center gap-2">
                  <span :class="['font-black', (ad.type === 'deduction' || ad.type === 'advance') ? 'text-red-600' : 'text-emerald-600']">
                    {{ (ad.type === 'deduction' || ad.type === 'advance') ? '-' : '+' }}{{ formatPrice(ad.amount) }}
                  </span>
                  <button @click="deleteAdjustment(ad.id)" :disabled="deletingAdjId === ad.id" class="text-red-500 p-1 disabled:opacity-40">
                    <X class="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- Lịch sử phiếu thanh toán trong kỳ -->
          <div v-if="activePayslip.payments_in_period && activePayslip.payments_in_period.length > 0" class="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-200/80 space-y-2.5">
            <h4 class="font-bold text-sm text-indigo-950 inline-flex items-center gap-1.5">
              <Banknote class="w-4 h-4 text-indigo-600 shrink-0" />
              <span>Lịch sử phiếu thanh toán liên quan kỳ này</span>
            </h4>
            <div v-if="activePayslip.has_duplicate_payments" class="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-900 flex items-start gap-2">
              <AlertTriangle class="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>Phát hiện phiếu thanh toán tuần/tháng bị <strong>trùng kỳ</strong>. Hệ thống đã tự loại trừ khi tính tổng, nhưng bạn nên bấm <strong>Hủy phiếu</strong> ở dòng bị đánh dấu <strong>Trùng kỳ</strong> để dữ liệu sạch sẽ.</span>
            </div>
            <div class="space-y-2">
              <div
                v-for="pm in activePayslip.payments_in_period"
                :key="pm.id"
                :class="[
                  'flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs bg-white',
                  pm.is_redundant ? 'border-red-300 bg-red-50/40' : 'border-indigo-100'
                ]"
              >
                <div class="space-y-0.5">
                  <div class="flex flex-wrap items-center gap-1.5 font-extrabold text-textmain">
                    <span>{{ formatDateVN(pm.period_start) }} – {{ formatDateVN(pm.period_end) }}</span>
                    <span :class="[
                      'px-2 py-0.5 rounded-full text-[10px] font-extrabold',
                      pm.relation === 'exact' ? 'bg-emerald-100 text-emerald-700' :
                      pm.relation === 'covering' ? 'bg-indigo-100 text-indigo-700' :
                      pm.relation === 'sub' ? 'bg-blue-100 text-blue-700' :
                      'bg-amber-100 text-amber-800'
                    ]">
                      {{ paymentRelationLabel(pm.relation) }}
                    </span>
                    <span v-if="pm.is_redundant" class="px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200 text-[10px] font-extrabold">
                      Trùng kỳ
                    </span>
                  </div>
                  <div class="text-[11px] font-medium text-gray-500">
                    Xác nhận lúc {{ pm.paid_at }}<span v-if="pm.note"> · {{ pm.note }}</span>
                  </div>
                </div>
                <div class="flex items-center gap-2.5">
                  <span class="font-black text-sm text-indigo-700 tabular-nums">{{ formatPrice(pm.net_pay) }}</span>
                  <button
                    type="button"
                    @click="deletePayment(pm)"
                    :disabled="deletingPaymentId === pm.id"
                    class="px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 font-bold text-[11px] inline-flex items-center gap-1 disabled:opacity-50"
                  >
                    <Trash2 class="w-3.5 h-3.5" />
                    <span>{{ deletingPaymentId === pm.id ? 'Đang hủy...' : 'Hủy phiếu' }}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- Đánh dấu Đã trả lương -->
          <div class="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="space-y-1 text-xs">
              <div class="font-extrabold text-emerald-900">
                <template v-if="activePayslip.covered_by_payment && !activePayslip.exact_paid">
                  ✓ Kỳ lương này đã được thanh toán gộp trong phiếu {{ formatDateVN(activePayslip.covered_by_payment.period_start) }} – {{ formatDateVN(activePayslip.covered_by_payment.period_end) }} ({{ formatPrice(activePayslip.covered_by_payment.net_pay) }})
                </template>
                <template v-else-if="activePayslip.exact_paid">
                  ✓ Đã xác nhận trả lương lúc {{ activePayslip.paid_at }}
                </template>
                <template v-else-if="hasSubPayments">
                  Đã trả {{ formatPrice(activePayslip.paid_amount) }} ở các kỳ con · Còn lại {{ formatPrice(activePayslip.unpaid_amount) }}
                </template>
                <template v-else>
                  Xác nhận đã thanh toán kỳ lương này cho nhân viên
                </template>
              </div>
              <label v-if="!(activePayslip.covered_by_payment && !activePayslip.exact_paid)" class="flex items-center gap-2 font-semibold text-gray-700 cursor-pointer">
                <input type="checkbox" v-model="payOpts.log_expense" />
                <span>Ghi chi rút tiền mặt từ két quán (chỉ tích nếu lấy tiền mặt từ két; trả chuyển khoản không cần tích)</span>
                <select v-if="payOpts.log_expense" v-model="payOpts.expense_branch_id" class="px-2 py-0.5 bg-white border border-gray-200 rounded-lg font-bold">
                  <option v-for="b in branches" :key="b.id" :value="b.id">{{ b.code }}</option>
                </select>
              </label>
            </div>
            <button
              @click="markPaid(false)"
              :disabled="isMarkingPaid || Boolean(activePayslip.covered_by_payment && !activePayslip.exact_paid)"
              class="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shrink-0 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
            >
              <RefreshCw v-if="activePayslip.exact_paid" class="w-3.5 h-3.5" />
              <CheckCircle2 v-else class="w-3.5 h-3.5" />
              <span>{{
                isMarkingPaid ? 'Đang xử lý...' :
                (activePayslip.covered_by_payment && !activePayslip.exact_paid ? 'Đã Trả Trong Kỳ Lớn' :
                (activePayslip.exact_paid ? 'Cập nhật thanh toán' :
                (hasSubPayments ? 'Gộp & Xác Nhận Trả Đủ Kỳ Này' : 'Đánh Dấu Đã Trả Lương')))
              }}</span>
            </button>
          </div>
        </div>

        <div class="p-4 border-t border-gray-100 bg-gray-50 flex flex-wrap justify-between gap-2 shrink-0">
          <div class="flex gap-2">
            <button @click="downloadPayslipImage" class="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs inline-flex items-center gap-1.5">
              <ImageDown class="w-4 h-4 shrink-0" />
              <span>Tải Ảnh Phiếu Lương (Gửi Zalo)</span>
            </button>
          </div>
          <button @click="closePayslip" class="px-5 py-2 rounded-xl bg-white border border-gray-200 font-bold text-sm text-gray-600">
            Đóng
          </button>
        </div>
      </div>
    </div>

    <!-- Lightbox Phóng To VietQR -->
    <div
      v-if="showQrZoom && activePayslip && activeVietQrUrl"
      @click.self="showQrZoom = false"
      class="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
    >
      <div class="bg-white rounded-3xl w-full max-w-sm p-6 shadow-2xl text-center space-y-3">
        <div class="flex items-start justify-between gap-2">
          <div class="text-left">
            <h4 class="font-extrabold text-base text-textmain">{{ activePayslip.full_name }}</h4>
            <p class="text-xs font-bold text-gray-500">
              {{ activePayslip.bank_short_name }} · {{ activePayslip.bank_account_no }}
            </p>
            <p v-if="activePayslip.bank_account_name" class="text-[11px] font-bold text-gray-400 uppercase">
              {{ activePayslip.bank_account_name }}
            </p>
          </div>
          <button
            type="button"
            @click="showQrZoom = false"
            class="w-8 h-8 rounded-full bg-gray-100 text-gray-500 shrink-0 flex items-center justify-center"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="bg-white p-2 rounded-2xl border border-blue-200 inline-block">
          <img
            :src="activeVietQrUrl"
            alt="VietQR Lương Phóng To"
            class="w-72 h-72 sm:w-80 sm:h-80 object-contain mx-auto"
          />
        </div>

        <div class="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
          <div class="text-[11px] font-bold uppercase text-emerald-700">
            {{ qrPayAmount < activePayslip.net_pay ? 'Còn lại cần chuyển' : 'Số tiền chuyển khoản' }}
          </div>
          <div class="font-black text-2xl text-emerald-700">{{ formatPrice(qrPayAmount) }}</div>
        </div>

        <button
          type="button"
          @click="showQrZoom = false"
          class="w-full py-2.5 rounded-xl bg-gray-800 hover:bg-black text-white font-bold text-sm"
        >
          Đóng
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { FileSpreadsheet, AlertTriangle, Banknote, FileText, X, ZoomIn, Plus, RefreshCw, CheckCircle2, ImageDown, Trash2 } from 'lucide-vue-next'
import {
  getTodayVN,
  getCurrentMonthVN,
  getWeekStartVN,
  addDaysStr,
  formatDateVN,
  formatMinutesHM,
  formatPrice,
  buildVietQrUrl,
  showToast
} from '../../utils/helpers'
import { adminFetch } from '../../utils/auth'
import { branches, selectedAdminBranchId, loadBranches } from '../../utils/branchStore'
import { downloadPayslipPng } from '../../utils/imageExport'

const activePreset = ref('this_week')
const fromDate = ref(getWeekStartVN(getTodayVN()))
const toDate = ref(addDaysStr(fromDate.value, 6))

const payroll = ref({
  period_start: fromDate.value,
  period_end: toDate.value,
  totals: {
    total_employees: 0, total_shifts: 0, total_minutes: 0, total_shift_pay: 0,
    total_bonus: 0, total_deduction: 0, total_net_pay: 0,
    total_paid_pay: 0, total_unpaid_pay: 0, paid_payments_count: 0, paid_employees_count: 0,
    total_flagged_shifts: 0
  },
  items: []
})

const activePayslip = ref(null)
const showQrZoom = ref(false)
const adjForm = ref({ type: 'bonus', amount: null, reason: '' })
const payOpts = ref({ log_expense: false, expense_branch_id: 1 })
const isAddingAdj = ref(false)
const deletingAdjId = ref(null)
const deletingPaymentId = ref(null)
const isMarkingPaid = ref(false)

const qrPayAmount = computed(() => {
  const p = activePayslip.value
  if (!p) return 0
  if (p.paid_amount > 0 && p.unpaid_amount > 0) return Number(p.unpaid_amount)
  return Number(p.net_pay) || 0
})

const hasSubPayments = computed(() => {
  const p = activePayslip.value
  if (!p || !Array.isArray(p.payments_in_period)) return false
  return p.payments_in_period.some(pm => pm.relation === 'sub')
})

const activeVietQrUrl = computed(() => {
  const p = activePayslip.value
  if (!p || !p.bank_bin || !p.bank_account_no || !(qrPayAmount.value > 0)) return ''
  return buildVietQrUrl({
    bank_bin: p.bank_bin,
    account_no: p.bank_account_no,
    account_name: p.bank_account_name,
    amount: qrPayAmount.value,
    memo: `Luong ${p.full_name} ${p.period_start}`
  })
})

const closePayslip = () => {
  showQrZoom.value = false
  activePayslip.value = null
}

watch(activePayslip, (val) => {
  if (!val) showQrZoom.value = false
})

const presetBtnClass = (p) => [
  'px-3 py-1.5 rounded-xl text-xs font-extrabold transition',
  activePreset.value === p
    ? 'bg-brand-500 text-white shadow-2xs'
    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
]

const setPreset = (preset) => {
  activePreset.value = preset
  const today = getTodayVN()
  const thisMon = getWeekStartVN(today)
  if (preset === 'this_week') {
    fromDate.value = thisMon
    toDate.value = addDaysStr(thisMon, 6)
  } else if (preset === 'last_week') {
    fromDate.value = addDaysStr(thisMon, -7)
    toDate.value = addDaysStr(thisMon, -1)
  } else if (preset === 'this_month') {
    const ym = getCurrentMonthVN()
    const [y, m] = ym.split('-').map(Number)
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
    fromDate.value = `${ym}-01`
    toDate.value = `${ym}-${String(lastDay).padStart(2, '0')}`
  } else if (preset === 'last_month') {
    const [y, m] = getCurrentMonthVN().split('-').map(Number)
    const prevDate = new Date(Date.UTC(y, m - 2, 1))
    const py = prevDate.getUTCFullYear()
    const pm = prevDate.getUTCMonth() + 1
    const lastDay = new Date(Date.UTC(py, pm, 0)).getUTCDate()
    const ym = `${py}-${String(pm).padStart(2, '0')}`
    fromDate.value = `${ym}-01`
    toDate.value = `${ym}-${String(lastDay).padStart(2, '0')}`
  }
  fetchPayroll()
}

const roleStatusLabel = (it) => {
  if (it.role === 'manager') return 'Quản lý'
  return it.employment_status === 'probation' ? 'Thử việc' : 'Chính thức'
}

const adjLabel = (t) => ({
  bonus: 'Thưởng',
  allowance: 'Phụ cấp',
  deduction: 'Phạt / Trừ',
  advance: 'Ứng lương'
}[t] || t)

const paymentRelationLabel = (rel) => ({
  exact: 'Kỳ này',
  covering: 'Gộp kỳ lớn',
  sub: 'Kỳ con',
  partial: 'Giao kỳ'
}[rel] || rel)

const fetchPayroll = async () => {
  const bParam = selectedAdminBranchId.value || 'all'
  const res = await adminFetch(`/payroll/summary?from=${fromDate.value}&to=${toDate.value}&branch_id=${bParam}`)
  if (res.ok) {
    payroll.value = await res.json()
    if (activePayslip.value) {
      const updated = payroll.value.items.find(i => i.employee_id === activePayslip.value.employee_id)
      if (updated) activePayslip.value = updated
    }
  }
}

watch(selectedAdminBranchId, fetchPayroll)
onMounted(async () => {
  await loadBranches()
  await fetchPayroll()
})

const openPayslipModal = (it) => {
  activePayslip.value = it
  adjForm.value = { type: 'bonus', amount: null, reason: '' }
  payOpts.value = { log_expense: false, expense_branch_id: it.primary_branch_id || 1 }
}

const addAdjustment = async () => {
  if (isAddingAdj.value) return
  if (!activePayslip.value || !adjForm.value.amount || adjForm.value.amount <= 0) {
    showToast('Vui lòng nhập số tiền hợp lệ > 0', 'warning')
    return
  }
  isAddingAdj.value = true
  try {
    const res = await adminFetch('/payroll/adjustments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        employee_id: activePayslip.value.employee_id,
        branch_id: activePayslip.value.primary_branch_id,
        adjustment_date: toDate.value,
        type: adjForm.value.type,
        amount: adjForm.value.amount,
        reason: adjForm.value.reason
      })
    })
    if (res.ok) {
      showToast('Đã cập nhật khoản điều chỉnh!')
      adjForm.value = { type: 'bonus', amount: null, reason: '' }
      await fetchPayroll()
    }
  } finally {
    isAddingAdj.value = false
  }
}

const deleteAdjustment = async (id) => {
  if (deletingAdjId.value) return
  deletingAdjId.value = id
  try {
    const res = await adminFetch(`/payroll/adjustments/${id}`, { method: 'DELETE' })
    if (res.ok) {
      showToast('Đã xóa khoản điều chỉnh')
      await fetchPayroll()
    }
  } finally {
    deletingAdjId.value = null
  }
}

const deletePayment = async (pm) => {
  if (deletingPaymentId.value || !pm?.id) return
  const ok = confirm(`Bạn có chắc muốn hủy phiếu thanh toán kỳ ${formatDateVN(pm.period_start)} – ${formatDateVN(pm.period_end)} (${formatPrice(pm.net_pay)})?`)
  if (!ok) return
  deletingPaymentId.value = pm.id
  try {
    const res = await adminFetch(`/payroll/payments/${pm.id}`, { method: 'DELETE' })
    const data = await res.json().catch(() => ({}))
    if (res.ok) {
      showToast(data.message || 'Đã hủy phiếu thanh toán lương!')
      await fetchPayroll()
    } else {
      showToast(data.error || 'Không thể hủy phiếu thanh toán', 'error')
    }
  } finally {
    deletingPaymentId.value = null
  }
}

const markPaid = async (consolidateSubPeriods = false) => {
  if (isMarkingPaid.value || !activePayslip.value) return
  isMarkingPaid.value = true
  try {
    let consolidate = consolidateSubPeriods === true
    const submitRequest = async () => adminFetch('/payroll/mark-paid', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        employee_id: activePayslip.value.employee_id,
        period_start: fromDate.value,
        period_end: toDate.value,
        log_expense: payOpts.value.log_expense,
        expense_branch_id: payOpts.value.expense_branch_id,
        consolidate_sub_periods: consolidate
      })
    })

    let res = await submitRequest()
    let data = await res.json().catch(() => ({}))

    if (res.status === 409 && data.code === 'OVERLAPPING_SUB_PAYMENTS' && !consolidate) {
      const ok = confirm(
        `${data.error}\n\nBạn có muốn gộp các phiếu kỳ con vào phiếu kỳ lớn (${formatDateVN(fromDate.value)} – ${formatDateVN(toDate.value)}) và xác nhận đã trả đủ?`
      )
      if (!ok) return
      consolidate = true
      res = await submitRequest()
      data = await res.json().catch(() => ({}))
    }

    if (res.ok) {
      showToast(data.message)
      await fetchPayroll()
    } else {
      showToast(data.error || 'Lỗi xác nhận thanh toán', 'error')
    }
  } finally {
    isMarkingPaid.value = false
  }
}

const downloadPayslipImage = () => {
  if (!activePayslip.value) return
  downloadPayslipPng(activePayslip.value)
  showToast('Đang tải ảnh Phiếu lương PNG!')
}

const exportExcel = async () => {
  const bParam = selectedAdminBranchId.value || 'all'
  const res = await adminFetch(`/payroll/export-excel?from=${fromDate.value}&to=${toDate.value}&branch_id=${bParam}`)
  if (!res.ok) return showToast('Không thể xuất Excel', 'error')
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `Bang_Luong_EmBong_${fromDate.value}_den_${toDate.value}.xlsx`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
</script>
