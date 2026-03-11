import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Settings, Radio } from 'lucide-react';

export default function Sidebar() {
  const navItems = [
    { to: '/', name: 'Dashboard', icon: <LayoutDashboard size={20} /> },
    { to: '/live', name: 'Live View', icon: <Radio size={20} /> },
    { to: '/settings', name: 'Settings', icon: <Settings size={20} /> },
  ];

  return (
    <aside className="w-64 border-r border-neutral-800 bg-neutral-900 flex flex-col">
      <div className="p-6 border-b border-neutral-800">
        <h1 className="text-xl font-bold bg-gradient-to-r from-blue-400 to-emerald-400 bg-clip-text text-transparent">
          LinkedIn AutoAgent
        </h1>
      </div>
      <nav className="flex-1 p-4 space-y-2">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-3 rounded-lg transition-colors duration-200 ${
                isActive 
                  ? 'bg-blue-600/10 text-blue-400 font-medium' 
                  : 'text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200'
              }`
            }
          >
            {item.icon}
            <span>{item.name}</span>
          </NavLink>
        ))}
      </nav>
      <div className="p-4 border-t border-neutral-800 text-xs text-neutral-500 text-center">
        Agent Browser Prototype <br/> v2.0
      </div>
    </aside>
  );
}
