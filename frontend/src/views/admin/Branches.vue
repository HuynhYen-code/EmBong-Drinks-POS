<template>
  <div class="space-y-6 pb-12">
    <!-- 1. Quản lý Chi nhánh -->
    <div class="bg-white rounded-3xl p-5 sm:p-6 shadow-2xs border border-gray-100 space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 class="text-xl sm:text-2xl font-extrabold text-textmain">Chi Nhánh & Vị Trí GPS / VietQR</h2>
          <p class="text-xs sm:text-sm text-gray-500 font-medium mt-0.5">
            Thiết lập tọa độ quán để kiểm tra vị trí chấm công nhân viên và tài khoản nhận chuyển khoản VietQR riêng cho từng chi nhánh
          </p>
        </div>
        <button
          @click="openBranchModal()"
          class="px-4 py-2.5 rounded-2xl bg-brand-500 hover:bg-brand-600 text-white font-extrabold text-sm shadow-sm shrink-0"
        >
          + Thêm Chi Nhánh
        </button>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div
          v-for="br in branchList"
          :key="br.id"
          class="p-4 sm:p-5 rounded-2xl bg-surface border border-gray-200/80 flex flex-col justify-between gap-3"
        >
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="flex items-center gap-2">
                <span :class="['px-2.5 py-0.5 rounded-lg text-xs font-black text-white', br.id === 1 ? 'bg-brand-500' : 'bg-indigo-600']">
                  {{ br.code }}
                </span>
                <h3 class="font-extrabold text-base text-textmain">{{ br.name }}</h3>
                <span v-if="!br.is_active" class="px-2 py-0.5 rounded bg-gray-200 text-gray-600 text-[10px] font-bold">Đang ẩn</span>
              </div>
              <p class="text-xs text-gray-500 font-medium mt-1 inline-flex items-center gap-1">
                <MapPin class="w-3.5 h-3.5 text-gray-400 shrink-0" />
                <span>{{ br.address || 'Chưa cập nhật địa chỉ' }}</span>
              </p>
            </div>
            <button
              @click="openBranchModal(br)"
              class="px-3 py-1.5 rounded-xl bg-white border border-gray-200 text-brand-600 font-bold text-xs hover:bg-brand-50"
            >
              Chỉnh sửa
            </button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 border-t border-gray-200/70 text-xs">
            <div class="bg-white p-3 rounded-xl border border-gray-100">
              <div class="font-bold text-gray-400 uppercase text-[10px]">GPS Chấm Công</div>
              <div v-if="br.latitude && br.longitude" class="font-bold text-gray-700 mt-0.5">
                {{ Number(br.latitude).toFixed(5) }}, {{ Number(br.longitude).toFixed(5) }}
                <span class="block text-[11px] text-emerald-600">
                  Bán kính {{ br.geofence_radius_m }}m · {{ br.strict_geofence ? 'Chặn nếu sai vị trí' : 'Cảnh báo cờ đỏ' }}
                </span>
              </div>
              <div v-else class="text-amber-600 font-bold mt-0.5">Chưa đặt tọa độ GPS</div>
            </div>

            <div class="bg-white p-3 rounded-xl border border-gray-100">
              <div class="font-bold text-gray-400 uppercase text-[10px]">Tài Khoản VietQR</div>
              <div v-if="br.bank_bin && br.account_no" class="font-bold text-gray-700 mt-0.5">
                {{ br.bank_short_name }} · {{ br.account_no }}
                <span class="block text-[11px] text-gray-500 uppercase truncate">{{ br.account_name }}</span>
              </div>
              <div v-else class="text-gray-400 font-semibold mt-0.5">Dùng chung theo cài đặt hệ thống</div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 2. Khung Ca Làm Việc -->
    <div class="bg-white rounded-3xl p-5 sm:p-6 shadow-2xs border border-gray-100 space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 class="text-lg sm:text-xl font-extrabold text-textmain">⏰ Khung Ca Làm Việc Mặc Định</h3>
          <p class="text-xs text-gray-500 font-medium mt-0.5">
            Dùng để nhân viên đăng ký lịch rảnh, xếp ca tự động và kẹp giờ tính lương
          </p>
        </div>
        <button
          @click="openShiftModal()"
          class="px-4 py-2 rounded-2xl bg-brand-50 text-brand-700 border border-brand-200 hover:bg-brand-100 font-extrabold text-xs sm:text-sm shrink-0"
        >
          + Thêm Khung Ca
        </button>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        <div
          v-for="tpl in shiftList"
          :key="tpl.id"
          :class="['p-4 rounded-2xl border flex items-center justify-between gap-3', tpl.is_active ? 'bg-surface border-gray-200/80' : 'bg-gray-50 border-gray-200 opacity-60']"
        >
          <div>
            <div class="flex items-center gap-2">
              <span class="px-2 py-0.5 rounded bg-brand-500 text-white font-black text-xs">{{ tpl.code }}</span>
              <span class="font-extrabold text-sm text-textmain">{{ tpl.name }}</span>
            </div>
            <div class="text-xs font-bold text-gray-500 mt-1">
              Mặc định: {{ tpl.start_time }} – {{ tpl.end_time }} · {{ tpl.default_required_staff }} NV/ca
            </div>
            <div v-if="branchList.some(b => getShiftTimeForBranch(tpl, b.id).is_override)" class="flex flex-wrap gap-1.5 mt-1.5">
              <span
                v-for="b in branchList.filter(br => br.is_active)"
                :key="'st-' + tpl.id + '-' + b.id"
                :class="[
                  'px-2 py-0.5 rounded-lg text-[11px] font-extrabold border',
                  getShiftTimeForBranch(tpl, b.id).is_override
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                    : 'bg-white text-gray-600 border-gray-200'
                ]"
              >
                {{ b.code }}: {{ getShiftTimeForBranch(tpl, b.id).start_time }}–{{ getShiftTimeForBranch(tpl, b.id).end_time }}
              </span>
            </div>
          </div>
          <div class="flex gap-1.5 shrink-0">
            <button @click="openShiftModal(tpl)" class="px-2.5 py-1.5 rounded-xl bg-white border border-gray-200 text-xs font-bold text-blue-600">Sửa</button>
            <button v-if="tpl.is_active" @click="deactivateShift(tpl)" class="px-2.5 py-1.5 rounded-xl bg-red-50 text-xs font-bold text-red-500">Ẩn</button>
          </div>
        </div>
      </div>
    </div>

    <!-- 3. Quy định Lương, Chấm Công, Đối soát Ly & Checklist Nguyên Liệu -->
    <div class="grid grid-cols-1 xl:grid-cols-2 gap-5">
      <!-- Lương & Chấm công -->
      <div class="bg-white rounded-3xl p-5 sm:p-6 shadow-2xs border border-gray-100 space-y-4">
        <h3 class="text-lg font-bold text-textmain inline-flex items-center gap-2">
          <Banknote class="w-5 h-5 text-brand-600 shrink-0" />
          <span>Quy Định Lương &amp; Đối Soát Ca</span>
        </h3>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-bold text-gray-500 mb-1">Lương Thử việc (đ/giờ)</label>
            <input v-model.number="settingsForm.rate_probation" type="number" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold text-sm" />
          </div>
          <div>
            <label class="block text-xs font-bold text-gray-500 mb-1">Lương Chính thức (đ/giờ)</label>
            <input v-model.number="settingsForm.rate_official" type="number" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold text-sm" />
          </div>
          <div>
            <label class="block text-xs font-bold text-gray-500 mb-1">Lương Quản lý (đ/giờ)</label>
            <input v-model.number="settingsForm.rate_manager" type="number" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold text-sm" />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-bold text-gray-500 mb-1">Số buổi thử việc cần đạt</label>
            <input v-model.number="settingsForm.probation_target_shifts" type="number" min="1" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold text-sm" />
          </div>
          <div>
            <label class="block text-xs font-bold text-gray-500 mb-1">Cộng đầu ca đếm két/ly (phút)</label>
            <input v-model.number="settingsForm.shift_open_prep_minutes" type="number" min="0" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold text-sm" />
          </div>
          <div>
            <label class="block text-xs font-bold text-gray-500 mb-1">Ngưỡng cảnh báo về sớm/OT (phút)</label>
            <input v-model.number="settingsForm.shift_grace_minutes" type="number" min="0" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold text-sm" />
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-gray-500 mb-1">Từ khóa nhận diện Ly Nhỏ</label>
            <input v-model="settingsForm.cup_small_keywords" type="text" placeholder="VD: 700, M" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold text-sm" />
          </div>
          <div>
            <label class="block text-xs font-bold text-gray-500 mb-1">Từ khóa nhận diện Ly Lớn</label>
            <input v-model="settingsForm.cup_large_keywords" type="text" placeholder="VD: 1000, L" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold text-sm" />
          </div>
        </div>

        <div class="pt-3 border-t border-gray-100 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <label class="text-xs font-bold text-gray-700 uppercase inline-flex items-center gap-1.5">
              <Send class="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>Bot Telegram Nhận Báo Cáo Đầu / Cuối Ca</span>
            </label>
            <button type="button" @click="testTelegram" :disabled="isTestingTg" class="text-xs font-bold text-blue-600 hover:underline shrink-0">
              {{ isTestingTg ? 'Đang gửi...' : 'Gửi tin nhắn thử' }}
            </button>
          </div>
          <p class="text-[11px] text-gray-500 font-medium leading-snug">
            Mỗi lần nhân viên mở ca & kết ca sẽ tự động gửi ảnh, số liệu két/ly và danh sách món sắp hết / đã hết / hư vào Bot (nhiều Chat ID cách nhau bằng dấu phẩy).
          </p>
          <input v-model="settingsForm.telegram_bot_token" type="text" placeholder="Telegram Bot Token..." class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-medium text-xs" />
          <input v-model="settingsForm.telegram_chat_id" type="text" placeholder="Telegram Chat ID (VD: 123456789 hoặc -1001234567890)..." class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-medium text-xs" />
        </div>

        <button
          @click="saveSettings"
          :disabled="isSavingSettings"
          class="w-full py-3 rounded-2xl bg-brand-500 hover:bg-brand-600 text-white font-bold text-sm shadow-sm disabled:opacity-60 inline-flex items-center justify-center gap-2"
        >
          <Save class="w-4 h-4 shrink-0" />
          <span>{{ isSavingSettings ? 'Đang lưu cấu hình...' : 'Lưu Quy Định & Telegram' }}</span>
        </button>
      </div>

      <!-- Checklist Nguyên Liệu Đầu/Cuối Ca & Đổi Mật Khẩu -->
      <div class="space-y-5">
        <div class="bg-white rounded-3xl p-5 sm:p-6 shadow-2xs border border-gray-100 space-y-4">
          <div>
            <h3 class="text-lg font-bold text-textmain inline-flex items-center gap-2">
              <ListChecks class="w-5 h-5 text-brand-600 shrink-0" />
              <span>Danh Mục Check Nguyên Liệu Đầu / Cuối Ca</span>
            </h3>
            <p class="text-xs text-gray-500 font-medium mt-0.5">Kéo thả hoặc dùng nút lên/xuống để sắp xếp thứ tự, sửa tên trực tiếp rồi bấm Lưu</p>
          </div>

          <div class="flex gap-2">
            <input
              v-model="newChecklistItem"
              @keyup.enter="addChecklistItem"
              type="text"
              placeholder="Thêm mục kiểm tra (VD: Thạch dừa, Đá bi...)"
              class="flex-1 px-3.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold outline-none focus:border-brand-500"
            />
            <button type="button" @click="addChecklistItem" class="px-4 py-2 rounded-xl bg-brand-500 text-white font-bold text-xs">+ Thêm</button>
          </div>

          <div class="space-y-1.5 max-h-80 overflow-y-auto pr-1">
            <div
              v-for="(item, idx) in checklistList"
              :key="idx"
              draggable="true"
              @dragstart="onChecklistDragStart(idx)"
              @dragover.prevent="onChecklistDragOver(idx)"
              @drop.prevent="onChecklistDrop(idx)"
              @dragend="onChecklistDragEnd"
              :class="[
                'flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border text-sm font-bold transition select-none',
                dragOverChecklistIdx === idx && dragChecklistIdx !== idx
                  ? 'bg-brand-50 border-brand-400 ring-2 ring-brand-200'
                  : dragChecklistIdx === idx
                    ? 'bg-gray-100 border-gray-300 opacity-60'
                    : 'bg-gray-50 border-gray-100 hover:border-gray-200'
              ]"
            >
              <div class="flex items-center gap-1.5 flex-1 min-w-0">
                <span class="text-gray-400 cursor-grab active:cursor-grabbing px-1 text-base leading-none" title="Kéo để đổi thứ tự">⋮⋮</span>
                <span class="text-xs font-extrabold text-gray-400 w-5 text-right shrink-0">{{ idx + 1 }}.</span>
                <input
                  v-model="checklistList[idx]"
                  type="text"
                  class="flex-1 min-w-0 bg-transparent border border-transparent focus:bg-white focus:border-brand-300 rounded-lg px-2 py-1 text-sm font-bold text-gray-700 outline-none"
                />
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  @click="moveChecklistItem(idx, -1)"
                  :disabled="idx === 0"
                  title="Đưa lên trên"
                  class="w-7 h-7 rounded-lg bg-white border border-gray-200 text-gray-600 text-[11px] font-black hover:bg-brand-50 hover:text-brand-700 disabled:opacity-30"
                >
                  ▲
                </button>
                <button
                  type="button"
                  @click="moveChecklistItem(idx, 1)"
                  :disabled="idx === checklistList.length - 1"
                  title="Đưa xuống dưới"
                  class="w-7 h-7 rounded-lg bg-white border border-gray-200 text-gray-600 text-[11px] font-black hover:bg-brand-50 hover:text-brand-700 disabled:opacity-30"
                >
                  ▼
                </button>
                <button
                  type="button"
                  @click="checklistList.splice(idx, 1)"
                  title="Xóa mục này"
                  class="px-2 h-7 rounded-lg text-red-500 hover:bg-red-50 flex items-center justify-center"
                >
                  <X class="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <button
            @click="saveChecklistOnly"
            :disabled="isSavingSettings"
            class="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2"
          >
            <Save class="w-4 h-4 shrink-0" />
            <span>Lưu Danh Mục Checklist</span>
          </button>
        </div>

        <!-- Cấu hình Thưởng KPI (Chạy Đông & Topping) -->
        <div class="bg-white rounded-3xl p-5 sm:p-6 shadow-2xs border border-amber-200/80 space-y-4">
          <div>
            <h3 class="text-base sm:text-lg font-bold text-textmain inline-flex items-center gap-2">
              <Trophy class="w-5 h-5 text-amber-500 shrink-0" />
              <span>Cấu Hình Thưởng KPI (Chạy Đông &amp; Topping)</span>
            </h3>
            <p class="text-xs text-gray-500 font-medium mt-0.5">
              Tầng 1 thưởng chạy đông theo doanh thu riêng từng ca · Tầng 2 thưởng thẳng từng phần topping bán ra
            </p>
          </div>

          <div class="space-y-2">
            <label class="flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer">
              <input type="checkbox" v-model="kpiForm.enabled" class="rounded" />
              <span>Bật chương trình thưởng KPI &amp; hiển thị khen thưởng trên giao diện nhân viên</span>
            </label>
            <label class="flex items-center gap-2 text-xs font-semibold text-gray-600 cursor-pointer">
              <input type="checkbox" v-model="kpiForm.require_clean_shift" class="rounded" />
              <span>Yêu cầu ca không lệch két / lệch ly để tự động gợi ý thưởng</span>
            </label>
          </div>

          <div class="grid grid-cols-3 gap-2.5">
            <div>
              <label class="block text-[11px] font-bold text-gray-500 mb-1">Thưởng / Topping (₫)</label>
              <input v-model.number="kpiForm.topping_bonus_per_unit" type="number" min="0" step="100" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold text-sm" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-gray-500 mb-1">Thưởng Mốc 1 (₫)</label>
              <input v-model.number="kpiForm.tier1_bonus" type="number" min="0" step="1000" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold text-sm" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-gray-500 mb-1">Thưởng Mốc 2 (₫)</label>
              <input v-model.number="kpiForm.tier2_bonus" type="number" min="0" step="1000" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold text-sm" />
            </div>
          </div>

          <div v-if="branchList.length > 0" class="space-y-2.5 pt-2 border-t border-gray-100">
            <div class="text-[11px] font-bold uppercase text-gray-400">Mốc doanh thu riêng từng ca theo chi nhánh (VNĐ)</div>
            <div
              v-for="br in branchList"
              :key="'kpi-' + br.id"
              class="p-3 rounded-2xl bg-amber-50/40 border border-amber-100 space-y-2"
            >
              <div class="font-extrabold text-xs text-textmain">{{ br.code }} — {{ br.name }}</div>
              <div v-if="kpiForm.branch_targets[String(br.id)]" class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div>
                  <label class="block font-bold text-gray-500 mb-0.5">Sáng Mốc 1</label>
                  <input v-model.number="kpiForm.branch_targets[String(br.id)].morning_t1" type="number" min="0" step="10000" class="w-full px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg font-bold" />
                </div>
                <div>
                  <label class="block font-bold text-gray-500 mb-0.5">Sáng Mốc 2</label>
                  <input v-model.number="kpiForm.branch_targets[String(br.id)].morning_t2" type="number" min="0" step="10000" class="w-full px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg font-bold" />
                </div>
                <div>
                  <label class="block font-bold text-gray-500 mb-0.5">Chiều Mốc 1</label>
                  <input v-model.number="kpiForm.branch_targets[String(br.id)].afternoon_t1" type="number" min="0" step="10000" class="w-full px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg font-bold" />
                </div>
                <div>
                  <label class="block font-bold text-gray-500 mb-0.5">Chiều Mốc 2</label>
                  <input v-model.number="kpiForm.branch_targets[String(br.id)].afternoon_t2" type="number" min="0" step="10000" class="w-full px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg font-bold" />
                </div>
              </div>
            </div>
          </div>

          <div>
            <label class="block text-[11px] font-bold text-gray-500 mb-1">Ghi chú ngày Sale lớn (hiển thị cho nhân viên)</label>
            <input v-model="kpiForm.sale_day_note" type="text" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium" />
          </div>

          <button
            type="button"
            @click="saveKpiSettings"
            :disabled="isSavingKpi"
            class="w-full py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm shadow-sm disabled:opacity-60 inline-flex items-center justify-center gap-2"
          >
            <Save class="w-4 h-4 shrink-0" />
            <span>{{ isSavingKpi ? 'Đang lưu cấu hình KPI...' : 'Lưu Cấu Hình Thưởng KPI' }}</span>
          </button>
        </div>

        <!-- Đổi mật khẩu Chủ quán -->
        <div class="bg-white rounded-3xl p-5 sm:p-6 shadow-2xs border border-gray-100 space-y-3">
          <h3 class="text-base font-bold text-textmain inline-flex items-center gap-2">
            <KeyRound class="w-4 h-4 text-gray-600 shrink-0" />
            <span>Đổi Mật Khẩu Quản Trị (Chủ Quán)</span>
          </h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input v-model="pwForm.current_password" type="password" placeholder="Mật khẩu hiện tại..." class="px-3.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
            <input v-model="pwForm.new_password" type="password" placeholder="Mật khẩu mới (>= 4 ký tự)..." class="px-3.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
          </div>
          <button @click="changeAdminPassword" class="px-5 py-2 rounded-xl bg-gray-800 hover:bg-black text-white font-bold text-xs">
            Cập nhật mật khẩu
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Chi nhánh -->
    <div v-if="showBranchModal" class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div class="bg-white rounded-3xl w-full max-w-lg max-h-[92dvh] overflow-hidden flex flex-col shadow-2xl">
        <div class="px-5 py-4 border-b border-gray-100 flex justify-between items-center bg-surface">
          <h3 class="font-extrabold text-lg text-textmain">{{ branchForm.id ? 'Cập Nhật Chi Nhánh' : 'Thêm Chi Nhánh Mới' }}</h3>
          <button @click="showBranchModal = false" class="w-8 h-8 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center">
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="p-5 space-y-3.5 overflow-y-auto">
          <div class="grid grid-cols-3 gap-3">
            <div>
              <label class="block text-xs font-bold text-gray-500 mb-1">Mã CN *</label>
              <input v-model="branchForm.code" type="text" placeholder="CN1" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-black uppercase" />
            </div>
            <div class="col-span-2">
              <label class="block text-xs font-bold text-gray-500 mb-1">Tên Chi Nhánh *</label>
              <input v-model="branchForm.name" type="text" placeholder="CN1 - Phạm Hùng" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
            </div>
          </div>

          <div>
            <label class="block text-xs font-bold text-gray-500 mb-1">Địa chỉ</label>
            <input v-model="branchForm.address" type="text" placeholder="Đường Phạm Hùng..." class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium" />
          </div>

          <!-- GPS -->
          <div class="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 space-y-2.5">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-emerald-800 inline-flex items-center gap-1.5">
                <MapPin class="w-3.5 h-3.5 shrink-0" />
                <span>Tọa độ GPS chống chấm công từ xa</span>
              </span>
              <button type="button" @click="fillCurrentLocation" class="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold">
                Lấy vị trí hiện tại
              </button>
            </div>
            <div class="grid grid-cols-3 gap-2">
              <div>
                <label class="block text-[10px] font-bold text-gray-500">Vĩ độ (Lat)</label>
                <input v-model="branchForm.latitude" type="number" step="any" placeholder="10.7..." class="w-full px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-bold" />
              </div>
              <div>
                <label class="block text-[10px] font-bold text-gray-500">Kinh độ (Lng)</label>
                <input v-model="branchForm.longitude" type="number" step="any" placeholder="106.6..." class="w-full px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-bold" />
              </div>
              <div>
                <label class="block text-[10px] font-bold text-gray-500">Bán kính (m)</label>
                <input v-model.number="branchForm.geofence_radius_m" type="number" min="20" class="w-full px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-bold" />
              </div>
            </div>
            <label class="flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer">
              <input type="checkbox" v-model="branchForm.strict_geofence" class="rounded" />
              <span>Chặn không cho chấm công nếu ở ngoài bán kính (bỏ chọn = vẫn cho chấm nhưng gắn cờ đỏ)</span>
            </label>
          </div>

          <!-- VietQR riêng chi nhánh -->
          <div class="p-3.5 rounded-2xl bg-blue-50/60 border border-blue-100 space-y-2">
            <div class="text-xs font-bold text-blue-800 inline-flex items-center gap-1.5">
              <Landmark class="w-3.5 h-3.5 shrink-0" />
              <span>Tài khoản nhận VietQR riêng (Để trống nếu dùng chung)</span>
            </div>
            <select v-model="branchForm.bank_bin" @change="onBranchBankChange" class="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-bold">
              <option value="">-- Dùng chung hệ thống --</option>
              <option v-for="b in VIETQR_BANKS" :key="b.bin" :value="b.bin">{{ b.name }}</option>
            </select>
            <div class="grid grid-cols-2 gap-2">
              <input v-model="branchForm.account_no" type="text" placeholder="Số tài khoản..." class="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-bold" />
              <input v-model="branchForm.account_name" type="text" placeholder="CHU TAI KHOAN" class="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-bold uppercase" />
            </div>
          </div>

          <label class="flex items-center gap-2 text-xs font-bold text-gray-700">
            <input type="checkbox" v-model="branchForm.is_active" />
            <span>Chi nhánh đang hoạt động</span>
          </label>
        </div>

        <div class="p-4 border-t border-gray-100 bg-gray-50 flex justify-end gap-2">
          <button @click="showBranchModal = false" class="px-4 py-2 rounded-xl bg-white border border-gray-200 font-bold text-sm text-gray-600">Hủy</button>
          <button @click="saveBranch" class="px-5 py-2 rounded-xl bg-brand-500 text-white font-extrabold text-sm">Lưu Chi Nhánh</button>
        </div>
      </div>
    </div>

    <!-- Modal Khung Ca -->
    <div v-if="showShiftModal" class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div class="bg-white rounded-3xl w-full max-w-lg max-h-[92dvh] overflow-y-auto p-6 shadow-2xl space-y-4">
        <h3 class="font-extrabold text-lg text-textmain">{{ shiftForm.id ? 'Sửa Khung Ca' : 'Thêm Khung Ca Mới' }}</h3>
        <div class="grid grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-bold text-gray-500 mb-1">Mã ca</label>
            <input v-model="shiftForm.code" type="text" placeholder="S / C / T" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-black uppercase" />
          </div>
          <div class="col-span-2">
            <label class="block text-xs font-bold text-gray-500 mb-1">Tên ca *</label>
            <input v-model="shiftForm.name" type="text" placeholder="Ca Tối" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-gray-500 mb-1">Giờ bắt đầu mặc định *</label>
            <input v-model="shiftForm.start_time" type="time" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
          </div>
          <div>
            <label class="block text-xs font-bold text-gray-500 mb-1">Giờ kết thúc mặc định *</label>
            <input v-model="shiftForm.end_time" type="time" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-gray-500 mb-1">Số NV mặc định / ca</label>
            <input v-model.number="shiftForm.default_required_staff" type="number" min="1" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
          </div>
          <div>
            <label class="block text-xs font-bold text-gray-500 mb-1">Thứ tự hiển thị</label>
            <input v-model.number="shiftForm.sort_order" type="number" min="1" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
          </div>
        </div>

        <!-- Giờ riêng theo từng chi nhánh -->
        <div class="p-3.5 rounded-2xl bg-indigo-50/60 border border-indigo-200/80 space-y-2.5">
          <div>
            <div class="text-xs font-bold text-indigo-900 inline-flex items-center gap-1.5">
              <Clock class="w-3.5 h-3.5 shrink-0" />
              <span>Giờ riêng theo từng chi nhánh (Không bắt buộc)</span>
            </div>
            <p class="text-[11px] text-indigo-700/80 font-medium">Để trống nếu chi nhánh chạy theo khung giờ mặc định ở trên.</p>
          </div>
          <div
            v-for="br in branchList"
            :key="'bt-' + br.id"
            class="p-2.5 rounded-xl bg-white border border-indigo-100 space-y-1.5"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-extrabold text-textmain">{{ br.code }} — {{ br.name }}</span>
              <button
                type="button"
                @click="clearBranchShiftTime(br.id)"
                class="text-[11px] font-bold text-gray-500 hover:text-red-600"
              >
                Dùng mặc định
              </button>
            </div>
            <div v-if="shiftForm.branch_times && shiftForm.branch_times[br.id]" class="grid grid-cols-2 gap-2">
              <input v-model="shiftForm.branch_times[br.id].start_time" type="time" class="px-2.5 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs font-bold" />
              <input v-model="shiftForm.branch_times[br.id].end_time" type="time" class="px-2.5 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs font-bold" />
            </div>
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <button @click="showShiftModal = false" class="px-4 py-2 rounded-xl bg-gray-100 font-bold text-sm text-gray-600">Hủy</button>
          <button @click="saveShift" class="px-5 py-2 rounded-xl bg-brand-500 text-white font-extrabold text-sm">Lưu Khung Ca</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { MapPin, Banknote, Send, Save, ListChecks, X, KeyRound, Landmark, Clock, Trophy } from 'lucide-vue-next'
