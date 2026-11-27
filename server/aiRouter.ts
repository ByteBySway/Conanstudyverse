import { GoogleGenAI } from '@google/genai';

export type TaskCategory =
  | 'SIMPLE_QUESTION'
  | 'MATH_PROBLEM'
  | 'COMPLEX_REASONING'
  | 'SCIENCE_EXPLANATION'
  | 'LONG_FORM_ANSWER'
  | 'EXAM_PREPARATION'
  | 'GENERAL_CONVERSATION';

export interface ModelConfig {
  id: string;
  label: string;
  provider: 'gemini' | 'openai' | 'anthropic';
  maxOutputTokens: number;
  temperature?: number;
}

export interface ConanSystemConfig {
  activeProvider: 'gemini';
  defaultModel: string;
  availableProviders: string[];
  taskModelMapping: Record<TaskCategory, string>;
  dailyRequestLimit: number;
  maxInputChars: number;
  retryAttempts: number;
}

export const DEFAULT_CONFIG: ConanSystemConfig = {
  activeProvider: 'gemini',
  defaultModel: 'gemini-4-hydrogen',
  availableProviders: ['gemini', 'openai', 'anthropic'],
  taskModelMapping: {
    SIMPLE_QUESTION: 'gemini-3.1-flash-lite',
    MATH_PROBLEM: 'gemini-4-hydrogen',
    COMPLEX_REASONING: 'gemini-4-carbon',
    SCIENCE_EXPLANATION: 'gemini-4-neon',
    LONG_FORM_ANSWER: 'gemini-4-hydrogen',
    EXAM_PREPARATION: 'gemini-4-hydrogen',
    GENERAL_CONVERSATION: 'gemini-3.1-flash-lite',
  },
  dailyRequestLimit: 150,
  maxInputChars: 14000,
  retryAttempts: 3,
};

export function classifyTask(prompt: string): TaskCategory {
  const lower = prompt.toLowerCase();
  if (
    /\b(solve|calculate|integral|derivative|equation|math|algebra|geometry|trig|matrix|probability)\b/.test(
      lower,
    )
  ) {
    return 'MATH_PROBLEM';
  }
  if (
    /\b(explain|why|how|physics|chemistry|biology|photosynthesis|circuit|atom|molecule|gravity|force)\b/.test(
      lower,
    )
  ) {
    return 'SCIENCE_EXPLANATION';
  }
  if (
    /\b(exam|board|cbse|icse|test|preparation|sample paper|marks|revision notes|question paper)\b/.test(
      lower,
    )
  ) {
    return 'EXAM_PREPARATION';
  }
  if (
    /\b(prove|analyze|evaluate|compare|difference between|deduce|derive|quantum|thermodynamics)\b/.test(lower) ||
    prompt.length > 500
  ) {
    return 'COMPLEX_REASONING';
  }
  if (prompt.length > 300) {
    return 'LONG_FORM_ANSWER';
  }
  if (prompt.length < 50 && !/\b(what|who|when|where)\b/.test(lower)) {
    return 'SIMPLE_QUESTION';
  }
  return 'GENERAL_CONVERSATION';
}

export interface UsageRecord {
  requestId: string;
  userId: string;
  provider: string;
  model: string;
  taskCategory: TaskCategory;
  inputChars: number;
  timestampIso: string;
  status: 'success' | 'rate_limited' | 'error';
  errorMessage?: string;
}

const userDailyUsage = new Map<string, { count: number; resetDate: string }>();

export function checkAndIncrementUsage(userId: string): { allowed: boolean; error?: string } {
  const today = new Date().toISOString().slice(0, 10);
  let record = userDailyUsage.get(userId);
  if (!record || record.resetDate !== today) {
    record = { count: 0, resetDate: today };
    userDailyUsage.set(userId, record);
  }

  if (record.count >= DEFAULT_CONFIG.dailyRequestLimit) {
    return {
      allowed: false,
      error: 'You have reached your daily AI study limit. Please resume tomorrow.',
    };
  }

  record.count += 1;
  return { allowed: true };
}

export interface AIProviderAdapter {
  providerName: string;
  isAvailable(): boolean;
  generateStream(params: {
    model: string;
    systemInstruction: string;
    contents: Array<{ role: 'user' | 'model'; parts: Array<any> }>;
    signal?: AbortSignal;
    onDelta: (text: string) => void;
  }): Promise<{ fullText: string; modelUsed: string }>;
}

export class GeminiProviderAdapter implements AIProviderAdapter {
  providerName = 'gemini';

  isAvailable(): boolean {
    return Boolean((process.env.GEMINI_API_KEY || '').trim());
  }

