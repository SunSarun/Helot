import Nav_Top from './../components/nav_Top.jsx'
//import ToggleSwitch from './../components/sub/button_Toggle.jsx'
import SettingView from './../components/admin_Setting.jsx'
import OverviewView from './../components/admin_Overview.jsx'
import CalendarView from './../components/admin_Calender.jsx'
import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  NotebookTabs,
  Calendar as CalendarIcon,
  Settings,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Bell,
  Search,
  TrendingUp,
  Users,
  Clock,
  CheckCircle2,
  Plus,
  Shield,
  Palette,
  Globe,
  Sparkles,
  ArrowUpRight,
  MoreHorizontal,
  TicketCheck
} from 'lucide-react';
export default function Admin_Dashboard(){
	 // Active tab state: 'overview' | 'calendar' | 'setting'
  const [activeTab, setActiveTab] = useState('overview');
  // Desktop sidebar collapse state
  const [isCollapsed, setIsCollapsed] = useState(false);
  // Mobile sidebar drawer state
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  // Navigation items configuration
  const navItems = [
    {
      id: 'overview',
      label: 'Overview',
      icon: LayoutDashboard,
      badge: null,
      description: 'Metrics, activity & summary'
    },
    {
      id: 'reservation',
      label: 'Reservation',
      icon: NotebookTabs,
      badge: null,
      description: 'Customer reservation list'
    },
    {
      id: 'tracker',
      label: 'Service Tracker',
      icon: TicketCheck,
      badge: null,
      description: 'Customer reservation list'
    },

    {
      id: 'calendar',
      label: 'Calendar',
      icon: CalendarIcon,
      badge: '3',
      description: 'Upcoming events & schedule'
    },
    {
      id: 'setting',
      label: 'Setting',
      icon: Settings,
      badge: null,
      description: 'Account & Admistration preferences'
    }
  ];

  // Close mobile menu when screen resizes to desktop
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setIsMobileOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Handle navigation selection
  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    setIsMobileOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F8F7FA] text-slate-800 flex flex-col md:flex-row font-sans selection:bg-[#401457] selection:text-white">
      {/* Mobile Top Header Bar */}
      <header className="md:hidden flex items-center justify-between bg-[#401457] text-white px-4 py-3.5 shadow-md sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <span className="font-semibold tracking-tight text-lg">Shalom Solution</span>
        </div>
        <button
          onClick={() => setIsMobileOpen(!isMobileOpen)}
          aria-label="Toggle Menu"
          className="p-2 rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 transition-all"
        >
          {isMobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* Mobile Backdrop Overlay */}
      {isMobileOpen && (
        <div
          onClick={() => setIsMobileOpen(false)}
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-30 md:hidden transition-opacity"
        />
      )}

      {/* Left Navigation Sidebar */}
      <aside
        className={`fixed md:sticky top-0 left-0 z-40 h-screen bg-[#401457] text-white flex flex-col justify-between transition-all duration-300 ease-in-out shadow-xl shrink-0
          ${isCollapsed ? 'md:w-20' : 'md:w-64'}
          ${isMobileOpen ? 'translate-x-0 w-64' : '-translate-x-full md:translate-x-0'}
        `}
      >
        {/* Top Section: Brand & Navigation */}
        <div className="flex flex-col flex-1 overflow-y-auto overflow-x-hidden">
          {/* Brand Header & Collapse Toggle */}
          <div
            className={`flex items-center h-20 px-4 border-b border-white/10 ${
              isCollapsed ? 'justify-center' : 'justify-between'
            }`}
          >
            {!isCollapsed && (
              <div className="flex items-center gap-3 overflow-hidden">
                <div className="w-9 h-9 rounded-xl bg-white text-[#401457] flex items-center justify-center font-bold shadow-sm shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="truncate">
                  <h1 className="font-bold text-lg tracking-tight leading-none text-white">
                    Shalom Solution
                  </h1>
                  <span className="text-[11px] text-purple-200/75 font-medium tracking-wider uppercase">
                    Admistration
                  </span>
                </div>
              </div>
            )}

            {/* Collapse/Expand Toggle Button (Desktop) */}
            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden md:flex items-center justify-center w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors shrink-0"
            >
              {isCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>

            {/* Close button on mobile drawer */}
            <button
              onClick={() => setIsMobileOpen(false)}
              className="md:hidden p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Navigation Menu Label */}
          <div className={`px-4 pt-6 pb-2 ${isCollapsed ? 'text-center' : ''}`}>
            <span className="text-[11px] font-semibold uppercase tracking-widest text-purple-200/60">
              {isCollapsed ? 'Menu' : 'Main Menu'}
            </span>
          </div>

          {/* Navigation Buttons */}
          <nav className="px-3 space-y-1.5 flex-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => handleSelectTab(item.id)}
                  title={isCollapsed ? item.label : undefined}
                  className={`group relative w-full flex items-center rounded-xl transition-all duration-200 font-medium text-sm
                    ${isCollapsed ? 'justify-center px-0 py-3.5' : 'px-3.5 py-3 gap-3.5'}
                    ${
                      isActive
                        ? 'bg-white text-[#401457] shadow-md font-semibold'
                        : 'text-white/85 hover:bg-white/10 hover:text-white'
                    }
                  `}
                >
                  {/* Active Left Accent Bar when collapsed */}
                  {isActive && isCollapsed && (
                    <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-purple-300 rounded-r-full" />
                  )}

                  <Icon
                    className={`w-5 h-5 shrink-0 transition-transform duration-200 ${
                      isActive
                        ? 'text-[#401457]'
                        : 'text-purple-200/80 group-hover:text-white group-hover:scale-105'
                    }`}
                  />

                  {!isCollapsed && (
                    <>
                      <span className="flex-1 text-left truncate">{item.label}</span>
                      {item.badge && (
                        <span
                          className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                            isActive
                              ? 'bg-[#401457] text-white'
                              : 'bg-white/15 text-white'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Section: User Profile Card */}
        <div className="p-3 border-t border-white/10">
          <div
            className={`flex items-center rounded-xl bg-white/10 p-2.5 transition-colors hover:bg-white/15 cursor-pointer ${
              isCollapsed ? 'justify-center' : 'gap-3'
            }`}
          >
            <div className="w-9 h-9 rounded-full bg-white text-[#401457] font-bold text-sm flex items-center justify-center shrink-0 shadow-xs">
              JD
            </div>
            {!isCollapsed && (
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-white truncate">Davis</p>
                <p className="text-xs text-purple-200/75 truncate">Product Lead</p>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area on the Right */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Utility Header */}
        <header className="bg-white border-b border-slate-200/80 px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 sticky top-0 z-20">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-slate-400 mb-0.5">
              <span>Admistration</span>
              <span>/</span>
              <span className="text-[#401457] capitalize">{activeTab}</span>
            </div>
            <h2 className="text-2xl font-bold text-slate-900 capitalize tracking-tight">
              {activeTab}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            {/* Search Input */}
            <div className="relative hidden sm:block">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Quick search..."
                className="pl-9 pr-4 py-2 text-sm bg-slate-100/80 border border-transparent focus:border-[#401457]/30 focus:bg-white rounded-xl outline-none transition-all w-56"
              />
            </div>

            {/* Notification Bell */}
            <button
              aria-label="Notifications"
              className="relative p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:text-[#401457] hover:border-[#401457]/30 hover:bg-purple-50/40 transition-colors"
            >
              <Bell className="w-4 h-4" />
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#401457]" />
            </button>
          </div>
        </header>

        {/* Dynamic Page Content */}
        <main className="flex-1 p-6 md:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'overview' && <OverviewView onNavigate={setActiveTab} />}
          {activeTab === 'calendar' && <CalendarView />}
          {activeTab === 'setting' && <SettingView />}
        </main>
      </div>
    </div>
  );
}
