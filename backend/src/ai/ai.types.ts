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

export interface RepeatedTopicItem {
  topic: string;
  frequency: number;
  sessions: string[];
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  note: string;
}

export interface CourseSummaryInput {
  courseCode: string;
  courseName: string;
  papers: Array<{
    session: string;
    semester: string;
    type: string;
    topics: string[];
    questionSummaries: string[];
  }>;
}

export interface CourseSummaryResult {
  topics: RepeatedTopicItem[];
  overview: string;
  sessionsCovered: string[];
  modelUsed: string;
  inputTokens: number;
  outputTokens: number;
}

export interface QuestionExplanationInput {
  courseCode: string;
  courseName: string;
  session: string;
  semester: string;
  questionNumber: string;
  questionText: string;
  relatedContext?: string;
  topics: string[];
  useReasoningModel?: boolean;
}

export interface QuestionExplanationResult {
  explanationMarkdown: string;
  modelUsed: string;
  inputTokens: number;
  outputTokens: number;
}

export interface AiProviderAdapter {
  readonly isConfigured: boolean;
  extractPaperContent(input: PaperExtractionInput): Promise<PaperExtractionResult>;
  summarizeRepeatedTopics(input: CourseSummaryInput): Promise<CourseSummaryResult>;
  explainQuestion(input: QuestionExplanationInput): Promise<QuestionExplanationResult>;
}
