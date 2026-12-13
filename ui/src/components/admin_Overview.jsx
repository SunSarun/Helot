
import ToggleSwitch from './sub/button_Toggle.jsx'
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
export default function OverviewView({ onNavigate }) {
  const stats = [
    {
      title: 'Active Projects',
      value: '14',
      change: '+12.5%',
      icon: TrendingUp,
      subtitle: 'From last month'
    },
    {
      title: 'Team Members',
      value: '32',
      change: '+4',
      icon: Users,
      subtitle: 'Across 4 departments'
    },
    {
      title: 'Hours Logged',
      value: '164.5h',
      change: '+8.2%',
      icon: Clock,
      subtitle: 'This billing cycle'
    },
    {
      title: 'Completed Tasks',
      value: '89%',
      change: '+5.1%',
      icon: CheckCircle2,
      subtitle: 'On-schedule delivery'
    }
  ];

  const recentActivities = [
    {
      id: 1,
      title: 'Q4 Design System Audit finalized',
      time: '25 minutes ago',
      category: 'Design',
      status: 'Completed'
    },
    {
      id: 2,
      title: 'Client Sync scheduled for Monday',
      time: '2 hours ago',
      category: 'Calendar',
      status: 'Upcoming'
    },
    {
      id: 3,
      title: 'Workspace security policy updated',
      time: 'Yesterday at 4:15 PM',
      category: 'Security',
      status: 'Verified'
    }
  ];

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Welcome Banner */}
      <div className="rounded-2xl bg-[#401457] text-white p-6 md:p-8 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative overflow-hidden">
        <div className="relative z-10 max-w-xl">
          <span className="inline-block px-3 py-1 rounded-full bg-white/15 text-xs font-semibold tracking-wide mb-3">
            Welcome back, Jordan
          </span>
          <h3 className="text-2xl md:text-3xl font-bold tracking-tight mb-2">
            Your workspace is running smoothly.
          </h3>
          <p className="text-purple-100/85 text-sm md:text-base leading-relaxed">
            You have 3 upcoming meetings on your calendar today and 5 tasks ready for final review.
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap gap-3">
          <button
            onClick={() => onNavigate('calendar')}
            className="px-4 py-2.5 rounded-xl bg-white text-[#401457] font-semibold text-sm hover:bg-purple-50 transition-colors flex items-center gap-2 shadow-sm"
          >
            View Schedule
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>

        {/* Subtle Decorative Circles */}
        <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-white/5 pointer-events-none" />
        <div className="absolute right-24 -bottom-16 w-40 h-40 rounded-full bg-white/5 pointer-events-none" />
      </div>

      {/* KPI Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {stats.map((stat, idx) => {
          const Icon = stat.icon;
          return (
            <div
              key={idx}
              className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:border-[#401457]/30 transition-all"
            >
              <div className="flex items-center justify-between mb-4">
                <div className="w-10 h-10 rounded-xl bg-[#401457]/10 text-[#401457] flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700">
                  {stat.change}
                </span>
              </div>
              <p className="text-sm font-medium text-slate-500">{stat.title}</p>
              <h4 className="text-2xl font-bold text-slate-900 mt-1">{stat.value}</h4>
              <p className="text-xs text-slate-400 mt-1">{stat.subtitle}</p>
            </div>
          );
        })}
      </div>

      {/* Recent Activity Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h4 className="font-bold text-slate-900">Recent Workspace Activity</h4>
          <button className="text-xs font-semibold text-[#401457] hover:underline">
            View all logs
          </button>
        </div>
        <div className="divide-y divide-slate-100">
          {recentActivities.map((item) => (
            <div
              key={item.id}
              className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70 transition-colors"
            >
              <div>
                <p className="text-sm font-semibold text-slate-800">{item.title}</p>
                <p className="text-xs text-slate-400 mt-0.5">{item.time}</p>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600">
                  {item.category}
                </span>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[#401457]/10 text-[#401457]">
                  {item.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
