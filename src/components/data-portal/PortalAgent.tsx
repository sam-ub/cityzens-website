'use client';

/**
 * "Agent" mode of the data portal: a chat that helps run leaders and staff
 * find data when they aren't sure what to look for. It starts from cards
 * built from the user's hub, answers from the portal's own data, and its
 * result cards open runs, sessions and comparisons in the portal views.
 *
 * The conversation lives in `useAgentChat`, owned by the shell, because the
 * filter rail renders twice (desktop rail and mobile panel).
 */
import {useCallback, useEffect, useRef, useState} from 'react';
import {
  Activity,
  GitCompareArrows,
  Loader2,
  MessageSquarePlus,
  RotateCcw,
  Route,
  SendHorizontal,
  Sparkles,
} from 'lucide-react';
import {isApiError} from '@/lib/api';
import {
  fetchAgentStarter,
  sendAgentMessage,
  type AgentCard,
  type AgentHistoryItem,
  type AgentListItem,
  type AgentReply,
  type AgentStarter,
} from '@/lib/ai/data-agent';
import {cn} from '@/lib/utils';

export type AgentTurn =
  | {id: number; role: 'user'; text: string}
  | {id: number; role: 'assistant'; reply: AgentReply};

export type AgentChat = {
  turns: AgentTurn[];
  pending: boolean;
  error: string | null;
  starter: AgentStarter | null;
  send: (text: string) => void;
  retry: () => void;
  reset: () => void;
};

function toHistory(turns: AgentTurn[]): AgentHistoryItem[] {
  return turns.map((turn) =>
    turn.role === 'user'
      ? {role: 'user', content: turn.text}
      : {role: 'assistant', content: turn.reply.message, items: turn.reply.items},
  );
}

/** The conversation, kept by the shell. Nothing loads until `enabled`. */
export function useAgentChat(enabled: boolean): AgentChat {
  const [turns, setTurns] = useState<AgentTurn[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [starter, setStarter] = useState<AgentStarter | null>(null);
  const nextId = useRef(1);
  const failedText = useRef<string | null>(null);
  const inFlight = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!enabled || starter) return;
    const abort = new AbortController();
    fetchAgentStarter({signal: abort.signal})
      .then((data) => {
        if (!abort.signal.aborted) setStarter(data);
      })
      .catch((err) => {
        if (!abort.signal.aborted) console.error('[data-portal] agent starter failed', err);
      });
    return () => abort.abort();
  }, [enabled, starter]);

  useEffect(() => () => inFlight.current?.abort(), []);

  const ask = useCallback(
    (text: string, earlier: AgentTurn[]) => {
      const abort = new AbortController();
      inFlight.current?.abort();
      inFlight.current = abort;
      setPending(true);
      setError(null);
      sendAgentMessage(text, toHistory(earlier), {signal: abort.signal})
        .then((reply) => {
          if (abort.signal.aborted) return;
          failedText.current = null;
          setTurns((current) => [...current, {id: nextId.current++, role: 'assistant', reply}]);
        })
        .catch((err) => {
          if (abort.signal.aborted) return;
          console.error('[data-portal] agent turn failed', err);
          failedText.current = text;
          setError(isApiError(err) ? err.message : 'CityzensAI could not answer. Try again.');
        })
        .finally(() => {
          if (!abort.signal.aborted) setPending(false);
        });
    },
    [],
  );

  const send = useCallback(
    (raw: string) => {
      const text = raw.trim();
      if (!text || pending) return;
      const earlier = turns;
      setTurns([...earlier, {id: nextId.current++, role: 'user', text}]);
      ask(text, earlier);
    },
    [ask, pending, turns],
  );

  const retry = useCallback(() => {
    const text = failedText.current;
    if (!text || pending) return;
    // The failed question is already the last turn; resend it with what came before.
    ask(text, turns.slice(0, -1));
  }, [ask, pending, turns]);

  const reset = useCallback(() => {
    inFlight.current?.abort();
    failedText.current = null;
    setTurns([]);
    setPending(false);
    setError(null);
  }, []);

  return {turns, pending, error, starter, send, retry, reset};
}

const CARD_ICON = {
  run: Route,
  session: Activity,
  compare_runs: GitCompareArrows,
  compare_sessions: GitCompareArrows,
} as const;

