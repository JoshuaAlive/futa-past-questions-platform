import { Injectable, Logger } from '@nestjs/common';
import {
  AiProviderAdapter,
  PaperExtractionInput,
  PaperExtractionResult,
  ParsedQuestion,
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

  constructor() {
    this.apiKey = process.env.GEMINI_API_KEY?.trim() || '';
    this.fastModel = process.env.GEMINI_MODEL_FAST?.trim() || 'gemini-2.5-flash';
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
