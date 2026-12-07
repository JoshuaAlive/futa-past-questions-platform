'use client';

import React, { useState } from 'react';
import {
  AlertOctagon,
  BarChart3,
  CheckCircle2,
  Database,
  Eye,
  FileText,
  Flag,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { LEVELS } from '../lib/futa-data';
import { Role, Semester, UploadItem } from '../lib/types';

interface AdminDashboardProps {
  onPreviewUpload: (upload: UploadItem) => void;
}

type AdminTab =
  | 'ANALYTICS'
  | 'CLASS_REP_QUEUE'
  | 'REPORTED_QUEUE'
  | 'USER_MANAGEMENT'
  | 'CONTENT_MANAGEMENT'
  | 'SEED_DATA';

export function AdminDashboard({ onPreviewUpload }: AdminDashboardProps) {
  const {
    schools,
    departments,
    courses,
    uploads,
    users,
    classRepRequests,
    reports,
    reviewClassRepRequest,
    revokeClassRep,
    resolveReport,
    updateUserModeration,
    setUploadStatus,
    createSchool,
    createDepartment,
    createCourse,
    deleteCourse,
  } = usePlatform();

  const [activeTab, setActiveTab] = useState<AdminTab>('ANALYTICS');
  const [userSearch, setUserSearch] = useState('');
  const [contentSearch, setContentSearch] = useState('');
  const [reviewReasons, setReviewReasons] = useState<Record<string, string>>({});

  // Seed Data Manager forms (FR-9)
  const [newSchoolCode, setNewSchoolCode] = useState('');
  const [newSchoolName, setNewSchoolName] = useState('');
  const [newDeptSchoolId, setNewDeptSchoolId] = useState(schools[0]?.id || '');
  const [newDeptCode, setNewDeptCode] = useState('');
  const [newDeptName, setNewDeptName] = useState('');
  const [newCourseDeptId, setNewCourseDeptId] = useState(departments[0]?.id || '');
  const [newCourseCode, setNewCourseCode] = useState('');
  const [newCourseName, setNewCourseName] = useState('');
  const [newCourseLevel, setNewCourseLevel] = useState<200 | 300 | 400 | 500>(200);
  const [newCourseSemester, setNewCourseSemester] = useState<Semester>('FIRST');
  const [newCourseUnits, setNewCourseUnits] = useState(3);
  const [seedFeedback, setSeedFeedback] = useState<string | null>(null);

  // Analytics calculations (Section 7.7 & Section 11)
  const activeUploads = uploads.filter((u) => u.status === 'ACTIVE');
  const hiddenUploads = uploads.filter((u) => u.status === 'HIDDEN');
  const totalDownloads = uploads.reduce((sum, u) => sum + u.downloads, 0);
  const totalViews = uploads.reduce((sum, u) => sum + u.views, 0);
  const pendingRequests = classRepRequests.filter((r) => r.status === 'PENDING');
  const pendingReports = reports.filter((r) => r.status === 'PENDING');

  const coursesWithPq = courses.filter((c) =>
    activeUploads.some((u) => u.courseId === c.id && u.type === 'PAST_QUESTION'),
  ).length;
  const coveragePct = courses.length > 0 ? Math.round((coursesWithPq / courses.length) * 100) : 0;

  // Top courses by downloads
  const topCourses = courses
    .map((c) => {
      const courseItems = activeUploads.filter((u) => u.courseId === c.id);
      return {
        ...c,
        uploadCount: courseItems.length,
        downloads: courseItems.reduce((sum, u) => sum + u.downloads, 0),
      };
    })
    .sort((a, b) => b.downloads - a.downloads)
    .slice(0, 5);

  // Uploads per department
  const uploadsByDept = departments
    .map((d) => {
      const deptCourseIds = new Set(
        courses.filter((c) => c.departmentId === d.id).map((c) => c.id),
      );
      const count = activeUploads.filter((u) => deptCourseIds.has(u.courseId)).length;
      return { ...d, uploadCount: count };
    })
    .sort((a, b) => b.uploadCount - a.uploadCount);

  return (
    <div className="space-y-6">
      {/* Admin Navigation Pills */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
        {(
          [
            { id: 'ANALYTICS', label: 'Platform Stats & Analytics', icon: BarChart3 },
            {
              id: 'CLASS_REP_QUEUE',
              label: `Class Rep Queue (${pendingRequests.length})`,
              icon: UserCheck,
            },
            {
              id: 'REPORTED_QUEUE',
              label: `Reported Content (${pendingReports.length})`,
              icon: Flag,
            },
            { id: 'USER_MANAGEMENT', label: `Users (${users.length})`, icon: Users },
            { id: 'CONTENT_MANAGEMENT', label: `All Uploads (${uploads.length})`, icon: FileText },
            { id: 'SEED_DATA', label: 'Seed Data Manager (FR-9)', icon: Database },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                activeTab === tab.id
                  ? 'bg-futa-800 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 1. ANALYTICS & SUCCESS METRICS TAB */}
      {activeTab === 'ANALYTICS' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Registered Users
              </p>
              <p className="mt-2 text-3xl font-extrabold text-slate-900">{users.length}</p>
              <p className="mt-1 text-xs text-slate-500">
                {users.filter((u) => u.role === 'CLASS_REP').length} Verified Class Reps
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Active Uploads
              </p>
              <p className="mt-2 text-3xl font-extrabold text-futa-800">{activeUploads.length}</p>
              <p className="mt-1 text-xs text-rose-600 font-medium">
                {hiddenUploads.length} auto-hidden pending review
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Total CDN Downloads
              </p>
              <p className="mt-2 text-3xl font-extrabold text-indigo-700">
                {totalDownloads.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-500">{totalViews.toLocaleString()} previews</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Past Question Coverage
              </p>
              <p className="mt-2 text-3xl font-extrabold text-emerald-700">{coveragePct}%</p>
              <p className="mt-1 text-xs text-slate-500">
                {coursesWithPq} of {courses.length} seeded courses covered
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Top Courses by Downloads */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-900">Top Courses by Student Demand</h3>
              <div className="mt-4 space-y-3">
                {topCourses.map((c, idx) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-futa-900 text-xs font-bold text-white">
                        {idx + 1}
                      </span>
                      <div>
                        <p className="text-xs font-extrabold text-slate-900">
                          {c.code} — {c.name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {c.level} Level • {c.uploadCount} active files
                        </p>
                      </div>
                    </div>
                    <span className="rounded-lg bg-indigo-100 px-2.5 py-1 text-xs font-bold text-indigo-900">
                      {c.downloads} downloads
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Uploads Per Department */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-900">Uploads per Department</h3>
              <div className="mt-4 space-y-3">
                {uploadsByDept.slice(0, 6).map((dept) => (
                  <div key={dept.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-slate-800">
                        {dept.code} — {dept.name}
                      </span>
                      <span className="font-bold text-futa-800">{dept.uploadCount} uploads</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-futa-700"
                        style={{
                          width: `${Math.min(100, Math.max(8, dept.uploadCount * 18))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. CLASS REP REQUEST QUEUE TAB (FR-18 & FR-19) */}
      {activeTab === 'CLASS_REP_QUEUE' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Class Representative Authorisation Queue (FR-18)
            </h3>
            <p className="text-xs text-slate-500">
              Approve or reject student requests with an optional reason. Approval promotes the user
              to Class Rep and triggers a transactional email notification.
            </p>
          </div>

          {classRepRequests.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No Class Representative requests found.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {classRepRequests.map((req) => {
                const dept = departments.find((d) => d.id === req.departmentId);
                return (
                  <div
                    key={req.id}
                    className="flex flex-col justify-between gap-4 py-4 lg:flex-row lg:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{req.fullName}</span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-800">
                          {req.matricNumber}
                        </span>
                        <span className="rounded bg-futa-100 px-2 py-0.5 text-xs font-semibold text-futa-800">
                          {dept?.code || 'DEPT'} • {req.level}L ({req.session})
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            req.status === 'PENDING'
                              ? 'bg-amber-100 text-amber-800'
                              : req.status === 'APPROVED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        Phone: <strong>{req.phone}</strong> • Note: {req.note || 'No note provided'}
                      </p>
                      {req.proofUrl && (
                        <a
                          href={req.proofUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold text-futa-700 hover:underline"
                        >
                          View Uploaded Proof Document (ID / Letter)
                        </a>
                      )}
                    </div>

                    {req.status === 'PENDING' ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          placeholder="Optional reason for email..."
                          value={reviewReasons[req.id] || ''}
                          onChange={(e) =>
                            setReviewReasons((prev) => ({ ...prev, [req.id]: e.target.value }))
                          }
                          className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            reviewClassRepRequest(req.id, 'APPROVED', reviewReasons[req.id])
                          }
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve & Promote
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            reviewClassRepRequest(req.id, 'REJECTED', reviewReasons[req.id])
                          }
                          className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    ) : req.status === 'APPROVED' ? (
                      <button
                        type="button"
                        onClick={() => revokeClassRep(req.userId, 'Revoked by Admin (FR-19)')}
                        className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                      >
                        Revoke Class Rep Status (FR-19)
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. REPORTED CONTENT QUEUE TAB (FR-27, FR-28, FR-29) */}
      {activeTab === 'REPORTED_QUEUE' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Reported Content Moderation Queue (FR-27 to FR-29)
            </h3>
            <p className="text-xs text-slate-500">
              Items reaching 3 distinct reports are automatically hidden (`status = HIDDEN`) pending
              review. You can dismiss reports to restore the item, or remove the file and optionally
              suspend the uploader.
            </p>
          </div>

          {reports.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No content reports in the queue.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {reports.map((rep) => {
                const targetUpload = uploads.find((u) => u.id === rep.uploadId);
                const pendingCountForUpload = reports.filter(
                  (r) => r.uploadId === rep.uploadId && r.status === 'PENDING',
                ).length;

                return (
                  <div
                    key={rep.id}
                    className="flex flex-col justify-between gap-4 py-4 lg:flex-row lg:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-800">
                          {rep.reason.replace('_', ' ')}
                        </span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                          {pendingCountForUpload} Pending Report(s)
                        </span>
                        {targetUpload?.status === 'HIDDEN' && (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-xs font-extrabold text-amber-900">
                            <AlertOctagon className="h-3.5 w-3.5" />
                            AUTO-HIDDEN (Threshold Reached)
                          </span>
                        )}
                        <span className="text-xs text-slate-400">Status: {rep.status}</span>
                      </div>

                      <p className="text-sm font-bold text-slate-900">
                        {targetUpload?.title || 'Deleted Upload'}
                      </p>
                      {rep.details && (
                        <p className="text-xs text-slate-600">
                          Reporter Note: &ldquo;{rep.details}&rdquo; — by{' '}
                          <strong>{rep.reporter?.name || 'Student'}</strong>
                        </p>
                      )}
                    </div>

                    {rep.status === 'PENDING' && targetUpload && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onPreviewUpload(targetUpload)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Inspect File
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveReport(targetUpload.id, 'DISMISS_REPORTS')}
                          className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                        >
                          Dismiss & Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveReport(targetUpload.id, 'REMOVE_CONTENT', false)}
                          className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                        >
                          Remove File
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveReport(targetUpload.id, 'REMOVE_CONTENT', true)}
                          className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                        >
                          <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
                          Remove & Suspend Uploader
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. USER MANAGEMENT TAB */}
      {activeTab === 'USER_MANAGEMENT' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                User Management (Search, Change Role, Suspend Uploader, Ban)
              </h3>
              <p className="text-xs text-slate-500">
                Manage student accounts, revoke or grant Class Rep status, or suspend upload
                privileges.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search name, email, matric..."
                className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-200">
            {users
              .filter((u) => {
                if (!userSearch.trim()) return true;
                const q = userSearch.toLowerCase();
                return (
                  u.name.toLowerCase().includes(q) ||
                  u.email.toLowerCase().includes(q) ||
                  (u.matricNumber || '').toLowerCase().includes(q)
                );
              })
              .map((u) => (
                <div
                  key={u.id}
                  className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{u.name}</span>
                      <span className="rounded bg-futa-100 px-2 py-0.5 text-xs font-bold text-futa-900">
                        {u.role}
                      </span>
                      {u.matricNumber && (
                        <span className="font-mono text-xs text-slate-500">{u.matricNumber}</span>
                      )}
                      {u.isBanned && (
                        <span className="rounded bg-rose-600 px-2 py-0.5 text-xs font-bold text-white">
                          BANNED
                        </span>
                      )}
                      {u.isUploadSuspended && (
                        <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                          UPLOAD SUSPENDED
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">{u.email}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={u.role}
                      onChange={(e) =>
                        updateUserModeration(u.id, { role: e.target.value as Role })
                      }
                      className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-700"
                    >
                      <option value="STUDENT">STUDENT</option>
                      <option value="CLASS_REP">CLASS_REP</option>
                      <option value="ADMIN">ADMIN</option>
                    </select>

                    {u.role === 'CLASS_REP' && (
                      <button
                        type="button"
                        onClick={() =>
                          updateUserModeration(u.id, {
                            isUploadSuspended: !u.isUploadSuspended,
                          })
                        }
                        className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                      >
                        {u.isUploadSuspended ? 'Restore Upload Rights' : 'Suspend Uploader'}
                      </button>
                    )}

                    {u.role !== 'ADMIN' && (
                      <button
                        type="button"
                        onClick={() => updateUserModeration(u.id, { isBanned: !u.isBanned })}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                          u.isBanned
                            ? 'bg-emerald-600 text-white'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {u.isBanned ? 'Unban User' : 'Ban User'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* 5. CONTENT MANAGEMENT TAB */}
      {activeTab === 'CONTENT_MANAGEMENT' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Platform Content Management (FR-28)
              </h3>
              <p className="text-xs text-slate-500">
                Inspect, hide, remove, or restore any uploaded item across all departments.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={contentSearch}
                onChange={(e) => setContentSearch(e.target.value)}
                placeholder="Filter by title or session..."
                className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-200">
            {uploads
              .filter((u) => {
                if (!contentSearch.trim()) return true;
                const q = contentSearch.toLowerCase();
                return u.title.toLowerCase().includes(q) || u.session.includes(q);
              })
              .map((item) => {
                const c = courses.find((crs) => crs.id === item.courseId);
                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-futa-900 px-2 py-0.5 text-xs font-bold text-white">
                          {c?.code || 'COURSE'}
                        </span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                          {item.session} • {item.type.replace('_', ' ')}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            item.status === 'ACTIVE'
                              ? 'bg-emerald-100 text-emerald-800'
                              : item.status === 'HIDDEN'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-bold text-slate-900">{item.title}</p>
                      <p className="text-xs text-slate-500">
                        Uploader: {item.uploader?.name || 'Class Rep'} • SHA-256:{' '}
                        <span className="font-mono">{item.fileHash.slice(0, 12)}…</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onPreviewUpload(item)}
                        className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Preview
                      </button>
                      {item.status !== 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => setUploadStatus(item.id, 'ACTIVE')}
                          className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          Restore Active
                        </button>
                      )}
                      {item.status !== 'REMOVED' && (
                        <button
                          type="button"
                          onClick={() => setUploadStatus(item.id, 'REMOVED')}
                          className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                        >
                          Takedown / Remove
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* 6. SEED DATA MANAGEMENT TAB (FR-9: Schools, Departments, Courses) */}
      {activeTab === 'SEED_DATA' && (
        <div className="space-y-6">
          {seedFeedback && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-900">
              {seedFeedback}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Add School */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = createSchool(newSchoolCode, newSchoolName);
                setSeedFeedback(res.message);
                if (res.success) {
                  setNewSchoolCode('');
                  setNewSchoolName('');
                }
              }}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
            >
              <h4 className="text-sm font-bold text-slate-900">Add FUTA School (Faculty)</h4>
              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  School Code (e.g. SBMS)
                </label>
                <input
                  type="text"
                  required
                  value={newSchoolCode}
                  onChange={(e) => setNewSchoolCode(e.target.value)}
                  placeholder="SBMS"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600">School Name</label>
                <input
                  type="text"
                  required
                  value={newSchoolName}
                  onChange={(e) => setNewSchoolName(e.target.value)}
                  placeholder="School of Basic Medical Sciences"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-futa-700 py-2 text-xs font-bold text-white hover:bg-futa-800"
              >
                <Plus className="h-3.5 w-3.5" /> Add School
              </button>
            </form>

            {/* Add Department */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = createDepartment(newDeptSchoolId, newDeptCode, newDeptName);
                setSeedFeedback(res.message);
                if (res.success) {
                  setNewDeptCode('');
                  setNewDeptName('');
                }
              }}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
            >
              <h4 className="text-sm font-bold text-slate-900">Add Department</h4>
              <div>
                <label className="block text-xs font-semibold text-slate-600">Parent School</label>
                <select
                  value={newDeptSchoolId}
                  onChange={(e) => setNewDeptSchoolId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                >
                  {schools.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Code</label>
                  <input
                    type="text"
                    required
                    value={newDeptCode}
                    onChange={(e) => setNewDeptCode(e.target.value)}
                    placeholder="STA"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Name</label>
                  <input
                    type="text"
                    required
                    value={newDeptName}
                    onChange={(e) => setNewDeptName(e.target.value)}
                    placeholder="Statistics"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-futa-700 py-2 text-xs font-bold text-white hover:bg-futa-800"
              >
                <Plus className="h-3.5 w-3.5" /> Add Department
              </button>
            </form>

            {/* Add Course */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = createCourse({
                  departmentId: newCourseDeptId,
                  code: newCourseCode,
                  name: newCourseName,
                  level: newCourseLevel,
                  semester: newCourseSemester,
                  creditUnits: newCourseUnits,
                });
                setSeedFeedback(res.message);
                if (res.success) {
                  setNewCourseCode('');
                  setNewCourseName('');
                }
              }}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
            >
              <h4 className="text-sm font-bold text-slate-900">Add Seeded Course (FR-8 & FR-9)</h4>
              <div>
                <label className="block text-xs font-semibold text-slate-600">Department</label>
                <select
                  value={newCourseDeptId}
                  onChange={(e) => setNewCourseDeptId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Course Code</label>
                  <input
                    type="text"
                    required
                    value={newCourseCode}
                    onChange={(e) => setNewCourseCode(e.target.value)}
                    placeholder="CSC 309"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Credit Units</label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={newCourseUnits}
                    onChange={(e) => setNewCourseUnits(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600">Course Title</label>
                <input
                  type="text"
                  required
                  value={newCourseName}
                  onChange={(e) => setNewCourseName(e.target.value)}
                  placeholder="Compiler Construction I"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newCourseLevel}
                  onChange={(e) =>
                    setNewCourseLevel(Number(e.target.value) as 200 | 300 | 400 | 500)
                  }
                  className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
                >
                  {LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl} Level
                    </option>
                  ))}
                </select>
                <select
                  value={newCourseSemester}
                  onChange={(e) => setNewCourseSemester(e.target.value as Semester)}
                  className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="FIRST">First Semester</option>
                  <option value="SECOND">Second Semester</option>
                </select>
              </div>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-futa-700 py-2 text-xs font-bold text-white hover:bg-futa-800"
              >
                <Plus className="h-3.5 w-3.5" /> Add Course
              </button>
            </form>
          </div>

          {/* Seeded Courses Directory */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h4 className="text-sm font-bold text-slate-900">
              Seeded Courses Directory ({courses.length} courses across {departments.length}{' '}
              departments)
            </h4>
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {courses.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-extrabold text-futa-900">{c.code}</span>
                    <span className="ml-2 text-slate-500">
                      ({c.level}L • {c.creditUnits}U)
                    </span>
                    <p className="truncate font-medium text-slate-700">{c.name}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteCourse(c.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Delete course"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