import { showToast, VIETQR_BANKS, getShiftTimeForBranch } from '../../utils/helpers'
import { adminFetch } from '../../utils/auth'
import { loadBranches } from '../../utils/branchStore'
import { getCurrentPositionSmart } from '../../utils/geolocation'

const branchList = ref([])
const shiftList = ref([])
const checklistList = ref([])
const newChecklistItem = ref('')
const dragChecklistIdx = ref(null)
const dragOverChecklistIdx = ref(null)

const settingsForm = ref({
  rate_probation: 17000,
  rate_official: 18000,
  rate_manager: 22000,
  probation_target_shifts: 7,
  shift_open_prep_minutes: 15,
  shift_grace_minutes: 15,
  cup_small_keywords: '700',
  cup_large_keywords: '1000',
  telegram_bot_token: '',
  telegram_chat_id: ''
})

const pwForm = ref({ current_password: '', new_password: '' })
const isSavingSettings = ref(false)
const isSavingKpi = ref(false)
const isTestingTg = ref(false)

const DEFAULT_KPI_TARGETS = { morning_t1: 250000, morning_t2: 350000, afternoon_t1: 350000, afternoon_t2: 450000 }
const kpiForm = ref({
  enabled: true,
  topping_bonus_per_unit: 500,
  tier1_bonus: 5000,
  tier2_bonus: 10000,
  require_clean_shift: true,
  branch_targets: {
    '1': { morning_t1: 250000, morning_t2: 350000, afternoon_t1: 500000, afternoon_t2: 650000 },
    '2': { morning_t1: 250000, morning_t2: 350000, afternoon_t1: 300000, afternoon_t2: 400000 }
  },
  default_targets: { ...DEFAULT_KPI_TARGETS },
  sale_day_note: 'Ngày chạy Sale lớn (VD: Mua 2 Tặng 1) áp dụng thưởng nóng riêng theo thông báo của chủ quán.'
})

