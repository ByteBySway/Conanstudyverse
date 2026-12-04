import { auth } from './firebaseClient';
import type {
  CapturedDocumentSelection,
  LearnLanguage,
  LearnTeachResponse,
  LearnTeachingMode,
  LearnUnderstandingAction,
} from '../types/learn';

export interface RequestConanLearnParams {
  selection?: CapturedDocumentSelection | null;
  studentQuestion?: string;
  mode: LearnTeachingMode;
  language: LearnLanguage;
  selectedClass: string;
  board: string;
  action: LearnUnderstandingAction;
  history: Array<{ role: 'student' | 'conan'; text: string }>;
  signal?: AbortSignal;
}

export async function requestConanLearnTeach(
  params: RequestConanLearnParams,
): Promise<LearnTeachResponse> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  // Attach Firebase token when signed in, while keeping CONAN LEARN free & open without forced sign-in
  const user = auth.currentUser;
  if (user) {
    try {
      const idToken = await user.getIdToken();
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
    } catch {
      // Fall back to guest free session if token refresh fails
    }
  }

  const response = await fetch('/api/conan/learn/teach', {
    method: 'POST',
    headers,
    signal: params.signal,
    body: JSON.stringify({
      mode: params.mode,
      language: params.language,
      selectedClass: params.selectedClass,
      board: params.board,
      action: params.action,
      studentQuestion: params.studentQuestion?.trim() || undefined,
      extractedText: params.selection?.extractedText || undefined,
      surroundingContext: params.selection?.surroundingContext || undefined,
      documentName: params.selection?.documentName || undefined,
      pageNumber: params.selection?.pageNumber || 1,
      totalPages: params.selection?.totalPages || 1,
      selectionImage: params.selection?.base64Data
        ? {
            mimeType: params.selection.mimeType,
            data: params.selection.base64Data,
          }
        : undefined,
      history: params.history.slice(-8),
    }),
  });

  if (!response.ok) {
    let message = `CONAN LEARN request failed (HTTP ${response.status}).`;
    try {
      const errData = (await response.json()) as { error?: string };
      if (errData?.error) message = errData.error;
    } catch {
      // Keep default status message
    }
    throw new Error(message);
  }

  const data = (await response.json()) as LearnTeachResponse;
  if (!data?.ok) {
    throw new Error('CONAN LEARN returned an invalid response. Please retry.');
  }
  return data;
}
