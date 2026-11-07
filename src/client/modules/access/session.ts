import { createSignal } from 'solid-js';
import type { Session } from '../../../shared/access';
import { api, onAccessFailure } from '../../lib/api';
export const [session, setSession] = createSignal<Session>();
export const [sessionLoading, setSessionLoading] = createSignal(true);
export const [sessionError, setSessionError] = createSignal<unknown>();
onAccessFailure((error) => {
  if (error.code === 'MEMBERSHIP_REQUIRED' && session())
    setSession({ ...session()!, status: error.membershipStatus ?? 'pending' });
  else {
    setSession(undefined);
    setSessionError(error);
  }
});
export async function refreshSession(bootstrap = false) {
  setSessionLoading(true);
  setSessionError(undefined);
  try {
    setSession(
      await api<Session>(
        bootstrap ? '/session/bootstrap' : '/session',
        bootstrap ? { method: 'POST', body: {} } : undefined,
      ),
    );
  } catch (error) {
    setSession(undefined);
    setSessionError(error);
  } finally {
    setSessionLoading(false);
  }
}
