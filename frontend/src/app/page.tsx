'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { ActiveNavSection, Navbar } from '../components/Navbar';
import { BrowseExplorer } from '../components/BrowseExplorer';
import { StudentDashboard } from '../components/StudentDashboard';
import { ClassRepUploadStudio } from '../components/ClassRepUploadStudio';
import { AuthView } from '../components/AuthView';
import { CourseDetailModal } from '../components/CourseDetailModal';
import { PreviewModal } from '../components/PreviewModal';
import { ReportModal } from '../components/ReportModal';
import { ProfileCompletionModal } from '../components/ProfileCompletionModal';
import { Course, UploadItem } from '../lib/types';
import { usePlatform } from '../context/PlatformContext';

export default function StudentPortalPage() {
  const router = useRouter();
  const { isAuthLoading, currentUser, recordPreview, recordDownload } = usePlatform();

  const [activeSection, setActiveSection] = useState<ActiveNavSection>('BROWSE');
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [previewingUpload, setPreviewingUpload] = useState<UploadItem | null>(null);
  const [reportingUpload, setReportingUpload] = useState<UploadItem | null>(null);

  // Separate Admin Portal from Student/Class Rep Portal
  useEffect(() => {
    if (!isAuthLoading && currentUser?.role === 'ADMIN') {
      router.replace('/admin');
    }
  }, [isAuthLoading, currentUser, router]);

  if (isAuthLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-futa-700" />
      </div>
    );
  }

  // First interface when unauthenticated is strictly Sign In / Sign Up
  if (!currentUser) {
    return <AuthView />;
  }

  if (currentUser.role === 'ADMIN') {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-futa-700" />
      </div>
    );
  }

  const handlePreview = (item: UploadItem) => {
    recordPreview(item.id);
    setPreviewingUpload({ ...item, views: item.views + 1 });
  };

  const handleDownload = (item: UploadItem) => {
    recordDownload(item.id);
    window.open(item.fileUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="flex min-h-screen flex-col pb-20 md:pb-10">
      <Navbar activeSection={activeSection} onSelectSection={setActiveSection} />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {activeSection === 'BROWSE' ? (
          <BrowseExplorer onSelectCourse={(course) => setSelectedCourse(course)} />
        ) : activeSection === 'DASHBOARD' ? (
          <StudentDashboard
            onSelectCourse={(course) => setSelectedCourse(course)}
            onPreviewUpload={handlePreview}
            onDownloadUpload={handleDownload}
            onNavigateToUpload={() => setActiveSection('UPLOAD_STUDIO')}
          />
        ) : activeSection === 'UPLOAD_STUDIO' && currentUser.role === 'CLASS_REP' ? (
          <ClassRepUploadStudio onPreviewUpload={handlePreview} />
        ) : (
          <BrowseExplorer onSelectCourse={(course) => setSelectedCourse(course)} />
        )}
      </main>

      <CourseDetailModal
        course={selectedCourse}
        onClose={() => setSelectedCourse(null)}
        onPreview={handlePreview}
        onDownload={handleDownload}
        onReport={(item) => setReportingUpload(item)}
      />

      <PreviewModal
        upload={previewingUpload}
        onClose={() => setPreviewingUpload(null)}
        onDownload={handleDownload}
        onReport={(item) => setReportingUpload(item)}
      />

      <ReportModal upload={reportingUpload} onClose={() => setReportingUpload(null)} />

      <ProfileCompletionModal />
    </div>
  );
}
