'use client';

import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Filter,
  FolderOpen,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { Course, Semester } from '../lib/types';
import { ACADEMIC_SESSIONS, LEVELS } from '../lib/futa-data';

interface BrowseExplorerProps {
  onSelectCourse: (course: Course) => void;
}

export function BrowseExplorer({ onSelectCourse }: BrowseExplorerProps) {
  const { schools, departments, courses, uploads, bookmarks, toggleBookmark } = usePlatform();

  // FR-10 & FR-11: Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>('ALL');
  const [selectedDepartmentId, setSelectedDepartmentId] = useState<string>('ALL');
  const [selectedLevel, setSelectedLevel] = useState<number | 'ALL'>('ALL');
  const [selectedSemester, setSelectedSemester] = useState<Semester | 'ALL'>('ALL');
  const [selectedSession, setSelectedSession] = useState<string>('ALL');

  // FR-15: Pagination state
  const [page, setPage] = useState(1);
  const pageSize = 9;

  const availableDepartments = useMemo(() => {
    if (selectedSchoolId === 'ALL') return departments;
    return departments.filter((d) => d.schoolId === selectedSchoolId);
  }, [departments, selectedSchoolId]);

  const filteredCourses = useMemo(() => {
    return courses.filter((course) => {
      const dept = departments.find((d) => d.id === course.departmentId);

      if (selectedSchoolId !== 'ALL' && dept?.schoolId !== selectedSchoolId) {
        return false;
      }
      if (selectedDepartmentId !== 'ALL' && course.departmentId !== selectedDepartmentId) {
        return false;
      }
      if (selectedLevel !== 'ALL' && course.level !== selectedLevel) {
        return false;
      }
      if (selectedSemester !== 'ALL' && course.semester !== selectedSemester) {
        return false;
      }
      if (selectedSession !== 'ALL') {
        const hasSessionUpload = uploads.some(
          (u) =>
            u.courseId === course.id &&
            u.session === selectedSession &&
            u.status === 'ACTIVE',
        );
        if (!hasSessionUpload) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchCode = course.code.toLowerCase().includes(q);
        const matchName = course.name.toLowerCase().includes(q);
        if (!matchCode && !matchName) return false;
      }
      return true;
    });
  }, [
    courses,
    departments,
    uploads,
    selectedSchoolId,
    selectedDepartmentId,
    selectedLevel,
    selectedSemester,
    selectedSession,
    searchQuery,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredCourses.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginatedCourses = filteredCourses.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedSchoolId('ALL');
    setSelectedDepartmentId('ALL');
    setSelectedLevel('ALL');
    setSelectedSemester('ALL');
    setSelectedSession('ALL');
    setPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Hero Search & Quick Filter Banner */}
      <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-futa-950 via-futa-900 to-indigo-950 p-6 text-white shadow-lg sm:p-8">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-futa-200 backdrop-blur-sm">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            <span>Federal University of Technology Akure • 200L to 500L</span>
          </div>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
            Find Past Questions, Test Papers & Course Materials Instantly
          </h1>
          <p className="mt-1.5 text-xs text-futa-200 sm:text-sm">
            Verified uploads from departmental Class Representatives, served via fast CDN with zero
            duplicates.
          </p>

          {/* Search Input (FR-11: Search by course code or course name) */}
          <div className="relative mt-5">
            <Search className="pointer-events-none absolute left-4 top-3.5 h-5 w-5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search by course code (e.g. CSC 301, EEE 201, MTS 201) or course name..."
              className="w-full rounded-2xl border-0 bg-white py-3.5 pl-12 pr-24 text-sm font-medium text-slate-900 shadow-lg placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-futa-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-2.5 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Multi-Facet Filter Bar (FR-10: School, Department, Level, Semester, Session) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
            <Filter className="h-4 w-4 text-futa-700" />
            <span>Academic Hierarchy Filters (FR-10)</span>
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-futa-700 hover:underline"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset All Filters
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {/* School */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              1. School (Faculty)
            </label>
            <select
              value={selectedSchoolId}
              onChange={(e) => {
                setSelectedSchoolId(e.target.value);
                setSelectedDepartmentId('ALL');
                setPage(1);
              }}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-futa-600 focus:bg-white focus:outline-none"
            >
              <option value="ALL">All FUTA Schools</option>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          </div>

          {/* Department */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              2. Department
            </label>
            <select
              value={selectedDepartmentId}
              onChange={(e) => {
                setSelectedDepartmentId(e.target.value);
                setPage(1);
              }}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-futa-600 focus:bg-white focus:outline-none"
            >
              <option value="ALL">All Departments</option>
              {availableDepartments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>

          {/* Level */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              3. Level (200L–500L)
            </label>
            <select
              value={selectedLevel}
              onChange={(e) => {
                setSelectedLevel(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value));
                setPage(1);
              }}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-futa-600 focus:bg-white focus:outline-none"
            >
              <option value="ALL">All Levels (200–500)</option>
              {LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl} Level
                </option>
              ))}
            </select>
          </div>

          {/* Semester */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              4. Semester
            </label>
            <select
              value={selectedSemester}
              onChange={(e) => {
                setSelectedSemester(e.target.value as Semester | 'ALL');
                setPage(1);
              }}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-futa-600 focus:bg-white focus:outline-none"
            >
              <option value="ALL">First & Second</option>
              <option value="FIRST">First Semester</option>
              <option value="SECOND">Second Semester</option>
            </select>
          </div>

          {/* Academic Session */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              5. Academic Session
            </label>
            <select
              value={selectedSession}
              onChange={(e) => {
                setSelectedSession(e.target.value);
                setPage(1);
              }}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-futa-600 focus:bg-white focus:outline-none"
            >
              <option value="ALL">Any Session</option>
              {ACADEMIC_SESSIONS.map((sess) => (
                <option key={sess} value={sess}>
                  {sess}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-slate-600">
          Showing <span className="font-bold text-slate-900">{paginatedCourses.length}</span> of{' '}
          <span className="font-bold text-slate-900">{filteredCourses.length}</span> courses
        </p>
        <div className="flex items-center gap-1.5">
          {LEVELS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => {
                setSelectedLevel(selectedLevel === lvl ? 'ALL' : lvl);
                setPage(1);
              }}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                selectedLevel === lvl
                  ? 'bg-futa-700 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {lvl}L
            </button>
          ))}
        </div>
      </div>

      {/* Course Cards Grid */}
      {paginatedCourses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <FolderOpen className="mx-auto h-12 w-12 text-slate-300" />
          <h3 className="mt-3 text-base font-bold text-slate-800">No Matching Courses Found</h3>
          <p className="mt-1 text-xs text-slate-500">
            Try clearing one of your filters or searching by a different course code.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 rounded-xl bg-futa-700 px-4 py-2 text-xs font-semibold text-white hover:bg-futa-800"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {paginatedCourses.map((course) => {
            const dept = departments.find((d) => d.id === course.departmentId);
            const isBookmarked = bookmarks.includes(course.id);
            const courseActiveUploads = uploads.filter(
              (u) => u.courseId === course.id && u.status === 'ACTIVE',
            );
            const pqCount = courseActiveUploads.filter((u) => u.type === 'PAST_QUESTION').length;
            const testCount = courseActiveUploads.filter((u) => u.type === 'TEST_QUESTION').length;
            const matCount = courseActiveUploads.filter((u) => u.type === 'COURSE_MATERIAL').length;

            return (
              <div
                key={course.id}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-futa-400 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-lg bg-futa-900 px-2.5 py-1 text-xs font-extrabold text-white">
                        {course.code}
                      </span>
                      <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700">
                        {course.level}L
                      </span>
                      <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
                        {course.semester === 'FIRST' ? '1st Sem' : '2nd Sem'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleBookmark(course.id);
                      }}
                      className={`rounded-xl p-2 transition ${
                        isBookmarked
                          ? 'bg-amber-100 text-amber-600'
                          : 'bg-slate-50 text-slate-400 hover:bg-slate-100 hover:text-slate-600'
                      }`}
                      title={isBookmarked ? 'Remove bookmark' : 'Bookmark course (FR-14)'}
                    >
                      <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-amber-500' : ''}`} />
                    </button>
                  </div>

                  <h3 className="mt-3 text-base font-bold text-slate-900 group-hover:text-futa-800">
                    {course.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {dept?.name || 'Department'} • {course.creditUnits} Credit Units
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                    <span>{pqCount} Past Qs</span>
                    <span>•</span>
                    <span>{testCount} Tests</span>
                    <span>•</span>
                    <span>{matCount} Materials</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectCourse(course)}
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-futa-50 py-2.5 text-xs font-bold text-futa-800 transition group-hover:bg-futa-700 group-hover:text-white"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Open Course Files ({courseActiveUploads.length})
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Bar (FR-15: All list endpoints are paginated) */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3">
          <span className="text-xs font-medium text-slate-600">
            Page <strong>{currentPage}</strong> of <strong>{totalPages}</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
