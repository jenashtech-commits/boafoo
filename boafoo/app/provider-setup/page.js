'use client';
import Shell from '@/components/Shell';
import ProviderSetupWizard from '@/components/ProviderSetupWizard';

export default function ProviderSetupPage() {
  return <Shell>{({ user, profile, reload }) => profile.role === 'handyman'
    ? <ProviderSetupWizard user={user} profile={profile} reload={reload} />
    : <div className="card"><h2>Handyman setup</h2><p className="mu">This guided setup is only available to handyman accounts.</p></div>}</Shell>;
}
