'use client';

import React from 'react';
import {
  Compass,
  GraduationCap,
  LayoutDashboard,
  LogIn,
  LogOut,
  Shield,
  UploadCloud,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { Role } from '../lib/types';

export type ActiveNavSection = 'BROWSE' | 'DASHBOARD' | 'UPLOAD_STUDIO' | 'ADMIN' | 'AUTH';

interface NavbarProps {
  activeSection: ActiveNavSection;
  onSelectSection: (section: ActiveNavSection) => void;
}

export function Navbar({ activeSection, onSelectSection }: NavbarProps) {
  const { currentUser, switchDemoRole, logout } = usePlatform();

  const canUpload =
    currentUser?.role === 'CLASS_REP' || currentUser?.role === 'ADMIN';
  const isAdmin = currentUser?.role === 'ADMIN';

  return (
    <>
      {/* Top Desktop & Mobile Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => onSelectSection('BROWSE')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-futa-900 text-white shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-base font-extrabold tracking-tight text-slate-900">
                  FUTA DigitalPQ
                </span>
                <span className="hidden rounded-md bg-futa-100 px-1.5 py-0.5 text-[10px] font-bold text-futa-800 sm:inline">
                  200L–500L
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Past Questions, Tests & Course Materials
              </p>
            </div>
          </button>

          {/* Desktop Navigation Links */}
          <nav className="hidden items-center gap-1.5 md:flex">
            <button
              type="button"
              onClick={() => onSelectSection('BROWSE')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                activeSection === 'BROWSE'
                  ? 'bg-futa-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Compass className="h-4 w-4" />
              Browse & Search
            </button>

            {currentUser && (
              <button
                type="button"
                onClick={() => onSelectSection('DASHBOARD')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  activeSection === 'DASHBOARD'
                    ? 'bg-futa-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <LayoutDashboard className="h-4 w-4" />
                My Dashboard
              </button>
            )}

            {/* FR-20: Ordinary students cannot see or access upload features */}
            {canUpload && (
              <button
                type="button"
                onClick={() => onSelectSection('UPLOAD_STUDIO')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  activeSection === 'UPLOAD_STUDIO'
                    ? 'bg-futa-900 text-white'
                    : 'text-futa-800 bg-futa-50 hover:bg-futa-100'
                }`}
              >
                <UploadCloud className="h-4 w-4" />
                Upload Studio
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => onSelectSection('ADMIN')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  activeSection === 'ADMIN'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 bg-slate-100 hover:bg-slate-200'
                }`}
              >
                <Shield className="h-4 w-4 text-amber-500" />
                Admin Command Center
              </button>
            )}
          </nav>

          {/* Right User / Role Switcher & Auth Controls */}
          <div className="flex items-center gap-2">
            {/* Quick Role Switcher Pill */}
            <div className="hidden items-center rounded-xl border border-slate-200 bg-slate-50 p-1 lg:flex">
              <span className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                View As:
              </span>
              {(['STUDENT', 'CLASS_REP', 'ADMIN'] as Role[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    switchDemoRole(r);
                    if (r === 'ADMIN') onSelectSection('ADMIN');
                    else if (r === 'STUDENT' && activeSection === 'UPLOAD_STUDIO')
                      onSelectSection('BROWSE');
                  }}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                    currentUser?.role === r
                      ? 'bg-futa-800 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {r === 'CLASS_REP' ? 'Class Rep' : r === 'ADMIN' ? 'Admin' : 'Student'}
                </button>
              ))}
            </div>

            {currentUser ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSelectSection('AUTH')}
                  className="hidden rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:inline-flex"
                >
                  {currentUser.name.split(' ')[0]} ({currentUser.role.replace('_', ' ')})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    onSelectSection('AUTH');
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 p-2 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                  title="Sign out (FR-3)"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onSelectSection('AUTH')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-futa-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-futa-800"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign In / Register
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar (320px+ Responsive Touch-Friendly Controls • Section 8) */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white px-2 py-2 shadow-lg md:hidden">
        <button
          type="button"
          onClick={() => onSelectSection('BROWSE')}
          className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-bold ${
            activeSection === 'BROWSE' ? 'text-futa-800' : 'text-slate-500'
          }`}
        >
          <Compass className="h-4 w-4" />
          <span>Browse</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectSection(currentUser ? 'DASHBOARD' : 'AUTH')}
          className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-bold ${
            activeSection === 'DASHBOARD' ? 'text-futa-800' : 'text-slate-500'
          }`}
        >
          <LayoutDashboard className="h-4 w-4" />
          <span>Dashboard</span>
        </button>

        {canUpload && (
          <button
            type="button"
            onClick={() => onSelectSection('UPLOAD_STUDIO')}
            className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-bold ${
              activeSection === 'UPLOAD_STUDIO' ? 'text-futa-800' : 'text-slate-500'
            }`}
          >
            <UploadCloud className="h-4 w-4" />
            <span>Upload</span>
          </button>
        )}

        {isAdmin && (
          <button
            type="button"
            onClick={() => onSelectSection('ADMIN')}
            className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-bold ${
              activeSection === 'ADMIN' ? 'text-futa-800' : 'text-slate-500'
            }`}
          >
            <Shield className="h-4 w-4" />
            <span>Admin</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onSelectSection('AUTH')}
          className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-bold ${
            activeSection === 'AUTH' ? 'text-futa-800' : 'text-slate-500'
          }`}
        >
          <LogIn className="h-4 w-4" />
          <span>Account</span>
        </button>
      </nav>
    </>
  );
}