const showBranchModal = ref(false)
const branchForm = ref({})

const showShiftModal = ref(false)
const shiftForm = ref({})

const fetchAll = async () => {
  const [bRes, sRes, stRes] = await Promise.all([
    adminFetch('/branches?include_inactive=1'),
    adminFetch('/branches/shift-templates?include_inactive=1'),
    adminFetch('/settings/admin')
  ])
  if (bRes.ok) branchList.value = await bRes.json()
  if (sRes.ok) shiftList.value = await sRes.json()
  if (stRes.ok) {
    const s = await stRes.json()
    settingsForm.value = {
      rate_probation: Number(s.rate_probation) || 17000,
      rate_official: Number(s.rate_official) || 18000,
      rate_manager: Number(s.rate_manager) || 22000,
      probation_target_shifts: Number(s.probation_target_shifts) || 7,
      shift_open_prep_minutes: s.shift_open_prep_minutes !== undefined && s.shift_open_prep_minutes !== '' ? Number(s.shift_open_prep_minutes) : 15,
      shift_grace_minutes: s.shift_grace_minutes !== undefined && s.shift_grace_minutes !== '' ? Number(s.shift_grace_minutes) : 15,
      cup_small_keywords: s.cup_small_keywords || '700',
      cup_large_keywords: s.cup_large_keywords || '1000',
      telegram_bot_token: s.telegram_bot_token || '',
      telegram_chat_id: s.telegram_chat_id || ''
    }
    try {
      checklistList.value = JSON.parse(s.checklist_items || '[]')
    } catch (e) {
      checklistList.value = []
    }
    let parsedKpi = null
    try {
      parsedKpi = s.kpi_rules ? (typeof s.kpi_rules === 'string' ? JSON.parse(s.kpi_rules) : s.kpi_rules) : null
    } catch (e) {
      parsedKpi = null
    }
    const mergedTargets = {
      '1': { morning_t1: 250000, morning_t2: 350000, afternoon_t1: 500000, afternoon_t2: 650000 },
      '2': { morning_t1: 250000, morning_t2: 350000, afternoon_t1: 300000, afternoon_t2: 400000 },
      ...(parsedKpi?.branch_targets || {})
    }
    for (const br of branchList.value) {
      const k = String(br.id)
      if (!mergedTargets[k]) mergedTargets[k] = { ...DEFAULT_KPI_TARGETS }
    }
    kpiForm.value = {
      enabled: parsedKpi?.enabled !== undefined ? Boolean(parsedKpi.enabled) : true,
      topping_bonus_per_unit: parsedKpi?.topping_bonus_per_unit !== undefined ? Number(parsedKpi.topping_bonus_per_unit) : 500,
      tier1_bonus: parsedKpi?.tier1_bonus !== undefined ? Number(parsedKpi.tier1_bonus) : 5000,
      tier2_bonus: parsedKpi?.tier2_bonus !== undefined ? Number(parsedKpi.tier2_bonus) : 10000,
      require_clean_shift: parsedKpi?.require_clean_shift !== undefined ? Boolean(parsedKpi.require_clean_shift) : true,
      branch_targets: mergedTargets,
      default_targets: parsedKpi?.default_targets ? { ...DEFAULT_KPI_TARGETS, ...parsedKpi.default_targets } : { ...DEFAULT_KPI_TARGETS },
      sale_day_note: parsedKpi?.sale_day_note || 'Ngày chạy Sale lớn (VD: Mua 2 Tặng 1) áp dụng thưởng nóng riêng theo thông báo của chủ quán.'
    }
  }
}

