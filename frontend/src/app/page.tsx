'use client';

import React, { useState } from 'react';
import { ActiveNavSection, Navbar } from '../components/Navbar';
import { BrowseExplorer } from '../components/BrowseExplorer';
import { StudentDashboard } from '../components/StudentDashboard';
import { ClassRepUploadStudio } from '../components/ClassRepUploadStudio';
import { AdminDashboard } from '../components/AdminDashboard';
import { AuthView } from '../components/AuthView';
import { CourseDetailModal } from '../components/CourseDetailModal';
import { PreviewModal } from '../components/PreviewModal';
import { ReportModal } from '../components/ReportModal';
import { ProfileCompletionModal } from '../components/ProfileCompletionModal';
import { Course, UploadItem } from '../lib/types';
import { usePlatform } from '../context/PlatformContext';

export default function HomePage() {
  const { currentUser, recordPreview, recordDownload } = usePlatform();

  const [activeSection, setActiveSection] = useState<ActiveNavSection>('BROWSE');
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [previewingUpload, setPreviewingUpload] = useState<UploadItem | null>(null);
  const [reportingUpload, setReportingUpload] = useState<UploadItem | null>(null);

  const handlePreview = (item: UploadItem) => {
    recordPreview(item.id);
    setPreviewingUpload({ ...item, views: item.views + 1 });
  };

  const handleDownload = (item: UploadItem) => {
    recordDownload(item.id);
    // Open direct CDN file URL in a new tab / trigger browser download (FR-13)
    window.open(item.fileUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="min-h-screen flex flex-col pb-20 md:pb-10">
      <Navbar activeSection={activeSection} onSelectSection={setActiveSection} />

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {!currentUser && activeSection !== 'AUTH' ? (
          <div className="py-6">
            <AuthView />
          </div>
        ) : activeSection === 'AUTH' ? (
          <div className="py-6">
            <AuthView onClose={() => setActiveSection('BROWSE')} />
          </div>
        ) : activeSection === 'BROWSE' ? (
          <BrowseExplorer onSelectCourse={(course) => setSelectedCourse(course)} />
        ) : activeSection === 'DASHBOARD' ? (
          <StudentDashboard
            onSelectCourse={(course) => setSelectedCourse(course)}
            onPreviewUpload={handlePreview}
            onDownloadUpload={handleDownload}
            onNavigateToUpload={() => setActiveSection('UPLOAD_STUDIO')}
          />
        ) : activeSection === 'UPLOAD_STUDIO' ? (
          <ClassRepUploadStudio onPreviewUpload={handlePreview} />
        ) : activeSection === 'ADMIN' ? (
          <AdminDashboard onPreviewUpload={handlePreview} />
        ) : null}
      </main>

      {/* Course Detail Modal (FR-12: Grouped by Past Questions, Test Questions, Materials) */}
      <CourseDetailModal
        course={selectedCourse}
        onClose={() => setSelectedCourse(null)}
        onPreview={handlePreview}
        onDownload={handleDownload}
        onReport={(item) => setReportingUpload(item)}
      />

      {/* In-Browser PDF & Image Preview Modal (FR-13) */}
      <PreviewModal
        upload={previewingUpload}
        onClose={() => setPreviewingUpload(null)}
        onDownload={handleDownload}
        onReport={(item) => setReportingUpload(item)}
      />

      {/* Content Report Modal (FR-27 & FR-29) */}
      <ReportModal
        upload={reportingUpload}
        onClose={() => setReportingUpload(null)}
      />

      {/* First-Time Google OAuth Profile Completion Modal (FR-4) */}
      <ProfileCompletionModal />
    </div>
  );
}
