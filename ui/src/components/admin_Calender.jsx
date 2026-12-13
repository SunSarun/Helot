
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
export default function CalendarView() {
  const [selectedDay, setSelectedDay] = useState(12);
  const [events, setEvents] = useState([
    {
      id: 1,
      day: 12,
      title: 'Product Roadmap Review',
      time: '10:00 AM - 11:00 AM',
      type: 'Strategy'
    },
    {
      id: 2,
      day: 12,
      title: 'Design Critique with UI Team',
      time: '02:00 PM - 03:00 PM',
      type: 'Design'
    },
    {
      id: 3,
      day: 15,
      title: 'Stakeholder Monthly Sync',
      time: '11:30 AM - 12:15 PM',
      type: 'Executive'
    },
    {
      id: 4,
      day: 18,
      title: 'Sprint Retrospective',
      time: '04:00 PM - 05:00 PM',
      type: 'Engineering'
    }
  ]);

  const [newEventTitle, setNewEventTitle] = useState('');

  const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  // December 2026 starts on Tuesday (offset of 2 blank cells)
  const leadingEmptyDays = [null, null];
  const daysInMonth = Array.from({ length: 31 }, (_, i) => i + 1);

  const handleAddEvent = (e) => {
    e.preventDefault();
    if (!newEventTitle.trim()) return;
    setEvents([
      ...events,
      {
        id: Date.now(),
        day: selectedDay,
        title: newEventTitle.trim(),
        time: '09:00 AM - 09:45 AM',
        type: 'General'
      }
    ]);
    setNewEventTitle('');
  };

  const dayEvents = events.filter((ev) => ev.day === selectedDay);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Calendar Grid Card */}
      <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900">December 2026</h3>
            <p className="text-xs text-slate-500">Select a date to view or schedule events</p>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#401457]/10 text-[#401457] text-xs font-semibold">
            {events.length} Scheduled
          </span>
        </div>

        {/* Days of Week Header */}
        <div className="grid grid-cols-7 gap-2 text-center mb-2">
          {daysOfWeek.map((day) => (
            <div key={day} className="text-xs font-semibold text-slate-400 py-1">
              {day}
            </div>
          ))}
        </div>

        {/* Calendar Days Grid */}
        <div className="grid grid-cols-7 gap-2">
          {leadingEmptyDays.map((_, i) => (
            <div key={`empty-${i}`} className="h-12 sm:h-14 rounded-xl bg-slate-50/50" />
          ))}

          {daysInMonth.map((day) => {
            const isSelected = selectedDay === day;
            const hasEvents = events.some((ev) => ev.day === day);

            return (
              <button
                key={day}
                onClick={() => setSelectedDay(day)}
                className={`h-12 sm:h-14 rounded-xl flex flex-col items-center justify-center relative transition-all font-medium text-sm
                  ${
                    isSelected
                      ? 'bg-[#401457] text-white shadow-md font-bold scale-[1.02]'
                      : 'bg-slate-50 hover:bg-purple-50 text-slate-700'
                  }
                `}
              >
                <span>{day}</span>
                {hasEvents && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full mt-1 ${
                      isSelected ? 'bg-white' : 'bg-[#401457]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Schedule Sidebar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#401457]">
                Agenda
              </span>
              <h4 className="text-lg font-bold text-slate-900">
                December {selectedDay}, 2026
              </h4>
            </div>
            <MoreHorizontal className="w-5 h-5 text-slate-400" />
          </div>

          {/* Events List */}
          <div className="py-4 space-y-3">
            {dayEvents.length === 0 ? (
              <div className="text-center py-8 px-4 rounded-xl bg-slate-50 border border-dashed border-slate-200">
                <p className="text-sm font-medium text-slate-600">No events scheduled</p>
                <p className="text-xs text-slate-400 mt-1">
                  Use the form below to add a new event.
                </p>
              </div>
            ) : (
              dayEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="p-3.5 rounded-xl border border-slate-200/80 hover:border-[#401457]/40 transition-colors bg-slate-50/40"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#401457]/10 text-[#401457]">
                      {ev.type}
                    </span>
                    <span className="text-xs text-slate-400">{ev.time}</span>
                  </div>
                  <p className="text-sm font-semibold text-slate-800">{ev.title}</p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Quick Add Event Form */}
        <form onSubmit={handleAddEvent} className="pt-4 border-t border-slate-100">
          <label className="block text-xs font-semibold text-slate-700 mb-2">
            Add Event on Dec {selectedDay}
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={newEventTitle}
              onChange={(e) => setNewEventTitle(e.target.value)}
              placeholder="Event title..."
              className="flex-1 px-3 py-2 text-sm rounded-xl border border-slate-200 focus:border-[#401457] outline-none"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-[#401457] text-white hover:bg-[#531b70] transition-colors flex items-center justify-center shrink-0"
              title="Add Event"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
