<template>
  <div class="space-y-5 pb-12">
    <!-- Banner Cảnh báo nhân viên đủ 7 buổi thử việc cần xét lên Chính thức -->
    <div v-if="promotionCandidates.length > 0" class="bg-gradient-to-r from-amber-50 to-emerald-50 border border-amber-200 rounded-3xl p-4 sm:p-5 space-y-3">
      <div class="flex items-center gap-2 text-amber-800 font-bold text-sm sm:text-base">
        <Award class="w-5 h-5 text-amber-600 shrink-0" />
        <span>Có {{ promotionCandidates.length }} nhân viên Thử việc đã đủ số buổi để xét thăng chức Chính thức!</span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div
          v-for="cand in promotionCandidates"
          :key="'promo-' + cand.id"
          class="bg-white p-3.5 rounded-2xl border border-amber-200/80 flex items-center justify-between gap-3 shadow-2xs"
        >
          <div>
            <div class="font-extrabold text-sm text-textmain">{{ cand.full_name }}</div>
            <div class="text-xs font-semibold text-gray-500">
              {{ cand.primary_branch_code }} · Đã làm <strong class="text-emerald-600">{{ cand.probation_shifts_completed }}/{{ cand.probation_target_shifts }} buổi</strong> (Hiện tại {{ formatPrice(cand.hourly_rate) }}/giờ)
            </div>
          </div>
          <button
            @click="promoteEmployee(cand)"
            class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shrink-0 transition"
          >
            Lên Chính Thức
          </button>
        </div>
      </div>
    </div>

    <!-- Header & Bộ lọc -->
    <div class="bg-white rounded-3xl p-4 sm:p-6 shadow-2xs border border-gray-100 space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 class="text-xl sm:text-2xl font-extrabold text-textmain">Quản Lý Nhân Viên</h2>
          <p class="text-xs sm:text-sm text-gray-500 font-medium mt-0.5">
            Nhân viên đăng nhập cổng chấm công & lịch làm bằng <strong>Số điện thoại + Mã PIN</strong> (mặc định 4 số cuối SĐT)
          </p>
        </div>
        <button
          @click="openModal()"
          class="bg-brand-500 text-white px-5 py-2.5 rounded-2xl font-extrabold text-sm hover:bg-brand-600 transition shadow-sm shrink-0"
        >
          + Thêm Nhân Viên
        </button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div class="relative">
          <Search class="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Tìm tên hoặc số điện thoại..."
            class="w-full pl-10 pr-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold outline-none focus:border-brand-500"
          />
        </div>
        <select v-model="filterBranch" class="px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-gray-700">
          <option value="all">Tất cả chi nhánh chính</option>
          <option v-for="b in branches" :key="b.id" :value="b.id">{{ b.name }}</option>
        </select>
        <select v-model="filterStatus" class="px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-gray-700">
          <option value="all">Tất cả trạng thái</option>
          <option value="probation">Đang thử việc</option>
          <option value="official">Chính thức</option>
          <option value="on_leave">Tạm nghỉ</option>
          <option value="resigned">Đã nghỉ làm</option>
        </select>
      </div>
    </div>

    <!-- Empty -->
    <div v-if="filteredEmployees.length === 0" class="bg-white rounded-3xl p-12 text-center border border-dashed border-gray-200 text-gray-400 font-bold">
      Chưa có nhân viên nào phù hợp bộ lọc.
    </div>

    <!-- Desktop Table -->
    <div v-else class="hidden lg:block bg-white rounded-3xl p-6 shadow-2xs border border-gray-100 overflow-x-auto">
      <table class="w-full text-left border-collapse">
        <thead>
          <tr class="text-xs font-extrabold uppercase tracking-wider text-gray-400 border-b border-gray-200">
            <th class="py-3.5 px-3">Nhân Viên</th>
            <th class="py-3.5 px-3">CN Chính</th>
            <th class="py-3.5 px-3">Chức Vụ</th>
            <th class="py-3.5 px-3">Trạng Thái & Thử Việc</th>
            <th class="py-3.5 px-3 text-right">Đơn Giá / Giờ</th>
            <th class="py-3.5 px-3">Tài Khoản Ngân Hàng</th>
            <th class="py-3.5 px-3 text-right">Thao Tác</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100 text-sm">
          <tr v-for="emp in filteredEmployees" :key="emp.id" class="hover:bg-gray-50/70 transition">
            <td class="py-3.5 px-3">
              <div class="font-bold text-textmain">{{ emp.full_name }}</div>
              <div class="text-xs text-gray-500 font-medium inline-flex items-center gap-1"><Phone class="w-3 h-3 text-gray-400" /> {{ emp.phone }}</div>
            </td>
            <td class="py-3.5 px-3">
              <span :class="['px-2.5 py-1 rounded-lg text-xs font-black text-white', emp.primary_branch_id === 1 ? 'bg-brand-500' : 'bg-indigo-600']">
                {{ emp.primary_branch_code || `CN${emp.primary_branch_id}` }}
              </span>
            </td>
            <td class="py-3.5 px-3">
              <span :class="['px-2.5 py-1 rounded-lg text-xs font-extrabold', emp.role === 'manager' ? 'bg-purple-100 text-purple-700' : 'bg-gray-100 text-gray-700']">
                {{ emp.role === 'manager' ? 'Quản lý' : 'Nhân viên' }}
              </span>
            </td>
            <td class="py-3.5 px-3">
              <span :class="['px-2.5 py-1 rounded-lg text-xs font-extrabold', statusBadgeClass(emp.employment_status)]">
                {{ statusLabel(emp.employment_status) }}
              </span>
              <div v-if="emp.employment_status === 'probation'" class="text-[11px] font-bold mt-1" :class="emp.needs_promotion_review ? 'text-emerald-600' : 'text-gray-500'">
                Thử việc: {{ emp.probation_shifts_completed }}/{{ emp.probation_target_shifts }} buổi
              </div>
              <div v-else class="text-[11px] text-gray-400 font-semibold mt-1">
                Tổng {{ emp.total_shifts_completed }} ca đã làm
              </div>
            </td>
            <td class="py-3.5 px-3 text-right font-black text-brand-600">
              {{ formatPrice(emp.hourly_rate) }}
            </td>
            <td class="py-3.5 px-3 text-xs">
              <div v-if="emp.bank_account_no" class="font-bold text-gray-700">
                {{ emp.bank_short_name }} · {{ emp.bank_account_no }}
                <div class="text-[11px] text-gray-400 uppercase">{{ emp.bank_account_name }}</div>
              </div>
              <span v-else class="text-gray-400 italic">Chưa có STK</span>
            </td>
            <td class="py-3.5 px-3 text-right space-x-1.5 whitespace-nowrap">
              <button
                @click="openWarningModal(emp)"
                class="px-2.5 py-1.5 bg-amber-50 text-amber-700 font-semibold text-xs rounded-xl hover:bg-amber-100 inline-flex items-center gap-1"
                title="Gửi biên bản cảnh báo / phạt"
              >
                <AlertTriangle class="w-3.5 h-3.5" />
                <span>Biên bản</span>
              </button>
              <button
                v-if="emp.employment_status === 'probation'"
                @click="promoteEmployee(emp)"
                :disabled="promotingId === emp.id"
                class="px-2.5 py-1.5 bg-emerald-50 text-emerald-700 font-semibold text-xs rounded-xl hover:bg-emerald-100 disabled:opacity-50"
              >
                Lên CT
              </button>
              <button @click="openModal(emp)" class="px-3 py-1.5 bg-blue-50 text-blue-600 font-semibold text-xs rounded-xl hover:bg-blue-100">Sửa</button>
              <button @click="deleteEmployee(emp)" :disabled="deletingEmpId === emp.id" class="px-2.5 py-1.5 bg-red-50 text-red-500 font-semibold text-xs rounded-xl hover:bg-red-100 disabled:opacity-50">Xóa</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Mobile Cards -->
    <div v-if="filteredEmployees.length > 0" class="lg:hidden grid grid-cols-1 gap-3">
      <div v-for="emp in filteredEmployees" :key="'mob-' + emp.id" class="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100 space-y-2.5">
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="flex items-center gap-2">
              <span :class="['px-2 py-0.5 rounded text-[10px] font-bold text-white', emp.primary_branch_id === 1 ? 'bg-brand-500' : 'bg-indigo-600']">
                {{ emp.primary_branch_code }}
              </span>
              <h3 class="font-bold text-base text-textmain">{{ emp.full_name }}</h3>
            </div>
            <div class="text-xs text-gray-500 font-medium mt-0.5 inline-flex items-center gap-1"><Phone class="w-3 h-3 text-gray-400" /> {{ emp.phone }} · {{ emp.role === 'manager' ? 'Quản lý' : 'Nhân viên' }}</div>
          </div>
          <span :class="['px-2.5 py-1 rounded-lg text-xs font-bold', statusBadgeClass(emp.employment_status)]">
            {{ statusLabel(emp.employment_status) }}
          </span>
        </div>

        <div class="flex items-center justify-between text-xs pt-2 border-t border-gray-100">
          <span class="font-bold text-brand-600 tabular-nums">{{ formatPrice(emp.hourly_rate) }}/giờ</span>
          <span v-if="emp.employment_status === 'probation'" class="font-semibold text-amber-700">
            Thử việc: {{ emp.probation_shifts_completed }}/{{ emp.probation_target_shifts }} buổi
          </span>
          <span v-else class="text-gray-400 font-medium">{{ emp.bank_short_name }} {{ emp.bank_account_no }}</span>
        </div>

        <div class="flex flex-wrap justify-end gap-2 pt-1">
          <button @click="openWarningModal(emp)" class="px-3 py-1.5 bg-amber-50 text-amber-700 font-semibold text-xs rounded-xl inline-flex items-center gap-1">
            <AlertTriangle class="w-3.5 h-3.5" />
            <span>Biên bản</span>
          </button>
          <button v-if="emp.employment_status === 'probation'" @click="promoteEmployee(emp)" :disabled="promotingId === emp.id" class="px-3 py-1.5 bg-emerald-50 text-emerald-700 font-semibold text-xs rounded-xl disabled:opacity-50">Lên Chính thức</button>
          <button @click="openModal(emp)" class="px-3.5 py-1.5 bg-blue-50 text-blue-600 font-semibold text-xs rounded-xl">Sửa</button>
          <button @click="deleteEmployee(emp)" :disabled="deletingEmpId === emp.id" class="px-3 py-1.5 bg-red-50 text-red-500 font-semibold text-xs rounded-xl disabled:opacity-50">Xóa</button>
        </div>
      </div>
    </div>

    <!-- Modal Thêm / Sửa Nhân Viên -->
    <div v-if="showModal" class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
      <div class="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-xl max-h-[92dvh] overflow-hidden flex flex-col shadow-2xl">
        <div class="px-5 py-4 border-b border-gray-100 flex justify-between items-center bg-surface shrink-0">
          <h3 class="font-bold text-lg text-textmain">{{ form.id ? 'Cập Nhật Nhân Viên' : 'Thêm Nhân Viên Mới' }}</h3>
          <button @click="showModal = false" class="w-8 h-8 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center">
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="p-5 space-y-3.5 overflow-y-auto">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Họ và tên *</label>
              <input v-model="form.full_name" type="text" placeholder="Nguyễn Văn A" class="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold outline-none focus:border-brand-500" />
            </div>
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Số điện thoại (Tên ĐN) *</label>
              <input v-model="form.phone" type="tel" placeholder="0901234567" class="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold outline-none focus:border-brand-500" />
            </div>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Chi nhánh chính</label>
              <select v-model="form.primary_branch_id" class="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold">
                <option v-for="b in branches" :key="b.id" :value="b.id">{{ b.code }} - {{ b.name }}</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Chức vụ</label>
              <select v-model="form.role" @change="applySuggestedRate" class="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold">
                <option value="staff">Nhân viên</option>
                <option value="manager">Quản lý</option>
              </select>
            </div>
            <div class="col-span-2 sm:col-span-1">
              <label class="block text-xs font-bold text-gray-600 mb-1">Tình trạng</label>
              <select v-model="form.employment_status" @change="applySuggestedRate" class="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold">
                <option value="probation">Thử việc</option>
                <option value="official">Chính thức</option>
                <option value="on_leave">Tạm nghỉ</option>
                <option value="resigned">Nghỉ làm</option>
              </select>
            </div>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Đơn giá lương (đ/giờ)</label>
              <input v-model.number="form.hourly_rate" type="number" class="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-black text-brand-600" />
            </div>
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Mục tiêu thử việc (buổi)</label>
              <input v-model.number="form.probation_target_shifts" type="number" min="1" class="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
            </div>
            <div class="col-span-2 sm:col-span-1">
              <label class="block text-xs font-bold text-gray-600 mb-1">
                {{ form.id ? 'Đặt lại Mã PIN (Để trống nếu giữ)' : 'Mã PIN (Mặc định 4 số cuối SĐT)' }}
              </label>
              <input v-model="form.pin_input" type="text" placeholder="4-8 số..." class="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
            </div>
          </div>

          <!-- Thông tin ngân hàng trả lương VietQR -->
          <div class="p-3.5 rounded-2xl bg-blue-50/60 border border-blue-100 space-y-2.5">
            <div class="text-xs font-bold text-blue-800 inline-flex items-center gap-1.5">
              <Landmark class="w-4 h-4 shrink-0" />
              <span>Số Tài Khoản Ngân Hàng (Dùng tạo mã VietQR trả lương)</span>
            </div>
            <select v-model="form.bank_bin" @change="onBankChange" class="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-bold">
              <option value="">-- Chọn ngân hàng --</option>
              <option v-for="b in VIETQR_BANKS" :key="b.bin" :value="b.bin">{{ b.name }}</option>
            </select>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input v-model="form.bank_account_no" type="text" placeholder="Số tài khoản..." class="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-bold" />
              <input v-model="form.bank_account_name" type="text" placeholder="TÊN CHỦ TK (KHÔNG DẤU)" class="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-bold uppercase" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Ngày vào làm</label>
              <input v-model="form.start_date" type="date" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
            </div>
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Ghi chú</label>
              <input v-model="form.notes" type="text" placeholder="VD: Sinh viên trường ĐH..." class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium" />
            </div>
          </div>
        </div>

        <div class="p-4 border-t border-gray-100 bg-gray-50 flex justify-end gap-2 shrink-0">
          <button @click="showModal = false" class="px-4 py-2.5 rounded-xl bg-white border border-gray-200 font-bold text-sm text-gray-600">Hủy</button>
          <button @click="saveEmployee" :disabled="isSaving" class="px-5 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-extrabold text-sm">
            {{ isSaving ? 'Đang lưu...' : 'Lưu Nhân Viên' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Section Lịch Sử Biên Bản Cảnh Báo / Phạt -->
    <div class="bg-white rounded-3xl p-4 sm:p-6 shadow-2xs border border-gray-100 space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 class="font-bold text-lg text-textmain inline-flex items-center gap-2">
            <AlertTriangle class="w-5 h-5 text-amber-600 shrink-0" />
            <span>Lịch Sử Biên Bản Cảnh Báo &amp; Phạt</span>
          </h3>
          <p class="text-xs text-gray-500 font-semibold">Theo dõi trạng thái nhân viên đã đọc và tự động trừ phạt vào bảng lương</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <select v-model="warningFilterEmp" class="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold">
            <option value="all">Tất cả nhân viên</option>
            <option v-for="e in employees" :key="'wf-'+e.id" :value="e.id">{{ e.full_name }}</option>
          </select>
          <button
            type="button"
            @click="openWarningModal(employees[0] || null)"
            class="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-xs shadow-2xs"
          >
            + Lập Biên Bản Mới
          </button>
        </div>
      </div>

      <div v-if="filteredWarnings.length === 0" class="py-8 text-center text-sm text-gray-400 font-semibold">
        Chưa có biên bản cảnh báo / phạt nào.
      </div>
      <div v-else class="space-y-2.5">
        <div
          v-for="w in filteredWarnings"
          :key="'adm-w-' + w.id"
          class="p-3.5 rounded-2xl border border-gray-200 bg-gray-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div class="space-y-1 min-w-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <span :class="['px-2 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1', w.severity === 'fine' ? 'bg-red-600 text-white' : 'bg-amber-500 text-white']">
                <ShieldAlert v-if="w.severity === 'fine'" class="w-3 h-3" />
                <AlertTriangle v-else class="w-3 h-3" />
                <span>{{ w.severity === 'fine' ? 'Phạt' : 'Cảnh báo' }}</span>
              </span>
              <span class="font-bold text-sm text-gray-900">{{ w.employee_name }}</span>
              <span v-if="w.branch_code" class="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[11px] font-semibold">{{ w.branch_code }}</span>
              <span class="text-xs font-medium text-gray-500">{{ warningCategoryLabel(w.category) }} · {{ w.incident_date }}</span>
              <span v-if="w.acknowledged_at" class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-semibold inline-flex items-center gap-1">
                <CheckCircle2 class="w-3 h-3" />
                <span>NV đã xác nhận ({{ w.acknowledged_at.slice(0, 16) }})</span>
              </span>
              <span v-else class="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[11px] font-semibold inline-flex items-center gap-1">
                <Clock class="w-3 h-3" />
                <span>Chưa xác nhận</span>
              </span>
            </div>
            <div class="font-bold text-sm text-gray-800">{{ w.title }}</div>
            <p v-if="w.description" class="text-xs text-gray-600">{{ w.description }}</p>
            <div v-if="w.employee_reply" class="text-xs text-sky-700 italic inline-flex items-center gap-1">
              <MessageSquare class="w-3.5 h-3.5 shrink-0" />
              <span>NV phản hồi: "{{ w.employee_reply }}"</span>
            </div>
          </div>

          <div class="flex items-center gap-3 shrink-0 self-end sm:self-center">
            <div v-if="w.severity === 'fine' && w.fine_amount > 0" class="text-right">
              <div class="font-black text-sm text-red-600">-{{ formatPrice(w.fine_amount) }}</div>
              <div class="text-[10px] font-semibold text-gray-400">{{ w.payroll_adjustment_id ? 'Đã gắn bảng lương' : 'Không trừ lương' }}</div>
            </div>
            <button
              type="button"
              @click="deleteWarning(w)"
              :disabled="deletingWarningId === w.id"
              class="px-3 py-1.5 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 font-bold text-xs disabled:opacity-50"
            >
              {{ deletingWarningId === w.id ? 'Đang xóa...' : 'Xóa' }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Modal Lập Biên Bản Cảnh Báo / Phạt -->
    <div v-if="showWarningModal" class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
      <div class="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-lg max-h-[92dvh] overflow-hidden flex flex-col shadow-2xl">
        <div class="px-5 py-4 border-b border-gray-100 flex justify-between items-center bg-amber-50 shrink-0">
          <h3 class="font-bold text-lg text-amber-900 inline-flex items-center gap-2">
            <AlertTriangle class="w-5 h-5 text-amber-600 shrink-0" />
            <span>Lập Biên Bản Cảnh Báo / Phạt</span>
          </h3>
          <button @click="showWarningModal = false" class="w-8 h-8 rounded-full bg-white text-gray-500 flex items-center justify-center">
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="p-5 space-y-3.5 overflow-y-auto text-sm">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Nhân viên *</label>
              <select v-model="warningForm.employee_id" class="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-bold">
                <option v-for="e in employees" :key="'wm-'+e.id" :value="e.id">{{ e.full_name }} ({{ e.primary_branch_code }})</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Chi nhánh xảy ra sự việc</label>
              <select v-model="warningForm.branch_id" class="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-bold">
                <option v-for="b in branches" :key="'wb-'+b.id" :value="b.id">{{ b.code }} - {{ b.name }}</option>
              </select>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Mức độ</label>
              <select v-model="warningForm.severity" class="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-semibold">
                <option value="warning">Cảnh báo</option>
                <option value="fine">Biên bản phạt</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Phân loại</label>
              <select v-model="warningForm.category" class="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-bold">
                <option value="formula">Quên công thức / Pha sai</option>
                <option value="shift_mismatch">Lệch két / Lệch ly</option>
                <option value="lateness">Đi trễ / Bỏ ca</option>
                <option value="hygiene">Vệ sinh / Thái độ</option>
                <option value="general">Lưu ý khác</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Ngày sự việc</label>
              <input v-model="warningForm.incident_date" type="date" class="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-bold" />
            </div>
          </div>

          <div>
            <label class="block text-xs font-bold text-gray-600 mb-1">Tiêu đề biên bản *</label>
            <input v-model="warningForm.title" type="text" placeholder="VD: Quên cho topping trân châu / Lệch két 50k..." class="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-bold" />
          </div>

          <div>
            <label class="block text-xs font-bold text-gray-600 mb-1">Mô tả chi tiết &amp; Hướng khắc phục</label>
            <textarea v-model="warningForm.description" rows="3" placeholder="Ghi rõ ca nào, đơn nào hoặc lỗi cần rút kinh nghiệm..." class="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl font-medium"></textarea>
          </div>

          <div v-if="warningForm.severity === 'fine'" class="p-3.5 rounded-2xl bg-red-50 border border-red-200 space-y-2.5">
            <div>
              <label class="block text-xs font-bold text-red-800 mb-1">Số tiền phạt (VNĐ)</label>
              <input v-model.number="warningForm.fine_amount" type="number" min="0" step="10000" placeholder="VD: 50000" class="w-full px-3.5 py-2 bg-white border border-red-200 rounded-xl font-black text-red-700" />
            </div>
            <label class="flex items-center gap-2 text-xs font-bold text-red-800 cursor-pointer">
              <input type="checkbox" v-model="warningForm.auto_deduct_payroll" class="rounded" />
              <span>Tự động tạo khoản khấu trừ tương ứng vào bảng lương</span>
            </label>
          </div>
        </div>

        <div class="p-4 border-t border-gray-100 bg-gray-50 flex justify-end gap-2 shrink-0">
          <button @click="showWarningModal = false" class="px-4 py-2.5 rounded-xl bg-white border border-gray-200 font-bold text-sm text-gray-600">Hủy</button>
          <button @click="saveWarning" :disabled="isSavingWarning" class="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-sm disabled:opacity-50">
            {{ isSavingWarning ? 'Đang gửi...' : 'Gửi Biên Bản & Telegram' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { Award, Search, Phone, AlertTriangle, X, Landmark, ShieldAlert, CheckCircle2, Clock, MessageSquare } from 'lucide-vue-next'
import { formatPrice, removeAccents, showToast, getTodayVN, VIETQR_BANKS } from '../../utils/helpers'
import { adminFetch } from '../../utils/auth'
import { branches, loadBranches } from '../../utils/branchStore'

const employees = ref([])
const ratesConfig = ref({ rate_probation: 17000, rate_official: 18000, rate_manager: 22000, probation_target_shifts: 7 })
const searchQuery = ref('')
const filterBranch = ref('all')
const filterStatus = ref('all')

const showModal = ref(false)
const isSaving = ref(false)
const promotingId = ref(null)
const deletingEmpId = ref(null)
const form = ref({})

// Warnings state
const warnings = ref([])
const warningFilterEmp = ref('all')
const showWarningModal = ref(false)
const isSavingWarning = ref(false)
const deletingWarningId = ref(null)
const warningForm = ref({
  employee_id: '',
  branch_id: 1,
  category: 'formula',
  severity: 'warning',
  title: '',
  description: '',
  incident_date: getTodayVN(),
  fine_amount: 0,
  auto_deduct_payroll: true
})

const filteredWarnings = computed(() => {
  if (warningFilterEmp.value === 'all') return warnings.value
  return warnings.value.filter(w => Number(w.employee_id) === Number(warningFilterEmp.value))
})

const warningCategoryLabel = (cat) => ({
  formula: 'Quên công thức / Pha sai',
  shift_mismatch: 'Lệch két / Lệch ly',
  lateness: 'Đi trễ / Bỏ ca',
  hygiene: 'Vệ sinh / Thái độ',
  general: 'Lưu ý khác'
}[cat] || cat || 'Lưu ý khác')

const promotionCandidates = computed(() => employees.value.filter(e => e.needs_promotion_review))

const filteredEmployees = computed(() => {
  const q = removeAccents(searchQuery.value)
  return employees.value.filter(e => {
    if (filterBranch.value !== 'all' && Number(e.primary_branch_id) !== Number(filterBranch.value)) return false
    if (filterStatus.value !== 'all' && e.employment_status !== filterStatus.value) return false
    if (q && !removeAccents(e.full_name).includes(q) && !String(e.phone).includes(q)) return false
    return true
  })
})

const statusLabel = (st) => ({
  probation: 'Thử việc',
  official: 'Chính thức',
  on_leave: 'Tạm nghỉ',
  resigned: 'Nghỉ làm'
}[st] || st)

const statusBadgeClass = (st) => ({
  probation: 'bg-amber-100 text-amber-800',
  official: 'bg-emerald-100 text-emerald-700',
  on_leave: 'bg-blue-100 text-blue-700',
  resigned: 'bg-gray-200 text-gray-600'
}[st] || 'bg-gray-100 text-gray-600')

const fetchData = async () => {
  await loadBranches()
  const [empRes, setRes, warnRes] = await Promise.all([
    adminFetch('/employees'),
    adminFetch('/settings/admin'),
    adminFetch('/warnings').catch(() => null)
  ])
  if (empRes.ok) employees.value = await empRes.json()
  if (warnRes && warnRes.ok) warnings.value = await warnRes.json()
  if (setRes.ok) {
    const s = await setRes.json()
    ratesConfig.value = {
      rate_probation: Number(s.rate_probation) || 17000,
      rate_official: Number(s.rate_official) || 18000,
      rate_manager: Number(s.rate_manager) || 22000,
      probation_target_shifts: Number(s.probation_target_shifts) || 7
    }
  }
}

onMounted(fetchData)

const applySuggestedRate = () => {
  if (form.value.role === 'manager') {
    form.value.hourly_rate = ratesConfig.value.rate_manager
  } else if (form.value.employment_status === 'probation') {
    form.value.hourly_rate = ratesConfig.value.rate_probation
  } else {
    form.value.hourly_rate = ratesConfig.value.rate_official
  }
}

const onBankChange = () => {
  const b = VIETQR_BANKS.find(x => x.bin === form.value.bank_bin)
  form.value.bank_short_name = b ? b.shortName : ''
}

const openModal = (emp = null) => {
  if (emp) {
    form.value = {
      ...emp,
      pin_input: ''
    }
  } else {
    form.value = {
      id: null,
      full_name: '',
      phone: '',
      pin_input: '',
      primary_branch_id: branches.value[0]?.id || 1,
      role: 'staff',
      employment_status: 'probation',
      hourly_rate: ratesConfig.value.rate_probation,
      probation_target_shifts: ratesConfig.value.probation_target_shifts,
      bank_bin: '',
      bank_short_name: '',
      bank_account_no: '',
      bank_account_name: '',
      start_date: getTodayVN(),
      notes: ''
    }
  }
  showModal.value = true
}

const saveEmployee = async () => {
  if (!form.value.full_name || !form.value.phone) {
    showToast('Vui lòng nhập Tên và Số điện thoại', 'warning')
    return
  }
  onBankChange()
  isSaving.value = true
  try {
    const payload = { ...form.value }
    if (form.value.id) {
      if (form.value.pin_input) payload.new_pin = form.value.pin_input
    } else {
      if (form.value.pin_input) payload.pin = form.value.pin_input
    }
    const url = form.value.id ? `/employees/${form.value.id}` : '/employees'
    const method = form.value.id ? 'PUT' : 'POST'
    const res = await adminFetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    const data = await res.json()
    if (res.ok) {
      showToast(data.message || 'Đã lưu thông tin nhân viên!')
      showModal.value = false
      await fetchData()
    } else {
      showToast(data.error || 'Lỗi lưu nhân viên', 'error')
    }
  } finally {
    isSaving.value = false
  }
}

const promoteEmployee = async (emp) => {
  if (promotingId.value) return
  const nextRate = emp.role === 'manager' ? ratesConfig.value.rate_manager : ratesConfig.value.rate_official
  if (!confirm(`Thăng chức "${emp.full_name}" lên Chính thức (${formatPrice(nextRate)}/giờ)?`)) return
  promotingId.value = emp.id
  try {
    const res = await adminFetch(`/employees/${emp.id}/promote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hourly_rate: nextRate })
    })
    const data = await res.json()
    if (res.ok) {
      showToast(data.message)
      await fetchData()
    } else {
      showToast(data.error || 'Thăng chức thất bại', 'error')
    }
  } finally {
    promotingId.value = null
  }
}

const deleteEmployee = async (emp) => {
  if (deletingEmpId.value) return
  if (!confirm(`Xóa / Nghỉ việc đối với "${emp.full_name}"?`)) return
  deletingEmpId.value = emp.id
  try {
    const res = await adminFetch(`/employees/${emp.id}`, { method: 'DELETE' })
    const data = await res.json()
    if (res.ok) {
      showToast(data.message)
      await fetchData()
    }
  } finally {
    deletingEmpId.value = null
  }
}

const openWarningModal = (emp = null) => {
  const target = emp || employees.value[0]
  warningForm.value = {
    employee_id: target?.id || '',
    branch_id: target?.primary_branch_id || branches.value[0]?.id || 1,
    category: 'formula',
    severity: 'warning',
    title: '',
    description: '',
    incident_date: getTodayVN(),
    fine_amount: 0,
    auto_deduct_payroll: true
  }
  showWarningModal.value = true
}

const saveWarning = async () => {
  if (isSavingWarning.value) return
  if (!warningForm.value.employee_id || !String(warningForm.value.title || '').trim()) {
    showToast('Vui lòng chọn nhân viên và nhập tiêu đề biên bản', 'warning')
    return
  }
  isSavingWarning.value = true
  try {
    const res = await adminFetch('/warnings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(warningForm.value)
    })
    const data = await res.json()
    if (res.ok) {
      showToast(data.message || 'Đã gửi biên bản!')
      showWarningModal.value = false
      await fetchData()
    } else {
      showToast(data.error || 'Lỗi lập biên bản', 'error')
    }
  } finally {
    isSavingWarning.value = false
  }
}

const deleteWarning = async (w) => {
  if (deletingWarningId.value) return
  if (!confirm(`Xóa biên bản "${w.title}"? (Khoản khấu trừ lương liên kết nếu có cũng sẽ bị hủy)`)) return
  deletingWarningId.value = w.id
  try {
    const res = await adminFetch(`/warnings/${w.id}`, { method: 'DELETE' })
    const data = await res.json()
    if (res.ok) {
      showToast(data.message || 'Đã xóa biên bản')
      await fetchData()
    } else {
      showToast(data.error || 'Lỗi xóa biên bản', 'error')
    }
  } finally {
    deletingWarningId.value = null
  }
}
</script>
