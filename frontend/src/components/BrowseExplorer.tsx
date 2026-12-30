'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Filter,
  FolderOpen,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { Course, Semester } from '../lib/types';
import { LEVELS } from '../lib/futa-data';

interface BrowseExplorerProps {
  onSelectCourse: (course: Course) => void;
}

export function BrowseExplorer({ onSelectCourse }: BrowseExplorerProps) {
  const { schools, departments, courses, bookmarks, toggleBookmark, fetchCourses } = usePlatform();

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>('ALL');
  const [selectedDepartmentId, setSelectedDepartmentId] = useState<string>('ALL');
  const [selectedLevel, setSelectedLevel] = useState<number | 'ALL'>('ALL');
  const [selectedSemester, setSelectedSemester] = useState<Semester | 'ALL'>('ALL');

  const [page, setPage] = useState(1);
  const pageSize = 9;

  const [paginatedCourses, setPaginatedCourses] = useState<Course[]>([]);
  const [totalCourses, setTotalCourses] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(false);

  const availableDepartments = useMemo(() => {
    if (selectedSchoolId === 'ALL') return departments;
    return departments.filter((d) => d.schoolId === selectedSchoolId);
  }, [departments, selectedSchoolId]);

  // Debounce search input so we don't fire a request on every keystroke
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Server-side filtered & paginated course fetch (scales to unlimited courses)
  useEffect(() => {
    let active = true;
    setIsLoading(true);

    fetchCourses({
      schoolId: selectedSchoolId !== 'ALL' ? selectedSchoolId : undefined,
      departmentId: selectedDepartmentId !== 'ALL' ? selectedDepartmentId : undefined,
      level: selectedLevel !== 'ALL' ? selectedLevel : undefined,
      semester: selectedSemester !== 'ALL' ? selectedSemester : undefined,
      search: debouncedSearch || undefined,
      page,
      limit: pageSize,
    }).then((res) => {
      if (!active) return;
      setPaginatedCourses(res.data || []);
      setTotalCourses(res.meta?.total ?? 0);
      setTotalPages(Math.max(1, res.meta?.totalPages ?? 1));
      setIsLoading(false);
    });

    return () => {
      active = false;
    };
  }, [
    fetchCourses,
    selectedSchoolId,
    selectedDepartmentId,
    selectedLevel,
    selectedSemester,
    debouncedSearch,
    page,
    courses,
  ]);

  const currentPage = Math.min(page, totalPages);

  const resetFilters = () => {
    setSearchQuery('');
    setDebouncedSearch('');
    setSelectedSchoolId('ALL');
    setSelectedDepartmentId('ALL');
    setSelectedLevel('ALL');
    setSelectedSemester('ALL');
    setPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Hero Search Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-futa-950 via-futa-900 to-indigo-950 p-6 text-white shadow-lg sm:p-8">
        {/* Subtle Academic Geometric Watermark */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-72 w-72 opacity-15 sm:h-80 sm:w-80"
          viewBox="0 0 320 320"
          fill="none"
        >
          <circle cx="160" cy="160" r="140" stroke="#c4b5fd" strokeWidth="1.5" strokeDasharray="6 6" />
          <circle cx="160" cy="160" r="100" stroke="#93c5fd" strokeWidth="1.5" />
          <circle cx="160" cy="160" r="58" stroke="#e9d5ff" strokeWidth="1.5" />
          <path d="M20 160H300M160 20V300" stroke="#c4b5fd" strokeWidth="1" strokeOpacity="0.6" />
          <circle cx="160" cy="60" r="5" fill="#93c5fd" />
          <circle cx="260" cy="160" r="5" fill="#c4b5fd" />
          <circle cx="102" cy="242" r="4" fill="#6ee7b7" />
        </svg>

        <div className="relative z-10 max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-futa-200 backdrop-blur-sm">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            <span>Federal University of Technology Akure • 200L to 500L</span>
          </div>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
            Find Past Questions, Test Papers & Course Materials
          </h1>
          <p className="mt-1.5 text-xs text-futa-200 sm:text-sm">
            Verified uploads from departmental Class Representatives, organised by school,
            department, level, and semester.
          </p>

          <div className="relative mt-5">
            <Search className="pointer-events-none absolute left-4 top-3.5 h-5 w-5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search course code or title..."
              className={`w-full rounded-2xl border-0 bg-white py-3.5 pl-11 text-sm font-medium text-slate-900 shadow-lg placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-futa-400 ${
                searchQuery ? 'pr-20' : 'pr-4'
              }`}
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

      {/* Academic Hierarchy Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
            <Filter className="h-4 w-4 text-futa-700" />
            <span>Filter Courses</span>
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-futa-700 hover:underline"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Filters
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              School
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

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Department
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

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Level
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

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Semester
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
        </div>
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-slate-600">
          Showing <span className="font-bold text-slate-900">{paginatedCourses.length}</span> of{' '}
          <span className="font-bold text-slate-900">{totalCourses}</span> courses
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
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              {lvl}L
            </button>
          ))}
        </div>
      </div>

      {/* Course Cards Grid */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-slate-500">
          <Loader2 className="h-7 w-7 animate-spin text-futa-700" />
          <p className="mt-2 text-xs font-medium">Loading courses...</p>
        </div>
      ) : paginatedCourses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <FolderOpen className="mx-auto h-12 w-12 text-slate-300" />
          <h3 className="mt-3 text-base font-bold text-slate-800">
            {totalCourses === 0 &&
            selectedSchoolId === 'ALL' &&
            selectedDepartmentId === 'ALL' &&
            selectedLevel === 'ALL' &&
            selectedSemester === 'ALL' &&
            !debouncedSearch.trim()
              ? 'No Courses Added Yet'
              : 'No Matching Courses Found'}
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            {totalCourses === 0 &&
            selectedSchoolId === 'ALL' &&
            selectedDepartmentId === 'ALL' &&
            selectedLevel === 'ALL' &&
            selectedSemester === 'ALL' &&
            !debouncedSearch.trim()
              ? 'Courses will appear here automatically once seeded or added by the Platform Administrator.'
              : 'Try adjusting your school, department, level, or semester filters.'}
          </p>
          {(selectedSchoolId !== 'ALL' ||
            selectedDepartmentId !== 'ALL' ||
            selectedLevel !== 'ALL' ||
            selectedSemester !== 'ALL' ||
            Boolean(debouncedSearch.trim())) && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 rounded-xl bg-futa-700 px-4 py-2 text-xs font-semibold text-white hover:bg-futa-800"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {paginatedCourses.map((course) => {
            const dept =
              course.department || departments.find((d) => d.id === course.departmentId);
            const isBookmarked = bookmarks.includes(course.id);
            const uploadCount = course.activeUploadCount ?? 0;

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
                      title={isBookmarked ? 'Remove bookmark' : 'Bookmark course'}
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

                <div className="mt-5 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => onSelectCourse(course)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-futa-50 py-2.5 text-xs font-bold text-futa-800 transition group-hover:bg-futa-700 group-hover:text-white"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Open Course Resources ({uploadCount})
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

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
