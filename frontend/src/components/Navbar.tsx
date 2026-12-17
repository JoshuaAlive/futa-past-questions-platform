'use client';

import React from 'react';
import {
  Compass,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Shield,
  UploadCloud,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';

export type ActiveNavSection = 'BROWSE' | 'DASHBOARD' | 'UPLOAD_STUDIO' | 'ADMIN';

interface NavbarProps {
  activeSection: ActiveNavSection;
  onSelectSection: (section: ActiveNavSection) => void;
}

export function Navbar({ activeSection, onSelectSection }: NavbarProps) {
  const { currentUser, logout } = usePlatform();

  if (!currentUser) return null;

  const isAdmin = currentUser.role === 'ADMIN';
  const isClassRep = currentUser.role === 'CLASS_REP';

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => onSelectSection(isAdmin ? 'ADMIN' : 'BROWSE')}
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
                  {isAdmin ? 'ADMIN PORTAL' : '200L–500L'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                {isAdmin
                  ? 'Platform Administration & Moderation'
                  : 'Past Questions, Tests & Course Materials'}
              </p>
            </div>
          </button>

          {/* Desktop Navigation: Strictly Separated Admin vs Student/Class Rep */}
          <nav className="hidden items-center gap-1.5 md:flex">
            {isAdmin ? (
              <button
                type="button"
                onClick={() => onSelectSection('ADMIN')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-sm"
              >
                <Shield className="h-4 w-4 text-amber-400" />
                Admin Dashboard
              </button>
            ) : (
              <>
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
                  {isClassRep ? 'Class Rep Dashboard' : 'Student Dashboard'}
                </button>

                {isClassRep && (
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
                    Upload Materials
                  </button>
                )}
              </>
            )}
          </nav>

          {/* User Profile Badge & Sign Out */}
          <div className="flex items-center gap-2.5">
            <div className="hidden text-right sm:block">
              <p className="text-xs font-bold text-slate-900">{currentUser.name}</p>
              <p className="text-[11px] font-medium text-slate-500">
                {currentUser.matricNumber
                  ? `${currentUser.matricNumber} • ${currentUser.role.replace('_', ' ')}`
                  : currentUser.role.replace('_', ' ')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => logout()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar */}
      {!isAdmin && (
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
            onClick={() => onSelectSection('DASHBOARD')}
            className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-bold ${
              activeSection === 'DASHBOARD' ? 'text-futa-800' : 'text-slate-500'
            }`}
          >
            <LayoutDashboard className="h-4 w-4" />
            <span>Dashboard</span>
          </button>

          {isClassRep && (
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
        </nav>
      )}
    </>
  );
}
