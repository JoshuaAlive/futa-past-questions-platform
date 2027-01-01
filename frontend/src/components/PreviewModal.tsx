'use client';

import React, { useEffect, useState } from 'react';
import {
  Download,
  ExternalLink,
  Eye,
  FileText,
  Flag,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { QuestionExplanation, UploadAiArtifact, UploadItem } from '../lib/types';
import { formatBytes } from '../lib/hash';
import { usePlatform } from '../context/PlatformContext';

interface PreviewModalProps {
  upload: UploadItem | null;
  onClose: () => void;
  onDownload: (upload: UploadItem) => void;
  onReport: (upload: UploadItem) => void;
}

/**
 * Normalizes common LaTeX tokens into clean Unicode math symbols so even
 * previously cached solutions remain crisp and readable without KaTeX.
 */
function cleanMathText(text: string): string {
  return text
    .replace(/\$\$/g, '')
    .replace(/\$/g, '')
    .replace(/\\tilde\{([^}]+)\}/g, '$1')
    .replace(/\\bar\{([^}]+)\}/g, '$1')
    .replace(/\\hat\{([^}]+)\}/g, '$1')
    .replace(/\\text\{([^}]+)\}/g, '$1')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1) / ($2)')
    .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\approx/g, '≈')
    .replace(/\\pm/g, '±')
    .replace(/\\le/g, '≤')
    .replace(/\\ge/g, '≥')
    .replace(/\\neq/g, '≠')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\pi/g, 'π')
    .replace(/\\cdot/g, '·')
    .replace(/\\to/g, '→')
    .replace(/\\_/g, '_')
    .replace(/\\([{}])/g, '$1')
    .replace(/_\{([^}]+)\}/g, '$1')
    .replace(/\^\{([^}]+)\}/g, '^$1');
}

