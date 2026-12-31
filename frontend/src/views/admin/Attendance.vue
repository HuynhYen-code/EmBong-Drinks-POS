<template>
  <div class="space-y-5 pb-12">
    <!-- Header & Bộ lọc -->
    <div class="bg-white rounded-3xl p-4 sm:p-6 shadow-2xs border border-gray-100 space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 class="text-xl sm:text-2xl font-extrabold text-textmain">Chấm Công & Báo Cáo Đầu / Cuối Ca</h2>
          <p class="text-xs sm:text-sm text-gray-500 font-medium mt-0.5">
            Đối soát ảnh chụp quán, tiền đầu/cuối két, số ly 700ml/1000ml với POS & duyệt công làm việc chính xác theo phút
          </p>
        </div>
        <button
          @click="openManualModal"
          class="px-4 py-2.5 rounded-2xl bg-brand-500 hover:bg-brand-600 text-white font-extrabold text-xs sm:text-sm shadow-sm shrink-0"
        >
          + Nhập Chấm Công Thủ Công
        </button>
      </div>

      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label class="block text-[11px] font-bold text-gray-400 uppercase mb-1">Từ ngày</label>
          <input v-model="filters.from" @change="fetchAttendances" type="date" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
        </div>
        <div>
          <label class="block text-[11px] font-bold text-gray-400 uppercase mb-1">Đến ngày</label>
          <input v-model="filters.to" @change="fetchAttendances" type="date" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
        </div>
        <div>
          <label class="block text-[11px] font-bold text-gray-400 uppercase mb-1">Nhân viên</label>
          <select v-model="filters.employee_id" @change="fetchAttendances" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold">
            <option value="all">Tất cả nhân viên</option>
            <option v-for="e in employees" :key="e.id" :value="e.id">{{ e.full_name }}</option>
          </select>
        </div>
        <div>
          <label class="block text-[11px] font-bold text-gray-400 uppercase mb-1">Trạng thái</label>
          <select v-model="filters.status" @change="fetchAttendances" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold">
            <option value="all">Tất cả</option>
            <option value="flagged">Có cảnh báo (Cần duyệt)</option>
            <option value="open">Đang mở ca</option>
            <option value="completed">Hợp lệ</option>
            <option value="approved">Đã duyệt</option>
            <option value="rejected">Từ chối</option>
          </select>
        </div>
      </div>
    </div>

    <!-- KPI Strip -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div class="bg-white p-4 rounded-2xl border border-gray-100 shadow-2xs">
        <div class="text-[11px] font-bold text-gray-400 uppercase">Tổng số ca</div>
        <div class="text-2xl font-black text-textmain mt-0.5">{{ attendances.length }} ca</div>
      </div>
      <div class="bg-white p-4 rounded-2xl border border-gray-100 shadow-2xs">
        <div class="text-[11px] font-bold text-gray-400 uppercase">Ca có cảnh báo (Flag)</div>
        <div class="text-2xl font-black text-red-600 mt-0.5">{{ flaggedCount }} ca</div>
      </div>
      <div class="bg-white p-4 rounded-2xl border border-gray-100 shadow-2xs">
        <div class="text-[11px] font-bold text-gray-400 uppercase">Đang trong ca</div>
        <div class="text-2xl font-black text-emerald-600 mt-0.5">{{ openCount }} ca</div>
      </div>
      <div class="bg-white p-4 rounded-2xl border border-gray-100 shadow-2xs">
        <div class="text-[11px] font-bold text-gray-400 uppercase">Tổng lương ca đã ghi</div>
        <div class="text-2xl font-black text-brand-600 mt-0.5">{{ formatPrice(totalPaySum) }}</div>
      </div>
    </div>

    <!-- Danh sách Ca chấm công -->
    <div v-if="attendances.length === 0" class="bg-white rounded-3xl p-12 text-center border border-dashed border-gray-200 text-gray-400 font-bold">
      Không có bản ghi chấm công nào trong khoảng thời gian này.
    </div>

    <div v-else class="space-y-3">
      <div
        v-for="att in attendances"
        :key="att.id"
        :class="[
          'bg-white rounded-3xl p-4 sm:p-5 shadow-2xs border transition hover:shadow-md',
          att.status === 'flagged' ? 'border-red-200 bg-red-50/15' : 'border-gray-100'
        ]"
      >
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <!-- Left: Thông tin ca & ảnh thumbnail -->
          <div class="flex items-start gap-3.5 min-w-0">
            <div class="flex gap-1.5 shrink-0">
              <img
                v-if="att.open_photo_url"
                :src="att.open_photo_url"
                @click="zoomPhoto = att.open_photo_url"
                class="w-14 h-14 rounded-xl object-cover border border-gray-200 cursor-pointer hover:opacity-90"
                title="Ảnh đầu ca (Bấm để phóng to)"
              />
              <img
                v-if="att.close_photo_url"
                :src="att.close_photo_url"
                @click="zoomPhoto = att.close_photo_url"
                class="w-14 h-14 rounded-xl object-cover border border-gray-200 cursor-pointer hover:opacity-90"
                title="Ảnh cuối ca (Bấm để phóng to)"
              />
            </div>

            <div class="min-w-0 space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span :class="['px-2 py-0.5 rounded-lg text-[11px] font-black text-white', att.branch_id === 1 ? 'bg-brand-500' : 'bg-indigo-600']">
                  {{ att.branch_code }}
                </span>
                <span class="font-extrabold text-base text-textmain">{{ att.employee_name }}</span>
                <span class="text-xs font-bold text-gray-500">{{ formatDateVN(att.work_date) }} · {{ att.shift_name || 'Ca tự do' }}</span>
                <span :class="['px-2.5 py-0.5 rounded-full text-[11px] font-extrabold', statusBadgeClass(att.status)]">
                  {{ statusLabel(att.status) }}
                </span>
              </div>

              <div class="text-xs font-medium text-gray-600 flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
                <span class="inline-flex items-center gap-1"><Clock class="w-3.5 h-3.5 text-gray-400" /> Vào: <strong>{{ att.checkin_at.slice(11, 16) }}</strong></span>
                <span>→ Ra: <strong>{{ att.checkout_at ? att.checkout_at.slice(11, 16) : 'Chưa kết ca' }}</strong></span>
                <span v-if="att.checkout_at">
                  Tính lương: <strong class="text-brand-600">{{ att.payable_minutes }}p</strong>
                  <span class="text-gray-400"> (Thực tế {{ att.actual_minutes }}p)</span>
                </span>
                <span class="inline-flex items-center gap-1"><Banknote class="w-3.5 h-3.5 text-gray-400" /> Đầu két: <strong>{{ formatPrice(att.open_cash) }}</strong></span>
                <span v-if="att.close_cash !== null">→ Cuối két: <strong>{{ formatPrice(att.close_cash) }}</strong></span>
              </div>

              <!-- Cảnh báo Flag Badges -->
              <div v-if="att.flags && att.flags.length > 0" class="flex flex-wrap gap-1.5 pt-1">
                <span
                  v-for="fl in att.flags"
                  :key="fl"
                  class="px-2 py-0.5 rounded-md bg-red-100 text-red-700 text-[11px] font-extrabold"
                >
                  {{ flagLabel(fl) }}
                </span>
              </div>

              <!-- Huy hiệu KPI ca -->
              <div
                v-if="att.kpi && att.kpi.enabled && (att.kpi.toppings_count > 0 || att.kpi.revenue_tier > 0 || att.kpi.awarded_amount > 0)"
                class="flex flex-wrap gap-1.5 pt-1"
              >
                <span v-if="att.kpi.revenue_tier > 0" class="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-700 text-[11px] font-extrabold">
                  Mốc {{ att.kpi.revenue_tier }}
                </span>
                <span v-if="att.kpi.toppings_count > 0" class="px-2 py-0.5 rounded-md bg-purple-100 text-purple-700 text-[11px] font-extrabold">
                  Topping: {{ att.kpi.toppings_count }}
                </span>
                <span v-if="att.kpi.awarded_adjustment_id" class="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700 text-[11px] font-extrabold">
                  ✓ Đã thưởng KPI +{{ formatPrice(att.kpi.awarded_amount) }}
                </span>
                <span v-else-if="att.kpi.suggested_bonus > 0" class="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-extrabold inline-flex items-center gap-1">
                  <Trophy class="w-3 h-3" />
                  <span>Gợi ý KPI +{{ formatPrice(att.kpi.suggested_bonus) }}</span>
                </span>
              </div>
            </div>
          </div>

          <!-- Right: Đối soát lệch & Hành động -->
          <div class="flex flex-wrap lg:flex-col items-center lg:items-end justify-between gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-gray-100">
            <div class="text-left lg:text-right">
              <div class="text-lg font-black text-brand-600">{{ formatPrice(att.calculated_pay) }}</div>
              <div v-if="att.cash_diff !== null" :class="['text-xs font-bold', att.cash_diff === 0 ? 'text-emerald-600' : 'text-red-600']">
                Lệch két POS: {{ att.cash_diff > 0 ? '+' : '' }}{{ formatPrice(att.cash_diff) }}
              </div>
              <div v-if="att.cup_small_diff !== null || att.cup_large_diff !== null" :class="['text-[11px] font-bold', (att.cup_small_diff === 0 && att.cup_large_diff === 0) ? 'text-emerald-600' : 'text-amber-700']">
                Lệch ly: 700ml ({{ att.cup_small_diff }}) · 1000ml ({{ att.cup_large_diff }})
              </div>
            </div>

            <div class="flex items-center gap-1.5">
              <button
                @click="openDetailModal(att)"
                class="px-3.5 py-2 rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 font-semibold text-xs inline-flex items-center gap-1.5"
              >
                <Search class="w-3.5 h-3.5" />
                <span>Chi tiết &amp; Duyệt</span>
              </button>
              <button
                v-if="att.status === 'flagged' || att.status === 'completed'"
                @click="quickApprove(att)"
                :disabled="quickApprovingId === att.id"
                class="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs disabled:opacity-50 inline-flex items-center gap-1"
              >
                <Check class="w-3.5 h-3.5" />
                <span>{{ quickApprovingId === att.id ? 'Đang duyệt...' : 'Duyệt' }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Modal Chi Tiết & Duyệt Ca -->
    <div v-if="selectedAtt" class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4">
      <div class="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-4xl max-h-[92dvh] overflow-hidden flex flex-col shadow-2xl">
        <div class="px-5 py-4 border-b border-gray-100 flex justify-between items-center bg-surface shrink-0">
          <div>
            <h3 class="font-extrabold text-lg text-textmain">
              Chi Tiết Ca: {{ selectedAtt.employee_name }} ({{ selectedAtt.branch_code }})
            </h3>
            <p class="text-xs text-gray-500 font-semibold">
              {{ formatDateVN(selectedAtt.work_date) }} · {{ selectedAtt.shift_name || 'Ca tự do' }}
              <span v-if="selectedAtt.is_co_worker" class="ml-1 text-blue-600 font-bold">(Làm cùng ca với nhân viên khác)</span>
            </p>
          </div>
          <button @click="selectedAtt = null" class="w-9 h-9 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center">
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="p-5 space-y-5 overflow-y-auto">
          <!-- 1. Ảnh Đầu Ca & Cuối Ca -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="p-3.5 rounded-2xl bg-gray-50 border border-gray-200/80 space-y-2">
              <div class="flex items-center justify-between text-xs font-bold text-gray-700">
                <span class="inline-flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-emerald-500"></span> BÁO CÁO ĐẦU CA ({{ selectedAtt.checkin_at.slice(11, 16) }})</span>
                <span v-if="selectedAtt.open_distance_m !== null" class="text-emerald-700 inline-flex items-center gap-1"><MapPin class="w-3 h-3" /> {{ selectedAtt.open_distance_m }}m</span>
              </div>
              <img
                v-if="selectedAtt.open_photo_url"
                :src="selectedAtt.open_photo_url"
                @click="zoomPhoto = selectedAtt.open_photo_url"
                class="w-full h-48 object-cover rounded-xl cursor-pointer border border-gray-200"
              />
              <div class="text-xs space-y-1 font-medium text-gray-700 tabular-nums">
                <div class="inline-flex items-center gap-1.5"><Banknote class="w-3.5 h-3.5 text-gray-400" /> Tiền đầu két: <strong>{{ formatPrice(selectedAtt.open_cash) }}</strong></div>
                <div class="flex items-center gap-1.5"><CupSoda class="w-3.5 h-3.5 text-gray-400" /> Ly đầu ca: <strong>700ml: {{ selectedAtt.open_cup_small }}</strong> | <strong>1000ml: {{ selectedAtt.open_cup_large }}</strong></div>
                <div v-if="selectedAtt.handover_cash_diff !== null" :class="selectedAtt.handover_cash_diff === 0 ? 'text-emerald-600' : 'text-red-600'">
                  Bàn giao từ ca trước: Tiền lệch {{ formatPrice(selectedAtt.handover_cash_diff) }}, Ly lệch ({{ selectedAtt.handover_cup_small_diff }} / {{ selectedAtt.handover_cup_large_diff }})
                </div>
                <div v-if="selectedAtt.open_note" class="italic text-gray-500 inline-flex items-center gap-1"><FileText class="w-3 h-3" /> {{ selectedAtt.open_note }}</div>
              </div>
            </div>

            <div class="p-3.5 rounded-2xl bg-gray-50 border border-gray-200/80 space-y-2">
              <div class="flex items-center justify-between text-xs font-bold text-gray-700">
                <span class="inline-flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-red-500"></span> BÁO CÁO CUỐI CA ({{ selectedAtt.checkout_at ? selectedAtt.checkout_at.slice(11, 16) : 'Chưa đóng' }})</span>
                <span v-if="selectedAtt.close_distance_m !== null" class="text-emerald-700 inline-flex items-center gap-1"><MapPin class="w-3 h-3" /> {{ selectedAtt.close_distance_m }}m</span>
              </div>
              <img
                v-if="selectedAtt.close_photo_url"
                :src="selectedAtt.close_photo_url"
                @click="zoomPhoto = selectedAtt.close_photo_url"
                class="w-full h-48 object-cover rounded-xl cursor-pointer border border-gray-200"
              />
              <div v-else class="h-48 rounded-xl bg-gray-100 flex items-center justify-center text-xs text-gray-400 font-semibold">
                Chưa có ảnh cuối ca
              </div>
              <div v-if="selectedAtt.checkout_at" class="text-xs space-y-1 font-medium text-gray-700 tabular-nums">
                <div class="inline-flex items-center gap-1.5"><Banknote class="w-3.5 h-3.5 text-gray-400" /> Tiền cuối két: <strong>{{ formatPrice(selectedAtt.close_cash) }}</strong></div>
                <div class="flex items-center gap-1.5"><CupSoda class="w-3.5 h-3.5 text-gray-400" /> Ly cuối ca: <strong>700ml: {{ selectedAtt.close_cup_small }}</strong> (+châm {{ selectedAtt.restocked_cup_small }}) | <strong>1000ml: {{ selectedAtt.close_cup_large }}</strong> (+châm {{ selectedAtt.restocked_cup_large }})</div>
                <div v-if="selectedAtt.cup_restocks && selectedAtt.cup_restocks.length > 0" class="p-2 rounded-xl bg-sky-50 border border-sky-100 text-[11px] space-y-0.5">
                  <div class="font-bold text-sky-800 inline-flex items-center gap-1"><CupSoda class="w-3.5 h-3.5" /> Nhật ký châm ly giữa ca ({{ selectedAtt.cup_restocks.length }} lượt):</div>
                  <div v-for="rs in selectedAtt.cup_restocks" :key="rs.id" class="text-sky-700">
                    • {{ rs.time }}:
                    <span v-if="rs.restocked_small > 0">+{{ rs.restocked_small }} ly 700ml</span>
                    <span v-if="rs.restocked_small > 0 && rs.restocked_large > 0"> · </span>
                    <span v-if="rs.restocked_large > 0">+{{ rs.restocked_large }} ly 1000ml</span>
                    <span v-if="rs.note"> ({{ rs.note }})</span>
                  </div>
                </div>
                <div v-if="selectedAtt.close_note" class="italic text-gray-500 inline-flex items-center gap-1"><FileText class="w-3 h-3" /> {{ selectedAtt.close_note }}</div>
              </div>
            </div>
          </div>

          <!-- 2. Đối soát chéo với POS -->
          <div v-if="selectedAtt.checkout_at && !selectedAtt.is_co_worker" class="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-2 text-xs">
            <div class="font-bold text-blue-900 uppercase inline-flex items-center gap-1.5">
              <BarChart3 class="w-4 h-4 shrink-0" />
              <span>Đối Soát Tự Động Với POS Trong Ca ({{ selectedAtt.pos_order_count }} đơn)</span>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div class="bg-white p-3 rounded-xl border border-blue-100 space-y-1">
                <div class="font-bold text-gray-500">Tiền Két</div>
                <div>Đầu ca ({{ formatPrice(selectedAtt.open_cash) }}) + Thu TM POS ({{ formatPrice(selectedAtt.pos_cash_sales) }}) − Chi ca ({{ formatPrice(selectedAtt.shift_expenses_total) }}) = <strong>{{ formatPrice(selectedAtt.expected_close_cash) }}</strong></div>
                <div>Thực đếm: <strong>{{ formatPrice(selectedAtt.close_cash) }}</strong> → <strong :class="selectedAtt.cash_diff === 0 ? 'text-emerald-600' : 'text-red-600'">Lệch {{ formatPrice(selectedAtt.cash_diff) }}</strong></div>
                <div class="text-gray-400">Chuyển khoản POS trong ca: {{ formatPrice(selectedAtt.pos_transfer_sales) }}</div>
              </div>
              <div class="bg-white p-3 rounded-xl border border-blue-100 space-y-1">
                <div class="font-bold text-gray-500">Số Ly Tiêu Hao (Đầu + Châm − Cuối vs POS)</div>
                <div>700ml: Tiêu hao <strong>{{ selectedAtt.open_cup_small + selectedAtt.restocked_cup_small - selectedAtt.close_cup_small }}</strong> vs POS <strong>{{ selectedAtt.pos_cup_small }}</strong> → <strong :class="selectedAtt.cup_small_diff === 0 ? 'text-emerald-600' : 'text-red-600'">Lệch {{ selectedAtt.cup_small_diff }}</strong></div>
                <div>1000ml: Tiêu hao <strong>{{ selectedAtt.open_cup_large + selectedAtt.restocked_cup_large - selectedAtt.close_cup_large }}</strong> vs POS <strong>{{ selectedAtt.pos_cup_large }}</strong> → <strong :class="selectedAtt.cup_large_diff === 0 ? 'text-emerald-600' : 'text-red-600'">Lệch {{ selectedAtt.cup_large_diff }}</strong></div>
              </div>
            </div>
          </div>

          <!-- 2b. Thưởng KPI Ca Này -->
          <div
            v-if="selectedAtt.checkout_at && selectedAtt.kpi && selectedAtt.kpi.enabled"
            class="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-2.5 text-xs"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="font-bold text-amber-900 uppercase inline-flex items-center gap-1.5">
                <Trophy class="w-4 h-4 text-amber-600 shrink-0" />
                <span>Thưởng KPI Ca Này (Chạy Đông &amp; Topping)</span>
              </div>
              <span v-if="selectedAtt.kpi.revenue_tier > 0" class="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-extrabold">
                Đạt Mốc {{ selectedAtt.kpi.revenue_tier }} ({{ selectedAtt.kpi.slot === 'morning' ? 'Sáng' : 'Chiều' }})
              </span>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div class="bg-white p-2.5 rounded-xl border border-amber-100">
                <div class="text-[10px] font-bold text-gray-400 uppercase">Doanh thu ca</div>
                <div class="font-black text-sm text-textmain">{{ formatPrice(selectedAtt.kpi.pos_revenue) }}</div>
                <div class="text-[10px] text-gray-500">M1: {{ formatPrice(selectedAtt.kpi.tier1_target) }} · M2: {{ formatPrice(selectedAtt.kpi.tier2_target) }}</div>
              </div>
              <div class="bg-white p-2.5 rounded-xl border border-amber-100">
                <div class="text-[10px] font-bold text-gray-400 uppercase">Topping bán được</div>
                <div class="font-black text-sm text-purple-700">{{ selectedAtt.kpi.toppings_count }} phần</div>
                <div class="text-[10px] text-gray-500">Thưởng topping: +{{ formatPrice(selectedAtt.kpi.topping_bonus) }}</div>
              </div>
              <div class="bg-white p-2.5 rounded-xl border border-amber-100">
                <div class="text-[10px] font-bold text-gray-400 uppercase">Tổng gợi ý KPI</div>
                <div class="font-black text-sm text-emerald-700">+{{ formatPrice(selectedAtt.kpi.suggested_bonus) }}</div>
                <div class="text-[10px] text-gray-500">
                  Mốc (+{{ formatPrice(selectedAtt.kpi.revenue_bonus) }}) + Topping (+{{ formatPrice(selectedAtt.kpi.topping_bonus) }})
                </div>
              </div>
            </div>

            <div v-if="selectedAtt.kpi.has_mismatch && !selectedAtt.kpi.awarded_adjustment_id" class="text-[11px] font-bold text-amber-800 bg-amber-100/70 px-3 py-1.5 rounded-lg">
              Lưu ý: Ca có lệch két/ly nên gợi ý tự động = 0đ (chủ quán vẫn có thể chủ động nhập mức thưởng nếu muốn).
            </div>
            <div v-if="selectedAtt.kpi.is_co_worker && !selectedAtt.kpi.awarded_adjustment_id" class="text-[11px] font-semibold text-blue-700 bg-blue-50 px-3 py-1.5 rounded-lg">
              Ca có nhân viên đồng ca — bạn có thể chia đều tiền thưởng trước khi bấm cộng.
            </div>

            <div v-if="selectedAtt.kpi.awarded_adjustment_id" class="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold inline-flex items-center gap-1.5">
              <CheckCircle2 class="w-4 h-4 shrink-0" />
              <span>Đã cộng thưởng KPI +{{ formatPrice(selectedAtt.kpi.awarded_amount) }} vào phiếu lương nhân viên</span>
            </div>
            <div v-else class="flex flex-wrap items-center gap-2 pt-1">
              <input
                v-model.number="kpiAwardAmount"
                type="number"
                min="0"
                step="500"
                placeholder="Số tiền thưởng KPI..."
                class="w-40 px-3 py-2 bg-white border border-amber-300 rounded-xl font-black text-xs text-textmain"
              />
              <button
                type="button"
                @click="awardKpi(selectedAtt)"
                :disabled="isAwardingKpi || !(kpiAwardAmount > 0)"
                class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                <Trophy class="w-3.5 h-3.5" />
                <span>{{ isAwardingKpi ? 'Đang cộng...' : '+ Cộng Thưởng KPI Vào Lương' }}</span>
              </button>
            </div>
          </div>

          <!-- 3. Checklist Nguyên Liệu & Chi Tiêu Trong Ca -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div class="p-3.5 rounded-2xl bg-surface border border-gray-200/80 space-y-2">
              <div class="font-bold text-gray-700 inline-flex items-center gap-1.5"><Package class="w-4 h-4 text-gray-500" /> Kiểm Tra Nguyên Liệu (Cuối ca / Đầu ca)</div>
              <div class="space-y-1 max-h-40 overflow-y-auto">
                <div
                  v-for="(chk, idx) in (selectedAtt.close_checklist?.length ? selectedAtt.close_checklist : selectedAtt.open_checklist)"
                  :key="idx"
                  class="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white border border-gray-100"
                >
                  <span class="font-bold text-gray-700">{{ chk.name }}</span>
                  <span :class="['px-2 py-0.5 rounded font-extrabold', chk.status === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-100 text-red-700']">
                    {{ checklistStatusLabel(chk.status) }} {{ chk.note ? `(${chk.note})` : '' }}
                  </span>
                </div>
              </div>
            </div>

            <div class="p-3.5 rounded-2xl bg-surface border border-gray-200/80 space-y-2">
              <div class="font-bold text-gray-700 inline-flex items-center gap-1.5"><Wallet class="w-4 h-4 text-amber-600" /> Khoản Chi Rút Két Trong Ca</div>
              <div v-if="!selectedAtt.expenses || selectedAtt.expenses.length === 0" class="text-gray-400 italic py-4 text-center">
                Không có khoản chi nào trong ca
              </div>
              <div v-else class="space-y-1.5">
                <div v-for="ex in selectedAtt.expenses" :key="ex.id" class="flex justify-between p-2 rounded-lg bg-white border border-gray-100">
                  <span><strong>{{ ex.category }}</strong>: {{ ex.description }}</span>
                  <span class="font-black text-amber-600">-{{ formatPrice(ex.amount) }}</span>
                </div>
              </div>
            </div>
          </div>

          <!-- 4. Chỉnh Sửa & Duyệt Công -->
          <div class="p-4 rounded-2xl bg-brand-50/70 border border-brand-200 space-y-3">
            <div v-if="!selectedAtt.checkout_at" class="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div class="text-xs font-bold text-amber-900">
                <span class="inline-flex items-center gap-1"><AlertTriangle class="w-3.5 h-3.5 shrink-0" /> Nhân viên chưa bấm kết ca trên điện thoại.</span>
                <span v-if="selectedAtt.status !== 'open'" class="block text-red-600 font-bold mt-0.5">
                  Ca này đang bị chuyển khỏi trạng thái "Đang mở ca", nhân viên sẽ không thấy nút Kết ca nếu không mở lại!
                </span>
              </div>
              <button
                v-if="selectedAtt.status !== 'open'"
                type="button"
                @click="reopenShift(selectedAtt)"
                :disabled="isSavingAtt"
                class="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shrink-0 shadow-xs disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                <RotateCcw class="w-3.5 h-3.5" />
                <span>{{ isSavingAtt ? 'Đang xử lý...' : 'Chuyển về Đang mở ca (để NV kết ca)' }}</span>
              </button>
            </div>

            <div class="font-bold text-sm text-brand-800 inline-flex items-center gap-1.5"><CheckCircle2 class="w-4 h-4" /> Duyệt Giờ Tính Lương &amp; Trạng Thái</div>
            <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label class="block text-[11px] font-bold text-gray-600 mb-1">Số phút tính lương</label>
                <input v-model.number="reviewForm.payable_minutes" type="number" min="0" class="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm font-bold" />
                <div class="text-[10px] text-gray-500 mt-0.5">Thực tế: {{ selectedAtt.actual_minutes }}p (OT: {{ selectedAtt.overtime_minutes }}p)</div>
              </div>
              <div>
                <label class="block text-[11px] font-bold text-gray-600 mb-1">Đơn giá/giờ (VNĐ)</label>
                <input v-model.number="reviewForm.hourly_rate_snapshot" type="number" min="0" class="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm font-bold" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-gray-600 mb-1">Trạng thái duyệt</label>
                <select v-model="reviewForm.status" class="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm font-semibold">
                  <option value="open">Đang mở ca (chưa kết ca)</option>
                  <option value="approved">Đã duyệt</option>
                  <option value="completed">Hợp lệ</option>
                  <option value="flagged">Giữ cờ kiểm tra</option>
                  <option value="rejected">Từ chối (0đ)</option>
                </select>
              </div>
              <div class="flex flex-col justify-center bg-white px-3 py-2 rounded-xl border border-brand-200">
                <span class="text-[10px] font-bold text-gray-400 uppercase">Lương ca sau duyệt</span>
                <span class="text-lg font-bold text-brand-600 tabular-nums">
                  {{ formatPrice((reviewForm.status === 'rejected' || reviewForm.status === 'open') ? 0 : Math.round((reviewForm.payable_minutes / 60) * reviewForm.hourly_rate_snapshot)) }}
                </span>
              </div>
            </div>
            <input v-model="reviewForm.admin_note" type="text" placeholder="Ghi chú duyệt của Chủ quán (VD: Duyệt OT 20 phút dọn quán...)" class="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium" />
          </div>
        </div>

        <div class="p-4 border-t border-gray-100 bg-gray-50 flex flex-wrap justify-between gap-2 shrink-0">
          <button @click="deleteAttendance(selectedAtt.id)" :disabled="isSavingAtt" class="px-4 py-2 rounded-xl bg-red-50 text-red-600 font-semibold text-xs hover:bg-red-100 disabled:opacity-50 inline-flex items-center gap-1.5">
            <Trash2 class="w-3.5 h-3.5" />
            <span>Xóa bản ghi</span>
          </button>
          <div class="flex gap-2">
            <button @click="selectedAtt = null" class="px-4 py-2 rounded-xl bg-white border border-gray-200 font-semibold text-sm text-gray-600">Đóng</button>
            <button @click="saveReview" :disabled="isSavingAtt" class="px-5 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-semibold text-sm disabled:opacity-50 inline-flex items-center gap-1.5">
              <Check class="w-4 h-4" />
              <span>{{ isSavingAtt ? 'Đang lưu...' : 'Lưu & Duyệt Ca' }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Modal Nhập Chấm Công Thủ Công -->
    <div v-if="showManualModal" class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div class="bg-white rounded-3xl w-full max-w-md p-6 shadow-2xl space-y-4">
        <h3 class="font-bold text-lg text-textmain">Nhập Bù Ca Chấm Công</h3>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-gray-500 mb-1">Chi nhánh</label>
            <select v-model="manualForm.branch_id" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold">
              <option v-for="b in branches" :key="b.id" :value="b.id">{{ b.code }} - {{ b.name }}</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-gray-500 mb-1">Ngày làm</label>
            <input v-model="manualForm.work_date" type="date" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-gray-500 mb-1">Nhân viên</label>
          <select v-model="manualForm.employee_id" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold">
            <option v-for="e in employees" :key="e.id" :value="e.id">{{ e.full_name }} ({{ formatPrice(e.hourly_rate) }}/g)</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-bold text-gray-500 mb-1">Khung ca (Tùy chọn)</label>
          <select v-model="manualForm.shift_template_id" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold">
            <option value="">-- Ca tự do --</option>
            <option v-for="t in shiftTemplates" :key="t.id" :value="t.id">{{ t.name }} ({{ t.start_time }}–{{ t.end_time }})</option>
          </select>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-gray-500 mb-1">Giờ vào</label>
            <input v-model="manualForm.checkin_time" type="time" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
          </div>
          <div>
            <label class="block text-xs font-bold text-gray-500 mb-1">Giờ ra</label>
            <input v-model="manualForm.checkout_time" type="time" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
          </div>
        </div>
        <input v-model="manualForm.admin_note" type="text" placeholder="Lý do nhập bù (VD: Điện thoại NV hết pin)..." class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold" />
        <div class="flex justify-end gap-2 pt-2">
          <button @click="showManualModal = false" class="px-4 py-2 rounded-xl bg-gray-100 font-bold text-sm text-gray-600">Hủy</button>
          <button @click="saveManual" class="px-5 py-2 rounded-xl bg-brand-500 text-white font-extrabold text-sm">Lưu Chấm Công</button>
        </div>
      </div>
    </div>

    <!-- Lightbox Phóng to ảnh -->
    <div v-if="zoomPhoto" @click="zoomPhoto = ''" class="fixed inset-0 z-[70] bg-black/90 flex items-center justify-center p-4 cursor-pointer">
      <img :src="zoomPhoto" class="max-w-full max-h-[90dvh] rounded-2xl shadow-2xl object-contain" />
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import {
  Clock,
  Banknote,
  Search,
  Check,
  X,
  MapPin,
  CupSoda,
  FileText,
  BarChart3,
  Package,
  Wallet,
  AlertTriangle,
  RotateCcw,
  CheckCircle2,
  Trash2,
  Trophy
} from 'lucide-vue-next'
import { getTodayVN, addDaysStr, formatDateVN, formatPrice, showToast } from '../../utils/helpers'
import { adminFetch } from '../../utils/auth'
import { branches, shiftTemplates, selectedAdminBranchId, loadBranches } from '../../utils/branchStore'

const today = getTodayVN()
const filters = ref({
  from: addDaysStr(today, -6),
  to: today,
  employee_id: 'all',
  status: 'all'
})

const employees = ref([])
const attendances = ref([])
const selectedAtt = ref(null)
const reviewForm = ref({ payable_minutes: 0, hourly_rate_snapshot: 17000, status: 'approved', admin_note: '' })
const zoomPhoto = ref('')

const showManualModal = ref(false)
const manualForm = ref({})
const isSavingAtt = ref(false)
const isAwardingKpi = ref(false)
const kpiAwardAmount = ref(0)
const quickApprovingId = ref(null)

const flaggedCount = computed(() => attendances.value.filter(a => a.status === 'flagged').length)
const openCount = computed(() => attendances.value.filter(a => a.status === 'open').length)
const totalPaySum = computed(() => attendances.value.reduce((s, a) => s + (Number(a.calculated_pay) || 0), 0))

const statusLabel = (st) => ({
  open: 'Đang mở ca',
  completed: 'Hợp lệ',
  flagged: 'Cần duyệt',
  approved: 'Đã duyệt',
  rejected: 'Từ chối'
}[st] || st)

const statusBadgeClass = (st) => ({
  open: 'bg-blue-100 text-blue-700',
  completed: 'bg-emerald-100 text-emerald-700',
  flagged: 'bg-red-100 text-red-700',
  approved: 'bg-emerald-600 text-white',
  rejected: 'bg-gray-200 text-gray-600'
}[st] || 'bg-gray-100 text-gray-600')

const flagLabel = (fl) => ({
  outside_gps: 'Ngoài GPS',
  gps_denied: 'Không bật GPS',
  file_fallback: 'Ảnh từ tệp',
  late_checkin: 'Đi trễ',
  early_leave: 'Về sớm',
  late_checkout_ot: 'Đóng ca trễ OT',
  unscheduled_shift: 'Ngoài lịch xếp',
  handover_mismatch: 'Lệch bàn giao ca trước',
  cash_mismatch: 'Lệch tiền két POS',
  cup_mismatch: 'Lệch ly POS',
  low_stock_alert: 'Nguyên liệu thiếu/hư',
  recounted_after_warning: 'Đã kiểm đếm lại sau cảnh báo',
  manual_entry: 'Nhập thủ công'
}[fl] || fl)

const checklistStatusLabel = (st) => ({
  ok: 'Đủ',
  low: 'Sắp hết',
  out: 'Đã hết',
  damaged: 'Hư hỏng'
}[st] || st)

const fetchAttendances = async () => {
  const qs = new URLSearchParams({
    from: filters.value.from,
    to: filters.value.to,
    branch_id: selectedAdminBranchId.value || 'all',
    employee_id: filters.value.employee_id,
    status: filters.value.status
  })
  const res = await adminFetch(`/attendance?${qs.toString()}`)
  if (res.ok) attendances.value = await res.json()
}

const init = async () => {
  await loadBranches()
  const empRes = await adminFetch('/employees')
  if (empRes.ok) employees.value = await empRes.json()
  await fetchAttendances()
}

watch(selectedAdminBranchId, fetchAttendances)
onMounted(init)

const openDetailModal = (att) => {
  selectedAtt.value = att
  kpiAwardAmount.value = att.kpi ? (Number(att.kpi.suggested_bonus) || Number(att.kpi.raw_bonus) || 0) : 0
  reviewForm.value = {
    payable_minutes: att.payable_minutes,
    hourly_rate_snapshot: att.hourly_rate_snapshot,
    status: att.status === 'flagged' ? 'approved' : att.status,
    admin_note: att.admin_note || ''
  }
}

const awardKpi = async (att) => {
  if (isAwardingKpi.value || !att || !(kpiAwardAmount.value > 0)) return
  isAwardingKpi.value = true
  try {
    const res = await adminFetch(`/attendance/${att.id}/award-kpi`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: kpiAwardAmount.value })
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok) {
      showToast(data.message || 'Đã cộng thưởng KPI!')
      await fetchAttendances()
      const refreshed = attendances.value.find(a => a.id === att.id)
      if (refreshed) openDetailModal(refreshed)
    } else {
      showToast(data.error || 'Không thể cộng thưởng KPI', 'error')
    }
  } finally {
    isAwardingKpi.value = false
  }
}

