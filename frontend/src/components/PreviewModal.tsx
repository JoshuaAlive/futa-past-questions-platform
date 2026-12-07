'use client';

import React from 'react';
import { Download, ExternalLink, Eye, FileText, Flag, X } from 'lucide-react';
import { UploadItem } from '../lib/types';
import { formatBytes } from '../lib/hash';

interface PreviewModalProps {
  upload: UploadItem | null;
  onClose: () => void;
  onDownload: (upload: UploadItem) => void;
  onReport: (upload: UploadItem) => void;
}

export function PreviewModal({ upload, onClose, onDownload, onReport }: PreviewModalProps) {
  if (!upload) return null;

  const isPdf = upload.mimeType === 'application/pdf' || upload.fileUrl.toLowerCase().endsWith('.pdf');
  const isImage = upload.mimeType.startsWith('image/');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
    >
      <div className="flex h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-md bg-futa-100 px-2 py-0.5 text-xs font-semibold text-futa-800">
                {upload.session} • {upload.semester === 'FIRST' ? '1st Sem' : '2nd Sem'}
              </span>
              <span className="text-xs text-slate-500">{formatBytes(upload.fileSize)}</span>
            </div>
            <h3
              id="preview-modal-title"
              className="mt-1 truncate text-sm font-bold text-slate-900 sm:text-base"
            >
              {upload.title}
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onReport(upload)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
              title="Report this file"
            >
              <Flag className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Report</span>
            </button>
            <button
              type="button"
              onClick={() => onDownload(upload)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-futa-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-futa-800"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
              aria-label="Close preview"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Preview Canvas (FR-13: PDFs and images can be previewed in-browser) */}
        <div className="relative flex-1 bg-slate-900/95 overflow-auto flex items-center justify-center">
          {isPdf ? (
            <iframe
              src={upload.fileUrl}
              title={upload.title}
              className="h-full w-full border-0 bg-white"
            />
          ) : isImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={upload.fileUrl}
              alt={upload.title}
              className="max-h-full max-w-full object-contain p-4"
            />
          ) : (
            <div className="mx-auto max-w-md p-8 text-center text-white">
              <FileText className="mx-auto h-14 w-14 text-futa-300" />
              <h4 className="mt-4 text-lg font-semibold">Document Ready for Download</h4>
              <p className="mt-2 text-xs text-slate-300">
                In-browser preview is supported for PDF and image files (FR-13). This file is a{' '}
                <code className="rounded bg-slate-800 px-1.5 py-0.5">{upload.mimeType}</code> document.
              </p>
              <button
                type="button"
                onClick={() => onDownload(upload)}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-futa-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-futa-500"
              >
                <Download className="h-4 w-4" />
                Download via CDN
              </button>
            </div>
          )}
        </div>

        {/* Footer Audit Info */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-500 sm:px-6">
          <div className="flex items-center gap-3">
            <span>
              Uploaded by <strong className="text-slate-700">{upload.uploader?.name || 'Class Rep'}</strong>
            </span>
            <span>•</span>
            <span className="font-mono text-[11px]" title="SHA-256 Integrity Fingerprint">
              SHA-256: {upload.fileHash.slice(0, 16)}…
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1">
              <Eye className="h-3.5 w-3.5" /> {upload.views} views
            </span>
            <span className="inline-flex items-center gap-1">
              <Download className="h-3.5 w-3.5" /> {upload.downloads} downloads
            </span>
            <a
              href={upload.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-futa-700 hover:underline"
            >
              Open in new tab <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
