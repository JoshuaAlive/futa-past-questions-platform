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
      `You are an expert university tutor for Federal University of Technology Akure (FUTA).`,
      `Course: ${input.courseCode} — ${input.courseName}`,
      `Session: ${input.session} | Semester: ${input.semester} | Topics: ${topicsLine}`,
      ``,
      `Question ${input.questionNumber}:`,
      input.questionText,
      ``,
      `Write a simple, beginner-friendly, step-by-step worked solution that any undergraduate student can read easily on a phone.`,
      `Use these exact Markdown sections:`,
      `### Key Concept`,
      `Explain the idea in 1-2 short, plain-English sentences.`,
      ``,
      `### Step-by-Step Solution`,
      `Break it into short numbered steps (Step 1, Step 2, ...). Show each calculation clearly on its own line.`,
      ``,
      `### Final Answer`,
      `State the final answer clearly on one line.`,
      ``,
      `### Study Tip`,
      `One short, practical tip to avoid a common exam mistake.`,
      ``,
      `Formatting & Style Rules (VERY IMPORTANT):`,
      `- Use simple everyday English; avoid unnecessary jargon or long textbook paragraphs.`,
      `- Do NOT use LaTeX syntax or dollar signs (NO $, NO $$, NO \\frac, NO \\tilde, NO \\approx, NO \\Delta, NO \\pm).`,
      `- Use clean Unicode math symbols instead: ×, ÷, ±, ≈, ≤, ≥, ≠, Δ, √, π, ², ³.`,
      `- Put each equation or substitution on its own line so students do not get overwhelmed.`,
      `- Double-check all arithmetic and units.`,
      `- If the question references a missing diagram or illegible value, clearly state the assumption needed.`,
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
