export type Role = 'STUDENT' | 'CLASS_REP' | 'ADMIN';
export type Semester = 'FIRST' | 'SECOND';
export type UploadType = 'PAST_QUESTION' | 'TEST_QUESTION' | 'COURSE_MATERIAL';
export type UploadStatus = 'ACTIVE' | 'HIDDEN' | 'REMOVED';
export type RequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'REVOKED';
export type ReportReason = 'WRONG_COURSE' | 'WRONG_FILE' | 'INAPPROPRIATE' | 'SPAM';
export type ReportStatus = 'PENDING' | 'RESOLVED_REMOVED' | 'DISMISSED';

export interface School {
  id: string;
  code: string;
  name: string;
  departments?: Department[];
}

export interface Department {
  id: string;
  schoolId: string;
  code: string;
  name: string;
  school?: School;
  _count?: { courses: number };
}

export interface Course {
  id: string;
  departmentId: string;
  code: string;
  name: string;
  level: 200 | 300 | 400 | 500;
  semester: Semester;
  creditUnits: number;
  department?: Department;
  activeUploadCount?: number;
  isBookmarked?: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  matricNumber?: string | null;
  schoolId?: string | null;
  departmentId?: string | null;
  level?: 200 | 300 | 400 | 500 | null;
  role: Role;
  isVerified: boolean;
  isBanned?: boolean;
  isUploadSuspended?: boolean;
  school?: School | null;
  department?: Department | null;
  createdAt?: string;
}

export interface UploadItem {
  id: string;
  courseId: string;
  uploaderId: string;
  type: UploadType;
  session: string;
  semester: Semester;
  title: string;
  testNumber?: number | null;
  fileUrl: string;
  fileHash: string;
  fileSize: number;
  mimeType: string;
  views: number;
  downloads: number;
  status: UploadStatus;
  createdAt: string;
  course?: Course;
  uploader?: {
    id: string;
    name: string;
    email?: string;
    matricNumber?: string;
    role?: Role;
    isUploadSuspended?: boolean;
  };
  _count?: {
    reports: number;
  };
}

export interface ClassRepRequestItem {
  id: string;
  userId: string;
  fullName: string;
  matricNumber: string;
  phone: string;
  departmentId: string;
  level: number;
  session: string;
  proofUrl?: string | null;
  note?: string | null;
  status: RequestStatus;
  reason?: string | null;
  createdAt: string;
  department?: Department;
  user?: User;
}

export interface ReportItem {
  id: string;
  uploadId: string;
  reporterId: string;
  reason: ReportReason;
  details?: string | null;
  status: ReportStatus;
  createdAt: string;
  reporter?: {
    id: string;
    name: string;
    email: string;
    matricNumber?: string;
  };
  upload?: UploadItem;
}

export interface DownloadLogItem {
  id: string;
  userId: string;
  uploadId: string;
  createdAt: string;
  upload: UploadItem;
}

export interface ParsedAiQuestion {
  number: string;
  text: string;
  topics: string[];
}

export interface UploadAiArtifact {
  id: string;
  uploadId: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  extractedText?: string | null;
  parsedQuestions?: ParsedAiQuestion[] | null;
  topics?: string[] | null;
  modelUsed?: string | null;
  errorMessage?: string | null;
  updatedAt: string;
}

export interface RepeatedTopicItem {
  topic: string;
  frequency: number;
  sessions: string[];
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  note: string;
}

export interface CourseTopicSummary {
  id: string;
  courseId: string;
  sourceHash: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  summaryJson?: {
    overview: string;
    topics: RepeatedTopicItem[];
  } | null;
  sessionsCovered?: string[] | null;
  modelUsed?: string | null;
  updatedAt: string;
}

export interface QuestionExplanation {
  id: string;
  uploadId: string;
  questionNumber: string;
  status: 'READY' | 'FLAGGED' | 'REGENERATING' | 'FAILED';
  explanationMarkdown: string;
  flagCount: number;
  modelUsed?: string | null;
  updatedAt: string;
}
