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
              <p class="text-xs text-gray-500 font-semibold mt-1">📍 {{ br.address || 'Chưa cập nhật địa chỉ' }}</p>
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
        <h3 class="text-lg font-extrabold text-textmain">💵 Quy Định Lương & Đối Soát Ca</h3>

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
          <div class="flex items-center justify-between">
            <label class="text-xs font-extrabold text-gray-700 uppercase">📨 Thông báo Telegram khi Mở/Đóng ca (Tùy chọn)</label>
            <button type="button" @click="testTelegram" :disabled="isTestingTg" class="text-xs font-bold text-blue-600 hover:underline">
              {{ isTestingTg ? 'Đang gửi...' : 'Gửi tin nhắn thử' }}
            </button>
          </div>
          <input v-model="settingsForm.telegram_bot_token" type="text" placeholder="Telegram Bot Token..." class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-medium text-xs" />
          <input v-model="settingsForm.telegram_chat_id" type="text" placeholder="Telegram Chat ID của Chủ quán..." class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-medium text-xs" />
        </div>

        <button
          @click="saveSettings"
          :disabled="isSavingSettings"
          class="w-full py-3 rounded-2xl bg-brand-500 hover:bg-brand-600 text-white font-extrabold text-sm shadow-sm disabled:opacity-60"
        >
          {{ isSavingSettings ? 'Đang lưu cấu hình...' : '💾 Lưu Quy Định & Telegram' }}
        </button>
      </div>

      <!-- Checklist Nguyên Liệu Đầu/Cuối Ca & Đổi Mật Khẩu -->
      <div class="space-y-5">
        <div class="bg-white rounded-3xl p-5 sm:p-6 shadow-2xs border border-gray-100 space-y-4">
          <div>
            <h3 class="text-lg font-extrabold text-textmain">📦 Danh Mục Check Nguyên Liệu Đầu / Cuối Ca</h3>
            <p class="text-xs text-gray-500 font-medium mt-0.5">Nhân viên sẽ tick Đủ / Sắp hết / Hết / Hư hỏng khi mở & đóng ca</p>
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

          <div class="space-y-1.5 max-h-60 overflow-y-auto pr-1">
            <div
              v-for="(item, idx) in checklistList"
              :key="idx"
              class="flex items-center justify-between px-3 py-2 rounded-xl bg-gray-50 border border-gray-100 text-sm font-bold"
            >
              <span class="text-gray-700">{{ idx + 1 }}. {{ item }}</span>
              <button type="button" @click="checklistList.splice(idx, 1)" class="text-red-500 text-xs font-bold px-2 hover:bg-red-50 rounded-lg">Xóa</button>
            </div>
          </div>

          <button
            @click="saveChecklistOnly"
            :disabled="isSavingSettings"
            class="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm"
          >
            💾 Lưu Danh Mục Checklist
          </button>
        </div>

        <!-- Đổi mật khẩu Chủ quán -->
        <div class="bg-white rounded-3xl p-5 sm:p-6 shadow-2xs border border-gray-100 space-y-3">
          <h3 class="text-base font-extrabold text-textmain">🔐 Đổi Mật Khẩu Quản Trị (Chủ Quán)</h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input v-model="pwForm.current_password" type="password" placeholder="Mật khẩu hiện tại..." class="px-3.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
            <input v-model="pwForm.new_password" type="password" placeholder="Mật khẩu mới (>= 4 ký tự)..." class="px-3.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
          </div>
          <button @click="changeAdminPassword" class="px-5 py-2 rounded-xl bg-gray-800 hover:bg-black text-white font-bold text-xs">
            Cập nhật mật khẩu
          </button>
        </div>

        <!-- Dọn dữ liệu test theo ngày -->
        <div class="bg-white rounded-3xl p-5 sm:p-6 shadow-2xs border border-red-200 space-y-3.5">
          <div>
            <h3 class="text-base font-extrabold text-red-700">🧹 Dọn Dữ Liệu Test Theo Ngày</h3>
            <p class="text-xs text-gray-500 font-medium mt-0.5">
              Xóa hóa đơn, chấm công, thu chi và lịch thử nghiệm; giữ nguyên nhân viên và cấu hình quán.
            </p>
          </div>

          <div class="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
            ✓ Giữ nguyên 100%: Danh sách Nhân viên, Chi nhánh, Khung ca, Thực đơn / BOM / Nguyên liệu và toàn bộ hóa đơn các ngày trước.
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div>
              <label class="block font-bold text-gray-600 mb-1">Ngày cần xóa</label>
              <input v-model="cleanupForm.target_date" type="date" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold" />
            </div>
            <div>
              <label class="block font-bold text-gray-600 mb-1">Đăng ký lịch rảnh</label>
              <select v-model="cleanupForm.availability_scope" class="w-full px-2.5 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold">
                <option value="all">Xóa tất cả lịch rảnh test</option>
                <option value="today">Chỉ gửi trong ngày chọn</option>
                <option value="none">Giữ nguyên</option>
              </select>
            </div>
            <div>
              <label class="block font-bold text-gray-600 mb-1">Lịch phân ca</label>
              <select v-model="cleanupForm.schedule_scope" class="w-full px-2.5 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold">
                <option value="all">Xóa tất cả lịch phân ca test</option>
                <option value="today">Chỉ lịch ngày chọn</option>
                <option value="none">Giữ nguyên</option>
              </select>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-bold text-gray-700 bg-gray-50 p-3 rounded-2xl border border-gray-200/80">
            <label class="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" v-model="cleanupForm.delete_orders" />
              <span>Hóa đơn bán hàng ngày chọn</span>
            </label>
            <label class="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" v-model="cleanupForm.delete_attendances" />
              <span>Chấm công & báo cáo ca ngày chọn</span>
            </label>
            <label class="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" v-model="cleanupForm.delete_cash_and_expenses" />
              <span>Thu chi & két tiền ngày chọn</span>
            </label>
            <label class="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" v-model="cleanupForm.delete_payroll" />
              <span>Thưởng/phạt & phiếu chi lương ngày chọn</span>
            </label>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              v-model="cleanupForm.password"
              type="password"
              placeholder="Mật khẩu Chủ quán..."
              class="px-3.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold"
            />
            <input
              v-model="cleanupForm.confirm_text"
              type="text"
              placeholder="Nhập chữ XOA để xác nhận..."
              class="px-3.5 py-2 bg-red-50/50 border border-red-200 rounded-xl text-sm font-black uppercase"
            />
          </div>

          <button
            @click="runCleanupTestData"
            :disabled="isCleaningUp"
            class="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-sm shadow-sm disabled:opacity-60"
          >
            {{ isCleaningUp ? 'Đang dọn dữ liệu test...' : '🧹 Xóa Dữ Liệu Test Đã Chọn' }}
          </button>

          <div v-if="cleanupResult" class="p-3 rounded-2xl bg-gray-50 border border-gray-200 text-xs font-semibold text-gray-700">
            Đã xóa: {{ cleanupResult.orders }} đơn hàng, {{ cleanupResult.attendances }} ca chấm công,
            {{ cleanupResult.availability }} đăng ký rảnh, {{ cleanupResult.schedules }} lịch phân ca,
            {{ cleanupResult.expenses }} khoản chi, {{ cleanupResult.daily_cash }} két ngày.
          </div>
        </div>
      </div>
    </div>

    <!-- Modal Chi nhánh -->
    <div v-if="showBranchModal" class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div class="bg-white rounded-3xl w-full max-w-lg max-h-[92dvh] overflow-hidden flex flex-col shadow-2xl">
        <div class="px-5 py-4 border-b border-gray-100 flex justify-between items-center bg-surface">
          <h3 class="font-extrabold text-lg text-textmain">{{ branchForm.id ? 'Cập Nhật Chi Nhánh' : 'Thêm Chi Nhánh Mới' }}</h3>
          <button @click="showBranchModal = false" class="w-8 h-8 rounded-full bg-gray-100 font-bold text-gray-500">✕</button>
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
              <span class="text-xs font-extrabold text-emerald-800">📍 Tọa độ GPS chống chấm công từ xa</span>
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
            <div class="text-xs font-extrabold text-blue-800">🏦 Tài khoản nhận VietQR riêng (Để trống nếu dùng chung)</div>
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
            <div class="text-xs font-extrabold text-indigo-900">🏪 Giờ riêng theo từng chi nhánh (Không bắt buộc)</div>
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
import { showToast, VIETQR_BANKS, getShiftTimeForBranch, getTodayVN } from '../../utils/helpers'
import { adminFetch } from '../../utils/auth'
import { loadBranches } from '../../utils/branchStore'

