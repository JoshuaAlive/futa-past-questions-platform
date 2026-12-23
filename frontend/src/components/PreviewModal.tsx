'use client';

import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, Eye, FileText, Flag, Sparkles, X } from 'lucide-react';
import { UploadAiArtifact, UploadItem } from '../lib/types';
import { formatBytes } from '../lib/hash';
import { usePlatform } from '../context/PlatformContext';

interface PreviewModalProps {
  upload: UploadItem | null;
  onClose: () => void;
  onDownload: (upload: UploadItem) => void;
  onReport: (upload: UploadItem) => void;
}

export function PreviewModal({ upload, onClose, onDownload, onReport }: PreviewModalProps) {
  const { fetchUploadAiArtifact } = usePlatform();
  const [aiArtifact, setAiArtifact] = useState<UploadAiArtifact | null>(null);
  const [activeTab, setActiveTab] = useState<'DOCUMENT' | 'AI_SUMMARY'>('DOCUMENT');

  useEffect(() => {
    setActiveTab('DOCUMENT');
    setAiArtifact(null);
    if (!upload) return;

    let cancelled = false;
    fetchUploadAiArtifact(upload.id).then((res) => {
      if (!cancelled && res.available && res.artifact) {
        setAiArtifact(res.artifact);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [upload, fetchUploadAiArtifact]);

  if (!upload) return null;

  const isPdf =
    upload.mimeType === 'application/pdf' || upload.fileUrl.toLowerCase().endsWith('.pdf');
  const isImage = upload.mimeType.startsWith('image/');
  const topics = Array.isArray(aiArtifact?.topics) ? aiArtifact.topics : [];
  const questions = Array.isArray(aiArtifact?.parsedQuestions) ? aiArtifact.parsedQuestions : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
    >
      <div className="flex h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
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
            {aiArtifact && (
              <div className="flex rounded-lg bg-slate-200/70 p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setActiveTab('DOCUMENT')}
                  className={`rounded-md px-2.5 py-1 transition ${
                    activeTab === 'DOCUMENT'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Document
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('AI_SUMMARY')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition ${
                    activeTab === 'AI_SUMMARY'
                      ? 'bg-white text-futa-800 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  Study View
                </button>
              </div>
            )}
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

        {activeTab === 'AI_SUMMARY' && aiArtifact ? (
          <div className="flex-1 overflow-auto bg-slate-50 p-4 sm:p-6">
            <div className="mx-auto max-w-3xl space-y-5">
              {topics.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-futa-800">
                    <Sparkles className="h-3.5 w-3.5" />
                    Topics Covered
                  </h4>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {topics.map((topic) => (
                      <span
                        key={topic}
                        className="rounded-full bg-futa-50 px-3 py-1 text-xs font-semibold text-futa-800 ring-1 ring-futa-200"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {questions.length > 0 ? (
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Extracted Questions ({questions.length})
                  </h4>
                  {questions.map((q) => (
                    <div
                      key={`${q.number}-${q.text.slice(0, 16)}`}
                      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">
                          Q{q.number}
                        </span>
                        {q.topics?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {q.topics.map((t) => (
                              <span
                                key={t}
                                className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                        {q.text}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                aiArtifact.extractedText && (
                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Extracted Text
                    </h4>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                      {aiArtifact.extractedText}
                    </p>
                  </div>
                )
              )}

              <p className="text-center text-[11px] text-slate-400">
                AI-extracted study view — always cross-check diagrams and formulas against the
                original document tab.
              </p>
            </div>
          </div>
        ) : (
          <div className="relative flex flex-1 items-center justify-center overflow-auto bg-slate-900/95">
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
                  In-browser preview supports PDF and image files. Click below to download this{' '}
                  <code className="rounded bg-slate-800 px-1.5 py-0.5">{upload.mimeType}</code>{' '}
                  document directly.
                </p>
                <button
                  type="button"
                  onClick={() => onDownload(upload)}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-futa-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-futa-500"
                >
                  <Download className="h-4 w-4" />
                  Download File
                </button>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-500 sm:px-6">
          <div className="flex items-center gap-3">
            <span>
              Uploaded by{' '}
              <strong className="text-slate-700">{upload.uploader?.name || 'Class Rep'}</strong>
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
