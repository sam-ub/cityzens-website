'use client';

import {useEffect, useMemo, useRef, useState} from 'react';
import {AnimatePresence, motion} from 'framer-motion';
import {useTranslations} from 'next-intl';
import {ArrowLeft, ArrowRight, Check, MessageCircle, Send, X} from 'lucide-react';
import {Link, usePathname} from '@/i18n/navigation';
import {cn} from '@/lib/utils';
import {useReducedMotion} from '@/lib/motion';
import {isValidEmail, matchFaq, type HelpFaq, type HelpFaqCta} from '@/lib/help';

/**
 * The data portal, report builder and training pages get the knowledge
 * assistant instead, and Detty December has its own "Ask the data" chat, so
 * the visitor widget stays off them.
 */
const HIDDEN_PREFIXES = ['/data', '/dashboard/report', '/dashboard/training', '/detty-december'];

const ANSWER_DELAY_MS = 550;
const SEND_DELAY_MS = 700;
const SUGGESTION_COUNT = 4;

type ChatMessage = {
  id: number;
  author: 'visitor' | 'assistant';
  text: string;
  cta?: HelpFaqCta;
  /** Set when the answer needs a person: renders the hand-off button. */
  handoffFor?: string;
};

type View = 'chat' | 'form' | 'sent';

type FormFields = {
  name: string;
  email: string;
  city: string;
  question: string;
};

const EMPTY_FORM: FormFields = {name: '', email: '', city: '', question: ''};

const FIELD_CLASS =
  'mt-1.5 w-full rounded-lg border border-navy/15 bg-white px-3 py-2.5 text-sm text-navy placeholder:text-navy/35 focus:border-orange focus:outline-none';
const LABEL_CLASS = 'block text-xs font-medium text-navy/60';

