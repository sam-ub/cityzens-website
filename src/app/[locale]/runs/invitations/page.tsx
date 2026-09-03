import {InvitationAcceptance} from '@/components/runs/InvitationAcceptance';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{token?: string}>;
}) {
  const token = (await searchParams).token ?? '';
  return token ? (
    <InvitationAcceptance token={token} />
  ) : (
    <main className="min-h-screen bg-[#f7f8fb] px-4 py-16">
      <p role="alert" className="mx-auto max-w-lg rounded-2xl bg-white p-6 text-sm text-red-700 shadow-sm">
        This invitation link is missing its token.
      </p>
    </main>
  );
}