onMounted(fetchAll)

const openBranchModal = (br = null) => {
  if (br) {
    branchForm.value = {
      ...br,
      strict_geofence: Number(br.strict_geofence) === 1,
      is_active: Number(br.is_active) !== 0
    }
  } else {
    branchForm.value = {
      id: null, code: '', name: '', address: '',
      latitude: '', longitude: '', geofence_radius_m: 150, strict_geofence: false,
      bank_bin: '', bank_short_name: '', account_no: '', account_name: '', is_active: true
    }
  }
  showBranchModal.value = true
}

const onBranchBankChange = () => {
  const b = VIETQR_BANKS.find(x => x.bin === branchForm.value.bank_bin)
  branchForm.value.bank_short_name = b ? b.shortName : ''
}

const fillCurrentLocation = async () => {
  showToast('Đang lấy tọa độ GPS...', 'info', 2500)
  const result = await getCurrentPositionSmart()
  if (result.ok) {
    branchForm.value.latitude = Number(result.lat.toFixed(6))
    branchForm.value.longitude = Number(result.lng.toFixed(6))
    showToast(`Đã lấy tọa độ hiện tại (±${result.accuracy}m)!`)
  } else {
    showToast(result.message + (result.hint ? ` ${result.hint}` : ''), 'error', 5500)
  }
}

