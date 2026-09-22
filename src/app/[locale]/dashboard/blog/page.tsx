import {setRequestLocale} from 'next-intl/server';
import {StoryWorkspace} from '@/components/stories/StoryWorkspace';

export default async function Page({params}: {params: Promise<{locale: string}>}) {
  const {locale} = await params;
  setRequestLocale(locale);
  return <StoryWorkspace />;
}
