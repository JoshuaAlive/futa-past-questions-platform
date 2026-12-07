'use client';

import React, { useState } from 'react';
import { CheckCircle2, GraduationCap } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { LEVELS } from '../lib/futa-data';

export function ProfileCompletionModal() {
  const { currentUser, needsProfileCompletion, schools, completeProfile } = usePlatform();

  const [matricNumber, setMatricNumber] = useState('');
  const [schoolId, setSchoolId] = useState(schools[0]?.id || '');
  const selectedSchool = schools.find((s) => s.id === schoolId) || schools[0];
  const [departmentId, setDepartmentId] = useState(selectedSchool?.departments?.[0]?.id || '');
  const [level, setLevel] = useState<200 | 300 | 400 | 500>(200);
  const [error, setError] = useState('');

  if (!currentUser || !needsProfileCompletion) return null;

  const handleSchoolChange = (nextSchoolId: string) => {
    setSchoolId(nextSchoolId);
    const sch = schools.find((s) => s.id === nextSchoolId);
    setDepartmentId(sch?.departments?.[0]?.id || '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!matricNumber.trim()) {
      setError('Matric number is required.');
      return;
    }
    const res = await completeProfile({
      matricNumber,
      schoolId,
      departmentId,
      level,
    });
    if (!res.success) {
      setError(res.message);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200">
        <div className="bg-futa-900 px-6 py-5 text-white">
          <div className="flex items-center gap-2.5">
            <GraduationCap className="h-6 w-6 text-futa-300" />
            <h3 className="text-lg font-bold">Complete Your FUTA Student Profile</h3>
          </div>
          <p className="mt-1 text-xs text-futa-200">
            Welcome, {currentUser.name}! Since this is your first time signing in with Google (FR-4),
            please provide your academic details to continue.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
              Matric Number
            </label>
            <input
              type="text"
              required
              placeholder="e.g. CSC/21/0412"
              value={matricNumber}
              onChange={(e) => setMatricNumber(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-futa-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
              School (Faculty)
            </label>
            <select
              value={schoolId}
              onChange={(e) => handleSchoolChange(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-futa-600 focus:outline-none"
            >
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
              Department
            </label>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-futa-600 focus:outline-none"
            >
              {(selectedSchool?.departments || []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
              Current Level (200L – 500L)
            </label>
            <div className="mt-1.5 grid grid-cols-4 gap-2">
              {LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevel(lvl)}
                  className={`rounded-xl py-2 text-xs font-bold border transition ${
                    level === lvl
                      ? 'border-futa-700 bg-futa-700 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {lvl}L
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-futa-700 py-3 text-sm font-semibold text-white shadow-sm hover:bg-futa-800"
          >
            <CheckCircle2 className="h-4 w-4" />
            Save & Continue to Dashboard
          </button>
        </form>
      </div>
    </div>
  );
}
