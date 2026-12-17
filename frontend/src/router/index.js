import { createRouter, createWebHistory } from 'vue-router'
import POS from '../views/POS.vue'
import AdminLayout from '../layouts/AdminLayout.vue'
import Dashboard from '../views/admin/Dashboard.vue'
import Materials from '../views/admin/Materials.vue'
import Preps from '../views/admin/Preps.vue'
import MenuItems from '../views/admin/MenuItems.vue'
import Toppings from '../views/admin/Toppings.vue'
import Expenses from '../views/admin/Expenses.vue'
import Employees from '../views/admin/Employees.vue'
import Attendance from '../views/admin/Attendance.vue'
import Schedule from '../views/admin/Schedule.vue'
import Payroll from '../views/admin/Payroll.vue'
import Branches from '../views/admin/Branches.vue'
import Login from '../views/Login.vue'
import StaffLogin from '../views/staff/StaffLogin.vue'
import StaffPortal from '../views/staff/StaffPortal.vue'
import { adminToken, staffToken } from '../utils/auth'

const routes = [
  { path: '/', redirect: '/pos' },
  { path: '/pos', component: POS, meta: { requiresPosAuth: true } },
  { path: '/login', component: Login },
  { path: '/staff/login', component: StaffLogin },
  {
    path: '/staff',
    component: StaffPortal,
    meta: { requiresStaffAuth: true }
  },
  {
    path: '/admin',
    component: AdminLayout,
    meta: { requiresAuth: true },
    children: [
      { path: '', redirect: '/admin/dashboard' },
      { path: 'dashboard', component: Dashboard },
      { path: 'expenses', component: Expenses },
      { path: 'attendance', component: Attendance },
      { path: 'schedule', component: Schedule },
      { path: 'payroll', component: Payroll },
      { path: 'employees', component: Employees },
      { path: 'branches', component: Branches },
      { path: 'menu', component: MenuItems },
      { path: 'toppings', component: Toppings },
      { path: 'preps', component: Preps },
      { path: 'materials', component: Materials },
    ]
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach((to, from, next) => {
  if (to.path.startsWith('/admin')) {
    if (adminToken.value) {
      next()
    } else {
      next('/login')
    }
  } else if (to.path === '/pos' || to.meta?.requiresPosAuth) {
    if (staffToken.value || adminToken.value) {
      next()
    } else {
      next({ path: '/staff/login', query: { redirect: '/pos' } })
    }
  } else if (to.path === '/staff') {
    if (staffToken.value) {
      next()
    } else {
      next('/staff/login')
    }
  } else {
    next()
  }
})

export default router
