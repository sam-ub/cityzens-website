/**
 * Visitor help widget: matching a typed question to a known FAQ answer.
 *
 * This stands in for the AI step and keeps its contract: a question either
 * resolves to one grounded answer, or to nothing — and "nothing" is what sends
 * the visitor to the staff form. Swapping this for `POST /ai/chat` later means
 * replacing the call site, not the widget.
 *
 * FAQ entries live in `messages/{locale}.json` under `Help.faqs`, so questions,
 * answers and the keywords visitors are likely to type are all localised.
 */

export type HelpFaqCta = {
  label: string;
  href: string;
};

export type HelpFaq = {
  id: string;
  question: string;
  answer: string;
  keywords: string[];
  cta?: HelpFaqCta;
  /** Topics a person must handle: the answer is followed by the staff form. */
  handoff?: boolean;
};

/** One matched keyword word is enough; below that we hand over to staff. */
const MIN_SCORE = 1;

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(value: string) {
  const normalized = normalize(value);
  return normalized ? normalized.split(' ') : [];
}

/** Tolerates simple plurals, so "hubs" still matches a "hub" keyword. */
function hasToken(tokens: string[], word: string) {
  return tokens.some(
    (token) => token === word || token === `${word}s` || `${token}s` === word,
  );
}

/**
 * Multi-word keywords score higher than single words, so "start a hub" beats a
 * bare "hub" when both could match.
 */
function scoreFaq(tokens: string[], faq: HelpFaq) {
  let score = 0;

  for (const keyword of faq.keywords ?? []) {
    const parts = tokenize(keyword);
    if (parts.length && parts.every((part) => hasToken(tokens, part))) {
      score += parts.length;
    }
  }

  return score;
}

export function matchFaq(question: string, faqs: HelpFaq[]): HelpFaq | null {
  const tokens = tokenize(question);
  if (!tokens.length) return null;

  const asked = normalize(question);
  let best: HelpFaq | null = null;
  let bestScore = 0;

  for (const faq of faqs) {
    if (normalize(faq.question) === asked) return faq;

    const score = scoreFaq(tokens, faq);
    if (score > bestScore) {
      best = faq;
      bestScore = score;
    }
  }

  return bestScore >= MIN_SCORE ? best : null;
}

export function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}
