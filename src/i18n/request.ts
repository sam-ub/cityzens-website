import {hasLocale} from 'next-intl';
import {getRequestConfig} from 'next-intl/server';
import {routing} from './routing';

type Messages = Record<string, unknown>;

function mergeMessages(base: Messages, translated: Messages): Messages {
  return Object.fromEntries(
    Object.entries(base).map(([key, value]) => {
      const override = translated[key];
      if (
        value &&
        override &&
        typeof value === 'object' &&
        typeof override === 'object' &&
        !Array.isArray(value) &&
        !Array.isArray(override)
      ) {
        return [key, mergeMessages(value as Messages, override as Messages)];
      }
      return [key, override ?? value];
    }),
  );
}

export default getRequestConfig(async ({requestLocale}) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;

  const [defaults, translated] = await Promise.all([
    import('../../messages/en.json').then((module) => module.default as Messages),
    import(`../../messages/${locale}.json`).then((module) => module.default as Messages),
  ]);

  return {
    locale,
    messages: mergeMessages(defaults, translated),
  };
});
