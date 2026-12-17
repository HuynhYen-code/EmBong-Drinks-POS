<template>
  <div class="flex h-screen w-full bg-surface text-textmain font-sans overflow-hidden">
    <!-- Mobile Sidebar Overlay -->
    <div v-if="isSidebarOpen" @click="isSidebarOpen = false" class="fixed inset-0 bg-black/50 backdrop-blur-xs z-40 lg:hidden"></div>

    <!-- Sidebar -->
    <aside :class="[
        'fixed lg:static inset-y-0 left-0 w-72 bg-white border-r border-gray-200 flex flex-col z-50 shadow-lg lg:shadow-xs transition-transform duration-300 ease-in-out',
        isSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
      ]">
      <div class="px-6 py-5 border-b border-gray-100 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <img src="/logo.jpg" alt="Em Bông" class="h-12 w-auto object-contain rounded-xl" />
          <div>
            <div class="font-extrabold text-brand-600 text-base leading-tight">Em Bông</div>
            <div class="text-[11px] font-bold text-gray-400">Chủ Quán · Đa Chi Nhánh</div>
          </div>
        </div>
        <button @click="isSidebarOpen = false" class="lg:hidden w-8 h-8 rounded-lg bg-gray-100 text-gray-500 flex items-center justify-center hover:bg-gray-200 transition">
          <X class="w-4 h-4" />
        </button>
      </div>

      <nav class="flex-1 p-3.5 space-y-5 overflow-y-auto">
        <div v-for="group in navGroups" :key="group.title" class="space-y-1">
          <div class="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
            {{ group.title }}
          </div>
          <router-link
            v-for="nav in group.items"
            :key="nav.to"
            @click="isSidebarOpen = false"
            :to="nav.to"
            class="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-gray-600 hover:bg-brand-50 hover:text-brand-700 font-semibold text-sm transition-all"
            active-class="bg-brand-50 text-brand-700 border border-brand-200/80 shadow-2xs"
          >
            <component :is="nav.icon" class="w-4 h-4 shrink-0" />
            <span class="truncate">{{ nav.label }}</span>
          </router-link>
        </div>

        <div class="pt-4 border-t border-gray-100 space-y-2">
          <router-link
            to="/pos"
            class="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-500 text-white hover:bg-brand-600 font-semibold text-sm shadow-sm transition-all"
          >
            <Store class="w-4 h-4 shrink-0" />
            <span>Màn Hình Bán Hàng (POS)</span>
          </router-link>
        </div>
      </nav>
    </aside>

    <!-- Main Content -->
    <div class="flex-1 flex flex-col h-full min-w-0 overflow-hidden relative">
      <header class="min-h-16 py-2 bg-white border-b border-gray-200 flex flex-wrap items-center justify-between px-4 lg:px-8 shadow-2xs shrink-0 gap-2">
        <div class="flex items-center gap-2.5 min-w-0">
          <button @click="isSidebarOpen = true" class="p-2 lg:hidden text-gray-600 hover:bg-gray-100 rounded-xl shrink-0">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"></path></svg>
          </button>
          <h1 class="text-base sm:text-xl font-extrabold text-textmain truncate">{{ currentPageTitle }}</h1>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <!-- Bộ chọn Chi Nhánh toàn cục cho các trang vận hành -->
          <div v-if="showBranchSwitcher" class="flex items-center bg-gray-100 p-1 rounded-xl border border-gray-200/80">
            <button
              type="button"
              @click="setAdminBranch('all')"
              :class="[
                'px-2.5 py-1 rounded-lg text-xs font-extrabold transition',
                selectedAdminBranchId === 'all' ? 'bg-white text-brand-700 shadow-2xs' : 'text-gray-500 hover:text-gray-800'
              ]"
            >
              Tất cả
            </button>
            <button
              v-for="b in branches"
              :key="b.id"
              type="button"
              @click="setAdminBranch(b.id)"
              :class="[
                'px-2.5 py-1 rounded-lg text-xs font-extrabold transition',
                String(selectedAdminBranchId) === String(b.id)
                  ? 'bg-brand-500 text-white shadow-2xs'
                  : 'text-gray-600 hover:text-gray-900'
              ]"
            >
              {{ b.code }}
            </button>
          </div>

          <router-link to="/pos" class="lg:hidden inline-flex items-center gap-1.5 bg-brand-50 text-brand-700 border border-brand-200 font-semibold px-3 py-1.5 text-xs rounded-xl hover:bg-brand-100 transition">
            <Store class="w-3.5 h-3.5" />
            <span>POS</span>
          </router-link>
          <button @click="logout" class="inline-flex items-center gap-1.5 bg-red-50 text-red-600 font-semibold px-3 py-1.5 lg:px-4 lg:py-2 text-xs lg:text-sm rounded-xl hover:bg-red-100 transition">
            <LogOut class="w-3.5 h-3.5" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </header>

      <main class="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-6 lg:p-8 relative bg-surface">
        <router-view></router-view>
      </main>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import {
  LayoutDashboard,
  Wallet,
  Clock,
  CalendarDays,
  Banknote,
  Users,
  Building2,
  Coffee,
  Cherry,
  FlaskConical,
  Package,
  Store,
  LogOut,
  X
} from 'lucide-vue-next'
import { clearAdminSession } from '../utils/auth'
import { branches, selectedAdminBranchId, loadBranches, setAdminBranch } from '../utils/branchStore'

const router = useRouter()
const route = useRoute()
const isSidebarOpen = ref(false)

const navGroups = [
  {
    title: 'Vận Hành & Nhân Sự',
    items: [
      { to: '/admin/dashboard', icon: LayoutDashboard, label: 'Tổng Quan & Doanh Thu' },
      { to: '/admin/expenses', icon: Wallet, label: 'Sổ Thu Chi & Két Tiền' },
      { to: '/admin/attendance', icon: Clock, label: 'Chấm Công & Báo Cáo Ca' },
      { to: '/admin/schedule', icon: CalendarDays, label: 'Xếp Ca & Lịch Tuần' },
      { to: '/admin/payroll', icon: Banknote, label: 'Tính Lương & Phiếu Lương' },
      { to: '/admin/employees', icon: Users, label: 'Quản Lý Nhân Viên' },
      { to: '/admin/branches', icon: Building2, label: 'Chi Nhánh & Cài Đặt' }
    ]
  },
  {
    title: 'Thực Đơn & Cost (Dùng Chung)',
    items: [
      { to: '/admin/menu', icon: Coffee, label: 'Thực Đơn & Công Thức' },
      { to: '/admin/toppings', icon: Cherry, label: 'Quản Lý Topping' },
      { to: '/admin/preps', icon: FlaskConical, label: 'Bán Thành Phẩm (Prep)' },
      { to: '/admin/materials', icon: Package, label: 'Nguyên Liệu Thô' }
    ]
  }
]

const allNavItems = navGroups.flatMap(g => g.items)

const currentPageTitle = computed(() => {
  const found = allNavItems.find(n => route.path.startsWith(n.to))
  return found ? found.label : 'Trang Quản Trị'
})

const showBranchSwitcher = computed(() =>
  ['/admin/dashboard', '/admin/expenses', '/admin/attendance', '/admin/payroll'].some(p => route.path.startsWith(p))
)

onMounted(() => {
  loadBranches()
})

const logout = () => {
  clearAdminSession()
  router.push('/login')
}
</script>