function ResultCard({card, onOpen}: {card: AgentCard; onOpen: (card: AgentCard) => Promise<boolean>}) {
  const [state, setState] = useState<'idle' | 'opening' | 'unavailable'>('idle');
  const Icon = CARD_ICON[card.kind];
  const unavailable = state === 'unavailable';
  return (
    <button
      type="button"
      disabled={state === 'opening' || unavailable}
      onClick={() => {
        setState('opening');
        void onOpen(card).then((opened) => setState(opened ? 'idle' : 'unavailable'));
      }}
      className="flex w-full items-center gap-2.5 rounded-xl border border-navy/12 bg-white px-3 py-2 text-left text-[13px] transition hover:border-orange/40 hover:bg-orange-50 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-navy/12 disabled:hover:bg-white"
    >
      {state === 'opening' ? (
        <Loader2 size={15} className="shrink-0 animate-spin text-orange" aria-hidden />
      ) : (
        <Icon size={15} className="shrink-0 text-orange" aria-hidden />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold text-navy" title={card.label}>
          {card.label}
        </span>
        <span className="block text-[11px] text-navy/50">
          {unavailable
            ? 'Not available in the portal'
            : card.kind.startsWith('compare')
              ? `Compare ${card.ids.length}`
              : `Open ${card.kind}`}
        </span>
      </span>
    </button>
  );
}

/** The portal's compare views take 2 to 4 of one kind. */
const MAX_COMPARE = 4;

/**
 * A reply's runs or sessions, numbered so the user can say "compare 1 to 4",
 * or tick 2–4 of one kind and compare them here.
 */
function NumberedList({
  items,
  onOpen,
}: {
  items: AgentListItem[];
  onOpen: (card: AgentCard) => Promise<boolean>;
}) {
  // Ticked rows, by position, in the order they appear in the list.
  const [ticked, setTicked] = useState<number[]>([]);
  const [comparing, setComparing] = useState<'idle' | 'opening' | 'unavailable'>('idle');
  const tickedKind = ticked.length ? items[ticked[0]].kind : null;
  const full = ticked.length >= MAX_COMPARE;

  function toggle(index: number) {
    setComparing('idle');
    setTicked((current) =>
      current.includes(index)
        ? current.filter((value) => value !== index)
        : current.length < MAX_COMPARE
          ? [...current, index].sort((a, b) => a - b)
          : current,
    );
  }

  function compare() {
    if (ticked.length < 2 || !tickedKind) return;
    const numbers = ticked.map((index) => index + 1);
    setComparing('opening');
    void onOpen({
      kind: tickedKind === 'run' ? 'compare_runs' : 'compare_sessions',
      ids: ticked.map((index) => items[index].id),
      label: `Compare ${numbers.join(', ')}`,
    }).then((opened) => setComparing(opened ? 'idle' : 'unavailable'));
  }

  return (
    <div className="overflow-hidden rounded-xl border border-navy/12 bg-white">
      <ol className="divide-y divide-navy/[0.06]">
        {items.map((item, index) => {
          const on = ticked.includes(index);
          const blockedReason = on
            ? null
            : tickedKind && item.kind !== tickedKind
              ? `Only ${tickedKind}s can be compared with ${tickedKind}s`
              : full
                ? `Up to ${MAX_COMPARE} at a time`
                : null;
          return (
            <NumberedRow
              key={`${item.kind}:${item.id}`}
              number={index + 1}
              item={item}
              ticked={on}
              blockedReason={blockedReason}
              onToggle={() => toggle(index)}
              onOpen={onOpen}
            />
          );
        })}
      </ol>
      {items.length > 1 ? (
        <div className="flex items-center justify-between gap-2 border-t border-navy/[0.08] bg-[#f8fafc] px-2.5 py-2">
          <span className="min-w-0 text-[11px] text-navy/55">
            {comparing === 'unavailable'
              ? 'Those can’t be compared in the portal'
              : ticked.length === 0
                ? `Tick 2–${MAX_COMPARE} to compare`
                : ticked.length === 1
                  ? 'Tick one more to compare'
                  : full
                    ? `${ticked.length} ticked · up to ${MAX_COMPARE} at a time`
                    : `${ticked.length} ticked`}
          </span>
          <span className="flex shrink-0 items-center gap-2">
            {ticked.length ? (
              <button
                type="button"
                onClick={() => {
                  setTicked([]);
                  setComparing('idle');
                }}
                className="text-[11px] font-semibold text-navy/55 hover:text-orange"
              >
                Clear
              </button>
            ) : null}
            <button
              type="button"
              onClick={compare}
              disabled={ticked.length < 2 || comparing === 'opening'}
              className="inline-flex items-center gap-1.5 rounded-lg bg-orange px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-orange/90 disabled:cursor-not-allowed disabled:bg-navy/12 disabled:text-navy/40"
            >
              {comparing === 'opening' ? (
                <Loader2 size={12} className="animate-spin" aria-hidden />
              ) : (
                <GitCompareArrows size={12} aria-hidden />
              )}
              Compare{ticked.length >= 2 ? ` ${ticked.length}` : ''}
            </button>
          </span>
        </div>
      ) : null}
    </div>
  );
}

function NumberedRow({
  number,
  item,
  ticked,
  blockedReason,
  onToggle,
  onOpen,
}: {
  number: number;
  item: AgentListItem;
  ticked: boolean;
  /** Why this row can't be ticked right now, or null when it can. */
  blockedReason: string | null;
  onToggle: () => void;
  onOpen: (card: AgentCard) => Promise<boolean>;
}) {
  const [state, setState] = useState<'idle' | 'opening' | 'unavailable'>('idle');
  return (
    <li className={cn('flex items-center gap-2.5 px-2.5 py-2', ticked && 'bg-[#eef7fc]')}>
      <input
        type="checkbox"
        checked={ticked}
        disabled={blockedReason != null}
        onChange={onToggle}
        title={blockedReason ?? `Tick to compare ${number}`}
        aria-label={`Tick ${number} to compare: ${item.label}`}
        className="h-4 w-4 shrink-0 accent-navy disabled:cursor-not-allowed disabled:opacity-40"
      />
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#eef2f7] text-[11px] font-bold tabular-nums text-navy/70">
        {number}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12.5px] font-semibold text-navy" title={item.label}>
          {item.label}
        </span>
        {item.detail || state === 'unavailable' ? (
          <span className="block truncate text-[11px] text-navy/50">
            {state === 'unavailable' ? 'Not available in the portal' : item.detail}
          </span>
        ) : null}
      </span>
      <button
        type="button"
        disabled={state === 'opening' || state === 'unavailable'}
        onClick={() => {
          setState('opening');
          void onOpen({kind: item.kind, ids: [item.id], label: item.label}).then((opened) =>
            setState(opened ? 'idle' : 'unavailable'),
          );
        }}
        className="shrink-0 rounded-lg border border-navy/12 px-2 py-1 text-[11px] font-semibold text-navy/70 transition hover:border-orange/40 hover:bg-orange-50 hover:text-navy disabled:cursor-not-allowed disabled:opacity-50"
        aria-label={`Open ${number}: ${item.label}`}
      >
        {state === 'opening' ? <Loader2 size={12} className="animate-spin" aria-hidden /> : 'Open'}
      </button>
    </li>
  );
}

function AssistantTurn({
  reply,
  onOpen,
}: {
  reply: AgentReply;
  onOpen: (card: AgentCard) => Promise<boolean>;
}) {
  return (
    <div className="space-y-2.5">
      {reply.steps.length ? (
        <p className="text-[11px] leading-relaxed text-navy/45">{reply.steps.join(' · ')}</p>
      ) : null}
      <div className="space-y-2 text-[13px] leading-relaxed text-navy">
        {reply.message
          .split(/\n{2,}/)
          .filter(Boolean)
          .map((paragraph, index) => (
            <p key={index} className="whitespace-pre-line">
              {paragraph}
            </p>
          ))}
      </div>
      {reply.items.length ? <NumberedList items={reply.items} onOpen={onOpen} /> : null}
      {reply.cards.length ? (
        <div className="space-y-1.5">
          {reply.cards.map((card, index) => (
            <ResultCard key={`${card.kind}:${card.ids.join(',')}:${index}`} card={card} onOpen={onOpen} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function PortalAgent({
  chat,
  onOpen,
}: {
  chat: AgentChat;
  /** Opens a card in the portal; false when it isn't available there. */
  onOpen: (card: AgentCard) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const {turns, pending, error, starter} = chat;
  const last = turns[turns.length - 1];
  const suggestions = !pending && last?.role === 'assistant' ? last.reply.suggestions : [];

  useEffect(() => {
    endRef.current?.scrollIntoView({block: 'end', behavior: 'smooth'});
  }, [turns.length, pending, error]);

  function submit(text: string) {
    if (!text.trim() || pending) return;
    chat.send(text);
    setDraft('');
  }

  return (
    <div className="space-y-4">
      {turns.length ? (
        <div className="flex items-center justify-between gap-3">
          <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/45">Conversation</span>
          <button
            type="button"
            onClick={chat.reset}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy/60 hover:text-orange"
          >
            <MessageSquarePlus size={14} aria-hidden />
            New chat
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-[13px] leading-relaxed text-navy/70">
            Not sure what you&apos;re looking for? Pick a starting point, or ask in your own words, a place,
            a time of day, a run.
          </p>
          {starter ? (
            <div className="grid gap-2">
              {starter.cards.map((card) => (
                <button
                  key={card.title}
                  type="button"
                  onClick={() => submit(card.prompt)}
                  disabled={pending}
                  className="flex items-start gap-2.5 rounded-xl bg-[#f4f7fb] px-3 py-2.5 text-left transition hover:bg-[#eef7fc] disabled:cursor-not-allowed"
                >
                  <Sparkles size={15} className="mt-0.5 shrink-0 text-orange" aria-hidden />
                  <span className="text-[13px] font-semibold text-navy">{card.title}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="grid gap-2" aria-hidden>
              {[0, 1, 2, 3].map((index) => (
                <div key={index} className="h-10 animate-pulse rounded-xl bg-navy/[0.05]" />
              ))}
            </div>
          )}
        </div>
      )}

      {turns.length ? (
        <div className="space-y-4" aria-live="polite">
          {turns.map((turn) =>
            turn.role === 'user' ? (
              <div key={turn.id} className="flex justify-end">
                <p className="max-w-[85%] whitespace-pre-line rounded-2xl rounded-br-md bg-navy px-3 py-2 text-[13px] leading-relaxed text-white">
                  {turn.text}
                </p>
              </div>
            ) : (
              <AssistantTurn key={turn.id} reply={turn.reply} onOpen={onOpen} />
            ),
          )}
          {pending ? (
            <p className="inline-flex items-center gap-2 text-[13px] text-navy/55">
              <Loader2 size={15} className="animate-spin text-orange" aria-hidden />
              Looking into it…
            </p>
          ) : null}
          {error ? (
            <div role="alert" className="space-y-2 rounded-xl bg-red-50 px-3 py-2.5 text-[13px] text-red-700">
              <p>{error}</p>
              <button
                type="button"
                onClick={chat.retry}
                className="inline-flex items-center gap-1.5 font-semibold hover:underline"
              >
                <RotateCcw size={13} aria-hidden />
                Try again
              </button>
            </div>
          ) : null}
          {suggestions.length ? (
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => submit(suggestion)}
                  className="rounded-full border border-navy/12 bg-white px-3 py-1.5 text-left text-[12px] font-medium text-navy/75 transition hover:border-orange/40 hover:bg-orange-50 hover:text-navy"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <form
        className="sticky bottom-0 -mx-1 bg-white px-1 pb-1 pt-2"
        onSubmit={(event) => {
          event.preventDefault();
          submit(draft);
        }}
      >
        <div className="flex items-end gap-2 rounded-2xl border border-navy/12 bg-white p-1.5 focus-within:border-orange/40">
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                submit(draft);
              }
            }}
            rows={2}
            maxLength={2000}
            placeholder="e.g. Is Ikeja worse in the mornings?"
            aria-label="Ask about the data"
            className="min-h-[44px] flex-1 resize-none bg-transparent px-2 py-1.5 text-[13px] text-navy outline-none placeholder:text-navy/35"
          />
          <button
            type="submit"
            disabled={pending || !draft.trim()}
            aria-label="Send"
            className={cn(
              'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange text-white transition hover:bg-orange/90',
              'disabled:cursor-not-allowed disabled:bg-navy/12 disabled:text-navy/40',
            )}
          >
            <SendHorizontal size={16} aria-hidden />
          </button>
        </div>
      </form>
      <div ref={endRef} />
    </div>
  );
}
