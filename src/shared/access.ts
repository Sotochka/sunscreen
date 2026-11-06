export type MembershipStatus = 'pending' | 'approved' | 'rejected' | 'revoked';
export type Member = {
  id: string;
  email: string;
  role: 'owner' | 'member';
  status: MembershipStatus;
  version: number;
  requestedAt: string;
  decidedAt: string | null;
};
export type Session = {
  email: string;
  household: string;
  development: boolean;
  role: 'owner' | 'member';
  status: MembershipStatus | 'unregistered';
};
