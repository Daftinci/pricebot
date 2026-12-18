import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  Zap,
  Bell,
  Settings,
  Clock,
  TrendingUp,
  ShoppingCart,
  MousePointerClick,
} from 'lucide-react';

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/products', label: 'Products', icon: Package },
  { to: '/capture', label: 'Capture Prices', icon: MousePointerClick },
  { to: '/automation', label: 'Automation Rules', icon: Zap },
  { to: '/scraping', label: 'Auto Scraper', icon: Clock },
  { to: '/alerts', label: 'Alerts', icon: Bell },
  { to: '/analytics', label: 'Analytics', icon: TrendingUp },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function Sidebar() {
  return (
    <aside className="fixed left-0 top-0 h-screen w-60 bg-slate-900 text-white flex flex-col z-10">
      <div className="flex items-center gap-3 px-6 py-5 border-b border-slate-700">
        <div className="w-8 h-8 bg-indigo-500 rounded-lg flex items-center justify-center">
          <ShoppingCart size={16} />
        </div>
        <div>
          <div className="font-bold text-sm">PriceBot</div>
          <div className="text-xs text-slate-400">Shop Automation</div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1">
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                isActive
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`
            }
          >
            <Icon size={18} />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="px-4 py-4 border-t border-slate-700">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-indigo-400 rounded-full flex items-center justify-center text-xs font-bold">
            AD
          </div>
          <div>
            <div className="text-sm font-medium">Admin</div>
            <div className="text-xs text-slate-400">admin@pricebot.io</div>
          </div>
        </div>
      </div>
    </aside>
  );
}