const saveBranch = async () => {
  onBranchBankChange()
  const url = branchForm.value.id ? `/branches/${branchForm.value.id}` : '/branches'
  const method = branchForm.value.id ? 'PUT' : 'POST'
  const res = await adminFetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(branchForm.value)
  })
  const data = await res.json()
  if (res.ok) {
    showToast(data.message || 'Đã lưu chi nhánh!')
    showBranchModal.value = false
    await fetchAll()
    await loadBranches(true)
  } else {
    showToast(data.error || 'Lỗi lưu chi nhánh', 'error')
  }
}

const openShiftModal = (tpl = null) => {
  const existingMap = tpl?.branch_times || {}
  const branchTimesDraft = {}
  for (const br of branchList.value) {
    const cur = existingMap[String(br.id)] || existingMap[br.id] || {}
    branchTimesDraft[br.id] = {
      start_time: cur.start_time || '',
      end_time: cur.end_time || ''
    }
  }
  shiftForm.value = tpl
    ? { ...tpl, is_active: Number(tpl.is_active) !== 0, branch_times: branchTimesDraft }
    : {
        id: null,
        code: '',
        name: '',
        start_time: '09:00',
        end_time: '14:30',
        default_required_staff: 1,
        sort_order: shiftList.value.length + 1,
        is_active: true,
        branch_times: branchTimesDraft
      }
  showShiftModal.value = true
}

