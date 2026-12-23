'use client';

import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Flag,
  Layers,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { Course, CourseTopicSummary, UploadItem, UploadType } from '../lib/types';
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
  const {
    bookmarks,
    toggleBookmark,
    departments,
    fetchCourseDetail,
    fetchCourseRepeatedTopics,
  } = usePlatform();
  const [activeTab, setActiveTab] = useState<UploadType>('PAST_QUESTION');
  const [sessionFilter, setSessionFilter] = useState<string>('ALL');
  const [isLoading, setIsLoading] = useState(false);
  const [topicSummary, setTopicSummary] = useState<CourseTopicSummary | null>(null);
  const [showRepeatedTopics, setShowRepeatedTopics] = useState(true);
  const [grouped, setGrouped] = useState<{
    pastQuestions: UploadItem[];
    testQuestions: UploadItem[];
    courseMaterials: UploadItem[];
  }>({
    pastQuestions: [],
    testQuestions: [],
    courseMaterials: [],
  });
  const [availableSessions, setAvailableSessions] = useState<string[]>([]);

  useEffect(() => {
    if (!course) return;
    let active = true;
    setIsLoading(true);
    fetchCourseDetail(course.id, sessionFilter).then((detail) => {
      if (!active) return;
      if (detail) {
        setGrouped(detail.grouped);
        if (sessionFilter === 'ALL') {
          setAvailableSessions(detail.availableSessions || []);
        }
      }
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [course, sessionFilter, fetchCourseDetail]);

  useEffect(() => {
    setTopicSummary(null);
    if (!course) return;
    let active = true;
    fetchCourseRepeatedTopics(course.id).then((res) => {
      if (active && res.available && res.summary) {
        setTopicSummary(res.summary);
      }
    });
    return () => {
      active = false;
    };
  }, [course, fetchCourseRepeatedTopics]);

  if (!course) return null;

  const isBookmarked = bookmarks.includes(course.id);
  const dept = course.department || departments.find((d) => d.id === course.departmentId);

  const itemsForActiveTab =
    activeTab === 'PAST_QUESTION'
      ? grouped.pastQuestions
      : activeTab === 'TEST_QUESTION'
        ? grouped.testQuestions
        : grouped.courseMaterials;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/70 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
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
                {dept?.name || 'Department'} ({dept?.code})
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

        {/* Filter Bar & Grouped Content Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3 sm:px-7">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('PAST_QUESTION')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                activeTab === 'PAST_QUESTION'
                  ? 'bg-futa-700 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              Past Questions ({grouped.pastQuestions.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('TEST_QUESTION')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                activeTab === 'TEST_QUESTION'
                  ? 'bg-futa-700 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Test Questions ({grouped.testQuestions.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('COURSE_MATERIAL')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                activeTab === 'COURSE_MATERIAL'
                  ? 'bg-futa-700 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Materials ({grouped.courseMaterials.length})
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

        {/* Grouped Items List */}
        <div className="flex-1 space-y-3 overflow-y-auto p-5 sm:p-7">
          {topicSummary?.summaryJson && topicSummary.summaryJson.topics?.length > 0 && (
            <div className="rounded-2xl border border-futa-200 bg-gradient-to-br from-futa-50/80 via-white to-indigo-50/50 p-4 shadow-sm">
              <button
                type="button"
                onClick={() => setShowRepeatedTopics((prev) => !prev)}
                className="flex w-full items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-futa-700 text-white">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-futa-950 sm:text-sm">
                      High-Yield Topics
                    </h4>
                    <p className="text-[11px] text-slate-600">
                      Analyzed across {(topicSummary.sessionsCovered || []).length} session(s)
                      {(topicSummary.sessionsCovered || []).length > 0
                        ? ` (${(topicSummary.sessionsCovered || []).slice(0, 4).join(', ')})`
                        : ''}
                    </p>
                  </div>
                </div>
                {showRepeatedTopics ? (
                  <ChevronUp className="h-4 w-4 text-slate-500" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-500" />
                )}
              </button>

              {showRepeatedTopics && (
                <div className="mt-3 space-y-2.5 border-t border-futa-100 pt-3">
                  {topicSummary.summaryJson.overview && (
                    <p className="text-xs leading-relaxed text-slate-700">
                      {topicSummary.summaryJson.overview}
                    </p>
                  )}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {topicSummary.summaryJson.topics.map((item) => (
                      <div
                        key={item.topic}
                        className="rounded-xl border border-slate-200 bg-white p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-bold text-slate-900">{item.topic}</p>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              item.priority === 'HIGH'
                                ? 'bg-rose-100 text-rose-800'
                                : item.priority === 'MEDIUM'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {item.priority}
                          </span>
                        </div>
                        {item.note && (
                          <p className="mt-1 text-[11px] leading-snug text-slate-600">
                            {item.note}
                          </p>
                        )}
                        {item.sessions.length > 0 && (
                          <p className="mt-1.5 text-[10px] font-semibold text-futa-700">
                            Seen in: {item.sessions.join(', ')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-12 text-slate-500">
              <Loader2 className="h-7 w-7 animate-spin text-futa-700" />
              <p className="mt-2 text-xs font-medium">Loading course resources...</p>
            </div>
          ) : itemsForActiveTab.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
              <FileText className="mx-auto h-10 w-10 text-slate-400" />
              <h4 className="mt-3 text-sm font-bold text-slate-800">
                No {activeTab.replace('_', ' ').toLowerCase()}s uploaded yet
              </h4>
              <p className="mt-1 text-xs text-slate-500">
                Verified Class Representatives can upload resources for this course.
              </p>
            </div>
          ) : (
            itemsForActiveTab.map((item) => (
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
                    <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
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

                <div className="flex shrink-0 items-center gap-2">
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
                    title="Report content"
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
