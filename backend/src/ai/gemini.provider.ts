import { Injectable, Logger } from '@nestjs/common';
import {
  AiProviderAdapter,
  CourseSummaryInput,
  CourseSummaryResult,
  PaperExtractionInput,
  PaperExtractionResult,
  ParsedQuestion,
  QuestionExplanationInput,
  QuestionExplanationResult,
  RepeatedTopicItem,
} from './ai.types';

interface GeminiApiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
  };
  error?: {
    message?: string;
    code?: number;
  };
}

@Injectable()
export class GeminiProvider implements AiProviderAdapter {
  private readonly logger = new Logger(GeminiProvider.name);
  private readonly apiKey: string;
  private readonly fastModel: string;
  private readonly reasoningModel: string;

  constructor() {
    this.apiKey = process.env.GEMINI_API_KEY?.trim() || '';
    this.fastModel = process.env.GEMINI_MODEL_FAST?.trim() || 'gemini-3.5-flash-lite';
    this.reasoningModel = process.env.GEMINI_MODEL_REASONING?.trim() || 'gemini-2.5-pro';
  }

  get isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  async extractPaperContent(input: PaperExtractionInput): Promise<PaperExtractionResult> {
    if (!this.apiKey) {
      throw new Error('GEMINI_API_KEY is not configured.');
    }

    const prompt = [
      `You are an academic exam-paper digitizer for Federal University of Technology Akure (FUTA).`,
      `Course: ${input.courseCode} — ${input.courseName}`,
      `Document type: ${input.type} | Session: ${input.session} | Semester: ${input.semester}`,
      ``,
      `Carefully transcribe this exam/test paper and return ONLY valid JSON matching this exact schema:`,
      `{`,
      `  "extractedText": "Clean readable transcription of the entire paper, preserving question numbers and mathematical notation.",`,
      `  "questions": [`,
      `    {`,
      `      "number": "1a",`,
      `      "text": "Full question prompt text",`,
      `      "topics": ["Topic Name 1", "Topic Name 2"]`,
      `    }`,
      `  ],`,
      `  "topics": ["Concise deduplicated topic list across the whole paper"]`,
      `}`,
      ``,
      `Rules:`,
      `- Keep topic names short, canonical, and reusable across academic sessions (e.g., "Thermodynamics Laws", "Beam Bending", "Laplace Transforms").`,
      `- Do NOT invent questions or solutions that are not on the paper.`,
      `- If a section is illegible, note "[illegible]" instead of guessing.`,
    ].join('\n');

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.fastModel)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: input.mimeType,
                  data: input.fileBuffer.toString('base64'),
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    });

    const data = (await response.json()) as GeminiApiResponse;
    if (!response.ok || data.error) {
      const msg = data.error?.message || `HTTP ${response.status}`;
      this.logger.error(`Gemini extraction failed: ${msg}`);
      throw new Error(`Gemini API error: ${msg}`);
    }

    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!rawText) {
      throw new Error('Gemini returned an empty response.');
    }

    const parsed = this.parseJsonPayload(rawText);

    return {
      extractedText: String(parsed.extractedText || '').trim(),
      questions: this.normalizeQuestions(parsed.questions),
      topics: this.normalizeTopics(parsed.topics),
      modelUsed: this.fastModel,
      inputTokens: data.usageMetadata?.promptTokenCount || 0,
      outputTokens: data.usageMetadata?.candidatesTokenCount || 0,
    };
  }

  async summarizeRepeatedTopics(input: CourseSummaryInput): Promise<CourseSummaryResult> {
    if (!this.apiKey) {
      throw new Error('GEMINI_API_KEY is not configured.');
    }

    const sessionsCovered = Array.from(new Set(input.papers.map((p) => p.session))).sort((a, b) =>
      b.localeCompare(a),
    );

    const papersText = input.papers
      .map((p, idx) => {
        const topicsLine = p.topics.length > 0 ? p.topics.join(', ') : 'None extracted';
        const qLine =
          p.questionSummaries.length > 0 ? p.questionSummaries.slice(0, 20).join(' | ') : 'N/A';
        return `Paper ${idx + 1}: ${p.session} ${p.semester} (${p.type})\nTopics: ${topicsLine}\nQuestions: ${qLine}`;
      })
      .join('\n\n');

    const prompt = [
      `You are an academic exam-pattern analyst for Federal University of Technology Akure (FUTA).`,
      `Course: ${input.courseCode} — ${input.courseName}`,
      ``,
      `Analyze the extracted topics and question patterns from these past papers:`,
      papersText,
      ``,
      `Return ONLY valid JSON matching this exact schema:`,
      `{`,
      `  "overview": "1-2 concise sentences summarizing what students should prioritize when revising this course.",`,
      `  "topics": [`,
      `    {`,
      `      "topic": "Canonical Topic Name",`,
      `      "frequency": 3,`,
      `      "sessions": ["2024/2025", "2023/2024", "2021/2022"],`,
      `      "priority": "HIGH",`,
      `      "note": "Short 1-sentence tip on how this topic is usually tested."`,
      `    }`,
      `  ]`,
      `}`,
      ``,
      `Rules:`,
      `- Merge synonymous topic names across papers into one canonical topic name.`,
      `- Only cite sessions that actually appear in the input papers above.`,
      `- Order topics from highest frequency/priority to lowest (max 12 topics).`,
      `- Set priority to "HIGH" if repeated in 2+ sessions (or clearly core), "MEDIUM" for moderately recurring, "LOW" for single-appearance topics.`,
    ].join('\n');

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.fastModel)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    });

    const data = (await response.json()) as GeminiApiResponse;
    if (!response.ok || data.error) {
      const msg = data.error?.message || `HTTP ${response.status}`;
      this.logger.error(`Gemini course summary failed: ${msg}`);
      throw new Error(`Gemini API error: ${msg}`);
    }

    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!rawText) {
      throw new Error('Gemini returned an empty summary response.');
    }

    const parsed = this.parseJsonPayload(rawText) as {
      overview?: unknown;
      topics?: unknown;
    };

    const allowedSessions = new Set(sessionsCovered);
    const topics: RepeatedTopicItem[] = Array.isArray(parsed.topics)
      ? parsed.topics
          .map((item) => {
            if (!item || typeof item !== 'object') return null;
            const obj = item as Record<string, unknown>;
            const topic = String(obj.topic || '').trim();
            if (!topic) return null;
            const rawSessions = Array.isArray(obj.sessions) ? obj.sessions : [];
            const sessions = Array.from(
              new Set(
                rawSessions
                  .map((s) => String(s || '').trim())
                  .filter((s) => allowedSessions.has(s)),
              ),
            ).sort((a, b) => b.localeCompare(a));
            const rawPriority = String(obj.priority || 'MEDIUM').toUpperCase();
            const priority: 'HIGH' | 'MEDIUM' | 'LOW' =
              rawPriority === 'HIGH' || rawPriority === 'LOW' ? rawPriority : 'MEDIUM';
            const frequency = Math.max(
              sessions.length || 1,
              Number(obj.frequency) || sessions.length || 1,
            );
            return {
              topic,
              frequency,
              sessions,
              priority,
              note: String(obj.note || '').trim(),
            };
          })
          .filter((t): t is RepeatedTopicItem => t !== null)
          .sort((a, b) => b.frequency - a.frequency)
          .slice(0, 12)
      : [];

    return {
      topics,
      overview: String(parsed.overview || '').trim(),
      sessionsCovered,
      modelUsed: this.fastModel,
      inputTokens: data.usageMetadata?.promptTokenCount || 0,
      outputTokens: data.usageMetadata?.candidatesTokenCount || 0,
    };
  }

  async explainQuestion(input: QuestionExplanationInput): Promise<QuestionExplanationResult> {
    if (!this.apiKey) {
      throw new Error('GEMINI_API_KEY is not configured.');
    }

    const model = input.useReasoningModel ? this.reasoningModel : this.fastModel;
    const topicsLine = input.topics.length > 0 ? input.topics.join(', ') : 'General';

    const prompt = [
      `Think like a brilliant, patient university lecturer and visual textbook designer for Federal University of Technology Akure (FUTA).`,
      `Course: ${input.courseCode} — ${input.courseName}`,
      `Session: ${input.session} | Semester: ${input.semester} | Topics: ${topicsLine}`,
      ...(input.relatedContext
        ? [
            ``,
            `Related context from the same exam question (use this when the question refers to "the algorithm", "the system above", "the table above", etc.):`,
            input.relatedContext,
          ]
        : []),
      ``,
      `Question ${input.questionNumber}:`,
      input.questionText,
      ``,
      `Write a crystal-clear, exam-ready worked solution that makes the concept immediately click for ANY undergraduate reading on a phone.`,
      `First, silently decide the BEST format for THIS specific question — choose whatever representation makes the answer easiest to grasp:`,
      `- COMPARISON, CLASSIFICATION, ITERATIONS, NUMERICAL DATA, MATRICES, OR TRUTH VALUES → use a clean Markdown **table** (with | columns and a |---|---| header row).`,
      `- HIERARCHY, TAXONOMY, SYSTEM ARCHITECTURE, RELATIONSHIPS, OR DECOMPOSITION → include a clean SVG **hierarchy/tree or block diagram** inside \`\`\`svg ... \`\`\`.`,
      `- ALGORITHMS, WORKFLOWS, LIFECYCLES, OR PROCEDURES → include a clean SVG **flowchart or sequence diagram** inside \`\`\`svg ... \`\`\`.`,
      `- GEOMETRY, FORCES, BEAMS, CIRCUITS, GRAPHS, OR SPATIAL CONCEPTS → include a clean labeled SVG **sketch/diagram** inside \`\`\`svg ... \`\`\`.`,
      `- PROGRAMMING, QUERIES, OR PSEUDOCODE → include the complete, properly indented code in a fenced block (e.g. \`\`\`csharp, \`\`\`python, \`\`\`sql).`,
      `- THEORY / ESSAY / DEFINITIONS → organize with clear **sub-headings, short bullet points, bold key terms, and real-world examples** (never a dense wall of text).`,
      `You may combine formats freely (e.g., short explanation + table + SVG diagram + final answer).`,
      ``,
      `Use these exact Markdown sections:`,
      `### Key Concept`,
      `In 1-2 plain-English sentences, explain the core idea and WHY it works.`,
      ``,
      `### Step-by-Step Solution`,
      `Walk through the complete solution in clear, logical, numbered steps or structured subsections. Include any helpful tables, matrices, code, or SVG diagrams right where they belong.`,
      ``,
      `### Final Answer`,
      `Present the crisp, exam-ready final answer (or complete code/diagram if requested).`,
      ``,
      `### Study Tip`,
      `One sharp, practical exam tip (common trap to avoid or a quick memory hook).`,
      ``,
      `Quality & Formatting Rules (STRICT):`,
      `- Simple, natural English — clear for a beginner, yet accurate and complete enough for full exam marks.`,
      `- Do NOT use LaTeX syntax or dollar signs (NO $, NO $$, NO \\frac, NO \\tilde, NO \\approx, NO \\Delta, NO \\pm).`,
      `- Use clean Unicode math symbols: ×, ÷, ±, ≈, ≤, ≥, ≠, Δ, √, π, ², ³, ⁻¹.`,
      `- Put each equation or substitution on its own line.`,
      `- SVG rules: include viewBox (e.g. viewBox="0 0 420 320"), white rounded background <rect width="100%" height="100%" fill="#ffffff" rx="12"/>, well-spaced shapes with zero overlapping text, clear dark labels (font-family="sans-serif" font-size="12"), arrowheads via <defs><marker>, and NO <script> or external links.`,
      `- Double-check every calculation, sign, unit, and code bracket.`,
      `- If the question depends on a missing diagram or illegible value, state the assumption clearly.`,
    ].join('\n');

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
        },
      }),
    });

    const data = (await response.json()) as GeminiApiResponse;
    if (!response.ok || data.error) {
      const msg = data.error?.message || `HTTP ${response.status}`;
      this.logger.error(`Gemini explanation failed (${model}): ${msg}`);
      throw new Error(`Gemini API error: ${msg}`);
    }

    const explanationMarkdown = (data.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
    if (!explanationMarkdown) {
      throw new Error('Gemini returned an empty explanation.');
    }

    return {
      explanationMarkdown,
      modelUsed: model,
      inputTokens: data.usageMetadata?.promptTokenCount || 0,
      outputTokens: data.usageMetadata?.candidatesTokenCount || 0,
    };
  }

  private parseJsonPayload(rawText: string): {
    extractedText?: unknown;
    questions?: unknown;
    topics?: unknown;
  } {
    const cleaned = rawText
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    return JSON.parse(cleaned);
  }

  private normalizeQuestions(raw: unknown): ParsedQuestion[] {
    if (!Array.isArray(raw)) return [];
    return raw
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const obj = item as Record<string, unknown>;
        const number = String(obj.number || '').trim();
        const text = String(obj.text || '').trim();
        if (!number || !text) return null;
        return {
          number,
          text,
          topics: this.normalizeTopics(obj.topics),
        };
      })
      .filter((q): q is ParsedQuestion => q !== null);
  }

  private normalizeTopics(raw: unknown): string[] {
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of raw) {
      const topic = String(item || '').trim();
      const key = topic.toLowerCase();
      if (topic && !seen.has(key)) {
        seen.add(key);
        result.push(topic);
      }
    }
    return result.slice(0, 25);
  }
}