  async generateStream(params: {
    model: string;
    systemInstruction: string;
    contents: Array<{ role: 'user' | 'model'; parts: Array<any> }>;
    signal?: AbortSignal;
    onDelta: (text: string) => void;
  }): Promise<{ fullText: string; modelUsed: string }> {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build-router',
        },
      },
    });

    let fullText = '';
    const targetModel = params.model || DEFAULT_CONFIG.defaultModel;

    try {
      const stream = await ai.models.generateContentStream({
        model: targetModel,
        contents: params.contents,
        config: {
          systemInstruction: params.systemInstruction,
          tools: [{ googleSearch: {} }],
        },
      });

      for await (const chunk of stream) {
        if (params.signal?.aborted) break;
        const delta = chunk.text || '';
        if (delta) {
          fullText += delta;
          params.onDelta(delta);
        }
      }
    } catch (apiErr) {
      console.error('Gemini API generateContentStream error:', apiErr);
      throw apiErr;
    }

    return { fullText, modelUsed: targetModel };
  }
}

export class OpenAIProviderAdapter implements AIProviderAdapter {
  providerName = 'openai';
  isAvailable(): boolean {
    return false;
  }
  async generateStream(): Promise<{ fullText: string; modelUsed: string }> {
    throw new Error('OpenAI provider is not configured.');
  }
}

export class AnthropicProviderAdapter implements AIProviderAdapter {
  providerName = 'anthropic';
  isAvailable(): boolean {
    return false;
  }
  async generateStream(): Promise<{ fullText: string; modelUsed: string }> {
    throw new Error('Anthropic provider is not configured.');
  }
}

export class MultiModelRouter {
  private adapters: Map<string, AIProviderAdapter> = new Map();

  constructor() {
    this.adapters.set('gemini', new GeminiProviderAdapter());
    this.adapters.set('openai', new OpenAIProviderAdapter());
    this.adapters.set('anthropic', new AnthropicProviderAdapter());
  }

  public getAdapter(providerName: string): AIProviderAdapter {
    const adapter = this.adapters.get(providerName);
    if (!adapter || !adapter.isAvailable()) {
      const geminiAdapter = this.adapters.get('gemini');
      if (geminiAdapter && geminiAdapter.isAvailable()) {
        return geminiAdapter;
      }
      throw new Error('GEMINI_API_KEY is missing or invalid. Please check Settings > Secrets.');
    }
    return adapter;
  }

  public resolveModelForTask(task: TaskCategory, requestedModel?: string): string {
    if (
      requestedModel &&
      ['gemini-4-carbon', 'gemini-4-neon', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite'].includes(
        requestedModel,
      )
    ) {
      return requestedModel;
    }
    return DEFAULT_CONFIG.taskModelMapping[task] || DEFAULT_CONFIG.defaultModel;
  }

  public async routeAndGenerate(params: {
    userId: string;
    prompt: string;
    selectedClass: string;
    board: string;
    requestedModel?: string;
    contents: Array<{ role: 'user' | 'model'; parts: Array<any> }>;
    systemInstruction: string;
    signal?: AbortSignal;
    onDelta: (text: string) => void;
  }): Promise<{ fullText: string; modelUsed: string; taskCategory: TaskCategory }> {
    const usageCheck = checkAndIncrementUsage(params.userId);
    if (!usageCheck.allowed) {
      throw new Error(usageCheck.error || 'Rate limit exceeded.');
    }

    const taskCategory = classifyTask(params.prompt);
    const resolvedModel = this.resolveModelForTask(taskCategory, params.requestedModel);
    const adapter = this.getAdapter(DEFAULT_CONFIG.activeProvider);

    let attempts = 0;
    let lastError: unknown = null;

    while (attempts < DEFAULT_CONFIG.retryAttempts) {
      try {
        attempts++;
        const result = await adapter.generateStream({
          model: resolvedModel,
          systemInstruction: params.systemInstruction,
          contents: params.contents,
          signal: params.signal,
          onDelta: params.onDelta,
        });

        return {
          fullText: result.fullText,
          modelUsed: result.modelUsed,
          taskCategory,
        };
      } catch (err) {
        lastError = err;
        console.error(`Attempt ${attempts} failed for model ${resolvedModel}:`, err);
        if (attempts >= DEFAULT_CONFIG.retryAttempts) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, Math.pow(2, attempts) * 300));
      }
    }

    const rawMessage = lastError instanceof Error ? lastError.message : String(lastError);
    if (/API_KEY_INVALID|PERMISSION_DENIED|403|401|not configured/i.test(rawMessage)) {
      throw new Error('GEMINI_API_KEY is missing or invalid. Please check Settings > Secrets.');
    }
    if (/RESOURCE_EXHAUSTED|429/i.test(rawMessage)) {
      throw new Error('AI request rate limit reached. Please wait a moment.');
    }
    throw new Error(rawMessage || 'Unable to get response from CONAN AI.');
  }
}

export const globalRouter = new MultiModelRouter();
