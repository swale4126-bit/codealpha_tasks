import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Search,
  ShoppingBag,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import useAuth from '../../hooks/useAuth.js';
import useCart from '../../hooks/useCart.js';
import useSettings from '../../hooks/useSettings.js';
import useToast from '../../hooks/useToast.js';

export default function Navbar({ cartCount, onOpenCart }) {
  const { user, isAuthenticated, isBackoffice, logout } = useAuth();
  const { cart, openDrawer } = useCart();
  const { settings } = useSettings();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [searchTerm, setSearchTerm] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const displayCount = cartCount !== undefined ? cartCount : cart.itemCount;
  const handleCartClick = onOpenCart || openDrawer;

  const isFeaturedView =
    location.pathname === '/products' &&
    new URLSearchParams(location.search).get('featured') === 'true';
  const isHomeActive = location.pathname === '/';
  const isShopAllActive = location.pathname === '/products' && !isFeaturedView;
  const isAdminActive = location.pathname.startsWith('/admin');

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const trimmed = searchTerm.trim();
    navigate(trimmed ? `/products?search=${encodeURIComponent(trimmed)}` : '/products');
    setMobileMenuOpen(false);
    setMobileSearchOpen(false);
  };

  const handleLogout = () => {
    logout();
    toast.info('You have been signed out.');
    navigate('/');
    setMobileMenuOpen(false);
  };

  const navLinkClass = (active) =>
    `whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors ${
      active
        ? 'bg-brand-50 font-semibold text-brand-700'
        : 'text-slate-600 hover:bg-stone-100 hover:text-slate-900'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200 bg-white/95 backdrop-blur-md">
      {/* Configurable Storefront Policy Announcement Bar */}
      {settings.announcementEnabled && settings.announcementText && (
        <div className="bg-brand-700 px-4 py-1.5 text-center text-xs font-medium text-white">
          <span>{settings.announcementText}</span>
        </div>
      )}

      {/* Primary Header Row */}
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:gap-3 sm:px-6 lg:gap-5 lg:px-8">
        {/* Brand */}
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:gap-2.5"
        >
          {settings.logoUrl ? (
            <img
              src={settings.logoUrl}
              alt={settings.storeName}
              className="h-8 w-8 rounded-xl object-cover sm:h-9 sm:w-9"
            />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-500 text-white shadow-xs sm:h-9 sm:w-9">
              <ShoppingBag className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
            </div>
          )}
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
            {settings.storeName}
          </span>
        </Link>

        {/* Desktop & Tablet Primary Nav */}
        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
          <Link to="/" className={navLinkClass(isHomeActive)}>
            Home
          </Link>
          <Link to="/products" className={navLinkClass(isShopAllActive)}>
            Shop All
          </Link>
          <Link to="/products?featured=true" className={navLinkClass(isFeaturedView)}>
            Featured
          </Link>
          {isBackoffice && (
            <Link to="/admin" className={navLinkClass(isAdminActive)}>
              Admin
            </Link>
          )}
        </nav>

        {/* Desktop Search (1024px+) */}
        <form onSubmit={handleSearchSubmit} className="hidden max-w-md flex-1 lg:flex">
          <div className="relative w-full">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search headphones, desks, coffee..."
              aria-label="Search products"
              className="h-10 w-full rounded-xl border border-stone-200 bg-stone-50 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
        </form>

        {/* Right Utility & Account Cluster */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Tablet & Mobile Quick Search Trigger (< 1024px) */}
          <button
            type="button"
            onClick={() => {
              setMobileSearchOpen((prev) => !prev);
              setMobileMenuOpen(false);
            }}
            aria-label="Toggle product search"
            aria-expanded={mobileSearchOpen}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-stone-200 bg-white text-slate-700 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:h-10 sm:w-10 lg:hidden"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>

          {/* Cart Button */}
          <button
            type="button"
            onClick={handleCartClick}
            aria-label={`Shopping cart (${displayCount} items)`}
            className="relative inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-2.5 text-sm font-semibold text-slate-800 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:h-10 sm:gap-2 sm:px-3"
          >
            <ShoppingBag className="h-4 w-4 text-brand-600" aria-hidden="true" />
            <span className="hidden sm:inline">Cart</span>
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-500 px-1.5 text-xs font-bold tabular-nums text-white">
              {displayCount}
            </span>
          </button>

          {/* Desktop & Tablet Auth Controls */}
          <div className="hidden items-center gap-2 md:flex">
            {isAuthenticated ? (
              <>
                <Link
                  to="/profile"
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 text-sm font-medium text-slate-800 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  <User className="h-4 w-4 text-brand-600" aria-hidden="true" />
                  <span className="max-w-24 truncate">{(user?.fullName || 'Account').split(' ')[0]}</span>
                </Link>
                <Link
                  to="/orders"
                  title="My Orders"
                  aria-label="My Orders"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 text-slate-700 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  <Package className="h-4 w-4" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-stone-200 text-slate-600 hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex h-10 items-center whitespace-nowrap rounded-xl px-3 text-sm font-semibold text-slate-700 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex h-10 items-center whitespace-nowrap rounded-xl bg-brand-500 px-3.5 text-sm font-semibold text-white hover:bg-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 lg:px-4"
                >
                  Create Account
                </Link>
              </>
            )}
          </div>

          {/* Mobile Menu Toggle (< 768px) */}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen((o) => !o);
              setMobileSearchOpen(false);
            }}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-stone-200 text-slate-700 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:h-10 sm:w-10 md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Expandable Search Bar for Mobile & Tablet (< 1024px) */}
      {mobileSearchOpen && (
        <div className="border-t border-stone-200 bg-stone-50 px-4 py-2.5 sm:px-6 lg:hidden">
          <form onSubmit={handleSearchSubmit} className="mx-auto flex max-w-2xl items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                autoFocus
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search headphones, desks, coffee..."
                aria-label="Search catalog products"
                className="h-10 w-full rounded-xl border border-stone-300 bg-white pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
            <button
              type="submit"
              className="h-10 cursor-pointer rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white hover:bg-brand-600"
            >
              Search
            </button>
          </form>
        </div>
      )}

      {/* Mobile Navigation Drawer (< 768px) */}
      {mobileMenuOpen && (
        <div className="border-t border-stone-200 bg-white px-4 pt-3 pb-5 md:hidden">
          <form onSubmit={handleSearchSubmit} className="mb-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search products..."
                aria-label="Search products mobile"
                className="h-10 w-full rounded-xl border border-stone-200 bg-stone-50 pr-4 pl-10 text-sm focus:border-brand-500 focus:bg-white focus:outline-none"
              />
            </div>
          </form>

          <div className="flex flex-col gap-1">
            <Link
              to="/"
              onClick={() => setMobileMenuOpen(false)}
              className={`rounded-xl px-3 py-2.5 text-sm font-medium ${
                isHomeActive ? 'bg-brand-50 font-semibold text-brand-700' : 'text-slate-800 hover:bg-stone-100'
              }`}
            >
              Home
            </Link>
            <Link
              to="/products"
              onClick={() => setMobileMenuOpen(false)}
              className={`rounded-xl px-3 py-2.5 text-sm font-medium ${
                isShopAllActive
                  ? 'bg-brand-50 font-semibold text-brand-700'
                  : 'text-slate-800 hover:bg-stone-100'
              }`}
            >
              Shop All Products
            </Link>
            <Link
              to="/products?featured=true"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium ${
                isFeaturedView
                  ? 'bg-brand-50 font-semibold text-brand-700'
                  : 'text-slate-800 hover:bg-stone-100'
              }`}
            >
              <Sparkles className="h-4 w-4 text-brand-600" aria-hidden="true" />
              Featured Picks
            </Link>

            {isAuthenticated ? (
              <>
                <div className="my-2 border-t border-stone-100 pt-2">
                  <p className="px-3 pb-1 text-xs font-medium text-slate-400">
                    Signed in as {user.fullName}
                  </p>
                  <Link
                    to="/profile"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-stone-100"
                  >
                    <User className="h-4 w-4 text-brand-600" aria-hidden="true" />
                    Profile &amp; Addresses
                  </Link>
                  <Link
                    to="/orders"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-stone-100"
                  >
                    <Package className="h-4 w-4 text-brand-600" aria-hidden="true" />
                    My Orders
                  </Link>
                  {isBackoffice && (
                    <Link
                      to="/admin"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-50"
                    >
                      <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                      Admin Dashboard
                    </Link>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-red-600 hover:bg-red-50"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sign Out
                </button>
              </>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex h-10 items-center justify-center rounded-xl border border-stone-300 text-sm font-semibold text-slate-800 hover:bg-stone-50"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex h-10 items-center justify-center rounded-xl bg-brand-500 text-sm font-semibold text-white hover:bg-brand-600"
                >
                  Create Account
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
