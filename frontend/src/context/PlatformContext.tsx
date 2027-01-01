'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  ClassRepRequestItem,
  Course,
  CourseTopicSummary,
  Department,
  DownloadLogItem,
  QuestionExplanation,
  ReportItem,
  ReportReason,
  Role,
  School,
  Semester,
  UploadAiArtifact,
  UploadItem,
  UploadStatus,
  UploadType,
  User,
} from '../lib/types';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
const ACCESS_TOKEN_KEY = 'futa_digitalpq_access_token';
const REFRESH_TOKEN_KEY = 'futa_digitalpq_refresh_token';
const PUBLIC_AUTH_ENDPOINTS = new Set([
  '/auth/login',
  '/auth/register',
  '/auth/verify-otp',
  '/auth/resend-otp',
  '/auth/google',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/refresh',
  '/auth/logout',
]);

let inFlightRefresh: Promise<{ accessToken: string; refreshToken?: string } | null> | null = null;

export interface DuplicateConflictError {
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

export interface AdminStatsData {
  overview: {
    totalUsers: number;
    totalClassReps: number;
    totalUploads: number;
    activeUploads: number;
    hiddenUploads: number;
    totalDownloads: number;
    totalViews: number;
    pendingClassRepRequests: number;
    pendingReports: number;
    totalCourses: number;
    coursesWithPastQuestion: number;
    coveragePercentage: number;
  };
  topCourses: Array<{
    id: string;
    code: string;
    name: string;
    department: string;
    uploadCount: number;
    totalDownloads: number;
  }>;
  uploadsPerDepartment: Array<{
    id: string;
    code: string;
    name: string;
    schoolCode: string;
    courseCount: number;
    uploadCount: number;
  }>;
}

interface PlatformContextValue {
  // Auth state
  isAuthLoading: boolean;
  currentUser: User | null;
  needsProfileCompletion: boolean;
  pendingVerificationEmail: string | null;
  login: (
    email: string,
    password: string,
  ) => Promise<{ success: boolean; message?: string; needsOtp?: boolean }>;
  register: (payload: {
    name: string;
    email: string;
    matricNumber: string;
    schoolId: string;
    departmentId: string;
    level: 200 | 300 | 400 | 500;
    password: string;
  }) => Promise<{ success: boolean; message: string }>;
  verifyOtp: (email: string, code: string) => Promise<{ success: boolean; message: string }>;
  resendOtp: (email: string) => Promise<{ success: boolean; message: string }>;
  googleSignIn: (
    idToken?: string,
    email?: string,
    name?: string,
  ) => Promise<{ success: boolean; message?: string; needsProfile?: boolean }>;
  completeProfile: (payload: {
    matricNumber: string;
    schoolId: string;
    departmentId: string;
    level: 200 | 300 | 400 | 500;
  }) => Promise<{ success: boolean; message: string }>;
  forgotPassword: (email: string) => Promise<{ success: boolean; message: string }>;
  resetPassword: (
    email: string,
    code: string,
    newPassword: string,
  ) => Promise<{ success: boolean; message: string }>;
  changePassword: (
    currentPassword: string,
    newPassword: string,
  ) => Promise<{ success: boolean; message: string }>;
  logout: () => Promise<void>;

  // Live Backend Data
  schools: School[];
  departments: Department[];
  courses: Course[];
  bookmarkedCourses: Course[];
  bookmarks: string[];
  myUploads: UploadItem[];
  myUploadStats: { totalUploads: number; totalViews: number; totalDownloads: number };
  recentDownloads: DownloadLogItem[];
  myClassRepRequests: ClassRepRequestItem[];

  // Admin Live Data
  adminStats: AdminStatsData | null;
  adminClassRepRequests: ClassRepRequestItem[];
  adminReports: ReportItem[];
  adminUsers: User[];
  adminUploads: UploadItem[];

