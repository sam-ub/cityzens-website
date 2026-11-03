/**
 * Client for the data portal's agent: `POST /ai/chat` and `GET /ai/starter`
 * (run leaders and up). The server keeps no conversation state yet, so each
 * turn sends the earlier ones as `history`.
 */
import {AI, apiFetch, BRIEF_TIMEOUT_MS} from '@/lib/api';

export type AgentRole = 'user' | 'assistant';

/**
 * One row of a numbered list in a reply; its number is its position + 1.
 * The backend has checked the id exists.
 */
export type AgentListItem = {
  kind: 'run' | 'session';
  id: number;
  /** "16 Nov 2025 · November Lagos City Marathon Route Run 2025" */
  label: string;
  /** "106.5 µg/m³ (approximate) · 1 participant" */
  detail: string | null;
};

/**
 * An earlier turn. An assistant turn sends its numbered list back, so the
 * agent knows what "compare 1 to 4" refers to.
 */
export type AgentHistoryItem = {role: AgentRole; content: string; items?: AgentListItem[]};

export type AgentCardKind = 'run' | 'session' | 'compare_runs' | 'compare_sessions';

/** Something to open in the portal. The backend has checked every id exists. */
export type AgentCard = {kind: AgentCardKind; ids: number[]; label: string};

export type AgentReply = {
  message: string;
  /** Runs or sessions the reply lists, in order: shown numbered 1, 2, 3... */
  items: AgentListItem[];
  cards: AgentCard[];
  /** Follow-ups, or the options to a question the agent asked. */
  suggestions: string[];
  /** What the agent looked at, in order ("Looked up “Ikeja”"). */
  steps: string[];
};

export type AgentStarterCard = {title: string; prompt: string};

export type AgentStarter = {city: string | null; cards: AgentStarterCard[]};

/** Turns sent back as history; the backend accepts at most 20. */
const HISTORY_LIMIT = 20;

export function fetchAgentStarter({signal}: {signal?: AbortSignal} = {}): Promise<AgentStarter> {
  return apiFetch<AgentStarter>(AI.starter, {signal});
}

export function sendAgentMessage(
  message: string,
  history: AgentHistoryItem[],
  {signal}: {signal?: AbortSignal} = {},
): Promise<AgentReply> {
  return apiFetch<AgentReply>(AI.chat, {
    method: 'POST',
    body: {message, history: history.slice(-HISTORY_LIMIT)},
    // Several model calls and queries per turn: well past the default timeout.
    timeoutMs: BRIEF_TIMEOUT_MS,
    signal,
  });
}
