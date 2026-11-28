import { GoogleGenAI } from '@google/genai';

export type TaskCategory =
  | 'SIMPLE_QUESTION'
  | 'MATH_PROBLEM'
  | 'COMPLEX_REASONING'
  | 'SCIENCE_EXPLANATION'
  | 'CODING_ASSISTANCE'
  | 'WRITING_AND_LANGUAGE'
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
    COMPLEX_REASONING: 'gemini-4-hydrogen',
    SCIENCE_EXPLANATION: 'gemini-4-hydrogen',
    CODING_ASSISTANCE: 'gemini-4-hydrogen',
    WRITING_AND_LANGUAGE: 'gemini-4-hydrogen',
    LONG_FORM_ANSWER: 'gemini-4-hydrogen',
    EXAM_PREPARATION: 'gemini-4-hydrogen',
    GENERAL_CONVERSATION: 'gemini-3.1-flash-lite',
  },
  dailyRequestLimit: 150,
  maxInputChars: 14000,
  retryAttempts: 2,
};

export function classifyTask(prompt: string): TaskCategory {
  const lower = prompt.toLowerCase();
  if (
    /\b(solve|calculate|integral|derivative|equation|math|maths|algebra|geometry|trig|trigonometry|matrix|probability|quadratic|polynomial|mensuration|theorem)\b/.test(
      lower,
    )
  ) {
    return 'MATH_PROBLEM';
  }
  if (
    /\b(exam|board|cbse|icse|ncert|test|preparation|sample paper|marks|1 mark|2 mark|3 mark|5 mark|marking scheme|revision notes|question paper|syllabus|pyq)\b/.test(
      lower,
    )
  ) {
    return 'EXAM_PREPARATION';
  }
  if (
    /\b(code|python|javascript|typescript|java|c\+\+|html|css|sql|algorithm|debug|function|program|bug|computer science)\b/.test(
      lower,
    )
  ) {
    return 'CODING_ASSISTANCE';
  }
  if (
    /\b(essay|letter|paragraph|summary|summarize|summarise|translate|translation|grammar|poem|story|rewrite|draft)\b/.test(
      lower,
    )
  ) {
    return 'WRITING_AND_LANGUAGE';
  }
  if (
    /\b(explain|why|how|samjhao|kya hai|physics|chemistry|biology|history|geography|political science|civics|economics|photosynthesis|circuit|atom|molecule|gravity|force|constitution|gdp)\b/.test(
      lower,
    )
  ) {
    return 'SCIENCE_EXPLANATION';
  }
  if (
    /\b(prove|analyze|evaluate|compare|difference between|deduce|derive|quantum|thermodynamics)\b/.test(
      lower,
    ) ||
    prompt.length > 500
  ) {
    return 'COMPLEX_REASONING';
  }
  if (prompt.length > 300) {
    return 'LONG_FORM_ANSWER';
  }
  if (prompt.length < 50 && !/\b(what|who|when|where|define|kya)\b/.test(lower)) {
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
  if (userDailyUsage.size > 2000) {
    for (const [k, rec] of userDailyUsage.entries()) {
      if (rec.resetDate !== today) {
        userDailyUsage.delete(k);
      }
    }
  }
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

export function needsWebSearch(prompt: string): boolean {
  return /\b(latest|recent|current|currently|today|yesterday|news|2025|2026|live|score|weather|price|update|updates|announced|who is the prime minister|who is the president)\b/i.test(
    prompt,
  );
}

export interface AIProviderAdapter {
  providerName: string;
  isAvailable(): boolean;
  generateStream(params: {
    model: string;
    systemInstruction: string;
    contents: Array<{ role: 'user' | 'model'; parts: Array<any> }>;
    enableSearch?: boolean;
    signal?: AbortSignal;
    onDelta: (text: string) => void;
  }): Promise<{ fullText: string; modelUsed: string }>;
}

export class GeminiProviderAdapter implements AIProviderAdapter {
  providerName = 'gemini';

  isAvailable(): boolean {
    const key = (
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY ||
      process.env.VITE_GEMINI_API_KEY ||
      ''
    ).trim();
    return Boolean(key);
  }

  async generateStream(params: {
    model: string;
    systemInstruction: string;
    contents: Array<{ role: 'user' | 'model'; parts: Array<any> }>;
    enableSearch?: boolean;
    signal?: AbortSignal;
    onDelta: (text: string) => void;
  }): Promise<{ fullText: string; modelUsed: string }> {
    const apiKey = (
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY ||
      process.env.VITE_GEMINI_API_KEY ||
      ''
    ).trim();

    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const requestedModel = params.model || DEFAULT_CONFIG.defaultModel;
    const candidateModels = Array.from(
      new Set([requestedModel, 'gemini-4-hydrogen', 'gemini-3.1-flash-lite']),
    );

    let lastError: unknown = null;
    let successfulResult: { fullText: string; modelUsed: string } | null = null;

    for (const testModel of candidateModels) {
      const callStartTime = Date.now();
      let fullText = '';
      const useTools = Boolean(params.enableSearch);
      try {
        const stream = await ai.models.generateContentStream({
          model: testModel,
          contents: params.contents,
          config: useTools
            ? {
                systemInstruction: params.systemInstruction,
                tools: [{ googleSearch: {} }],
              }
            : {
                systemInstruction: params.systemInstruction,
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

        const duration = Date.now() - callStartTime;
        console.log(
          `[CONAN AI] Model ${testModel} generated ${fullText.length} chars in ${duration}ms`,
        );

        successfulResult = { fullText, modelUsed: testModel };
        break;
      } catch (err: unknown) {
        lastError = err;
        const errMessage = err instanceof Error ? err.message : String(err);
        const isQuota = /RESOURCE_EXHAUSTED|429/i.test(errMessage);
        const isAuth = /API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(errMessage);

        if (isQuota) {
          console.warn(
            `[CONAN AI] Quota limit (429 RESOURCE_EXHAUSTED) on ${testModel} after ${Date.now() - callStartTime}ms`,
          );
        } else {
          console.warn(
            `[CONAN AI] Model ${testModel} failed after ${Date.now() - callStartTime}ms: ${errMessage.slice(0, 220)}`,
          );
        }

        if (
          useTools &&
          fullText.length === 0 &&
          (isQuota || /INVALID_ARGUMENT|tool|google_search|search/i.test(errMessage))
        ) {
          try {
            const fallbackStream = await ai.models.generateContentStream({
              model: testModel,
              contents: params.contents,
              config: {
                systemInstruction: params.systemInstruction,
              },
            });
            for await (const chunk of fallbackStream) {
              if (params.signal?.aborted) break;
              const delta = chunk.text || '';
              if (delta) {
                fullText += delta;
                params.onDelta(delta);
              }
            }
            successfulResult = { fullText, modelUsed: testModel };
            break;
          } catch (retryWithoutToolErr) {
            lastError = retryWithoutToolErr;
          }
        }

        if (fullText.length > 0 || isAuth) {
          throw lastError;
        }
      }
    }

    if (!successfulResult) {
      const msg = lastError instanceof Error ? lastError.message : String(lastError);
      throw new Error(msg || 'Unable to get response from CONAN AI.');
    }

    return successfulResult;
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
    if (requestedModel === 'gemini-4-hydrogen' || requestedModel === 'gemini-3.1-flash-lite') {
      return requestedModel;
    }
    if (requestedModel === 'gemini-4-carbon' || requestedModel === 'gemini-4-neon') {
      return 'gemini-4-hydrogen';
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
    const enableSearch = needsWebSearch(params.prompt);
    const adapter = this.getAdapter(DEFAULT_CONFIG.activeProvider);

    let attempts = 0;
    let lastError: unknown = null;

    while (attempts < DEFAULT_CONFIG.retryAttempts) {
      let hasEmittedDelta = false;
      try {
        attempts++;
        const result = await adapter.generateStream({
          model: resolvedModel,
          systemInstruction: params.systemInstruction,
          contents: params.contents,
          enableSearch,
          signal: params.signal,
          onDelta: (text) => {
            hasEmittedDelta = true;
            params.onDelta(text);
          },
        });

        return {
          fullText: result.fullText,
          modelUsed: result.modelUsed,
          taskCategory,
        };
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (
          hasEmittedDelta ||
          attempts >= DEFAULT_CONFIG.retryAttempts ||
          /API_KEY_INVALID|PERMISSION_DENIED|RESOURCE_EXHAUSTED|400|401|403|404|429/i.test(msg)
        ) {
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
      throw new Error(
        'Gemini API quota exceeded for the current key. Please wait a moment or select a billing-enabled key in Settings > Secrets.',
      );
    }
    throw new Error(rawMessage || 'Unable to get response from CONAN AI.');
  }
}

export const globalRouter = new MultiModelRouter();
