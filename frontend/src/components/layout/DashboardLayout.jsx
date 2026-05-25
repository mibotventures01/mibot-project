import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation, Outlet } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  LayoutDashboard, MapPin, Settings, LogOut, Menu, X, User,
  Activity, ChevronDown, ShieldCheck, Building2, MapPinned, Database,
  Briefcase, Package,
  Container,
  LucideBluetoothConnected,
  RocketIcon,
  FileJson2Icon,
  BookKey,
  ScanEye,
  CodeIcon,
  ScreenShare, UserPlus
} from 'lucide-react';

export default function DashboardLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [profileDrawerOpen, setProfileDrawerOpen] = useState(false);
  const [fleetExpanded, setFleetExpanded] = useState(true);

  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const menuItems = [
    { icon: LayoutDashboard, label: 'Control Room', path: '/' },
    // { icon: MapPin, label: 'Locations', path: '/locations' },
    { icon: Package, label: 'Robot Inventory', path: '/inventory' },
    // FIX: Point this to a page where the user MUST pick a robot, or just '/telemetry'
    // { icon: Activity, label: 'Live Telemetry', path: '/telemetry' },
    { icon: ScreenShare, label: 'Remote Access', path: '/remote' },
    { icon: Database, label: 'Anomalies Dataset', path: '/anomalies' },
    { icon: CodeIcon, label: 'Client Allocate', path: '/allocatePage' },
  ];

  return (
    <div className="flex h-screen bg-slate-50 font-sans text-slate-900 overflow-hidden text-sm">

      {/* 1. Backdrop */}
      {profileDrawerOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[110] transition-opacity duration-300"
          onClick={() => setProfileDrawerOpen(false)}
        />
      )}

      {/* 2. Profile Side Drawer */}
      <div className={`fixed inset-y-0 right-0 w-72 bg-white shadow-2xl z-[120] transform transition-transform duration-300 ease-in-out border-l border-slate-200 ${profileDrawerOpen ? 'translate-x-0' : 'translate-x-full'}`}>
        <div className="p-5 h-full flex flex-col">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Identity</h2>
            <button onClick={() => setProfileDrawerOpen(false)} className="p-1.5 hover:bg-slate-100 rounded-full text-slate-400 transition-colors">
              <X size={18} />
            </button>
          </div>

          <div className="flex flex-col items-center text-center mb-8">
            <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center text-white mb-3 shadow-lg shadow-blue-100 border-2 border-white">
              <User size={32} />
            </div>
            <h3 className="font-bold text-slate-900 leading-tight">{user?.name || 'Authorized User'}</h3>
            <p className="text-[9px] font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-full mt-2 uppercase tracking-tighter">{user?.role || 'Operator'}</p>
          </div>

          <div className="space-y-4 flex-1">
            <ProfileDetailItem icon={<Building2 size={14} />} label="Org" value={user?.organization || "MiBOT Ventures"} />
            <ProfileDetailItem icon={<MapPinned size={14} />} label="Hub" value={user?.location || "Chennai, TN"} />
            <ProfileDetailItem icon={<ShieldCheck size={14} />} label="Access" value={user?.accessLevel || "Standard"} />
          </div>

          <button onClick={logout} className="mt-auto flex items-center justify-center gap-2 w-full py-3 bg-slate-900 text-white rounded-xl font-bold text-[10px] tracking-widest hover:bg-red-600 transition-all">
            <LogOut size={14} /> SIGN OUT
          </button>
        </div>
      </div>

      {/* 3. Sidebar */}
      <aside className={`${sidebarOpen ? 'w-60' : 'w-16'} bg-slate-950 text-slate-400 transition-all duration-300 flex flex-col z-[50] relative shadow-xl`}>
        <div className="h-12 flex items-center px-4 border-b border-slate-900 flex-shrink-0">
          <div className="w-8 h-8 bg-white rounded flex-shrink-0 flex items-center justify-center overflow-hidden p-1">
            <span className="font-black text-slate-950 text-xs text-center">M</span>
          </div>
          {sidebarOpen && (
            <div className="ml-3">
              <span className="block font-black text-white tracking-tighter text-lg leading-none uppercase">MiBOT</span>
            </div>
          )}
        </div>

        <nav className="flex-1 py-4 px-2 space-y-6 overflow-y-auto custom-scrollbar">
          <div>
            {sidebarOpen && <p className="px-3 text-[9px] font-bold text-slate-600 uppercase tracking-widest mb-3">Infrastructure</p>}
            <div className="space-y-0.5">
              {menuItems.map((item) => (
                <div
                  key={item.label}
                  onClick={() => navigate(item.path)}
                  className={`flex items-center px-3 py-2.5 cursor-pointer rounded-lg transition-all ${(item.path === '/' && location.pathname === '/') || (item.path !== '/' && location.pathname.startsWith(item.path))
                    ? 'bg-blue-600 text-white shadow-md' : 'hover:bg-slate-900 hover:text-slate-200'}`}
                >
                  <item.icon size={18} />
                  {sidebarOpen && <span className="ml-3 font-semibold tracking-tight">{item.label}</span>}
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between px-3 mb-3 cursor-pointer" onClick={() => sidebarOpen && setFleetExpanded(!fleetExpanded)}>
              {sidebarOpen && <p className="text-[9px] font-bold text-slate-600 uppercase tracking-widest">Fleet & Clients</p>}
              {sidebarOpen && <ChevronDown size={12} className={`transition-transform ${fleetExpanded ? '' : '-rotate-90'}`} />}
            </div>
            {fleetExpanded && (
              <div className="space-y-0.5">
                <div
                  onClick={() => navigate('/clients')}
                  className={`flex items-center px-3 py-2.5 cursor-pointer rounded-lg transition-all group ${location.pathname.startsWith('/clients') ? 'bg-blue-600 text-white shadow-md' : 'hover:bg-slate-900 hover:text-slate-200'}`}
                >
                  <Briefcase size={18} />
                  {sidebarOpen && <span className="ml-3 font-semibold tracking-tight">Client List</span>}
                </div>

                {/* ONLY SHOW ADMIN LINK TO SUPERADMINS */}
                {user?.role === 'superadmin' && (
                  <div
                    onClick={() => navigate('/admin-control')}
                    className={`flex items-center px-3 py-2.5 cursor-pointer rounded-lg transition-all group ${location.pathname === '/admin-control' ? 'bg-blue-600 text-white shadow-md' : 'hover:bg-slate-900 hover:text-slate-200'}`}
                  >
                    <ShieldCheck size={18} />
                    {sidebarOpen && <span className="ml-3 font-semibold tracking-tight">Admin</span>}
                  </div>
                )}
              </div>
            )}
          </div>
        </nav>

        <div className="p-3 border-t border-slate-900 flex-shrink-0">
          <div onClick={() => navigate('/settings')} className="flex items-center px-3 py-2 rounded-lg hover:bg-slate-900 transition-all cursor-pointer">
            <Settings size={18} />
            {sidebarOpen && <span className="ml-3 font-semibold">Settings</span>}
          </div>
        </div>
      </aside>

      {/* 4. Header & Content Wrapper */}
      <div className="flex-1 flex flex-col min-w-0 bg-slate-50">
        <header className="h-12 bg-white border-b flex items-center justify-between px-4 z-[40] shadow-sm flex-shrink-0">
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-1.5 hover:bg-slate-50 rounded-lg text-slate-400 transition-all">
            <Menu size={18} />
          </button>

          <div className="flex items-center gap-4">
            <div className="hidden md:flex items-center gap-1.5 text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-widest border border-emerald-100">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" /> ONLINE
            </div>

            <div className="relative" ref={dropdownRef}>
              <div onClick={() => setDropdownOpen(!dropdownOpen)} className="flex items-center gap-3 pl-4 border-l border-slate-100 cursor-pointer group py-1">
                <div className="text-right hidden sm:block">
                  <p className="text-[11px] font-black text-slate-900 leading-none">{user?.name || 'User'}</p>
                  <p className="text-[8px] text-slate-400 uppercase font-bold tracking-widest mt-0.5">{user?.role || 'Admin'}</p>
                </div>
                <div className="w-7 h-7 bg-slate-50 rounded-lg flex items-center justify-center text-slate-400 border border-slate-200 group-hover:bg-blue-50 transition-all">
                  <User size={14} />
                </div>
                <ChevronDown size={12} className={`text-slate-300 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} />
              </div>

              {dropdownOpen && (
                <div className="absolute top-10 right-0 w-48 bg-white border border-slate-200 shadow-2xl rounded-xl py-2 z-[100] animate-in fade-in slide-in-from-top-2 duration-200">
                  <button onClick={() => { setProfileDrawerOpen(true); setDropdownOpen(false); }} className="w-full text-left px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2">
                    <User size={14} className="text-blue-500" /> Profile
                  </button>
                  <div className="h-px bg-slate-50 my-1 mx-2" />
                  <button onClick={logout} className="w-full text-left px-4 py-2 text-xs font-bold text-red-600 hover:bg-red-50 flex items-center gap-2">
                    <LogOut size={14} /> Log Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto bg-[#f8fafc] pt-2 px-6 pb-6 scroll-smooth">
          {/* CRITICAL: This renders the child routes defined in App.jsx */}
          <Outlet />
        </main>
      </div>
    </div>
  );
}

// Sub-component for Profile Items
function ProfileDetailItem({ icon, label, value }) {
  return (
    <div className="flex items-center gap-3 group">
      <div className="w-8 h-8 rounded-lg bg-slate-50 flex items-center justify-center text-slate-400 border border-slate-100 group-hover:bg-blue-50 group-hover:text-blue-500 transition-colors">{icon}</div>
      <div className="leading-tight">
        <p className="text-[8px] font-black uppercase text-slate-400 tracking-tighter">{label}</p>
        <p className="text-xs font-bold text-slate-800">{value}</p>
      </div>
    </div>
  );
}