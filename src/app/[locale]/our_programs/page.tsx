import {redirect} from 'next/navigation';

export default async function OurProgramsPage({
  params,
}: {
  params: Promise<{locale: string}>;
}) {
  const {locale} = await params;
  redirect(`/${locale}/projects`);
}
