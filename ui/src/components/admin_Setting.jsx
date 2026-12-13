import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard,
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
  MoreHorizontal
} from 'lucide-react';
import ToggleSwitch from './sub/button_Toggle.jsx'
export default function SettingView() {
  const [workspaceName, setWorkspaceName] = useState('Aetheris Studio');
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [twoFactorAuth, setTwoFactorAuth] = useState(true);
  const [compactSidebarDefault, setCompactSidebarDefault] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSaveSettings = (e) => {
    e.preventDefault();
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  return (
    <form onSubmit={handleSaveSettings} className="max-w-3xl space-y-6">
      {/* General Workspace Settings */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-5">
        <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
          <div className="w-10 h-10 rounded-xl bg-[#401457]/10 text-[#401457] flex items-center justify-center">
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900">General Preferences</h3>
            <p className="text-xs text-slate-500">
              Manage your workspace identity and regional defaults
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Workspace Name
            </label>
            <input
              type="text"
              value={workspaceName}
              onChange={(e) => setWorkspaceName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-[#401457] outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Contact Email
            </label>
            <input
              type="email"
              defaultValue="jordan.davis@aetheris.io"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:border-[#401457] outline-none"
            />
          </div>
        </div>
      </div>

      {/* Appearance & Security Toggles */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-5">
        <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
          <div className="w-10 h-10 rounded-xl bg-[#401457]/10 text-[#401457] flex items-center justify-center">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900">Notifications & Security</h3>
            <p className="text-xs text-slate-500">
              Control alerts and account protection settings
            </p>
          </div>
        </div>

        {/* Toggle Item 1 */}
        <div className="flex items-center justify-between py-1">
          <div>
            <p className="text-sm font-semibold text-slate-800">Email Digest Notifications</p>
            <p className="text-xs text-slate-500">
              Receive daily summaries of calendar events and task updates
            </p>
          </div>
          <ToggleSwitch
            enabled={emailNotifications}
            onChange={() => setEmailNotifications(!emailNotifications)}
          />
        </div>

        {/* Toggle Item 2 */}
        <div className="flex items-center justify-between py-1 border-t border-slate-100 pt-4">
          <div>
            <p className="text-sm font-semibold text-slate-800">Two-Factor Authentication</p>
            <p className="text-xs text-slate-500">
              Add an extra layer of security to your workspace sign-in
            </p>
          </div>
          <ToggleSwitch
            enabled={twoFactorAuth}
            onChange={() => setTwoFactorAuth(!twoFactorAuth)}
          />
        </div>

        {/* Toggle Item 3 */}
        <div className="flex items-center justify-between py-1 border-t border-slate-100 pt-4">
          <div className="flex items-center gap-2.5">
            <div>
              <p className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                <span>Brand Theme Accent</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-[#401457] text-white">
                  <Palette className="w-3 h-3" /> #401457
                </span>
              </p>
              <p className="text-xs text-slate-500">
                Deep Purple & Crisp White high-contrast sidebar theme active
              </p>
            </div>
          </div>
          <ToggleSwitch
            enabled={compactSidebarDefault}
            onChange={() => setCompactSidebarDefault(!compactSidebarDefault)}
          />
        </div>
      </div>

      {/* Save Action Footer */}
      <div className="flex items-center justify-between">
        <div>
          {savedNotice && (
            <span className="text-sm font-medium text-emerald-600 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              Settings saved successfully!
            </span>
          )}
        </div>
        <button
          type="submit"
          className="px-6 py-2.5 rounded-xl bg-[#401457] text-white font-semibold text-sm hover:bg-[#521a70] active:scale-[0.99] transition-all shadow-sm"
        >
          Save Changes
        </button>
      </div>
    </form>
  );
}
