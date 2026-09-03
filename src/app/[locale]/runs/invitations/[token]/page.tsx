import {InvitationAcceptance} from '@/components/runs/InvitationAcceptance';

export default async function Page({params}: {params: Promise<{token: string}>}) {
  const {token} = await params;
  return <InvitationAcceptance token={token} />;
}
