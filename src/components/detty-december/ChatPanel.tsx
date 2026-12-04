'use client';

import {useEffect, useRef, useState, type FormEvent} from 'react';
import {ArrowUp, MessageCircle, X} from 'lucide-react';
import {useLocale, useTranslations} from 'next-intl';
import {isApiError} from '@/lib/api';
import {cn} from '@/lib/utils';
import {askData, type AreaQuery, type ChatAction, type ChatTurn} from '@/lib/detty-december';

type Message = ChatTurn & {actions?: ChatAction[]; error?: boolean};

const MAX_LENGTH = 500;
const HISTORY = 10;

/** "Ask the data": a small chat that answers only from the Detty December figures. */
export function ChatPanel({
  area,
  areaName,
  onAction,
}: {
  area: AreaQuery | null;
  areaName: string | null;
  onAction: (action: ChatAction) => void;
}) {
  const t = useTranslations('DettyDecember.chat');
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    list.current?.scrollTo({top: list.current.scrollHeight, behavior: 'smooth'});
  }, [messages, busy]);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  useEffect(() => () => abort.current?.abort(), []);

  const starters = areaName
    ? [t('starters.here', {name: areaName}), t('starters.december'), t('starters.hottest')]
    : [t('starters.hottest'), t('starters.coolest'), t('starters.worstAir')];

  const send = async (text: string) => {
    const message = text.trim().slice(0, MAX_LENGTH);
    if (!message || busy) return;
    const history: ChatTurn[] = messages.filter((m) => !m.error).slice(-HISTORY).map(({role, content}) => ({role, content}));
    setMessages((cur) => [...cur, {role: 'user', content: message}]);
    setDraft('');
    setSuggestions([]);
    setBusy(true);
    const controller = new AbortController();
    abort.current = controller;
    try {
      const reply = await askData({message, history, area, locale}, controller.signal);
      setMessages((cur) => [...cur, {role: 'assistant', content: reply.message, actions: reply.actions}]);
      setSuggestions(reply.suggestions);
    } catch (error) {
      if (controller.signal.aborted) return;
      const content = isApiError(error) && error.status === 429 ? t('errors.busy') : t('errors.generic');
      setMessages((cur) => [...cur, {role: 'assistant', content, error: true}]);
    } finally {
      if (abort.current === controller) abort.current = null;
      setBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send(draft);
  };

  return (
    <>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-4 right-4 z-[1100] inline-flex min-h-[48px] items-center gap-2 rounded-full bg-orange px-4 text-[14px] font-bold sm:min-h-[52px] sm:px-5 sm:text-[15px] text-white shadow-[0_10px_30px_-8px_rgba(243,114,46,0.7)] hover:bg-orange-600 lg:bottom-6 lg:right-[var(--dd-chat-right,440px)]"
        >
          <MessageCircle size={19} aria-hidden />
          {t('open')}
        </button>
      ) : null}
      <div
        role="dialog"
        aria-modal="false"
        aria-label={t('title')}
        className={cn(
          open ? 'flex' : 'hidden',
          'fixed inset-x-2 bottom-2 z-[1100] max-h-[80dvh] flex-col overflow-hidden rounded-2xl bg-white shadow-[0_20px_60px_-15px_rgba(1,19,67,0.45)] ring-1 ring-navy/10 sm:inset-x-auto sm:right-4 sm:w-[380px] lg:bottom-6 lg:right-[var(--dd-chat-right,440px)]',
        )}
      >
        <header className="flex items-center gap-3 bg-navy px-4 py-3 text-white">
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-bold">{t('title')}</div>
            <div className="truncate text-[11.5px] text-white/70">{areaName ? t('subtitleArea', {name: areaName}) : t('subtitle')}</div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"
            aria-label={t('close')}
          >
            <X size={18} aria-hidden />
          </button>
        </header>
        <div ref={list} className="min-h-[200px] flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
          {messages.length === 0 ? <p className="text-[13px] leading-relaxed text-navy/70">{t('intro')}</p> : null}
          {messages.map((m, i) => (
            <div key={i} className={cn('flex flex-col', m.role === 'user' ? 'items-end' : 'items-start')}>
              <div
                className={cn(
                  'max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-[13.5px] leading-relaxed',
                  m.role === 'user' ? 'rounded-br-md bg-navy text-white' : 'rounded-bl-md bg-[#f1f5fa] text-navy',
                  m.error && 'bg-orange-50 text-orange-900',
                )}
              >
                {m.content}
              </div>
              {m.actions?.length ? (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {m.actions.map((action) => (
                    <button
                      key={`${action.kind}-${action.id}`}
                      type="button"
                      onClick={() => onAction(action)}
                      className="min-h-[32px] rounded-full border border-orange/50 bg-white px-3 text-[12px] font-semibold text-orange-800 hover:bg-orange-50"
                    >
                      {action.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
          {busy ? (
            <div className="flex gap-1 px-1 py-2" aria-label={t('thinking')}>
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-navy/30" style={{animationDelay: `${i * 120}ms`}} />
              ))}
            </div>
          ) : null}
        </div>
        {!busy && (suggestions.length || messages.length === 0) ? (
          <div className="flex flex-wrap gap-1.5 px-4 pb-2">
            {(suggestions.length ? suggestions : starters).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void send(s)}
                className="min-h-[32px] rounded-full bg-cyan-50 px-3 text-left text-[12px] font-medium text-cyan-800 hover:bg-cyan-100"
              >
                {s}
              </button>
            ))}
          </div>
        ) : null}
        <form onSubmit={submit} className="flex items-end gap-2 border-t border-navy/10 p-3">
          <label className="sr-only" htmlFor="dd-chat-input">
            {t('placeholder')}
          </label>
          <textarea
            id="dd-chat-input"
            ref={input}
            value={draft}
            maxLength={MAX_LENGTH}
            rows={1}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                void send(draft);
              }
            }}
            placeholder={t('placeholder')}
            className="max-h-28 min-h-[44px] flex-1 resize-none rounded-xl border border-navy/15 px-3 py-2.5 text-[14px] text-navy outline-none focus:border-cyan"
          />
          <button
            type="submit"
            disabled={busy || !draft.trim()}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-orange text-white disabled:opacity-40"
            aria-label={t('send')}
          >
            <ArrowUp size={18} aria-hidden />
          </button>
        </form>
        <p className="px-4 pb-2.5 text-[10.5px] text-navy/45">{t('disclaimer')}</p>
      </div>
    </>
  );
}
