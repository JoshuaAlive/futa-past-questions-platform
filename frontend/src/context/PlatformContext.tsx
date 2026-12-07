'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  ClassRepRequestItem,
  Course,
  Department,
  DownloadLogItem,
  ReportItem,
  ReportReason,
  Role,
  School,
  Semester,
  UploadItem,
  UploadStatus,
  UploadType,
  User,
} from '../lib/types';
import {
  INITIAL_CLASS_REP_REQUESTS,
  INITIAL_COURSES,
  INITIAL_REPORTS,
  INITIAL_SCHOOLS,
  INITIAL_UPLOADS,
  INITIAL_USERS,
} from '../lib/futa-data';
import { computeFilesSha256 } from '../lib/hash';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

interface DuplicateConflictError {
  isDuplicate: true;
  code: 'DUPLICATE_FILE_HASH' | 'DUPLICATE_PAST_QUESTION_METADATA';
  message: string;
  existingItem: {
    id: string;
    title: string;
    courseId: string;
    courseCode: string;
    session: string;
    semester: Semester;
    type: UploadType;
    fileUrl: string;
  };
}

interface PlatformContextValue {
  // Auth state
  currentUser: User | null;
  needsProfileCompletion: boolean;
  pendingVerificationEmail: string | null;
  lastGeneratedOtp: string | null;
  login: (email: string, password: string) => Promise<{ success: boolean; message?: string; needsOtp?: boolean }>;
  register: (payload: {
    name: string;
    email: string;
    matricNumber: string;
    schoolId: string;
    departmentId: string;
    level: 200 | 300 | 400 | 500;
    password: string;
  }) => Promise<{ success: boolean; message: string; otpPreview?: string }>;
  verifyOtp: (email: string, code: string) => Promise<{ success: boolean; message: string }>;
  resendOtp: (email: string) => Promise<{ success: boolean; message: string; otpPreview?: string }>;
  googleSignIn: (email?: string, name?: string) => Promise<{ success: boolean; needsProfile: boolean }>;
  completeProfile: (payload: {
    matricNumber: string;
    schoolId: string;
    departmentId: string;
    level: 200 | 300 | 400 | 500;
  }) => Promise<{ success: boolean; message: string }>;
  forgotPassword: (email: string) => Promise<{ success: boolean; message: string; otpPreview?: string }>;
  resetPassword: (email: string, code: string, newPassword: string) => Promise<{ success: boolean; message: string }>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ success: boolean; message: string }>;
  switchDemoRole: (role: Role) => void;
  logout: () => void;

  // Academic Hierarchy & Courses
  schools: School[];
  departments: Department[];
  courses: Course[];
  uploads: UploadItem[];
  bookmarks: string[];
  recentDownloads: DownloadLogItem[];
  classRepRequests: ClassRepRequestItem[];
  reports: ReportItem[];
  users: User[];

  // Actions
  toggleBookmark: (courseId: string) => void;
  recordPreview: (uploadId: string) => void;
  recordDownload: (uploadId: string) => void;
  submitClassRepRequest: (payload: {
    fullName: string;
    matricNumber: string;
    phone: string;
    departmentId: string;
    level: 200 | 300 | 400 | 500;
    session: string;
    note?: string;
    proofFile?: File | null;
  }) => Promise<{ success: boolean; message: string }>;
  reviewClassRepRequest: (
    requestId: string,
    decision: 'APPROVED' | 'REJECTED',
    reason?: string,
  ) => Promise<{ success: boolean; message: string }>;
  revokeClassRep: (userId: string, reason?: string) => Promise<{ success: boolean; message: string }>;
  createUpload: (payload: {
    courseId: string;
    type: UploadType;
    session: string;
    semester: Semester;
    title?: string;
    testNumber?: number;
    files: File[];
    adminOverride?: boolean;
  }) => Promise<{
    success: boolean;
    message: string;
    upload?: UploadItem;
    conflict?: DuplicateConflictError;
  }>;
  updateUploadMetadata: (
    uploadId: string,
    payload: { title: string; session: string; semester: Semester; type: UploadType; testNumber?: number },
  ) => void;
  deleteUpload: (uploadId: string) => void;
  reportUpload: (
    uploadId: string,
    reason: ReportReason,
    details?: string,
  ) => Promise<{ success: boolean; message: string; autoHidden?: boolean }>;
  resolveReport: (
    uploadId: string,
    action: 'REMOVE_CONTENT' | 'DISMISS_REPORTS',
    suspendUploader?: boolean,
  ) => void;
  updateUserModeration: (
    userId: string,
    payload: { role?: Role; isBanned?: boolean; isUploadSuspended?: boolean },
  ) => void;
  setUploadStatus: (uploadId: string, status: UploadStatus) => void;
  createSchool: (code: string, name: string) => { success: boolean; message: string };
  createDepartment: (schoolId: string, code: string, name: string) => { success: boolean; message: string };
  createCourse: (payload: {
    departmentId: string;
    code: string;
    name: string;
    level: 200 | 300 | 400 | 500;
    semester: Semester;
    creditUnits: number;
  }) => { success: boolean; message: string };
  deleteCourse: (courseId: string) => void;
}