  // Actions
  refreshAllData: () => Promise<void>;
  fetchCourses: (params: {
    schoolId?: string;
    departmentId?: string;
    level?: number;
    semester?: Semester;
    search?: string;
    page?: number;
    limit?: number;
  }) => Promise<{
    data: Course[];
    meta: { total: number; page: number; limit: number; totalPages: number };
  }>;
  fetchCourseDetail: (
    courseId: string,
    sessionFilter?: string,
  ) => Promise<{
    course: Course;
    grouped: {
      pastQuestions: UploadItem[];
      testQuestions: UploadItem[];
      courseMaterials: UploadItem[];
    };
    totalUploads: number;
    availableSessions: string[];
  } | null>;
  toggleBookmark: (courseId: string) => Promise<void>;
  recordPreview: (uploadId: string) => Promise<void>;
  recordDownload: (uploadId: string) => Promise<void>;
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
    payload: {
      title: string;
      session: string;
      semester: Semester;
      type: UploadType;
      testNumber?: number;
    },
  ) => Promise<{ success: boolean; message: string }>;
  deleteUpload: (uploadId: string) => Promise<{ success: boolean; message: string }>;
  reportUpload: (
    uploadId: string,
    reason: ReportReason,
    details?: string,
  ) => Promise<{ success: boolean; message: string; autoHidden?: boolean }>;
  resolveReport: (
    uploadId: string,
    action: 'REMOVE_CONTENT' | 'DISMISS_REPORTS',
    suspendUploader?: boolean,
  ) => Promise<{ success: boolean; message: string }>;
  updateUserModeration: (
    userId: string,
    payload: { role?: Role; isBanned?: boolean; isUploadSuspended?: boolean },
  ) => Promise<{ success: boolean; message: string }>;
  setUploadStatus: (
    uploadId: string,
    status: UploadStatus,
  ) => Promise<{ success: boolean; message: string }>;
  createSchool: (code: string, name: string) => Promise<{ success: boolean; message: string }>;
  createDepartment: (
    schoolId: string,
    code: string,
    name: string,
  ) => Promise<{ success: boolean; message: string }>;
  createCourse: (payload: {
    departmentId: string;
    code: string;
    name: string;
    level: 200 | 300 | 400 | 500;
    semester: Semester;
    creditUnits: number;
  }) => Promise<{ success: boolean; message: string }>;
  deleteCourse: (courseId: string) => Promise<{ success: boolean; message: string }>;
  fetchUploadAiArtifact: (
    uploadId: string,
  ) => Promise<{ available: boolean; artifact: UploadAiArtifact | null }>;
  fetchCourseRepeatedTopics: (
    courseId: string,
  ) => Promise<{ available: boolean; summary: CourseTopicSummary | null }>;
  explainAiQuestion: (
    uploadId: string,
    questionNumber: string,
  ) => Promise<{
    success: boolean;
    cached?: boolean;
    explanation?: QuestionExplanation;
    message?: string;
  }>;
  flagAiExplanation: (
    explanationId: string,
  ) => Promise<{ success: boolean; message: string; flagCount?: number; status?: string }>;
  regenerateAiExplanation: (
    explanationId: string,
  ) => Promise<{ success: boolean; explanation?: QuestionExplanation; message?: string }>;
  fetchAiStatus: () => Promise<{
    enabled: boolean;
    configured: boolean;
    dailyRequestsUsed: number;
    dailyMaxRequests: number;
    dailyTokensUsed: number;
    queuedJobs: number;
  } | null>;
  triggerAiBackfill: (
    limit?: number,
  ) => Promise<{ success: boolean; queuedCount: number; message: string }>;
}

const PlatformContext = createContext<PlatformContextValue | undefined>(undefined);

