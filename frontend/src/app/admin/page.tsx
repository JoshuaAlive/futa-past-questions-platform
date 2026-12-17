'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Navbar } from '../../components/Navbar';
import { AdminDashboard } from '../../components/AdminDashboard';
import { AuthView } from '../../components/AuthView';
import { PreviewModal } from '../../components/PreviewModal';
import { ReportModal } from '../../components/ReportModal';
import { UploadItem } from '../../lib/types';
import { usePlatform } from '../../context/PlatformContext';

export default function AdminPortalPage() {
  const router = useRouter();
  const { isAuthLoading, currentUser, recordPreview, recordDownload } = usePlatform();

  const [previewingUpload, setPreviewingUpload] = useState<UploadItem | null>(null);
  const [reportingUpload, setReportingUpload] = useState<UploadItem | null>(null);

  // Block ordinary students & class reps from accessing /admin
  useEffect(() => {
    if (!isAuthLoading && currentUser && currentUser.role !== 'ADMIN') {
      router.replace('/');
    }
  }, [isAuthLoading, currentUser, router]);

  if (isAuthLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-futa-700" />
      </div>
    );
  }

  if (!currentUser) {
    return <AuthView />;
  }

  if (currentUser.role !== 'ADMIN') {
    return null;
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
    <div className="flex min-h-screen flex-col pb-10">
      <Navbar activeSection="ADMIN" onSelectSection={() => {}} />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <AdminDashboard onPreviewUpload={handlePreview} />
      </main>

      <PreviewModal
        upload={previewingUpload}
        onClose={() => setPreviewingUpload(null)}
        onDownload={handleDownload}
        onReport={(item) => setReportingUpload(item)}
      />

      <ReportModal upload={reportingUpload} onClose={() => setReportingUpload(null)} />
    </div>
  );
}
