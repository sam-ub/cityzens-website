import {setRequestLocale} from 'next-intl/server';
import {redirect} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {getSession} from '@/lib/auth';

/** Where a new post is written. (Not exported: a page file may only export Next's page fields.) */
const WRITE_POST_PATH = '/dashboard/blog/new';

/**
 * "Write a post" from the public site. Signed in: straight to the editor.
 * Signed out: the login page, which sends them on to the editor afterwards
 * (`?next=`, checked by safeRedirectPath in the login action).
 *
 * The decision happens here, not on the homepage, so the homepage never
 * reads the session and stays cacheable. It lives at /write rather than
 * /blog/write so it can't shadow a post whose slug is "write".
 */
export default async function WritePostPage({params}: {params: Promise<{locale: string}>}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);

  const user = await getSession();
  redirect({
    href: user ? WRITE_POST_PATH : {pathname: '/login', query: {next: WRITE_POST_PATH}},
    locale,
  });
}
