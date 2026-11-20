import type {Metadata} from 'next';
import {setRequestLocale} from 'next-intl/server';
import {getSession} from '@/lib/auth';
import {ReflectionsWheel} from '@/components/training/ReflectionsWheel';

/* The training day's Shared Reflections wheel. Public (no login) and not linked
   from any navigation: participants reach it by a shared link or QR code.
   Signed-in admins also see the written answers. */

export const metadata: Metadata = {
  title: 'Shared Reflections — Cityzens',
  description: 'Tell us how today shaped the way you think, feel and act for healthier, more climate-resilient cities.',
  robots: {index: false, follow: false},
};

export default async function PortalTrainingFeedbackPage({params}: {params: Promise<{locale: string}>}) {
  const {locale} = await params;
  setRequestLocale(locale);
  const user = await getSession();
  const isAdmin = Boolean(user?.staffRoles.includes('admin'));
  return <ReflectionsWheel isAdmin={isAdmin} />;
}
