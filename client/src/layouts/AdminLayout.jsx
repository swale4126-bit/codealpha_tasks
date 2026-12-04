import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Boxes,
  ChevronRight,
  ClipboardList,
  FolderTree,
  LogOut,
  Menu,
  MessageSquare,
  RotateCcw,
  Settings,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  Truck,
  Users,
  X,
} from 'lucide-react';
import useAuth from '../hooks/useAuth.js';
import useToast from '../hooks/useToast.js';
import Breadcrumbs from '../components/common/Breadcrumbs.jsx';

const ROUTE_TITLES = {
  '/admin': 'Dashboard',
  '/admin/orders': 'Order Fulfillment',
  '/admin/products': 'Products & Catalog',
  '/admin/inventory': 'Inventory & Warehouses',
  '/admin/purchasing': 'Suppliers & Purchasing',
  '/admin/returns': 'Returns & RMAs',
  '/admin/promotions': 'Promotions & Coupons',
  '/admin/reviews': 'Reviews & Feedback',
  '/admin/categories': 'Departments',
  '/admin/customers': 'Customers',
  '/admin/team': 'Team & Audit Log',
  '/admin/settings': 'Store Settings',
};

export default function AdminLayout() {
  const { user, logout, hasPermission } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => {
    logout();
    toast.success('Admin session ended.');
    navigate('/login');
  };

  const navItems = [
    { name: 'Dashboard', to: '/admin', icon: BarChart3, end: true, permissions: ['reports.view'] },
    { name: 'Orders', to: '/admin/orders', icon: ShoppingBag, permissions: ['orders.manage'] },
    { name: 'Products', to: '/admin/products', icon: Boxes, permissions: ['catalog.manage', 'inventory.manage'] },
    { name: 'Inventory', to: '/admin/inventory', icon: ClipboardList, permissions: ['inventory.manage'] },
    { name: 'Purchasing', to: '/admin/purchasing', icon: Truck, permissions: ['inventory.manage'] },
    { name: 'Returns', to: '/admin/returns', icon: RotateCcw, permissions: ['returns.manage', 'orders.manage'] },
    { name: 'Promotions', to: '/admin/promotions', icon: Tag, permissions: ['promotions.manage'] },
    { name: 'Reviews', to: '/admin/reviews', icon: MessageSquare, permissions: ['reviews.moderate'] },
    { name: 'Categories', to: '/admin/categories', icon: FolderTree, permissions: ['catalog.manage'] },
    { name: 'Customers', to: '/admin/customers', icon: Users, permissions: ['customers.manage'] },
    { name: 'Team & Audit', to: '/admin/team', icon: ShieldCheck, permissions: ['staff.manage', 'reports.view'] },
    { name: 'Settings', to: '/admin/settings', icon: Settings, permissions: ['settings.manage'] },
  ].filter((item) => !item.permissions || hasPermission(...item.permissions));

  const currentSection = ROUTE_TITLES[location.pathname] || 'Control Hub';
  const breadcrumbItems =
    location.pathname === '/admin'
      ? [{ label: 'Admin' }, { label: 'Dashboard' }]
      : [{ label: 'Admin', to: '/admin' }, { label: currentSection }];

  return (
    <div className="flex min-h-screen overflow-x-clip bg-stone-100/70 font-sans text-slate-800">
      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-stone-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand header */}
        <div className="flex h-16 items-center justify-between border-b border-stone-200 px-5">
          <Link to="/admin" className="flex items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white shadow-xs">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="font-display text-lg font-bold tracking-tight text-slate-900">
                Kora<span className="text-brand-500">Admin</span>
              </span>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Control Hub
              </span>
            </div>
          </Link>
          <button
            type="button"
            aria-label="Close navigation sidebar"
            className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-stone-100 hover:text-slate-600 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 px-3.5 py-5" aria-label="Admin Navigation">
          <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Operations
          </p>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                    isActive
                      ? 'bg-brand-50 font-semibold text-brand-700'
                      : 'text-slate-600 hover:bg-stone-50 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.name}</span>
              </NavLink>
            );
          })}

          <div className="pt-5">
            <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Storefront
            </p>
            <Link
              to="/"
              className="mt-1 flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-600 hover:bg-stone-50 hover:text-slate-900"
            >
              <Store className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>View Storefront</span>
              <ChevronRight className="ml-auto h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            </Link>
          </div>
        </nav>

        {/* Admin User Info & Logout */}
        <div className="border-t border-stone-200 p-4">
          <div className="mb-3 flex items-center gap-3 px-1">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 font-bold text-brand-700">
              {user?.fullName?.charAt(0) || 'A'}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-slate-900">{user?.fullName}</p>
              <p className="truncate text-[11px] text-slate-400">{user?.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-stone-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation sidebar"
              className="cursor-pointer rounded-lg p-1.5 text-slate-600 hover:bg-stone-100 lg:hidden"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </button>
            <Breadcrumbs items={breadcrumbItems} />
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
              API Connected
            </span>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-stone-100"
            >
              <Store className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" />
              Store
            </Link>
          </div>
        </header>

        {/* Page View */}
        <main className="flex-1 p-4 sm:p-6">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