const PlatformContext = createContext<PlatformContextValue | undefined>(undefined);

export function PlatformProvider({ children }: { children: React.ReactNode }) {
  const [schools, setSchools] = useState<School[]>(INITIAL_SCHOOLS);
  const [courses, setCourses] = useState<Course[]>(INITIAL_COURSES);
  const [uploads, setUploads] = useState<UploadItem[]>(INITIAL_UPLOADS);
  const [users, setUsers] = useState<User[]>(INITIAL_USERS);
  const [classRepRequests, setClassRepRequests] = useState<ClassRepRequestItem[]>(
    INITIAL_CLASS_REP_REQUESTS,
  );
  const [reports, setReports] = useState<ReportItem[]>(INITIAL_REPORTS);
  const [bookmarks, setBookmarks] = useState<string[]>(['crs-csc201', 'crs-csc301', 'crs-csc305']);
  const [recentDownloads, setRecentDownloads] = useState<DownloadLogItem[]>([
    {
      id: 'dl-1',
      userId: 'usr-std-1',
      uploadId: 'upl-1',
      createdAt: '2026-12-05T18:20:00Z',
      upload: INITIAL_UPLOADS[0],
    },
    {
      id: 'dl-2',
      userId: 'usr-std-1',
      uploadId: 'upl-4',
      createdAt: '2026-12-04T15:10:00Z',
      upload: INITIAL_UPLOADS[3],
    },
  ]);

  const [currentUser, setCurrentUser] = useState<User | null>(INITIAL_USERS[1]); // Default to Class Rep so user can immediately explore student + upload features, or switch roles anytime
  const [needsProfileCompletion, setNeedsProfileCompletion] = useState(false);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [lastGeneratedOtp, setLastGeneratedOtp] = useState<string | null>(null);
  const [otpStore, setOtpStore] = useState<
    Record<string, { code: string; expiresAt: number; attempts: number; cooldownUntil: number }>
  >({});

  // Flatten all departments with school info
  const departments: Department[] = schools.flatMap((s) =>
    (s.departments || []).map((d) => ({
      ...d,
      school: { id: s.id, code: s.code, name: s.name },
    })),
  );

  // Hydrate current user with school & department objects
  const enrichUser = (u: User | null): User | null => {
    if (!u) return null;
    const school = schools.find((s) => s.id === u.schoolId) || null;
    const department = departments.find((d) => d.id === u.departmentId) || null;
    return { ...u, school, department };
  };

  // Attempt background sync with NestJS API if running
  useEffect(() => {
    fetch(`${API_BASE}/academic/structure`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setSchools(data);
        }
      })
      .catch(() => {
        // Offline / standalone frontend mode uses INITIAL_SCHOOLS seamlessly
      });
  }, []);

  const login = async (email: string, password: string) => {
    const normalized = email.trim().toLowerCase();
    const found = users.find((u) => u.email.toLowerCase() === normalized);

    if (!found) {
      return { success: false, message: 'Invalid email or password.' };
    }
    if (found.isBanned) {
      return {
        success: false,
        message: 'Your account has been suspended by a platform administrator.',
      };
    }
    if (!found.isVerified) {
      setPendingVerificationEmail(found.email);
      return {
        success: false,
        needsOtp: true,
        message: 'Your account is not yet verified. Please enter the 6-digit OTP sent to your email.',
      };
    }
    if (!password || password.length < 4) {
      return { success: false, message: 'Invalid email or password.' };
    }

    setCurrentUser(enrichUser(found));
    const missingProfile =
      found.role !== 'ADMIN' &&
      (!found.matricNumber || !found.schoolId || !found.departmentId || !found.level);
    setNeedsProfileCompletion(Boolean(missingProfile));

    return { success: true };
  };

  const register = async (payload: {
    name: string;
    email: string;
    matricNumber: string;
    schoolId: string;
    departmentId: string;
    level: 200 | 300 | 400 | 500;
    password: string;
  }) => {
    const normalizedEmail = payload.email.trim().toLowerCase();
    const normalizedMatric = payload.matricNumber.trim().toUpperCase();

    if (users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      return { success: false, message: 'An account with this email already exists.' };
    }
    if (users.some((u) => u.matricNumber?.toUpperCase() === normalizedMatric)) {
      return { success: false, message: 'An account with this matric number already exists.' };
    }

    const newUser: User = {
      id: `usr-${Date.now()}`,
      name: payload.name.trim(),
      email: normalizedEmail,
      matricNumber: normalizedMatric,
      schoolId: payload.schoolId,
      departmentId: payload.departmentId,
      level: payload.level,
      role: 'STUDENT',
      isVerified: false,
      isBanned: false,
      isUploadSuspended: false,
      createdAt: new Date().toISOString(),
    };

    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    setUsers((prev) => [newUser, ...prev]);
    setOtpStore((prev) => ({
      ...prev,
      [normalizedEmail]: {
        code: otpCode,
        expiresAt: Date.now() + 10 * 60 * 1000, // 10 minutes (FR-2)
        attempts: 0,
        cooldownUntil: Date.now() + 60 * 1000, // 60 seconds cooldown (FR-2)
      },
    }));
    setPendingVerificationEmail(normalizedEmail);
    setLastGeneratedOtp(otpCode);

    return {
      success: true,
      message: `Registration successful! A 6-digit OTP has been sent to ${normalizedEmail} (expires in 10 minutes).`,
      otpPreview: otpCode,
    };
  };

  const verifyOtp = async (email: string, code: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    const record = otpStore[normalizedEmail];

    if (!record) {
      return {
        success: false,
        message: 'No active OTP found for this email. Please request a new code.',
      };
    }

    if (Date.now() > record.expiresAt) {
      return {
        success: false,
        message: 'This OTP has expired (10-minute limit). Please request a new OTP.',
      };
    }

    if (record.attempts >= 5) {
      return {
        success: false,
        message: 'Maximum of 5 OTP attempts exceeded. Please request a new code.',
      };
    }

    if (record.code !== code.trim()) {
      const nextAttempts = record.attempts + 1;
      setOtpStore((prev) => ({
        ...prev,
        [normalizedEmail]: { ...record, attempts: nextAttempts },
      }));
      return {
        success: false,
        message: `Invalid 6-digit OTP code. ${Math.max(0, 5 - nextAttempts)} attempt(s) remaining.`,
      };
    }

    // Mark user verified
    let verifiedUser: User | null = null;
    setUsers((prev) =>
      prev.map((u) => {
        if (u.email.toLowerCase() === normalizedEmail) {
          verifiedUser = { ...u, isVerified: true };
          return verifiedUser;
        }
        return u;
      }),
    );

    if (verifiedUser) {
      setCurrentUser(enrichUser(verifiedUser));
    }
    setPendingVerificationEmail(null);
    setLastGeneratedOtp(null);

    return {
      success: true,
      message: 'Email verified! Welcome to FUTA Digital Past Questions.',
    };
  };

  const resendOtp = async (email: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    const existing = otpStore[normalizedEmail];

    if (existing && Date.now() < existing.cooldownUntil) {
      const secondsLeft = Math.ceil((existing.cooldownUntil - Date.now()) / 1000);
      return {
        success: false,
        message: `Please wait ${secondsLeft}s before requesting another OTP (60s cooldown).`,
      };
    }

    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    setOtpStore((prev) => ({
      ...prev,
      [normalizedEmail]: {
        code: otpCode,
        expiresAt: Date.now() + 10 * 60 * 1000,
        attempts: 0,
        cooldownUntil: Date.now() + 60 * 1000,
      },
    }));
    setLastGeneratedOtp(otpCode);

    return {
      success: true,
      message: 'A new 6-digit OTP has been sent to your email.',
      otpPreview: otpCode,
    };
  };

  const googleSignIn = async (email?: string, name?: string) => {
    const targetEmail = (email || 'futa.google.student@futa.edu.ng').trim().toLowerCase();
    const targetName = (name || 'Temitope Babatunde').trim();

    let user = users.find((u) => u.email.toLowerCase() === targetEmail);
    if (!user) {
      user = {
        id: `usr-google-${Date.now()}`,
        name: targetName,
        email: targetEmail,
        role: 'STUDENT',
        isVerified: true, // FR-4: Google sign-in marks email verified automatically
        isBanned: false,
        isUploadSuspended: false,
        createdAt: new Date().toISOString(),
      };
      setUsers((prev) => [user!, ...prev]);
    }

    const needsProfile =
      user.role !== 'ADMIN' &&
      (!user.matricNumber || !user.schoolId || !user.departmentId || !user.level);

    setCurrentUser(enrichUser(user));
    setNeedsProfileCompletion(Boolean(needsProfile));

    return { success: true, needsProfile: Boolean(needsProfile) };
  };

  const completeProfile = async (payload: {
    matricNumber: string;
    schoolId: string;
    departmentId: string;
    level: 200 | 300 | 400 | 500;
  }) => {
    if (!currentUser) {
      return { success: false, message: 'Not signed in.' };
    }

    const normalizedMatric = payload.matricNumber.trim().toUpperCase();
    const conflict = users.find(
      (u) => u.id !== currentUser.id && u.matricNumber?.toUpperCase() === normalizedMatric,
    );
    if (conflict) {
      return {
        success: false,
        message: 'This matric number is already registered to another student.',
      };
    }

    const updatedUser: User = {
      ...currentUser,
      matricNumber: normalizedMatric,
      schoolId: payload.schoolId,
      departmentId: payload.departmentId,
      level: payload.level,
    };

    setUsers((prev) => prev.map((u) => (u.id === currentUser.id ? updatedUser : u)));
    setCurrentUser(enrichUser(updatedUser));
    setNeedsProfileCompletion(false);

    return { success: true, message: 'Profile completed! You now have full access.' };
  };

  const forgotPassword = async (email: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    setOtpStore((prev) => ({
      ...prev,
      [normalizedEmail]: {
        code: otpCode,
        expiresAt: Date.now() + 10 * 60 * 1000,
        attempts: 0,
        cooldownUntil: Date.now() + 60 * 1000,
      },
    }));
    setLastGeneratedOtp(otpCode);

    return {
      success: true,
      message: 'A 6-digit password reset code has been sent to your email.',
      otpPreview: otpCode,
    };
  };

  const resetPassword = async (email: string, code: string, newPassword: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    const record = otpStore[normalizedEmail];
    if (!record || record.code !== code.trim()) {
      return { success: false, message: 'Invalid or expired reset code.' };
    }
    if (newPassword.length < 8) {
      return { success: false, message: 'Password must be at least 8 characters.' };
    }
    setLastGeneratedOtp(null);
    return {
      success: true,
      message: 'Password reset successfully. You can now sign in with your new password.',
    };
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    if (!currentPassword) {
      return { success: false, message: 'Please enter your current password.' };
    }
    if (newPassword.length < 8) {
      return { success: false, message: 'New password must be at least 8 characters.' };
    }
    return { success: true, message: 'Your password has been updated successfully.' };
  };

  const switchDemoRole = (role: Role) => {
    const match = users.find((u) => u.role === role) || INITIAL_USERS.find((u) => u.role === role);
    if (match) {
      setCurrentUser(enrichUser(match));
      setNeedsProfileCompletion(false);
    }
  };

  const logout = () => {
    setCurrentUser(null);
    setNeedsProfileCompletion(false);
  };

  const toggleBookmark = (courseId: string) => {
    setBookmarks((prev) =>
      prev.includes(courseId) ? prev.filter((id) => id !== courseId) : [courseId, ...prev],
    );
    setCourses((prev) =>
      prev.map((c) => (c.id === courseId ? { ...c, isBookmarked: !c.isBookmarked } : c)),
    );
  };

  const recordPreview = (uploadId: string) => {
    setUploads((prev) =>
      prev.map((u) => (u.id === uploadId ? { ...u, views: u.views + 1 } : u)),
    );
  };

  const recordDownload = (uploadId: string) => {
    const target = uploads.find((u) => u.id === uploadId);
    if (!target) return;

    setUploads((prev) =>
      prev.map((u) => (u.id === uploadId ? { ...u, downloads: u.downloads + 1 } : u)),
    );

    if (currentUser) {
      const logItem: DownloadLogItem = {
        id: `dl-${Date.now()}`,
        userId: currentUser.id,
        uploadId,
        createdAt: new Date().toISOString(),
        upload: { ...target, downloads: target.downloads + 1 },
      };
      setRecentDownloads((prev) => [logItem, ...prev.filter((d) => d.uploadId !== uploadId)]);
    }
  };

  const submitClassRepRequest = async (payload: {
    fullName: string;
    matricNumber: string;
    phone: string;
    departmentId: string;
    level: 200 | 300 | 400 | 500;
    session: string;
    note?: string;
    proofFile?: File | null;
  }) => {
    if (!currentUser) {
      return { success: false, message: 'Please sign in first.' };
    }

    // FR-17: One pending request per student. Rejected students can resubmit.
    const existingPending = classRepRequests.find(
      (r) => r.userId === currentUser.id && r.status === 'PENDING',
    );
    if (existingPending) {
      return {
        success: false,
        message: 'You already have a pending Class Representative request in the review queue.',
      };
    }

    const proofUrl = payload.proofFile ? URL.createObjectURL(payload.proofFile) : null;
    const dept = departments.find((d) => d.id === payload.departmentId);

    const newReq: ClassRepRequestItem = {
      id: `req-${Date.now()}`,
      userId: currentUser.id,
      fullName: payload.fullName.trim(),
      matricNumber: payload.matricNumber.trim().toUpperCase(),
      phone: payload.phone.trim(),
      departmentId: payload.departmentId,
      level: payload.level,
      session: payload.session,
      proofUrl,
      note: payload.note?.trim() || null,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      department: dept,
      user: currentUser,
    };

    setClassRepRequests((prev) => [newReq, ...prev]);
    return {
      success: true,
      message:
        'Class Representative application submitted! You will receive an email once an administrator reviews your request.',
    };
  };

  const reviewClassRepRequest = async (
    requestId: string,
    decision: 'APPROVED' | 'REJECTED',
    reason?: string,
  ) => {
    const req = classRepRequests.find((r) => r.id === requestId);
    if (!req) {
      return { success: false, message: 'Request not found.' };
    }

    setClassRepRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: decision,
              reason: reason?.trim() || null,
            }
          : r,
      ),
    );

    if (decision === 'APPROVED') {
      setUsers((prev) =>
        prev.map((u) => (u.id === req.userId ? { ...u, role: 'CLASS_REP' } : u)),
      );
      if (currentUser?.id === req.userId) {
        setCurrentUser((prev) => (prev ? { ...prev, role: 'CLASS_REP' } : null));
      }
    }

    return {
      success: true,
      message:
        decision === 'APPROVED'
          ? `Approved! ${req.fullName} has been promoted to Class Representative and notified via email.`
          : `Request from ${req.fullName} was rejected and notification email queued.`,
    };
  };

  const revokeClassRep = async (userId: string, reason?: string) => {
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, role: 'STUDENT' } : u)),
    );
    setClassRepRequests((prev) =>
      prev.map((r) =>
        r.userId === userId && r.status === 'APPROVED'
          ? { ...r, status: 'REVOKED', reason: reason || 'Revoked by administrator' }
          : r,
      ),
    );
    if (currentUser?.id === userId) {
      setCurrentUser((prev) => (prev ? { ...prev, role: 'STUDENT' } : null));
    }
    return {
      success: true,
      message: 'Class Representative status revoked and notification email sent.',
    };
  };

  const createUpload = async (payload: {
    courseId: string;
    type: UploadType;
    session: string;
    semester: Semester;
    title?: string;
    testNumber?: number;
    files: File[];
    adminOverride?: boolean;
  }) => {
    if (!currentUser || (currentUser.role !== 'CLASS_REP' && currentUser.role !== 'ADMIN')) {
      return {
        success: false,
        message: 'Only authorised Class Representatives or Administrators can upload materials (FR-20).',
      };
    }

    if (currentUser.isUploadSuspended) {
      return {
        success: false,
        message: 'Your upload privileges have been suspended by an administrator.',
      };
    }

    if (!payload.files || payload.files.length === 0) {
      return { success: false, message: 'Please select at least one file.' };
    }

    // FR-23: Validate file types & 10 MB size limit
    const allowedExts = ['.pdf', '.jpg', '.jpeg', '.png', '.docx', '.pptx'];
    for (const f of payload.files) {
      const lower = f.name.toLowerCase();
      if (!allowedExts.some((ext) => lower.endsWith(ext))) {
        return {
          success: false,
          message: `File "${f.name}" is not supported. Allowed types: PDF, JPG, PNG, DOCX, PPTX.`,
        };
      }
      if (f.size > 10 * 1024 * 1024) {
        return {
          success: false,
          message: `File "${f.name}" exceeds the 10 MB maximum file size limit (FR-23).`,
        };
      }
    }

    if (payload.files.length > 1) {
      const allImages = payload.files.every((f) =>
        ['.jpg', '.jpeg', '.png'].some((ext) => f.name.toLowerCase().endsWith(ext)),
      );
      if (!allImages) {
        return {
          success: false,
          message:
            'Multiple files can only be uploaded together when combining multiple images (JPG/PNG) into one PDF (FR-23).',
        };
      }
    }

    const course = courses.find((c) => c.id === payload.courseId);
    if (!course) {
      return { success: false, message: 'Selected course not found.' };
    }

    if (payload.type === 'COURSE_MATERIAL' && !payload.title?.trim()) {
      return { success: false, message: 'Course Materials require a title (FR-22).' };
    }

    // FR-25 (1): Compute SHA-256 hash of the file(s)
    const fileHash = await computeFilesSha256(payload.files);

    const existingByHash = uploads.find(
      (u) => u.fileHash === fileHash && u.status !== 'REMOVED',
    );
    if (existingByHash) {
      const existingCourse = courses.find((c) => c.id === existingByHash.courseId);
      return {
        success: false,
        message: `Duplicate file blocked (SHA-256 hash match). This exact file is already published under ${existingCourse?.code || 'a course'}.`,
        conflict: {
          isDuplicate: true as const,
          code: 'DUPLICATE_FILE_HASH' as const,
          message: `SHA-256 hash (${fileHash.slice(0, 12)}...) matches an existing file on the platform.`,
          existingItem: {
            id: existingByHash.id,
            title: existingByHash.title,
            courseId: existingByHash.courseId,
            courseCode: existingCourse?.code || 'COURSE',
            session: existingByHash.session,
            semester: existingByHash.semester,
            type: existingByHash.type,
            fileUrl: existingByHash.fileUrl,
          },
        },
      };
    }

    // FR-25 (2): For past questions, enforce uniqueness on course + session + semester + type
    if (payload.type === 'PAST_QUESTION') {
      const canOverride = currentUser.role === 'ADMIN' && payload.adminOverride;
      if (!canOverride) {
        const existingPq = uploads.find(
          (u) =>
            u.courseId === payload.courseId &&
            u.session === payload.session &&
            u.semester === payload.semester &&
            u.type === 'PAST_QUESTION' &&
            u.status !== 'REMOVED',
        );
        if (existingPq) {
          return {
            success: false,
            message: `A Past Question for ${course.code} (${payload.session}, ${payload.semester === 'FIRST' ? 'First' : 'Second'} Semester) already exists.`,
            conflict: {
              isDuplicate: true as const,
              code: 'DUPLICATE_PAST_QUESTION_METADATA' as const,
              message: `Uniqueness rule (course + session + semester + Past Question) matched existing item "${existingPq.title}".`,
              existingItem: {
                id: existingPq.id,
                title: existingPq.title,
                courseId: existingPq.courseId,
                courseCode: course.code,
                session: existingPq.session,
                semester: existingPq.semester,
                type: existingPq.type,
                fileUrl: existingPq.fileUrl,
              },
            },
          };
        }
      }
    }

    const totalSize = payload.files.reduce((sum, f) => sum + f.size, 0);
    const isCombinedPdf = payload.files.length > 1;
    const mimeType = isCombinedPdf
      ? 'application/pdf'
      : payload.files[0].type || 'application/pdf';
    const fileUrl = URL.createObjectURL(payload.files[0]);

    const computedTitle =
      payload.title?.trim() ||
      (payload.type === 'PAST_QUESTION'
        ? `${course.code} ${payload.semester === 'FIRST' ? 'First' : 'Second'} Semester Past Question (${payload.session})`
        : `${course.code} Test ${payload.testNumber || 1} Question (${payload.session})`);

    const newUpload: UploadItem = {
      id: `upl-${Date.now()}`,
      courseId: payload.courseId,
      uploaderId: currentUser.id,
      type: payload.type,
      session: payload.session,
      semester: payload.semester,
      title: computedTitle,
      testNumber: payload.testNumber || null,
      fileUrl,
      fileHash,
      fileSize: totalSize,
      mimeType,
      views: 1,
      downloads: 0,
      status: 'ACTIVE', // FR-24: Immediate publish
      createdAt: new Date().toISOString(),
      course,
      uploader: {
        id: currentUser.id,
        name: currentUser.name,
        email: currentUser.email,
        matricNumber: currentUser.matricNumber || undefined,
        role: currentUser.role,
      },
    };

    setUploads((prev) => [newUpload, ...prev]);

    return {
      success: true,
      message: isCombinedPdf
        ? `Combined ${payload.files.length} images into a single PDF and published immediately!`
        : 'Upload verified (unique SHA-256) and published live immediately!',
      upload: newUpload,
    };
  };

  const updateUploadMetadata = (
    uploadId: string,
    payload: { title: string; session: string; semester: Semester; type: UploadType; testNumber?: number },
  ) => {
    setUploads((prev) =>
      prev.map((u) =>
        u.id === uploadId
          ? {
              ...u,
              title: payload.title.trim(),
              session: payload.session,
              semester: payload.semester,
              type: payload.type,
              testNumber: payload.testNumber || null,
            }
          : u,
      ),
    );
  };

  const deleteUpload = (uploadId: string) => {
    setUploads((prev) => prev.filter((u) => u.id !== uploadId));
  };

  const reportUpload = async (uploadId: string, reason: ReportReason, details?: string) => {
    if (!currentUser) {
      return { success: false, message: 'Please sign in to report content.' };
    }

    const duplicateReport = reports.find(
      (r) => r.uploadId === uploadId && r.reporterId === currentUser.id && r.status === 'PENDING',
    );
    if (duplicateReport) {
      return {
        success: false,
        message: 'You have already submitted a report for this item.',
      };
    }

    const newReport: ReportItem = {
      id: `rep-${Date.now()}`,
      uploadId,
      reporterId: currentUser.id,
      reason,
      details: details?.trim() || null,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      reporter: {
        id: currentUser.id,
        name: currentUser.name,
        email: currentUser.email,
        matricNumber: currentUser.matricNumber || undefined,
      },
    };

    const nextReports = [newReport, ...reports];
    setReports(nextReports);

    // FR-29: Items reaching a report threshold (3 distinct reports) are automatically hidden pending admin review
    const pendingForUpload = nextReports.filter(
      (r) => r.uploadId === uploadId && r.status === 'PENDING',
    );
    const autoHidden = pendingForUpload.length >= 3;

    if (autoHidden) {
      setUploads((prev) =>
        prev.map((u) => (u.id === uploadId && u.status === 'ACTIVE' ? { ...u, status: 'HIDDEN' } : u)),
      );
    }

    return {
      success: true,
      autoHidden,
      message: autoHidden
        ? 'Report recorded. This item has now reached 3 distinct reports and has been automatically hidden pending administrator review (FR-29).'
        : `Report submitted to the admin moderation queue (${pendingForUpload.length}/3 reports towards auto-hide threshold).`,
    };
  };

  const resolveReport = (
    uploadId: string,
    action: 'REMOVE_CONTENT' | 'DISMISS_REPORTS',
    suspendUploader?: boolean,
  ) => {
    const targetUpload = uploads.find((u) => u.id === uploadId);
    if (action === 'REMOVE_CONTENT') {
      setUploads((prev) =>
        prev.map((u) => (u.id === uploadId ? { ...u, status: 'REMOVED' } : u)),
      );
      setReports((prev) =>
        prev.map((r) =>
          r.uploadId === uploadId && r.status === 'PENDING'
            ? { ...r, status: 'RESOLVED_REMOVED' }
            : r,
        ),
      );
      if (suspendUploader && targetUpload) {
        setUsers((prev) =>
          prev.map((u) =>
            u.id === targetUpload.uploaderId ? { ...u, isUploadSuspended: true } : u,
          ),
        );
      }
    } else {
      setUploads((prev) =>
        prev.map((u) => (u.id === uploadId ? { ...u, status: 'ACTIVE' } : u)),
      );
      setReports((prev) =>
        prev.map((r) =>
          r.uploadId === uploadId && r.status === 'PENDING' ? { ...r, status: 'DISMISSED' } : r,
        ),
      );
    }
  };

  const updateUserModeration = (
    userId: string,
    payload: { role?: Role; isBanned?: boolean; isUploadSuspended?: boolean },
  ) => {
    setUsers((prev) =>
      prev.map((u) =>
        u.id === userId
          ? {
              ...u,
              ...(payload.role !== undefined ? { role: payload.role } : {}),
              ...(payload.isBanned !== undefined ? { isBanned: payload.isBanned } : {}),
              ...(payload.isUploadSuspended !== undefined
                ? { isUploadSuspended: payload.isUploadSuspended }
                : {}),
            }
          : u,
      ),
    );
  };

  const setUploadStatus = (uploadId: string, status: UploadStatus) => {
    setUploads((prev) => prev.map((u) => (u.id === uploadId ? { ...u, status } : u)));
  };

  const createSchool = (code: string, name: string) => {
    const cleanCode = code.trim().toUpperCase();
    if (schools.some((s) => s.code.toUpperCase() === cleanCode)) {
      return { success: false, message: `School ${cleanCode} already exists.` };
    }
    const newSchool: School = {
      id: `sch-${Date.now()}`,
      code: cleanCode,
      name: name.trim(),
      departments: [],
    };
    setSchools((prev) => [...prev, newSchool]);
    return { success: true, message: `School ${cleanCode} added to seed data.` };
  };

  const createDepartment = (schoolId: string, code: string, name: string) => {
    const cleanCode = code.trim().toUpperCase();
    if (departments.some((d) => d.code.toUpperCase() === cleanCode)) {
      return { success: false, message: `Department ${cleanCode} already exists.` };
    }
    const newDept: Department = {
      id: `dept-${Date.now()}`,
      schoolId,
      code: cleanCode,
      name: name.trim(),
    };
    setSchools((prev) =>
      prev.map((s) =>
        s.id === schoolId
          ? { ...s, departments: [...(s.departments || []), newDept] }
          : s,
      ),
    );
    return { success: true, message: `Department ${cleanCode} added.` };
  };

  const createCourse = (payload: {
    departmentId: string;
    code: string;
    name: string;
    level: 200 | 300 | 400 | 500;
    semester: Semester;
    creditUnits: number;
  }) => {
    const cleanCode = payload.code.trim().toUpperCase();
    if (courses.some((c) => c.code.toUpperCase() === cleanCode)) {
      return { success: false, message: `Course ${cleanCode} already exists.` };
    }
    const newCourse: Course = {
      id: `crs-${Date.now()}`,
      departmentId: payload.departmentId,
      code: cleanCode,
      name: payload.name.trim(),
      level: payload.level,
      semester: payload.semester,
      creditUnits: payload.creditUnits,
      activeUploadCount: 0,
      isBookmarked: false,
    };
    setCourses((prev) => [...prev, newCourse]);
    return { success: true, message: `Course ${cleanCode} created.` };
  };

  const deleteCourse = (courseId: string) => {
    setCourses((prev) => prev.filter((c) => c.id !== courseId));
  };

  return (
    <PlatformContext.Provider
      value={{
        currentUser,
        needsProfileCompletion,
        pendingVerificationEmail,
        lastGeneratedOtp,
        login,
        register,
        verifyOtp,
        resendOtp,
        googleSignIn,
        completeProfile,
        forgotPassword,
        resetPassword,
        changePassword,
        switchDemoRole,
        logout,
        schools,
        departments,
        courses,
        uploads,
        bookmarks,
        recentDownloads,
        classRepRequests,
        reports,
        users,
        toggleBookmark,
        recordPreview,
        recordDownload,
        submitClassRepRequest,
        reviewClassRepRequest,
        revokeClassRep,
        createUpload,
        updateUploadMetadata,
        deleteUpload,
        reportUpload,
        resolveReport,
        updateUserModeration,
        setUploadStatus,
        createSchool,
        createDepartment,
        createCourse,
        deleteCourse,
      }}
    >
      {children}
    </PlatformContext.Provider>
  );
}

export function usePlatform() {
  const ctx = useContext(PlatformContext);
  if (!ctx) {
    throw new Error('usePlatform must be used within a PlatformProvider');
  }
  return ctx;
}