const clearBranchShiftTime = (branchId) => {
  if (!shiftForm.value.branch_times) shiftForm.value.branch_times = {}
  shiftForm.value.branch_times[branchId] = { start_time: '', end_time: '' }
}

const saveShift = async () => {
  const cleanBranchTimes = {}
  for (const [brId, bt] of Object.entries(shiftForm.value.branch_times || {})) {
    const st = String(bt?.start_time || '').trim()
    const en = String(bt?.end_time || '').trim()
    if ((st && !en) || (!st && en)) {
      showToast('Vui lòng nhập đủ giờ bắt đầu & kết thúc cho chi nhánh hoặc bấm "Dùng mặc định"', 'warning')
      return
    }
    if (st && en) {
      cleanBranchTimes[brId] = { start_time: st, end_time: en }
    }
  }

  const url = shiftForm.value.id ? `/branches/shift-templates/${shiftForm.value.id}` : '/branches/shift-templates'
  const method = shiftForm.value.id ? 'PUT' : 'POST'
  const res = await adminFetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...shiftForm.value, branch_times: cleanBranchTimes })
  })
  const data = await res.json()
  if (res.ok) {
    showToast(data.message || 'Đã lưu khung ca!')
    showShiftModal.value = false
    await fetchAll()
    await loadBranches(true)
  } else {
    showToast(data.error || 'Lỗi lưu khung ca', 'error')
  }
}

