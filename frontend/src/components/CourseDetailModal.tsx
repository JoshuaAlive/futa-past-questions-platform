'use client';

import React, { useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Calendar,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Flag,
  Layers,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Course, UploadItem, UploadType } from '../lib/types';
import { usePlatform } from '../context/PlatformContext';
import { formatBytes } from '../lib/hash';

interface CourseDetailModalProps {
  course: Course | null;
  onClose: () => void;
  onPreview: (upload: UploadItem) => void;
  onDownload: (upload: UploadItem) => void;
  onReport: (upload: UploadItem) => void;
}

export function CourseDetailModal({
  course,
  onClose,
  onPreview,
  onDownload,
  onReport,
}: CourseDetailModalProps) {
  const { uploads, bookmarks, toggleBookmark, departments } = usePlatform();
  const [activeTab, setActiveTab] = useState<UploadType>('PAST_QUESTION');
  const [sessionFilter, setSessionFilter] = useState<string>('ALL');

  if (!course) return null;

  const isBookmarked = bookmarks.includes(course.id);
  const dept = departments.find((d) => d.id === course.departmentId);

  // FR-12: Only ACTIVE items are visible to students; sorted by session (newest first)
  const courseUploads = uploads
    .filter((u) => u.courseId === course.id && u.status === 'ACTIVE')
    .sort((a, b) => b.session.localeCompare(a.session));

  const availableSessions = Array.from(new Set(courseUploads.map((u) => u.session))).sort((a, b) =>
    b.localeCompare(a),
  );

  const filteredUploads = courseUploads.filter(
    (u) => (sessionFilter === 'ALL' || u.session === sessionFilter) && u.type === activeTab,
  );

  const counts = {
    PAST_QUESTION: courseUploads.filter(
      (u) =>
        (sessionFilter === 'ALL' || u.session === sessionFilter) && u.type === 'PAST_QUESTION',
    ).length,
    TEST_QUESTION: courseUploads.filter(
      (u) =>
        (sessionFilter === 'ALL' || u.session === sessionFilter) && u.type === 'TEST_QUESTION',
    ).length,
    COURSE_MATERIAL: courseUploads.filter(
      (u) =>
        (sessionFilter === 'ALL' || u.session === sessionFilter) && u.type === 'COURSE_MATERIAL',
    ).length,
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/70 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200">
        {/* Course Header */}
        <div className="border-b border-slate-200 bg-gradient-to-r from-futa-950 via-futa-900 to-indigo-950 px-5 py-5 text-white sm:px-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-extrabold tracking-wide text-white backdrop-blur-sm">
                  {course.code}
                </span>
                <span className="rounded-lg bg-futa-700/60 px-2.5 py-1 text-xs font-semibold text-futa-100">
                  {course.level} Level
                </span>
                <span className="rounded-lg bg-futa-700/60 px-2.5 py-1 text-xs font-semibold text-futa-100">
                  {course.semester === 'FIRST' ? 'First Semester' : 'Second Semester'}
                </span>
                <span className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-200">
                  {course.creditUnits} Units
                </span>
              </div>
              <h2 className="mt-2.5 text-lg font-bold sm:text-xl">{course.name}</h2>
              <p className="mt-1 text-xs text-futa-200">
                {dept?.name || 'Department'} ({dept?.code}) • { dept?.school?.code || 'FUTA'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleBookmark(course.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  isBookmarked
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-slate-950' : ''}`} />
                <span className="hidden sm:inline">{isBookmarked ? 'Bookmarked' : 'Bookmark'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-white/10 p-2 text-white hover:bg-white/20"
                aria-label="Close course modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Filter Bar & Grouped Content Tabs (FR-12) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3 sm:px-7">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('PAST_QUESTION')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                activeTab === 'PAST_QUESTION'
                  ? 'bg-futa-700 text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              Past Questions ({counts.PAST_QUESTION})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('TEST_QUESTION')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                activeTab === 'TEST_QUESTION'
                  ? 'bg-futa-700 text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Test Questions ({counts.TEST_QUESTION})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('COURSE_MATERIAL')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                activeTab === 'COURSE_MATERIAL'
                  ? 'bg-futa-700 text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Materials ({counts.COURSE_MATERIAL})
            </button>
          </div>

          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-slate-400" />
            <select
              value={sessionFilter}
              onChange={(e) => setSessionFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-futa-600 focus:outline-none"
            >
              <option value="ALL">All Academic Sessions</option>
              {availableSessions.map((sess) => (
                <option key={sess} value={sess}>
                  {sess} Session
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Grouped Items List (Sorted by Session Newest First) */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-3">
          {filteredUploads.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
              <FileText className="mx-auto h-10 w-10 text-slate-400" />
              <h4 className="mt-3 text-sm font-bold text-slate-800">
                No {activeTab.replace('_', ' ').toLowerCase()}s found for this selection
              </h4>
              <p className="mt-1 text-xs text-slate-500">
                Verified Class Representatives can contribute materials from the Upload Studio.
              </p>
            </div>
          ) : (
            filteredUploads.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-futa-300 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-md bg-futa-100 px-2.5 py-0.5 text-xs font-bold text-futa-900">
                      {item.session}
                    </span>
                    <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                      {item.semester === 'FIRST' ? '1st Semester' : '2nd Semester'}
                    </span>
                    {item.testNumber && (
                      <span className="inline-flex items-center rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                        Test #{item.testNumber}
                      </span>
                    )}
                    <span className="text-xs text-slate-400">{formatBytes(item.fileSize)}</span>
                  </div>

                  <h4 className="mt-1.5 text-sm font-bold text-slate-900 sm:text-base">
                    {item.title}
                  </h4>

                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {item.uploader?.name || 'Verified Class Rep'}
                    </span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      <Eye className="h-3.5 w-3.5" /> {item.views} views
                    </span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      <Download className="h-3.5 w-3.5" /> {item.downloads} downloads
                    </span>
                  </div>
                </div>

                {/* Action Buttons: Preview, Download, Report */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPreview(item)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Eye className="h-3.5 w-3.5 text-futa-700" />
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => onDownload(item)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-futa-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-futa-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </button>
                  <button
                    type="button"
                    onClick={() => onReport(item)}
                    className="rounded-xl border border-slate-200 p-2 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                    title="Report wrong course, wrong file, or spam (FR-27)"
                  >
                    <Flag className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