export function PlatformProvider({ children }: { children: React.ReactNode }) {
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [needsProfileCompletion, setNeedsProfileCompletion] = useState(false);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);

  // Live backend state (zero hardcoded fallback data)
  const [schools, setSchools] = useState<School[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [bookmarkedCourses, setBookmarkedCourses] = useState<Course[]>([]);
  const [myUploads, setMyUploads] = useState<UploadItem[]>([]);
  const [myUploadStats, setMyUploadStats] = useState({
    totalUploads: 0,
    totalViews: 0,
    totalDownloads: 0,
  });
  const [recentDownloads, setRecentDownloads] = useState<DownloadLogItem[]>([]);
  const [myClassRepRequests, setMyClassRepRequests] = useState<ClassRepRequestItem[]>([]);

  // Admin state
  const [adminStats, setAdminStats] = useState<AdminStatsData | null>(null);
  const [adminClassRepRequests, setAdminClassRepRequests] = useState<ClassRepRequestItem[]>([]);
  const [adminReports, setAdminReports] = useState<ReportItem[]>([]);
  const [adminUsers, setAdminUsers] = useState<User[]>([]);
  const [adminUploads, setAdminUploads] = useState<UploadItem[]>([]);

  const departments: Department[] = schools.flatMap((s) =>
    (s.departments || []).map((d) => ({
      ...d,
      school: { id: s.id, code: s.code, name: s.name },
    })),
  );

  const bookmarks = bookmarkedCourses.map((c) => c.id);

  const getToken = () =>
    typeof window !== 'undefined' ? localStorage.getItem(ACCESS_TOKEN_KEY) : null;

  const setTokens = (accessToken: string, refreshToken?: string) => {
    if (typeof window === 'undefined') return;
    localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    if (refreshToken) {
      localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    }
  };

  const clearTokens = () => {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  };

  const apiFetch = useCallback(
    async (endpoint: string, options: RequestInit = {}): Promise<Response> => {
      const token = getToken();
      const headers = new Headers(options.headers || {});
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }

      const res = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers,
      });

      // Attempt token refresh on 401 for protected endpoints (including /auth/me)
      if (res.status === 401 && typeof window !== 'undefined') {
        const storedRefresh = localStorage.getItem(REFRESH_TOKEN_KEY);
        const canRefresh = Boolean(storedRefresh) && !PUBLIC_AUTH_ENDPOINTS.has(endpoint.split('?')[0]);
        if (canRefresh && storedRefresh) {
          if (!inFlightRefresh) {
            inFlightRefresh = (async () => {
              try {
                const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ refreshToken: storedRefresh }),
                });
                if (!refreshRes.ok) return null;
                return await refreshRes.json();
              } catch {
                return null;
              } finally {
                inFlightRefresh = null;
              }
            })();
          }

          const refreshed = await inFlightRefresh;
          if (refreshed?.accessToken) {
            setTokens(refreshed.accessToken, refreshed.refreshToken);
            headers.set('Authorization', `Bearer ${refreshed.accessToken}`);
            return fetch(`${API_BASE}${endpoint}`, {
              ...options,
              headers,
            });
          } else {
            clearTokens();
            setCurrentUser(null);
          }
        }
      }

      return res;
    },
    [],
  );

  const fetchStructure = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/academic/structure`);
      if (res.ok) {
        const data = await res.json();
        setSchools(Array.isArray(data) ? data : []);
      }
    } catch {
      // Backend unreachable
    }
  }, []);

  const refreshUserData = useCallback(
    async (user: User) => {
      await fetchStructure();

      // Load courses, bookmarks, recent downloads
      const [coursesRes, bookmarksRes, downloadsRes] = await Promise.all([
        apiFetch('/academic/courses?limit=50'),
        apiFetch('/academic/bookmarks?limit=100'),
        apiFetch('/academic/recent-downloads?limit=20'),
      ]);

      if (coursesRes.ok) {
        const cData = await coursesRes.json();
        setCourses(cData.data || []);
      }
      if (bookmarksRes.ok) {
        const bData = await bookmarksRes.json();
        setBookmarkedCourses(bData.data || []);
      }
      if (downloadsRes.ok) {
        const dData = await downloadsRes.json();
        setRecentDownloads(dData.data || []);
      }

      if (user.role === 'STUDENT' || user.role === 'CLASS_REP') {
        const reqRes = await apiFetch('/class-rep/requests/me');
        if (reqRes.ok) {
          setMyClassRepRequests(await reqRes.json());
        }
      }

      if (user.role === 'CLASS_REP' || user.role === 'ADMIN') {
        const mineRes = await apiFetch('/uploads/mine?limit=100');
        if (mineRes.ok) {
          const mData = await mineRes.json();
          setMyUploads(mData.data || []);
          if (mData.stats) setMyUploadStats(mData.stats);
        }
      }

      if (user.role === 'ADMIN') {
        const [statsRes, reqQueueRes, repQueueRes, usersRes, allUploadsRes] = await Promise.all([
          apiFetch('/admin/stats'),
          apiFetch('/class-rep/requests?limit=100'),
          apiFetch('/admin/reports?limit=100'),
          apiFetch('/admin/users?limit=100'),
          apiFetch('/admin/uploads?limit=100'),
        ]);

        if (statsRes.ok) setAdminStats(await statsRes.json());
        if (reqQueueRes.ok) {
          const rq = await reqQueueRes.json();
          setAdminClassRepRequests(rq.data || []);
        }
        if (repQueueRes.ok) {
          const rp = await repQueueRes.json();
          setAdminReports(rp.data || []);
        }
        if (usersRes.ok) {
          const us = await usersRes.json();
          setAdminUsers(us.data || []);
        }
        if (allUploadsRes.ok) {
          const up = await allUploadsRes.json();
          setAdminUploads(up.data || []);
        }
      }
    },
    [apiFetch, fetchStructure],
  );

  const refreshAllData = useCallback(async () => {
    if (currentUser) {
      await refreshUserData(currentUser);
    } else {
      await fetchStructure();
    }
  }, [currentUser, refreshUserData, fetchStructure]);

  // Initial boot: fetch seeded Schools/Departments for Registration form & check existing JWT session
  useEffect(() => {
    let mounted = true;
    async function init() {
      await fetchStructure();
      const token = getToken();
      const refreshToken =
        typeof window !== 'undefined' ? localStorage.getItem(REFRESH_TOKEN_KEY) : null;
      if (!token && !refreshToken) {
        if (mounted) setIsAuthLoading(false);
        return;
      }
      try {
        const res = await apiFetch('/auth/me');
        if (res.ok) {
          const data = await res.json();
          if (mounted) {
            setCurrentUser(data.user);
            setNeedsProfileCompletion(Boolean(data.needsProfileCompletion));
          }
          await refreshUserData(data.user);
        } else {
          clearTokens();
          if (mounted) setCurrentUser(null);
        }
      } catch {
        // Keep logged out if backend not reachable
      } finally {
        if (mounted) setIsAuthLoading(false);
      }
    }
    init();
    return () => {
      mounted = false;
    };
  }, [apiFetch, fetchStructure, refreshUserData]);

  const extractErrorMessage = async (res: Response, fallback: string): Promise<string> => {
    try {
      const body = await res.json();
      if (Array.isArray(body.message)) return body.message.join(', ');
      if (typeof body.message === 'string') return body.message;
      return fallback;
    } catch {
      return fallback;
    }
  };

  const login = async (email: string, password: string) => {
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (!res.ok) {
        const msg = await extractErrorMessage(res, 'Invalid email or password.');
        const needsOtp = msg.includes('UNVERIFIED_ACCOUNT');
        if (needsOtp) {
          setPendingVerificationEmail(email.trim().toLowerCase());
        }
        return {
          success: false,
          needsOtp,
          message: msg.replace('UNVERIFIED_ACCOUNT: ', ''),
        };
      }

      const data = await res.json();
      setTokens(data.accessToken, data.refreshToken);
      setCurrentUser(data.user);
      setNeedsProfileCompletion(Boolean(data.needsProfileCompletion));
      await refreshUserData(data.user);
      return { success: true };
    } catch {
      return {
        success: false,
        message: 'Unable to reach the backend server. Please verify the API is running.',
      };
    }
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
    try {
      const res = await fetch(`${API_BASE}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        return {
          success: false,
          message: await extractErrorMessage(res, 'Registration failed.'),
        };
      }

      const data = await res.json();
      setPendingVerificationEmail(payload.email.trim().toLowerCase());
      return {
        success: true,
        message: data.message || 'Registration successful. Check your email for the 6-digit OTP.',
      };
    } catch {
      return {
        success: false,
        message: 'Unable to reach the backend server. Please verify the API is running.',
      };
    }
  };

  const verifyOtp = async (email: string, code: string) => {
    try {
      const res = await fetch(`${API_BASE}/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code }),
      });

      if (!res.ok) {
        return {
          success: false,
          message: await extractErrorMessage(res, 'OTP verification failed.'),
        };
      }

      const data = await res.json();
      setTokens(data.accessToken, data.refreshToken);
      setCurrentUser(data.user);
      setPendingVerificationEmail(null);
      await refreshUserData(data.user);
      return {
        success: true,
        message: data.message || 'Email verified successfully.',
      };
    } catch {
      return {
        success: false,
        message: 'Unable to reach the backend server.',
      };
    }
  };

  const resendOtp = async (email: string) => {
    try {
      const res = await fetch(`${API_BASE}/auth/resend-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      if (!res.ok) {
        return {
          success: false,
          message: await extractErrorMessage(res, 'Could not resend OTP.'),
        };
      }

      const data = await res.json();
      return {
        success: true,
        message: data.message || 'A new 6-digit OTP has been sent to your email.',
      };
    } catch {
      return {
        success: false,
        message: 'Unable to reach the backend server.',
      };
    }
  };

  const googleSignIn = async (idToken?: string, email?: string, name?: string) => {
    try {
      const res = await fetch(`${API_BASE}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, email, name }),
      });

      if (!res.ok) {
        return {
          success: false,
          message: await extractErrorMessage(res, 'Google sign-in failed.'),
        };
      }

      const data = await res.json();
      setTokens(data.accessToken, data.refreshToken);
      setCurrentUser(data.user);
      setNeedsProfileCompletion(Boolean(data.needsProfileCompletion));
      await refreshUserData(data.user);
      return {
        success: true,
        needsProfile: Boolean(data.needsProfileCompletion),
      };
    } catch {
      return {
        success: false,
        message: 'Unable to reach the backend server.',
      };
    }
  };

  const completeProfile = async (payload: {
    matricNumber: string;
    schoolId: string;
    departmentId: string;
    level: 200 | 300 | 400 | 500;
  }) => {
    try {
      const res = await apiFetch('/auth/complete-profile', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        return {
          success: false,
          message: await extractErrorMessage(res, 'Failed to save profile.'),
        };
      }

      const data = await res.json();
      setCurrentUser(data.user);
      setNeedsProfileCompletion(false);
      await refreshUserData(data.user);
      return {
        success: true,
        message: data.message || 'Profile completed.',
      };
    } catch {
      return { success: false, message: 'Unable to reach the backend server.' };
    }
  };

  const forgotPassword = async (email: string) => {
    try {
      const res = await fetch(`${API_BASE}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      if (!res.ok) {
        return {
          success: false,
          message: await extractErrorMessage(res, 'Failed to send reset code.'),
        };
      }

      const data = await res.json();
      return {
        success: true,
        message: data.message || 'Password reset code sent to your email.',
      };
    } catch {
      return { success: false, message: 'Unable to reach the backend server.' };
    }
  };

  const resetPassword = async (email: string, code: string, newPassword: string) => {
    try {
      const res = await fetch(`${API_BASE}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code, newPassword }),
      });

      if (!res.ok) {
        return {
          success: false,
          message: await extractErrorMessage(res, 'Failed to reset password.'),
        };
      }

      const data = await res.json();
      return {
        success: true,
        message: data.message || 'Password reset successfully.',
      };
    } catch {
      return { success: false, message: 'Unable to reach the backend server.' };
    }
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    try {
      const res = await apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      if (!res.ok) {
        return {
          success: false,
          message: await extractErrorMessage(res, 'Failed to change password.'),
        };
      }

      const data = await res.json();
      return {
        success: true,
        message: data.message || 'Password updated successfully.',
      };
    } catch {
      return { success: false, message: 'Unable to reach the backend server.' };
    }
  };

  const logout = async () => {
    try {
      const refreshToken =
        typeof window !== 'undefined' ? localStorage.getItem(REFRESH_TOKEN_KEY) : undefined;
      await apiFetch('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      // Ignore logout network error
    } finally {
      clearTokens();
      setCurrentUser(null);
      setNeedsProfileCompletion(false);
      setCourses([]);
      setBookmarkedCourses([]);
      setMyUploads([]);
      setRecentDownloads([]);
      setMyClassRepRequests([]);
      setAdminStats(null);
    }
  };

  const fetchCourses = useCallback(
    async (params: {
      schoolId?: string;
      departmentId?: string;
      level?: number;
      semester?: Semester;
      search?: string;
      page?: number;
      limit?: number;
    }) => {
      const qs = new URLSearchParams();
      if (params.schoolId) qs.set('schoolId', params.schoolId);
      if (params.departmentId) qs.set('departmentId', params.departmentId);
      if (params.level) qs.set('level', String(params.level));
      if (params.semester) qs.set('semester', params.semester);
      if (params.search?.trim()) qs.set('search', params.search.trim());
      qs.set('page', String(params.page || 1));
      qs.set('limit', String(params.limit || 9));

      try {
        const res = await apiFetch(`/academic/courses?${qs.toString()}`);
        if (!res.ok) {
          return {
            data: [] as Course[],
            meta: { total: 0, page: params.page || 1, limit: params.limit || 9, totalPages: 1 },
          };
        }
        return (await res.json()) as {
          data: Course[];
          meta: { total: number; page: number; limit: number; totalPages: number };
        };
      } catch {
        return {
          data: [] as Course[],
          meta: { total: 0, page: params.page || 1, limit: params.limit || 9, totalPages: 1 },
        };
      }
    },
    [apiFetch],
  );

  const fetchCourseDetail = async (courseId: string, sessionFilter?: string) => {
    try {
      const query = sessionFilter && sessionFilter !== 'ALL' ? `?session=${encodeURIComponent(sessionFilter)}` : '';
      const res = await apiFetch(`/academic/courses/${courseId}${query}`);
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  };

  const toggleBookmark = async (courseId: string) => {
    const res = await apiFetch(`/academic/courses/${courseId}/bookmark`, {
      method: 'POST',
    });
    if (res.ok && currentUser) {
      await refreshUserData(currentUser);
    }
  };

  const recordPreview = async (uploadId: string) => {
    await apiFetch(`/uploads/${uploadId}/preview`, { method: 'POST' });
  };

  const recordDownload = async (uploadId: string) => {
    await apiFetch(`/uploads/${uploadId}/download`, { method: 'POST' });
    if (currentUser) {
      const downloadsRes = await apiFetch('/academic/recent-downloads?limit=20');
      if (downloadsRes.ok) {
        const dData = await downloadsRes.json();
        setRecentDownloads(dData.data || []);
      }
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
    try {
      const formData = new FormData();
      formData.append('fullName', payload.fullName);
      formData.append('matricNumber', payload.matricNumber);
      formData.append('phone', payload.phone);
      formData.append('departmentId', payload.departmentId);
      formData.append('level', String(payload.level));
      formData.append('session', payload.session);
      if (payload.note) formData.append('note', payload.note);
      if (payload.proofFile) formData.append('proof', payload.proofFile);

      const res = await apiFetch('/class-rep/requests', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        return {
          success: false,
          message: await extractErrorMessage(res, 'Could not submit Class Rep request.'),
        };
      }

      const data = await res.json();
      if (currentUser) await refreshUserData(currentUser);
      return {
        success: true,
        message: data.message || 'Class Representative application submitted.',
      };
    } catch {
      return { success: false, message: 'Unable to reach the backend server.' };
    }
  };

  const reviewClassRepRequest = async (
    requestId: string,
    decision: 'APPROVED' | 'REJECTED',
    reason?: string,
  ) => {
    const res = await apiFetch(`/class-rep/requests/${requestId}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ decision, reason }),
    });

    if (!res.ok) {
      return {
        success: false,
        message: await extractErrorMessage(res, 'Could not review request.'),
      };
    }

    const data = await res.json();
    if (currentUser) await refreshUserData(currentUser);
    return { success: true, message: data.message };
  };

  const revokeClassRep = async (userId: string, reason?: string) => {
    const res = await apiFetch(`/class-rep/users/${userId}/revoke`, {
      method: 'PATCH',
      body: JSON.stringify({ reason }),
    });

    if (!res.ok) {
      return {
        success: false,
        message: await extractErrorMessage(res, 'Could not revoke Class Rep status.'),
      };
    }

    const data = await res.json();
    if (currentUser) await refreshUserData(currentUser);
    return { success: true, message: data.message };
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
    try {
      const formData = new FormData();
      formData.append('courseId', payload.courseId);
      formData.append('type', payload.type);
      formData.append('session', payload.session);
      formData.append('semester', payload.semester);
      if (payload.title) formData.append('title', payload.title);
      if (payload.testNumber) formData.append('testNumber', String(payload.testNumber));
      if (payload.adminOverride) formData.append('adminOverride', 'true');
      for (const file of payload.files) {
        formData.append('files', file);
      }

      const res = await apiFetch('/uploads', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        if (res.status === 409 && errBody.existingItem) {
          return {
            success: false,
            message: errBody.message || 'Duplicate upload blocked.',
            conflict: {
              isDuplicate: true as const,
              code: errBody.code || 'DUPLICATE_FILE_HASH',
              message: errBody.message,
              existingItem: errBody.existingItem,
            },
          };
        }
        return {
          success: false,
          message:
            (Array.isArray(errBody.message) ? errBody.message.join(', ') : errBody.message) ||
            'Upload failed.',
        };
      }

      const data = await res.json();
      if (currentUser) await refreshUserData(currentUser);
      return {
        success: true,
        message: data.message || 'Upload published immediately!',
        upload: data.upload,
      };
    } catch {
      return { success: false, message: 'Unable to reach the backend server.' };
    }
  };

  const updateUploadMetadata = async (
    uploadId: string,
    payload: {
      title: string;
      session: string;
      semester: Semester;
      type: UploadType;
      testNumber?: number;
    },
  ) => {
    const res = await apiFetch(`/uploads/${uploadId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return {
        success: false,
        message: await extractErrorMessage(res, 'Could not update upload metadata.'),
      };
    }
    if (currentUser) await refreshUserData(currentUser);
    return { success: true, message: 'Upload metadata updated.' };
  };

  const deleteUpload = async (uploadId: string) => {
    const res = await apiFetch(`/uploads/${uploadId}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      return {
        success: false,
        message: await extractErrorMessage(res, 'Could not delete upload.'),
      };
    }
    if (currentUser) await refreshUserData(currentUser);
    return { success: true, message: 'Upload deleted.' };
  };

  const reportUpload = async (uploadId: string, reason: ReportReason, details?: string) => {
    const res = await apiFetch(`/uploads/${uploadId}/report`, {
      method: 'POST',
      body: JSON.stringify({ reason, details }),
    });

    if (!res.ok) {
      return {
        success: false,
        message: await extractErrorMessage(res, 'Could not submit report.'),
      };
    }

    const data = await res.json();
    if (currentUser) await refreshUserData(currentUser);
    return {
      success: true,
      message: data.message,
      autoHidden: data.autoHidden,
    };
  };

  const resolveReport = async (
    uploadId: string,
    action: 'REMOVE_CONTENT' | 'DISMISS_REPORTS',
    suspendUploader?: boolean,
  ) => {
    const res = await apiFetch(`/admin/uploads/${uploadId}/resolve-reports`, {
      method: 'POST',
      body: JSON.stringify({ action, suspendUploader }),
    });

    if (!res.ok) {
      return {
        success: false,
        message: await extractErrorMessage(res, 'Could not resolve report.'),
      };
    }

    const data = await res.json();
    if (currentUser) await refreshUserData(currentUser);
    return { success: true, message: data.message };
  };

  const updateUserModeration = async (
    userId: string,
    payload: { role?: Role; isBanned?: boolean; isUploadSuspended?: boolean },
  ) => {
    const res = await apiFetch(`/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      return {
        success: false,
        message: await extractErrorMessage(res, 'Could not update user.'),
      };
    }

    const data = await res.json();
    if (currentUser) await refreshUserData(currentUser);
    return { success: true, message: data.message };
  };

  const setUploadStatus = async (uploadId: string, status: UploadStatus) => {
    const res = await apiFetch(`/admin/uploads/${uploadId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });

    if (!res.ok) {
      return {
        success: false,
        message: await extractErrorMessage(res, 'Could not update upload status.'),
      };
    }

    const data = await res.json();
    if (currentUser) await refreshUserData(currentUser);
    return { success: true, message: data.message };
  };

  const createSchool = async (code: string, name: string) => {
    const res = await apiFetch('/academic/schools', {
      method: 'POST',
      body: JSON.stringify({ code, name }),
    });
    if (!res.ok) {
      return {
        success: false,
        message: await extractErrorMessage(res, 'Could not create school.'),
      };
    }
    if (currentUser) await refreshUserData(currentUser);
    return { success: true, message: `School ${code.toUpperCase()} added to database.` };
  };

  const createDepartment = async (schoolId: string, code: string, name: string) => {
    const res = await apiFetch('/academic/departments', {
      method: 'POST',
      body: JSON.stringify({ schoolId, code, name }),
    });
    if (!res.ok) {
      return {
        success: false,
        message: await extractErrorMessage(res, 'Could not create department.'),
      };
    }
    if (currentUser) await refreshUserData(currentUser);
    return { success: true, message: `Department ${code.toUpperCase()} added to database.` };
  };

  const createCourse = async (payload: {
    departmentId: string;
    code: string;
    name: string;
    level: 200 | 300 | 400 | 500;
    semester: Semester;
    creditUnits: number;
  }) => {
    const res = await apiFetch('/academic/courses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return {
        success: false,
        message: await extractErrorMessage(res, 'Could not create course.'),
      };
    }
    if (currentUser) await refreshUserData(currentUser);
    return { success: true, message: `Course ${payload.code.toUpperCase()} added to database.` };
  };

  const deleteCourse = async (courseId: string) => {
    const res = await apiFetch(`/academic/courses/${courseId}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      return {
        success: false,
        message: await extractErrorMessage(res, 'Could not delete course.'),
      };
    }
    if (currentUser) await refreshUserData(currentUser);
    return { success: true, message: 'Course deleted from database.' };
  };

  const fetchUploadAiArtifact = useCallback(
    async (uploadId: string): Promise<{ available: boolean; artifact: UploadAiArtifact | null }> => {
      try {
        const res = await apiFetch(`/ai/uploads/${uploadId}/artifact`);
        if (!res.ok) return { available: false, artifact: null };
        return await res.json();
      } catch {
        return { available: false, artifact: null };
      }
    },
    [apiFetch],
  );

  const fetchCourseRepeatedTopics = useCallback(
    async (
      courseId: string,
    ): Promise<{ available: boolean; summary: CourseTopicSummary | null }> => {
      try {
        const res = await apiFetch(`/ai/courses/${courseId}/repeated-topics`);
        if (!res.ok) return { available: false, summary: null };
        return await res.json();
      } catch {
        return { available: false, summary: null };
      }
    },
    [apiFetch],
  );

  const explainAiQuestion = useCallback(
    async (
      uploadId: string,
      questionNumber: string,
    ): Promise<{
      success: boolean;
      cached?: boolean;
      explanation?: QuestionExplanation;
      message?: string;
    }> => {
      try {
        const res = await apiFetch(
          `/ai/uploads/${uploadId}/questions/${encodeURIComponent(questionNumber)}/explain`,
          { method: 'POST' },
        );
        if (!res.ok) {
          return {
            success: false,
            message: await extractErrorMessage(res, 'Could not load AI explanation.'),
          };
        }
        const data = await res.json();
        return {
          success: true,
          cached: Boolean(data.cached),
          explanation: data.explanation,
        };
      } catch {
        return { success: false, message: 'Network error while requesting explanation.' };
      }
    },
    [apiFetch],
  );

  const flagAiExplanation = useCallback(
    async (
      explanationId: string,
    ): Promise<{ success: boolean; message: string; flagCount?: number; status?: string }> => {
      try {
        const res = await apiFetch(`/ai/explanations/${explanationId}/flag`, {
          method: 'POST',
        });
        if (!res.ok) {
          return {
            success: false,
            message: await extractErrorMessage(res, 'Could not flag explanation.'),
          };
        }
        const data = await res.json();
        return {
          success: true,
          message: data.message,
          flagCount: data.explanation?.flagCount,
          status: data.explanation?.status,
        };
      } catch {
        return { success: false, message: 'Network error while flagging explanation.' };
      }
    },
    [apiFetch],
  );

  const regenerateAiExplanation = useCallback(
    async (
      explanationId: string,
    ): Promise<{ success: boolean; explanation?: QuestionExplanation; message?: string }> => {
      try {
        const res = await apiFetch(`/ai/admin/explanations/${explanationId}/regenerate`, {
          method: 'POST',
        });
        if (!res.ok) {
          return {
            success: false,
            message: await extractErrorMessage(res, 'Could not regenerate explanation.'),
          };
        }
        const data = await res.json();
        return {
          success: true,
          explanation: data.explanation,
          message: data.message,
        };
      } catch {
        return { success: false, message: 'Network error while regenerating explanation.' };
      }
    },
    [apiFetch],
  );

  const fetchAiStatus = useCallback(async () => {
    try {
      const res = await apiFetch('/ai/status');
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }, [apiFetch]);

  const triggerAiBackfill = useCallback(
    async (
      limit = 10,
    ): Promise<{ success: boolean; queuedCount: number; message: string }> => {
      try {
        const res = await apiFetch(`/ai/admin/backfill?limit=${limit}`, {
          method: 'POST',
        });
        if (!res.ok) {
          return {
            success: false,
            queuedCount: 0,
            message: await extractErrorMessage(res, 'Failed to trigger AI backfill.'),
          };
        }
        const data = await res.json();
        return {
          success: true,
          queuedCount: Number(data.queuedCount || 0),
          message: data.message || 'Backfill queued.',
        };
      } catch {
        return {
          success: false,
          queuedCount: 0,
          message: 'Network error while triggering AI backfill.',
        };
      }
    },
    [apiFetch],
  );

  return (
    <PlatformContext.Provider
      value={{
        isAuthLoading,
        currentUser,
        needsProfileCompletion,
        pendingVerificationEmail,
        login,
        register,
        verifyOtp,
        resendOtp,
        googleSignIn,
        completeProfile,
        forgotPassword,
        resetPassword,
        changePassword,
        logout,
        schools,
        departments,
        courses,
        bookmarkedCourses,
        bookmarks,
        myUploads,
        myUploadStats,
        recentDownloads,
        myClassRepRequests,
        adminStats,
        adminClassRepRequests,
        adminReports,
        adminUsers,
        adminUploads,
        refreshAllData,
        fetchCourses,
        fetchCourseDetail,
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
        fetchUploadAiArtifact,
        fetchCourseRepeatedTopics,
        explainAiQuestion,
        flagAiExplanation,
        regenerateAiExplanation,
        fetchAiStatus,
        triggerAiBackfill,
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
