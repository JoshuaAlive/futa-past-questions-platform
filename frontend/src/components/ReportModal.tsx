'use client';

import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Flag, X } from 'lucide-react';
import { ReportReason, UploadItem } from '../lib/types';
import { usePlatform } from '../context/PlatformContext';

interface ReportModalProps {
  upload: UploadItem | null;
  onClose: () => void;
}

const REPORT_REASONS: Array<{ value: ReportReason; label: string; description: string }> = [
  {
    value: 'WRONG_COURSE',
    label: 'Wrong Course / Level',
    description: 'This past question or material belongs to a different course code.',
  },
  {
    value: 'WRONG_FILE',
    label: 'Unreadable / Wrong File',
    description: 'Blurry scan, corrupted pages, or unrelated document.',
  },
  {
    value: 'INAPPROPRIATE',
    label: 'Inappropriate Content',
    description: 'Violates university academic guidelines or terms of use.',
  },
  {
    value: 'SPAM',
    label: 'Spam or Promotional',
    description: 'Advertisements or non-academic content.',
  },
];

export function ReportModal({ upload, onClose }: ReportModalProps) {
  const { reportUpload } = usePlatform();
  const [reason, setReason] = useState<ReportReason>('WRONG_COURSE');
  const [details, setDetails] = useState('');
  const [feedback, setFeedback] = useState<{ success: boolean; message: string; autoHidden?: boolean } | null>(
    null,
  );

  if (!upload) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await reportUpload(upload.id, reason, details);
    setFeedback(res);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-xl border border-slate-200">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2 text-rose-700">
            <Flag className="h-5 w-5" />
            <h3 className="font-bold text-slate-900">Report Content (FR-27)</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5">
          <div className="mb-4 rounded-xl bg-slate-50 p-3 border border-slate-200/80">
            <p className="text-xs font-medium text-slate-500">Reporting Item:</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">{upload.title}</p>
            <p className="mt-0.5 text-xs text-slate-500">
              Session: {upload.session} • Uploaded by {upload.uploader?.name || 'Class Rep'}
            </p>
          </div>

          {feedback ? (
            <div className="space-y-4">
              <div
                className={`rounded-xl p-4 border ${
                  feedback.success
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <div className="flex items-start gap-3">
                  {feedback.success ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
                  ) : (
                    <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
                  )}
                  <div className="text-sm">
                    <p className="font-semibold">
                      {feedback.autoHidden
                        ? 'Auto-Hide Threshold Reached (3 Reports)'
                        : feedback.success
                          ? 'Report Queued for Admin Review'
                          : 'Notice'}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed">{feedback.message}</p>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Select Reason
                </label>
                {REPORT_REASONS.map((item) => (
                  <label
                    key={item.value}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                      reason === item.value
                        ? 'border-futa-600 bg-futa-50/60'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="reportReason"
                      value={item.value}
                      checked={reason === item.value}
                      onChange={() => setReason(item.value)}
                      className="mt-0.5 text-futa-700 focus:ring-futa-600"
                    />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{item.label}</p>
                      <p className="text-xs text-slate-500">{item.description}</p>
                    </div>
                  </label>
                ))}
              </div>

              <div>
                <label
                  htmlFor="report-details"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Additional Details (Optional)
                </label>
                <textarea
                  id="report-details"
                  rows={2}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="E.g. This is actually MTS 202 Second Semester, not MTS 201..."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-futa-600 focus:outline-none"
                />
              </div>

              <p className="text-[11px] text-slate-500">
                Note: Items reaching 3 distinct student reports are automatically hidden pending
                administrator review (FR-29).
              </p>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
                >
                  Submit Report
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