function renderInlineFormatting(raw: string): React.ReactNode {
  const cleaned = cleanMathText(raw);
  const parts = cleaned.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-bold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="font-semibold not-italic text-futa-900">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={idx} className="rounded bg-white px-1 py-0.5 font-mono text-[11px] text-futa-800">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function sanitizeSvg(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.toLowerCase().includes('<svg')) return '';
  return trimmed
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/xlink:href\s*=\s*("[^"]*"|'[^']*')/gi, '')
    .replace(/href\s*=\s*("https?:[^"]*"|'https?:[^']*')/gi, '');
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparatorRow(line: string): boolean {
  return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(line.trim());
}

function SolutionMarkdown({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const elements: React.ReactNode[] = [];
  let listItems: string[] = [];
  let i = 0;

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    elements.push(
      <ul key={`${keyPrefix}-list`} className="ml-4 list-disc space-y-1 text-xs text-slate-800">
        {listItems.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            {renderInlineFormatting(item)}
          </li>
        ))}
      </ul>,
    );
    listItems = [];
  };

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    // 1. Fenced code block or SVG diagram (```lang ... ```)
    if (line.startsWith('```')) {
      flushList(`code-${i}`);
      const lang = line.slice(3).trim().toLowerCase();
      const blockLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        blockLines.push(lines[i]);
        i += 1;
      }
      i += 1; // skip closing fence
      const blockContent = blockLines.join('\n').trim();

      if (lang === 'svg' || (blockContent.startsWith('<svg') && blockContent.includes('</svg>'))) {
        const safeSvg = sanitizeSvg(blockContent);
        if (safeSvg) {
          elements.push(
            <div
              key={`svg-${i}`}
              className="my-2 overflow-x-auto rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
            >
              <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-futa-700">
                Diagram
              </p>
              <div
                className="flex justify-center [&_svg]:max-h-[420px] [&_svg]:max-w-full"
                dangerouslySetInnerHTML={{ __html: safeSvg }}
              />
            </div>,
          );
          continue;
        }
      }

      elements.push(
        <div
          key={`code-${i}`}
          className="my-2 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 text-slate-100 shadow-sm"
        >
          {lang && (
            <div className="border-b border-slate-800 bg-slate-900 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {lang}
            </div>
          )}
          <pre className="overflow-x-auto p-3 font-mono text-[11px] leading-relaxed">
            <code>{blockContent}</code>
          </pre>
        </div>,
      );
      continue;
    }

    // 2. Markdown table (| a | b | followed by |---|---|)
    if (line.includes('|') && i + 1 < lines.length && isTableSeparatorRow(lines[i + 1])) {
      flushList(`tbl-${i}`);
      const headers = parseTableRow(line);
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(parseTableRow(lines[i]));
        i += 1;
      }

      elements.push(
        <div
          key={`tbl-${i}`}
          className="my-2 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm"
        >
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-futa-50">
              <tr>
                {headers.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className="whitespace-nowrap px-3 py-2 text-[11px] font-bold text-futa-950"
                  >
                    {renderInlineFormatting(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className={rIdx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                  {headers.map((_, cIdx) => (
                    <td
                      key={cIdx}
                      className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-slate-800"
                    >
                      {renderInlineFormatting(row[cIdx] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // 3. Skip stray lone backtick fence leftovers
    if (line === '`') {
      i += 1;
      continue;
    }

    if (!line) {
      flushList(`empty-${i}`);
      i += 1;
      continue;
    }
    if (/^---+$/.test(line)) {
      flushList(`hr-${i}`);
      elements.push(<hr key={`hr-${i}`} className="my-2 border-futa-100" />);
      i += 1;
      continue;
    }
    if (/^#{1,4}\s+/.test(line)) {
      flushList(`h-${i}`);
      const heading = line.replace(/^#{1,4}\s+/, '');
      elements.push(
        <h5
          key={`h-${i}`}
          className="pt-1.5 text-xs font-extrabold uppercase tracking-wide text-futa-900"
        >
          {cleanMathText(heading)}
        </h5>,
      );
      i += 1;
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      listItems.push(line.replace(/^[-*]\s+/, ''));
      i += 1;
      continue;
    }

    flushList(`p-${i}`);
    elements.push(
      <p key={`p-${i}`} className="text-xs leading-relaxed text-slate-800">
        {renderInlineFormatting(line)}
      </p>,
    );
    i += 1;
  }

  flushList('end');
  return <div className="space-y-1.5">{elements}</div>;
}

export function PreviewModal({ upload, onClose, onDownload, onReport }: PreviewModalProps) {
  const {
    currentUser,
    fetchUploadAiArtifact,
    explainAiQuestion,
    flagAiExplanation,
    regenerateAiExplanation,
  } = usePlatform();
  const isAdmin = currentUser?.role === 'ADMIN';
  const [aiArtifact, setAiArtifact] = useState<UploadAiArtifact | null>(null);
  const [activeTab, setActiveTab] = useState<'DOCUMENT' | 'AI_SUMMARY'>('DOCUMENT');
  const [explanations, setExplanations] = useState<
    Record<string, { data: QuestionExplanation; cached: boolean }>
  >({});
  const [loadingExplain, setLoadingExplain] = useState<Record<string, boolean>>({});
  const [explainErrors, setExplainErrors] = useState<Record<string, string>>({});
  const [flagMessages, setFlagMessages] = useState<Record<string, string>>({});

  useEffect(() => {
    setActiveTab('DOCUMENT');
    setAiArtifact(null);
    setExplanations({});
    setLoadingExplain({});
    setExplainErrors({});
    setFlagMessages({});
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

  const handleExplainQuestion = async (questionNumber: string) => {
    if (loadingExplain[questionNumber]) return;
    setLoadingExplain((prev) => ({ ...prev, [questionNumber]: true }));
    setExplainErrors((prev) => ({ ...prev, [questionNumber]: '' }));

    const res = await explainAiQuestion(upload.id, questionNumber);
    setLoadingExplain((prev) => ({ ...prev, [questionNumber]: false }));

    if (!res.success || !res.explanation) {
      setExplainErrors((prev) => ({
        ...prev,
        [questionNumber]: res.message || 'Unable to generate explanation.',
      }));
      return;
    }

    setExplanations((prev) => ({
      ...prev,
      [questionNumber]: { data: res.explanation!, cached: Boolean(res.cached) },
    }));
  };

  const handleFlagExplanation = async (questionNumber: string, explanationId: string) => {
    const res = await flagAiExplanation(explanationId);
    setFlagMessages((prev) => ({ ...prev, [questionNumber]: res.message }));
    if (res.success && res.status) {
      setExplanations((prev) => {
        const entry = prev[questionNumber];
        if (!entry) return prev;
        return {
          ...prev,
          [questionNumber]: {
            ...entry,
            data: {
              ...entry.data,
              status: res.status as QuestionExplanation['status'],
              flagCount: res.flagCount ?? entry.data.flagCount,
            },
          },
        };
      });
    }
  };

  const handleRegenerateExplanation = async (questionNumber: string, explanationId: string) => {
    if (loadingExplain[questionNumber]) return;
    setLoadingExplain((prev) => ({ ...prev, [questionNumber]: true }));
    setExplainErrors((prev) => ({ ...prev, [questionNumber]: '' }));
    setFlagMessages((prev) => ({ ...prev, [questionNumber]: '' }));

    const res = await regenerateAiExplanation(explanationId);
    setLoadingExplain((prev) => ({ ...prev, [questionNumber]: false }));

    if (!res.success || !res.explanation) {
      setExplainErrors((prev) => ({
        ...prev,
        [questionNumber]: res.message || 'Unable to regenerate explanation.',
      }));
      return;
    }

    setExplanations((prev) => ({
      ...prev,
      [questionNumber]: { data: res.explanation!, cached: false },
    }));
  };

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

                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
                        {!explanations[q.number] ? (
                          <button
                            type="button"
                            disabled={Boolean(loadingExplain[q.number])}
                            onClick={() => handleExplainQuestion(q.number)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-futa-50 px-3 py-1.5 text-xs font-semibold text-futa-800 ring-1 ring-futa-200 transition hover:bg-futa-100 disabled:opacity-60"
                          >
                            {loadingExplain[q.number] ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5" />
                            )}
                            {loadingExplain[q.number]
                              ? 'Generating solution...'
                              : 'Explain Question'}
                          </button>
                        ) : (
                          <div className="w-full space-y-2 rounded-xl border border-futa-100 bg-futa-50/50 p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-futa-800">
                                <Sparkles className="h-3 w-3" />
                                Step-by-Step Solution
                                {explanations[q.number].cached && (
                                  <span className="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold normal-case text-emerald-800">
                                    Cached
                                  </span>
                                )}
                              </span>
                              <div className="flex items-center gap-1">
                                {isAdmin && (
                                  <button
                                    type="button"
                                    disabled={Boolean(loadingExplain[q.number])}
                                    onClick={() =>
                                      handleRegenerateExplanation(
                                        q.number,
                                        explanations[q.number].data.id,
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-futa-700 transition hover:bg-futa-100 disabled:opacity-50"
                                    title="Regenerate this solution with the latest AI prompt and reasoning model"
                                  >
                                    <RefreshCw
                                      className={`h-3 w-3 ${loadingExplain[q.number] ? 'animate-spin' : ''}`}
                                    />
                                    {loadingExplain[q.number] ? 'Regenerating...' : 'Regenerate'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleFlagExplanation(q.number, explanations[q.number].data.id)
                                  }
                                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-rose-50 hover:text-rose-700"
                                >
                                  <Flag className="h-3 w-3" />
                                  {explanations[q.number].data.status === 'FLAGGED'
                                    ? 'Flagged for review'
                                    : 'Flag incorrect'}
                                </button>
                              </div>
                            </div>
                            <div className="rounded-lg bg-white/80 p-3 ring-1 ring-futa-100">
                              <SolutionMarkdown
                                content={explanations[q.number].data.explanationMarkdown}
                              />
                            </div>
                            {flagMessages[q.number] && (
                              <p className="text-[11px] font-medium text-amber-800">
                                {flagMessages[q.number]}
                              </p>
                            )}
                          </div>
                        )}
                        {explainErrors[q.number] && (
                          <p className="text-[11px] font-medium text-rose-700">
                            {explainErrors[q.number]}
                          </p>
                        )}
                      </div>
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
