import { Link, useLocation } from 'react-router-dom';
import { Lock, MapPin, Package, User } from 'lucide-react';

export default function AccountNav() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const currentTab = params.get('tab') || 'profile';

  const isOrders = location.pathname.startsWith('/orders');
  const isProfile = location.pathname === '/profile' && currentTab === 'profile';
  const isAddresses = location.pathname === '/profile' && currentTab === 'addresses';
  const isSecurity = location.pathname === '/profile' && currentTab === 'security';

  const navItems = [
    { label: 'Profile', to: '/profile', icon: User, active: isProfile },
    { label: 'Addresses', to: '/profile?tab=addresses', icon: MapPin, active: isAddresses },
    { label: 'Orders', to: '/orders', icon: Package, active: isOrders },
    { label: 'Password & Security', to: '/profile?tab=security', icon: Lock, active: isSecurity },
  ];

  return (
    <nav aria-label="Account sections" className="mt-4 flex flex-wrap gap-2">
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.label}
            to={item.to}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
              item.active
                ? 'bg-brand-500 text-white shadow-xs'
                : 'border border-stone-200 bg-white text-slate-700 hover:bg-stone-50'
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