const deactivateShift = async (tpl) => {
  if (!confirm(`Ẩn khung ca "${tpl.name}"?`)) return
  const res = await adminFetch(`/branches/shift-templates/${tpl.id}`, { method: 'DELETE' })
  if (res.ok) {
    showToast('Đã ẩn khung ca')
    await fetchAll()
    await loadBranches(true)
  }
}

const addChecklistItem = () => {
  const val = newChecklistItem.value.trim()
  if (!val) return
  checklistList.value.push(val)
  newChecklistItem.value = ''
}

const moveChecklistItem = (idx, delta) => {
  const target = idx + delta
  if (target < 0 || target >= checklistList.value.length) return
  const list = [...checklistList.value]
  const [moved] = list.splice(idx, 1)
  list.splice(target, 0, moved)
  checklistList.value = list
}

const onChecklistDragStart = (idx) => {
  dragChecklistIdx.value = idx
}

const onChecklistDragOver = (idx) => {
  dragOverChecklistIdx.value = idx
}

const onChecklistDrop = (targetIdx) => {
  const fromIdx = dragChecklistIdx.value
  if (fromIdx === null || fromIdx === targetIdx) {
    dragChecklistIdx.value = null
    dragOverChecklistIdx.value = null
    return
  }
  const list = [...checklistList.value]
  const [moved] = list.splice(fromIdx, 1)
  list.splice(targetIdx, 0, moved)
  checklistList.value = list
  dragChecklistIdx.value = null
  dragOverChecklistIdx.value = null
}