const branchList = ref([])
const shiftList = ref([])
const checklistList = ref([])
const newChecklistItem = ref('')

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
const cleanupForm = ref({
  target_date: getTodayVN(),
  delete_orders: true,
  delete_attendances: true,
  delete_cash_and_expenses: true,
  delete_payroll: true,
  availability_scope: 'all',
  schedule_scope: 'all',
  password: '',
  confirm_text: ''
})
const isCleaningUp = ref(false)
const cleanupResult = ref(null)
const isSavingSettings = ref(false)
const isTestingTg = ref(false)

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

const fillCurrentLocation = () => {
  if (!navigator.geolocation) {
    showToast('Trình duyệt không hỗ trợ lấy GPS', 'error')
    return
  }
  navigator.geolocation.getCurrentPosition(
    pos => {
      branchForm.value.latitude = Number(pos.coords.latitude.toFixed(6))
      branchForm.value.longitude = Number(pos.coords.longitude.toFixed(6))
      showToast('Đã lấy tọa độ hiện tại!')
    },
    err => showToast('Không thể lấy GPS: ' + err.message, 'error'),
    { enableHighAccuracy: true, timeout: 8000 }
  )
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

const saveChecklistOnly = async () => {
  isSavingSettings.value = true
  try {
    const res = await adminFetch('/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ checklist_items: checklistList.value })
    })
    if (res.ok) showToast('Đã lưu danh mục kiểm tra nguyên liệu!')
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

const runCleanupTestData = async () => {
  if (!cleanupForm.value.password) {
    showToast('Vui lòng nhập mật khẩu Chủ quán', 'warning')
    return
  }
  if (String(cleanupForm.value.confirm_text || '').trim().toUpperCase() !== 'XOA') {
    showToast('Vui lòng nhập chính xác chữ XOA để xác nhận', 'warning')
    return
  }
  isCleaningUp.value = true
  try {
    const res = await adminFetch('/settings/cleanup-test-data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cleanupForm.value)
    })
    const data = await res.json()
    if (res.ok) {
      cleanupResult.value = data.deleted
      cleanupForm.value.password = ''
      cleanupForm.value.confirm_text = ''
      showToast(data.message || 'Đã dọn dữ liệu test thành công!', 'success', 4500)
    } else {
      showToast(data.error || 'Dọn dữ liệu thất bại', 'error', 4000)
    }
  } finally {
    isCleaningUp.value = false
  }
}
</script>
