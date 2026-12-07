'use client';

import React, { useState } from 'react';
import {
  Award,
  Bookmark,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileBadge,
  KeyRound,
  Send,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { Course, UploadItem } from '../lib/types';
import { ACADEMIC_SESSIONS, LEVELS } from '../lib/futa-data';

interface StudentDashboardProps {
  onSelectCourse: (course: Course) => void;
  onPreviewUpload: (upload: UploadItem) => void;
  onDownloadUpload: (upload: UploadItem) => void;
  onNavigateToUpload?: () => void;
}

export function StudentDashboard({
  onSelectCourse,
  onPreviewUpload,
  onDownloadUpload,
  onNavigateToUpload,
}: StudentDashboardProps) {
  const {
    currentUser,
    courses,
    departments,
    bookmarks,
    toggleBookmark,
    recentDownloads,
    classRepRequests,
    submitClassRepRequest,
    changePassword,
  } = usePlatform();

  // Class Rep Request Form state (FR-16)
  const [fullName, setFullName] = useState(currentUser?.name || '');
  const [matricNumber, setMatricNumber] = useState(currentUser?.matricNumber || '');
  const [phone, setPhone] = useState('08030001234');
  const [departmentId, setDepartmentId] = useState(
    currentUser?.departmentId || departments[0]?.id || '',
  );
  const [level, setLevel] = useState<200 | 300 | 400 | 500>(currentUser?.level || 300);
  const [session, setSession] = useState(ACADEMIC_SESSIONS[1]);
  const [note, setNote] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [requestFeedback, setRequestFeedback] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  // Change Password Form state (FR-6)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordFeedback, setPasswordFeedback] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  if (!currentUser) return null;

  const bookmarkedCourses = courses.filter((c) => bookmarks.includes(c.id));
  const myRequests = classRepRequests.filter((r) => r.userId === currentUser.id);
  const hasPendingRequest = myRequests.some((r) => r.status === 'PENDING');

  const handleClassRepSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await submitClassRepRequest({
      fullName,
      matricNumber,
      phone,
      departmentId,
      level,
      session,
      note,
      proofFile,
    });
    setRequestFeedback(res);
    if (res.success) {
      setNote('');
      setProofFile(null);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await changePassword(currentPassword, newPassword);
    setPasswordFeedback(res);
    if (res.success) {
      setCurrentPassword('');
      setNewPassword('');
    }
  };

  return (
    <div className="space-y-8">
      {/* Profile Summary Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl bg-gradient-to-r from-futa-950 via-futa-900 to-indigo-950 p-6 text-white shadow-lg sm:flex-row sm:items-center sm:p-8">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-0.5 text-xs font-bold uppercase tracking-wider text-futa-100">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
              {currentUser.role.replace('_', ' ')}
            </span>
            {currentUser.matricNumber && (
              <span className="rounded-full bg-futa-800 px-3 py-0.5 font-mono text-xs font-semibold text-futa-200">
                {currentUser.matricNumber}
              </span>
            )}
            {currentUser.level && (
              <span className="rounded-full bg-futa-800 px-3 py-0.5 text-xs font-semibold text-futa-200">
                {currentUser.level} Level
              </span>
            )}
          </div>
          <h1 className="mt-2.5 text-2xl font-extrabold">{currentUser.name}</h1>
          <p className="mt-0.5 text-xs text-futa-200">
            {currentUser.department?.name || 'Computer Science'} •{' '}
            {currentUser.school?.name || 'School of Computing (SOC)'}
          </p>
        </div>

        {(currentUser.role === 'CLASS_REP' || currentUser.role === 'ADMIN') &&
          onNavigateToUpload && (
            <button
              type="button"
              onClick={onNavigateToUpload}
              className="inline-flex items-center gap-2 rounded-2xl bg-amber-400 px-5 py-3 text-xs font-extrabold text-slate-950 shadow-md transition hover:bg-amber-300"
            >
              <Award className="h-4 w-4" />
              Open Class Rep Upload Studio
            </button>
          )}
      </div>

      {/* Bookmarked Courses & Recent Downloads Grid (FR-14) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Bookmarked Courses */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <Bookmark className="h-5 w-5 text-amber-500 fill-amber-500" />
              <h2 className="text-base font-bold text-slate-900">
                Bookmarked Courses ({bookmarkedCourses.length})
              </h2>
            </div>
            <span className="text-xs text-slate-400">FR-14</span>
          </div>

          {bookmarkedCourses.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              You haven&apos;t bookmarked any courses yet. Tap the bookmark icon on any course card
              to save it here for exam week.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {bookmarkedCourses.map((course) => (
                <div
                  key={course.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 transition hover:border-futa-300"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-futa-900 px-2 py-0.5 text-xs font-bold text-white">
                        {course.code}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        {course.level}L • {course.semester === 'FIRST' ? '1st Sem' : '2nd Sem'}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-bold text-slate-900">{course.name}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectCourse(course)}
                      className="inline-flex items-center gap-1 rounded-xl bg-futa-50 px-3 py-1.5 text-xs font-bold text-futa-800 hover:bg-futa-700 hover:text-white"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleBookmark(course.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                      title="Remove bookmark"
                    >
                      <Bookmark className="h-4 w-4 fill-amber-500 text-amber-500" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Downloads (FR-14) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-futa-700" />
              <h2 className="text-base font-bold text-slate-900">
                Recent Downloads ({recentDownloads.length})
              </h2>
            </div>
            <span className="text-xs text-slate-400">FR-14</span>
          </div>

          {recentDownloads.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No recent downloads yet. Files you download from any course page will appear here for
              quick re-access.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {recentDownloads.slice(0, 5).map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-futa-100 px-2 py-0.5 text-[11px] font-bold text-futa-800">
                        {log.upload.session}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {new Date(log.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-sm font-bold text-slate-900">
                      {log.upload.title}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onPreviewUpload(log.upload)}
                      className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                      title="Preview"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDownloadUpload(log.upload)}
                      className="rounded-lg bg-futa-700 p-2 text-white hover:bg-futa-800"
                      title="Download again"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Class Rep Authorisation Section & Profile Password Settings (FR-16, FR-17, FR-6) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Class Rep Request Form & Status Tracker (2 cols) */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <FileBadge className="h-5 w-5 text-futa-700" />
              <h2 className="text-base font-bold text-slate-900">
                Class Representative Authorisation (FR-16 & FR-17)
              </h2>
            </div>
            <span
              className={`rounded-full px-3 py-0.5 text-xs font-bold ${
                currentUser.role === 'CLASS_REP'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              Current Status: {currentUser.role.replace('_', ' ')}
            </span>
          </div>

          {/* Existing Request History */}
          {myRequests.length > 0 && (
            <div className="mt-4 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Your Application History
              </p>
              {myRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      {req.level} Level Class Rep Application ({req.session})
                    </p>
                    <p className="text-slate-500">
                      Matric: {req.matricNumber} • Phone: {req.phone}
                    </p>
                    {req.reason && (
                      <p className="mt-1 text-rose-700">
                        <strong>Admin Note:</strong> {req.reason}
                      </p>
                    )}
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                      req.status === 'APPROVED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : req.status === 'PENDING'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {req.status === 'APPROVED' && <CheckCircle2 className="h-3.5 w-3.5" />}
                    {req.status === 'REJECTED' && <XCircle className="h-3.5 w-3.5" />}
                    {req.status}
                  </span>
                </div>
              ))}
            </div>
          )}

          {currentUser.role === 'CLASS_REP' ? (
            <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950">
              <div className="flex items-center gap-2.5">
                <UserCheck className="h-5 w-5 text-emerald-600" />
                <h3 className="text-sm font-bold">You Are an Authorised Class Representative</h3>
              </div>
              <p className="mt-1 text-xs text-emerald-800">
                Your account is verified to publish past questions, test papers, and course
                materials for your department. All uploads go live immediately.
              </p>
            </div>
          ) : hasPendingRequest ? (
            <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
              <h3 className="text-sm font-bold">Application Under Admin Review (FR-17)</h3>
              <p className="mt-1 text-xs text-amber-800">
                Only one pending request is permitted per student. You will receive an email
                notification as soon as an administrator approves or reviews your request.
              </p>
            </div>
          ) : (
            <form onSubmit={handleClassRepSubmit} className="mt-5 space-y-4">
              <p className="text-xs text-slate-600">
                Are you an elected departmental Class Rep? Submit your details and optional proof
                (photo of Class Rep ID or HOD appointment letter) to unlock upload privileges.
              </p>

              {requestFeedback && (
                <div
                  className={`rounded-xl border p-3 text-xs font-medium ${
                    requestFeedback.success
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-rose-200 bg-rose-50 text-rose-800'
                  }`}
                >
                  {requestFeedback.message}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Matric Number
                  </label>
                  <input
                    type="text"
                    required
                    value={matricNumber}
                    onChange={(e) => setMatricNumber(e.target.value)}
                    placeholder="CSC/21/0412"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Phone Number</label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0803..."
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Department</label>
                  <select
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Level</label>
                  <select
                    value={level}
                    onChange={(e) => setLevel(Number(e.target.value) as 200 | 300 | 400 | 500)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                  >
                    {LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl} Level
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Session</label>
                  <select
                    value={session}
                    onChange={(e) => setSession(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                  >
                    {ACADEMIC_SESSIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Verification Proof (Optional ID / Appointment Letter)
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Short Note to Admin
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="E.g. Elected 300L Class Rep for CSC..."
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl bg-futa-700 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-futa-800"
              >
                <Send className="h-3.5 w-3.5" />
                Submit Class Rep Request
              </button>
            </form>
          )}
        </div>

        {/* Profile & Change Password Card (FR-6) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
            <KeyRound className="h-5 w-5 text-futa-700" />
            <h2 className="text-base font-bold text-slate-900">Change Password (FR-6)</h2>
          </div>

          <form onSubmit={handlePasswordSubmit} className="mt-4 space-y-4">
            {passwordFeedback && (
              <div
                className={`rounded-xl border p-3 text-xs font-medium ${
                  passwordFeedback.success
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {passwordFeedback.message}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700">Current Password</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                New Password (min 8 characters)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
            >
              Update Password
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