export function HelpWidget() {
  const t = useTranslations('Help');
  const pathname = usePathname();
  const reduced = useReducedMotion();

  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>('chat');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [form, setForm] = useState<FormFields>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState('');

  const faqs = useMemo(() => (t.raw('faqs') as HelpFaq[] | undefined) ?? [], [t]);
  const suggestions = faqs.slice(0, SUGGESTION_COUNT);

  const nextId = useRef(0);
  const answerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Other parts of the page (e.g. the homepage FAQ) can open the chat.
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener('cityzens:open-help', onOpen);
    return () => window.removeEventListener('cityzens:open-help', onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (!open || view !== 'chat') return;
    const thread = threadRef.current;
    if (thread) thread.scrollTop = thread.scrollHeight;
  }, [open, view, messages, pending]);

  useEffect(() => {
    if (open && view === 'chat') inputRef.current?.focus();
  }, [open, view]);

  useEffect(
    () => () => {
      if (answerTimer.current) clearTimeout(answerTimer.current);
    },
    [],
  );

  const hidden = HIDDEN_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  if (hidden) return null;

  const lastAsked =
    [...messages].reverse().find((message) => message.author === 'visitor')?.text ?? '';

  function ask(question: string) {
    const asked = question.trim();
    if (!asked || pending) return;

    setMessages((current) => [
      ...current,
      {id: nextId.current++, author: 'visitor', text: asked},
    ]);
    setDraft('');
    setPending(true);

    answerTimer.current = setTimeout(() => {
      const faq = matchFaq(asked, faqs);
      setPending(false);
      setMessages((current) => [
        ...current,
        {
          id: nextId.current++,
          author: 'assistant',
          text: faq ? faq.answer : t('unanswered'),
          cta: faq?.cta,
          handoffFor: !faq || faq.handoff ? asked : undefined,
        },
      ]);
    }, ANSWER_DELAY_MS);
  }

  function openForm(question: string) {
    setForm((current) => ({...current, question: current.question || question}));
    setFormError(null);
    setView('form');
  }

  async function submitRequest(event: React.FormEvent) {
    event.preventDefault();

    const name = form.name.trim();
    const email = form.email.trim();
    const question = form.question.trim();

    if (!name || !email || !question) {
      setFormError(t('form.required'));
      return;
    }
    if (!isValidEmail(email)) {
      setFormError(t('form.invalidEmail'));
      return;
    }

    setFormError(null);
    setSubmitting(true);
    // Front-end only for now: there is no endpoint to receive staff requests
    // yet, so the request is acknowledged in the UI and goes nowhere.
    await new Promise((resolve) => setTimeout(resolve, SEND_DELAY_MS));
    setSubmitting(false);
    setSentTo(email);
    setForm(EMPTY_FORM);
    setView('sent');
  }

  const panelMotion = reduced
    ? {initial: {opacity: 0}, animate: {opacity: 1}, exit: {opacity: 0}}
    : {
        initial: {opacity: 0, y: 12, scale: 0.98},
        animate: {opacity: 1, y: 0, scale: 1},
        exit: {opacity: 0, y: 12, scale: 0.98},
      };

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex flex-col items-end gap-3 md:bottom-6 md:right-6">
      <AnimatePresence>
        {open ? (
          <motion.div
            {...panelMotion}
            transition={{duration: 0.2, ease: [0.16, 1, 0.3, 1]}}
            role="dialog"
            aria-label={t('title')}
            className="pointer-events-auto flex h-[min(30rem,calc(100dvh-8rem))] w-[min(23rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-navy/10 bg-white shadow-2xl"
          >
            <header className="flex shrink-0 items-start gap-3 bg-navy px-4 py-3.5 text-white">
              {view === 'form' ? (
                <button
                  type="button"
                  onClick={() => setView('chat')}
                  aria-label={t('form.back')}
                  className="mt-0.5 shrink-0 text-ink-soft transition-colors hover:text-white"
                >
                  <ArrowLeft size={18} />
                </button>
              ) : null}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{t('title')}</p>
                <p className="truncate text-xs text-ink-muted">{t('subtitle')}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t('close')}
                className="mt-0.5 shrink-0 text-ink-soft transition-colors hover:text-white"
              >
                <X size={18} />
              </button>
            </header>

            {view === 'chat' ? (
              <>
                <div
                  ref={threadRef}
                  aria-live="polite"
                  className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4"
                >
                  <Bubble author="assistant">{t('greeting')}</Bubble>

                  {messages.length === 0 ? (
                    <div className="pt-1">
                      <p className="mb-2 text-[11px] font-bold uppercase tracking-eyebrow text-navy/40">
                        {t('suggestions')}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {suggestions.map((faq) => (
                          <button
                            key={faq.id}
                            type="button"
                            onClick={() => ask(faq.question)}
                            className="rounded-full border border-navy/15 px-3 py-1.5 text-left text-xs text-navy/75 transition-colors hover:border-orange/40 hover:bg-orange-50 hover:text-navy"
                          >
                            {faq.question}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => openForm('')}
                          className="rounded-full border border-navy/15 px-3 py-1.5 text-left text-xs text-navy/75 transition-colors hover:border-orange/40 hover:bg-orange-50 hover:text-navy"
                        >
                          {t('contactTeam')}
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {messages.map((message) => (
                    <Bubble key={message.id} author={message.author}>
                      {message.text}
                      {message.cta ? (
                        <Link
                          href={message.cta.href}
                          onClick={() => setOpen(false)}
                          className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-navy px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-navy-800"
                        >
                          {message.cta.label}
                          <ArrowRight size={13} aria-hidden />
                        </Link>
                      ) : null}
                      {message.handoffFor !== undefined ? (
                        <button
                          type="button"
                          onClick={() => openForm(message.handoffFor ?? '')}
                          className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-orange px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-orange-600"
                        >
                          {t('askTeam')}
                          <ArrowRight size={13} aria-hidden />
                        </button>
                      ) : null}
                    </Bubble>
                  ))}

                  {pending ? <TypingBubble label={t('typing')} /> : null}
                </div>

                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    ask(draft);
                  }}
                  className="flex shrink-0 items-center gap-2 border-t border-navy/10 px-3 py-3"
                >
                  <input
                    ref={inputRef}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    placeholder={t('placeholder')}
                    aria-label={t('placeholder')}
                    className="min-w-0 flex-1 rounded-full border border-navy/15 px-3.5 py-2 text-sm text-navy placeholder:text-navy/35 focus:border-orange focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim() || pending}
                    aria-label={t('send')}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange text-white transition-colors hover:bg-orange-600 disabled:opacity-40"
                  >
                    <Send size={15} aria-hidden />
                  </button>
                </form>

                <div className="flex shrink-0 items-center justify-between gap-3 border-t border-navy/5 px-4 py-2">
                  <p className="text-[11px] leading-tight text-navy/40">{t('disclaimer')}</p>
                  <button
                    type="button"
                    onClick={() => openForm(lastAsked)}
                    className="shrink-0 text-[11px] font-medium text-orange-800 underline-offset-2 hover:underline"
                  >
                    {t('stillNeedHelp')}
                  </button>
                </div>
              </>
            ) : null}

            {view === 'form' ? (
              <form
                onSubmit={submitRequest}
                className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4"
              >
                <div>
                  <p className="text-sm font-semibold text-navy">{t('form.title')}</p>
                  <p className="mt-1 text-xs leading-relaxed text-navy/55">{t('form.body')}</p>
                </div>

                {formError ? (
                  <p
                    role="alert"
                    className="rounded-lg border border-red-500/30 bg-red-50 px-3 py-2 text-xs text-red-700"
                  >
                    {formError}
                  </p>
                ) : null}

                <div>
                  <label htmlFor="help-name" className={LABEL_CLASS}>
                    {t('form.name')}
                  </label>
                  <input
                    id="help-name"
                    value={form.name}
                    onChange={(event) => setForm({...form, name: event.target.value})}
                    autoComplete="name"
                    placeholder={t('form.namePlaceholder')}
                    className={FIELD_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="help-email" className={LABEL_CLASS}>
                    {t('form.email')}
                  </label>
                  <input
                    id="help-email"
                    type="email"
                    value={form.email}
                    onChange={(event) => setForm({...form, email: event.target.value})}
                    autoComplete="email"
                    placeholder={t('form.emailPlaceholder')}
                    className={FIELD_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="help-city" className={LABEL_CLASS}>
                    {t('form.city')}
                  </label>
                  <input
                    id="help-city"
                    value={form.city}
                    onChange={(event) => setForm({...form, city: event.target.value})}
                    placeholder={t('form.cityPlaceholder')}
                    className={FIELD_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="help-question" className={LABEL_CLASS}>
                    {t('form.question')}
                  </label>
                  <textarea
                    id="help-question"
                    rows={4}
                    value={form.question}
                    onChange={(event) => setForm({...form, question: event.target.value})}
                    placeholder={t('form.questionPlaceholder')}
                    className={cn(FIELD_CLASS, 'resize-none')}
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-full bg-orange py-2.5 text-sm font-medium text-white transition-colors hover:bg-orange-600 disabled:opacity-60"
                >
                  {submitting ? t('form.submitting') : t('form.submit')}
                </button>
              </form>
            ) : null}

            {view === 'sent' ? (
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 py-8 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-orange-50 text-orange">
                  <Check size={22} aria-hidden />
                </span>
                <p className="text-sm font-semibold text-navy">{t('form.sentTitle')}</p>
                <p className="text-xs leading-relaxed text-navy/55">
                  {t('form.sentBody', {email: sentTo})}
                </p>
                <button
                  type="button"
                  onClick={() => setView('chat')}
                  className="mt-1 rounded-full border border-navy/15 px-4 py-2 text-xs font-medium text-navy transition-colors hover:border-orange/40 hover:bg-orange-50"
                >
                  {t('form.back')}
                </button>
              </div>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={open ? t('close') : t('launch')}
        className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full bg-orange text-white shadow-xl transition-colors hover:bg-orange-600"
      >
        {open ? <X size={22} aria-hidden /> : <MessageCircle size={22} aria-hidden />}
      </button>
    </div>
  );
}

function Bubble({
  author,
  children,
}: {
  author: ChatMessage['author'];
  children: React.ReactNode;
}) {
  const visitor = author === 'visitor';

  return (
    <div className={cn('flex', visitor ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[85%] px-3.5 py-2.5 text-sm leading-relaxed',
          visitor
            ? 'rounded-2xl rounded-tr-sm bg-orange text-white'
            : 'rounded-2xl rounded-tl-sm bg-[#f2f5fa] text-navy/85',
        )}
      >
        {children}
      </div>
    </div>
  );
}

function TypingBubble({label}: {label: string}) {
  return (
    <div className="flex justify-start">
      <div className="flex items-center gap-1 rounded-2xl rounded-tl-sm bg-[#f2f5fa] px-4 py-3">
        <span className="sr-only">{label}</span>
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            className="h-1.5 w-1.5 animate-bounce rounded-full bg-navy/35"
            style={{animationDelay: `${delay}ms`}}
            aria-hidden
          />
        ))}
      </div>
    </div>
  );
}