const onChecklistDragEnd = () => {
  dragChecklistIdx.value = null
  dragOverChecklistIdx.value = null
}

const saveSettings = async () => {
  isSavingSettings.value = true
  try {
    const res = await adminFetch('/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settingsForm.value)
    })
    if (res.ok) showToast('Đã lưu quy định & cấu hình Telegram!')
  } finally {
    isSavingSettings.value = false
  }
}

const saveKpiSettings = async () => {
  if (isSavingKpi.value) return
  isSavingKpi.value = true
  try {
    const res = await adminFetch('/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kpi_rules: kpiForm.value })
    })
    if (res.ok) showToast('Đã lưu cấu hình thưởng KPI thành công!')
    else showToast('Lỗi lưu cấu hình KPI', 'error')
  } finally {
    isSavingKpi.value = false
  }
}

const saveChecklistOnly = async () => {
  const cleaned = checklistList.value.map(s => String(s || '').trim()).filter(Boolean)
  checklistList.value = cleaned
  isSavingSettings.value = true
  try {
    const res = await adminFetch('/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ checklist_items: cleaned })
    })
    if (res.ok) showToast('Đã lưu danh mục & thứ tự kiểm tra nguyên liệu!')
  } finally {
    isSavingSettings.value = false
  }
}

const testTelegram = async () => {
  isTestingTg.value = true
  try {
    const res = await adminFetch('/branches/test-telegram', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        telegram_bot_token: settingsForm.value.telegram_bot_token,
        telegram_chat_id: settingsForm.value.telegram_chat_id
      })
    })
    const data = await res.json()
    if (res.ok) showToast(data.message)
    else showToast(data.error || 'Gửi thất bại', 'error')
  } finally {
    isTestingTg.value = false
  }
}

const changeAdminPassword = async () => {
  if (!pwForm.value.new_password || pwForm.value.new_password.length < 4) {
    showToast('Mật khẩu mới tối thiểu 4 ký tự', 'warning')
    return
  }
  const res = await adminFetch('/auth/change-admin-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(pwForm.value)
  })
  const data = await res.json()
  if (res.ok) {
    showToast(data.message)
    pwForm.value = { current_password: '', new_password: '' }
  } else {
    showToast(data.error || 'Đổi mật khẩu thất bại', 'error')
  }
}
</script>
