// Human-readable stage of a booking. Commission steps are only shown to handymen and admins:
// customers just see "service completed" once their payment has been confirmed.
export function stage(b, role) {
  if (b.status !== 'completed') return b.status.replace('_', ' ');
  if (!b.customer_confirmed_at) return role === 'customer' ? 'please confirm the work' : 'awaiting confirmation';
  if (!b.customer_paid_at) return 'awaiting payment';
  if (!b.provider_received_at) return role === 'customer' ? 'payment being confirmed' : 'confirm payment';
  if (role === 'customer') return 'service completed';
  if (b.commission_status === 'due') return 'commission due';
  if (b.commission_status === 'submitted') return 'commission submitted';
  return 'service completed';
}
