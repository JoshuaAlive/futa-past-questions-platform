export interface ParsedQuestion {
  number: string;
  text: string;
  topics: string[];
}

export interface PaperExtractionResult {
  extractedText: string;
  questions: ParsedQuestion[];
  topics: string[];
  modelUsed: string;
  inputTokens: number;
  outputTokens: number;
}

export interface PaperExtractionInput {
  courseCode: string;
  courseName: string;
  session: string;
  semester: string;
  type: string;
  mimeType: string;
  fileBuffer: Buffer;
}

export interface AiProviderAdapter {
  readonly isConfigured: boolean;
  extractPaperContent(input: PaperExtractionInput): Promise<PaperExtractionResult>;
}
