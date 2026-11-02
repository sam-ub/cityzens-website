/**
 * Client for the data portal's agent: `POST /ai/chat` and `GET /ai/starter`
 * (run leaders and up). The server keeps no conversation state yet, so each
 * turn sends the earlier ones as `history`.
 */
import {AI, apiFetch, BRIEF_TIMEOUT_MS} from '@/lib/api';

export type AgentRole = 'user' | 'assistant';

export type AgentHistoryItem = {role: AgentRole; content: string};

export type AgentCardKind = 'run' | 'session' | 'compare_runs' | 'compare_sessions';

/** Something to open in the portal. The backend has checked every id exists. */
export type AgentCard = {kind: AgentCardKind; ids: number[]; label: string};

export type AgentReply = {
  message: string;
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
