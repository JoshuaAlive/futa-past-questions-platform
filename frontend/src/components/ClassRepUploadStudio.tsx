'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileCheck,
  FilePlus2,
  Fingerprint,
  Lock,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { ACADEMIC_SESSIONS, LEVELS } from '../lib/futa-data';
import { Semester, UploadItem, UploadType } from '../lib/types';
import { computeFilesSha256, formatBytes } from '../lib/hash';

interface ClassRepUploadStudioProps {
  onPreviewUpload: (upload: UploadItem) => void;
}

export function ClassRepUploadStudio({ onPreviewUpload }: ClassRepUploadStudioProps) {
  const {
    currentUser,
    departments,
    courses,
    uploads,
    createUpload,
    updateUploadMetadata,
    deleteUpload,
  } = usePlatform();

  // FR-22 Metadata states
  const [departmentId, setDepartmentId] = useState(
    currentUser?.departmentId || departments[0]?.id || '',
  );
  const [level, setLevel] = useState<200 | 300 | 400 | 500>(currentUser?.level || 300);

  const matchingCourses = useMemo(() => {
    return courses.filter((c) => c.departmentId === departmentId && c.level === level);
  }, [courses, departmentId, level]);

  const [courseId, setCourseId] = useState(matchingCourses[0]?.id || courses[0]?.id || '');
  const [type, setType] = useState<UploadType>('PAST_QUESTION');
  const [session, setSession] = useState(ACADEMIC_SESSIONS[1]); // e.g. "2024/2025"
  const [semester, setSemester] = useState<Semester>('FIRST');
  const [title, setTitle] = useState('');
  const [testNumber, setTestNumber] = useState<string>('1');
  const [adminOverride, setAdminOverride] = useState(false);

  // Selected files & live SHA-256 hash preview
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [liveSha256, setLiveSha256] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Result / Duplicate Conflict feedback (FR-25)
  const [feedback, setFeedback] = useState<{
    success: boolean;
    message: string;
    existingItem?: {
      id: string;
      title: string;
      courseCode: string;
      session: string;
      semester: Semester;
      type: UploadType;
      fileUrl: string;
    };
  } | null>(null);

  // Editing own upload modal state (FR-26)
  const [editingUpload, setEditingUpload] = useState<UploadItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSession, setEditSession] = useState('');
  const [editSemester, setEditSemester] = useState<Semester>('FIRST');
  const [editType, setEditType] = useState<UploadType>('PAST_QUESTION');

  // FR-20: Ordinary students cannot see or access upload features
  if (!currentUser || (currentUser.role !== 'CLASS_REP' && currentUser.role !== 'ADMIN')) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center">
        <Lock className="mx-auto h-10 w-10 text-amber-600" />
        <h3 className="mt-3 text-base font-bold text-slate-900">
          Class Representative Authorisation Required (FR-20)
        </h3>
        <p className="mx-auto mt-1 max-w-md text-xs text-slate-600">
          Only verified Class Representatives and Administrators can access the Upload Studio. Submit
          a Class Rep request from your Student Dashboard or use the top demo switcher to switch to
          Class Rep view.
        </p>
      </div>
    );
  }

  const activeCourseId = matchingCourses.some((c) => c.id === courseId)
    ? courseId
    : matchingCourses[0]?.id || '';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files ? Array.from(e.target.files) : [];
    setSelectedFiles(fileList);
    setFeedback(null);
    if (fileList.length > 0) {
      const hash = await computeFilesSha256(fileList);
      setLiveSha256(hash);
    } else {
      setLiveSha256('');
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourseId) {
      setFeedback({
        success: false,
        message: 'Please select a valid course for the chosen department and level.',
      });
      return;
    }

    setIsSubmitting(true);
    setFeedback(null);

    const res = await createUpload({
      courseId: activeCourseId,
      type,
      session,
      semester,
      title: title.trim() || undefined,
      testNumber: type === 'TEST_QUESTION' && testNumber ? Number(testNumber) : undefined,
      files: selectedFiles,
      adminOverride,
    });

    setIsSubmitting(false);
    setFeedback({
      success: res.success,
      message: res.message,
      existingItem: res.conflict?.existingItem,
    });

    if (res.success) {
      setSelectedFiles([]);
      setLiveSha256('');
      setTitle('');
    }
  };

  // FR-26 & Section 7.7: My uploads and upload stats (views, downloads)
  const myUploads = uploads.filter(
    (u) => u.uploaderId === currentUser.id && u.status !== 'REMOVED',
  );
  const totalViews = myUploads.reduce((sum, u) => sum + u.views, 0);
  const totalDownloads = myUploads.reduce((sum, u) => sum + u.downloads, 0);

  const startEditing = (item: UploadItem) => {
    setEditingUpload(item);
    setEditTitle(item.title);
    setEditSession(item.session);
    setEditSemester(item.semester);
    setEditType(item.type);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUpload) return;
    updateUploadMetadata(editingUpload.id, {
      title: editTitle,
      session: editSession,
      semester: editSemester,
      type: editType,
    });
    setEditingUpload(null);
  };

  return (
    <div className="space-y-8">
      {/* Class Rep KPI Summary Cards (Section 7.7) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            My Published Uploads
          </p>
          <p className="mt-2 text-3xl font-extrabold text-futa-900">{myUploads.length}</p>
          <p className="mt-1 text-xs text-emerald-700 font-medium">
            Goes live immediately upon upload (FR-24)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Total Student Views
          </p>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">
            {totalViews.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">In-browser PDF & image previews</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Total CDN Downloads
          </p>
          <p className="mt-2 text-3xl font-extrabold text-indigo-700">
            {totalDownloads.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">Direct Cloudinary CDN delivery</p>
        </div>
      </div>

      {/* Upload Form (FR-21 to FR-25) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <UploadCloud className="h-5 w-5 text-futa-700" />
            <h2 className="text-base font-bold text-slate-900">
              Class Rep Upload Studio (Immediate Publish • SHA-256 Duplicate Guard)
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Supported files: PDF, JPG, PNG, DOCX, PPTX up to 10 MB per file. Selecting multiple
            images (JPG/PNG) automatically combines them into one PDF (FR-23).
          </p>
        </div>

        <form onSubmit={handleUploadSubmit} className="space-y-5 p-6">
          {/* Feedback & Duplicate Detection Alert (FR-25) */}
          {feedback && (
            <div
              className={`rounded-2xl border p-4 ${
                feedback.success
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                  : 'border-rose-300 bg-rose-50 text-rose-950'
              }`}
            >
              <div className="flex items-start gap-3">
                {feedback.success ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
                ) : (
                  <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
                )}
                <div className="flex-1 text-xs">
                  <p className="text-sm font-bold">
                    {feedback.success ? 'Upload Published Live!' : 'Duplicate Upload Blocked (FR-25)'}
                  </p>
                  <p className="mt-1 leading-relaxed">{feedback.message}</p>

                  {feedback.existingItem && (
                    <div className="mt-3 rounded-xl border border-rose-200 bg-white p-3 text-slate-800">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                        Existing Item on Platform:
                      </p>
                      <p className="mt-1 font-bold text-slate-900">{feedback.existingItem.title}</p>
                      <p className="mt-0.5 text-slate-500">
                        {feedback.existingItem.courseCode} • {feedback.existingItem.session} •{' '}
                        {feedback.existingItem.semester} Semester
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Upload Type Selector (FR-21) */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
              1. Content Type (FR-21)
            </label>
            <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {(
                [
                  {
                    id: 'PAST_QUESTION',
                    label: 'Past Question',
                    desc: 'Unique per course + session + semester',
                  },
                  {
                    id: 'TEST_QUESTION',
                    label: 'Test Question',
                    desc: 'Mid-semester test or quiz (optional test #)',
                  },
                  {
                    id: 'COURSE_MATERIAL',
                    label: 'Course Material',
                    desc: 'Lecture notes, slides, handouts (title required)',
                  },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setType(item.id)}
                  className={`rounded-xl border p-3.5 text-left transition ${
                    type === item.id
                      ? 'border-futa-700 bg-futa-50/80 ring-2 ring-futa-600/20'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-bold text-slate-900">{item.label}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">{item.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Academic Metadata Grid (FR-22) */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                2. Department
              </label>
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs font-semibold text-slate-800 focus:border-futa-600 focus:outline-none"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                3. Level (200–500)
              </label>
              <select
                value={level}
                onChange={(e) => setLevel(Number(e.target.value) as 200 | 300 | 400 | 500)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs font-semibold text-slate-800 focus:border-futa-600 focus:outline-none"
              >
                {LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl} Level
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                4. Seeded Course
              </label>
              <select
                value={activeCourseId}
                onChange={(e) => setCourseId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs font-semibold text-slate-800 focus:border-futa-600 focus:outline-none"
              >
                {matchingCourses.length === 0 ? (
                  <option value="">No seeded courses for {level}L in this dept</option>
                ) : (
                  matchingCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                5. Academic Session
              </label>
              <select
                value={session}
                onChange={(e) => setSession(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs font-semibold text-slate-800 focus:border-futa-600 focus:outline-none"
              >
                {ACADEMIC_SESSIONS.map((sess) => (
                  <option key={sess} value={sess}>
                    {sess}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                6. Semester
              </label>
              <select
                value={semester}
                onChange={(e) => setSemester(e.target.value as Semester)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs font-semibold text-slate-800 focus:border-futa-600 focus:outline-none"
              >
                <option value="FIRST">First Semester</option>
                <option value="SECOND">Second Semester</option>
              </select>
            </div>

            {type === 'TEST_QUESTION' ? (
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Test Number (Optional)
                </label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={testNumber}
                  onChange={(e) => setTestNumber(e.target.value)}
                  placeholder="e.g. 1 or 2"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs font-semibold text-slate-800 focus:border-futa-600 focus:outline-none"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  {type === 'COURSE_MATERIAL'
                    ? 'Material Title (Required • FR-22)'
                    : 'Custom Title (Optional)'}
                </label>
                <input
                  type="text"
                  required={type === 'COURSE_MATERIAL'}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    type === 'COURSE_MATERIAL'
                      ? 'e.g. Lecture Notes: Modules 1 to 5'
                      : 'Auto-generated if left blank'
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs text-slate-800 focus:border-futa-600 focus:outline-none"
                />
              </div>
            )}
          </div>

          {type === 'TEST_QUESTION' && (
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Custom Title / Lecturer Note (Optional)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Mid-Semester Test 1 (Dr. Thompson)"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-futa-600 focus:outline-none"
              />
            </div>
          )}

          {/* File Dropzone (FR-23) */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
              7. Select File(s) — PDF, JPG, PNG, DOCX, PPTX (Max 10 MB)
            </label>
            <label className="mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center transition hover:border-futa-500 hover:bg-futa-50/40">
              <FilePlus2 className="h-8 w-8 text-futa-700" />
              <span className="mt-2 text-xs font-bold text-slate-800">
                Click to choose file(s) from your phone or computer
              </span>
              <span className="mt-1 text-[11px] text-slate-500">
                Select multiple JPG/PNG photos to automatically combine them into a single PDF
              </span>
              <input
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,.png,.docx,.pptx"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {selectedFiles.length > 0 && (
              <div className="mt-3 rounded-xl border border-futa-200 bg-futa-50/60 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-slate-900">
                    <FileCheck className="h-4 w-4 text-futa-700" />
                    <span>
                      {selectedFiles.length === 1
                        ? selectedFiles[0].name
                        : `${selectedFiles.length} image files (will be combined into 1 PDF)`}
                    </span>
                  </div>
                  <span className="text-slate-500">
                    Total Size:{' '}
                    {formatBytes(selectedFiles.reduce((sum, f) => sum + f.size, 0))}
                  </span>
                </div>

                {liveSha256 && (
                  <div className="mt-2 flex items-center gap-1.5 font-mono text-[11px] text-futa-900">
                    <Fingerprint className="h-3.5 w-3.5 shrink-0 text-futa-700" />
                    <span className="truncate">Computed SHA-256: {liveSha256}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Admin Override Checkbox for Past Question Metadata Uniqueness (FR-25) */}
          {currentUser.role === 'ADMIN' && type === 'PAST_QUESTION' && (
            <label className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <input
                type="checkbox"
                checked={adminOverride}
                onChange={(e) => setAdminOverride(e.target.checked)}
                className="rounded text-futa-700"
              />
              <span>
                <strong>Admin Override (FR-25):</strong> Allow uploading a legitimately different
                version of a Past Question even if one already exists for this course + session +
                semester.
              </span>
            </label>
          )}

          <button
            type="submit"
            disabled={isSubmitting || selectedFiles.length === 0}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-futa-700 py-3 text-sm font-bold text-white shadow-sm hover:bg-futa-800 disabled:opacity-50"
          >
            <UploadCloud className="h-4 w-4" />
            {isSubmitting ? 'Checking SHA-256 & Publishing...' : 'Verify & Publish Immediately'}
          </button>
        </form>
      </div>

      {/* My Uploads Management Table (FR-26) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h3 className="text-base font-bold text-slate-900">
            My Uploaded Materials (FR-26: View, Edit Metadata & Delete)
          </h3>
          <p className="text-xs text-slate-500">
            Manage all past questions, test papers, and materials you have contributed.
          </p>
        </div>

        {myUploads.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            You have not uploaded any materials yet. Use the form above to publish your first item.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {myUploads.map((item) => {
              const itemCourse = courses.find((c) => c.id === item.courseId);
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-futa-900 px-2 py-0.5 text-xs font-bold text-white">
                        {itemCourse?.code || 'COURSE'}
                      </span>
                      <span className="rounded-md bg-futa-100 px-2 py-0.5 text-xs font-semibold text-futa-800">
                        {item.session} • {item.semester === 'FIRST' ? '1st Sem' : '2nd Sem'}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {item.type.replace('_', ' ')}
                      </span>
                      {item.status === 'HIDDEN' && (
                        <span className="rounded-md bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-700">
                          AUTO-HIDDEN (Pending Admin Review)
                        </span>
                      )}
                    </div>
                    <h4 className="mt-1.5 text-sm font-bold text-slate-900">{item.title}</h4>
                    <div className="mt-1 flex items-center gap-4 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3.5 w-3.5" /> {item.views} views
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Download className="h-3.5 w-3.5" /> {item.downloads} downloads
                      </span>
                      <span className="font-mono text-[11px]">
                        SHA-256: {item.fileHash.slice(0, 12)}…
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onPreviewUpload(item)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditing(item)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-futa-700 hover:bg-futa-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit Metadata
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteUpload(item.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit Metadata Modal (FR-26) */}
      {editingUpload && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">Edit Upload Metadata (FR-26)</h3>
            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Title</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Session</label>
                  <select
                    value={editSession}
                    onChange={(e) => setEditSession(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                  >
                    {ACADEMIC_SESSIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Semester</label>
                  <select
                    value={editSemester}
                    onChange={(e) => setEditSemester(e.target.value as Semester)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                  >
                    <option value="FIRST">First Semester</option>
                    <option value="SECOND">Second Semester</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Type</label>
                <select
                  value={editType}
                  onChange={(e) => setEditType(e.target.value as UploadType)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                >
                  <option value="PAST_QUESTION">Past Question</option>
                  <option value="TEST_QUESTION">Test Question</option>
                  <option value="COURSE_MATERIAL">Course Material</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUpload(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-futa-700 px-4 py-2 text-xs font-bold text-white"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