const reopenShift = async (att) => {
  if (isSavingAtt.value) return
  isSavingAtt.value = true
  try {
    const res = await adminFetch(`/attendance/${att.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'open', payable_minutes: 0 })
    })
    const data = await res.json()
    if (res.ok) {
      showToast(`Đã chuyển ca của ${att.employee_name} về Đang mở ca!`)
      selectedAtt.value = null
      await fetchAttendances()
    } else {
      showToast(data.error || 'Lỗi chuyển trạng thái ca', 'error')
    }
  } finally {
    isSavingAtt.value = false
  }
}

const saveReview = async () => {
  if (isSavingAtt.value || !selectedAtt.value) return
  isSavingAtt.value = true
  try {
    const res = await adminFetch(`/attendance/${selectedAtt.value.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reviewForm.value)
    })
    const data = await res.json()
    if (res.ok) {
      showToast(data.message)
      selectedAtt.value = null
      await fetchAttendances()
    } else {
      showToast(data.error || 'Lỗi duyệt ca', 'error')
    }
  } finally {
    isSavingAtt.value = false
  }
}

const quickApprove = async (att) => {
  if (quickApprovingId.value) return
  quickApprovingId.value = att.id
  try {
    const res = await adminFetch(`/attendance/${att.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'approved' })
    })
    if (res.ok) {
      showToast(`Đã duyệt ca của ${att.employee_name}`)
      await fetchAttendances()
    }
  } finally {
    quickApprovingId.value = null
  }
}

const deleteAttendance = async (id) => {
  if (isSavingAtt.value) return
  if (!confirm('Xóa vĩnh viễn bản ghi chấm công này?')) return
  isSavingAtt.value = true
  try {
    const res = await adminFetch(`/attendance/${id}`, { method: 'DELETE' })
    if (res.ok) {
      showToast('Đã xóa bản ghi')
      selectedAtt.value = null
      await fetchAttendances()
    }
  } finally {
    isSavingAtt.value = false
  }
}

const openManualModal = () => {
  manualForm.value = {
    branch_id: selectedAdminBranchId.value !== 'all' ? Number(selectedAdminBranchId.value) : (branches.value[0]?.id || 1),
    employee_id: employees.value[0]?.id || '',
    shift_template_id: shiftTemplates.value[0]?.id || '',
    work_date: today,
    checkin_time: '09:00',
    checkout_time: '14:30',
    admin_note: ''
  }
  showManualModal.value = true
}

const saveManual = async () => {
  if (isSavingAtt.value) return
  isSavingAtt.value = true
  try {
    const res = await adminFetch('/attendance/manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(manualForm.value)
    })
    const data = await res.json()
    if (res.ok) {
      showToast(data.message)
      showManualModal.value = false
      await fetchAttendances()
    } else {
      showToast(data.error || 'Lỗi lưu chấm công', 'error')
    }
  } finally {
    isSavingAtt.value = false
  }
}
</script>
