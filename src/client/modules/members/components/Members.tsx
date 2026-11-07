import { createResource, createSignal, For, Show } from 'solid-js';
import type { Member, MembershipStatus } from '../../../../shared/access';
import { t } from '../../../../shared/i18n';
import { api, ApiError } from '../../../lib/api';
const statusLabels = {
  pending: t('Pending'),
  approved: t('Approved'),
  rejected: t('Rejected'),
  revoked: t('Revoked'),
};
export function Members() {
  const [error, setError] = createSignal('');
  const [busy, setBusy] = createSignal(false);
  const [message, setMessage] = createSignal('');
  const [members, { refetch }] = createResource(async () => {
    try {
      return await api<Member[]>('/members');
    } catch (error) {
      setError((error as Error).message);
      return [];
    }
  });
  async function change(
    member: Member,
    status: Exclude<MembershipStatus, 'pending'>,
  ) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api(`/members/${member.id}`, {
        method: 'PATCH',
        body: { version: member.version, status },
      });
      setMessage(t('Member updated.'));
      await refetch();
    } catch (error) {
      setError((error as Error).message);
      if (error instanceof ApiError && error.status === 409) await refetch();
    } finally {
      setBusy(false);
    }
  }
  return (
    <section class="settings-card membership-card">
      <div class="membership-heading">
        <h2>{t('Manage family access')}</h2>
        <button
          class="button secondary small"
          disabled={members.loading || busy()}
          onClick={() => {
            setError('');
            void refetch();
          }}
        >
          {t('Refresh list')}
        </button>
      </div>
      <p>{t('New Google users appear here automatically.')}</p>
      <Show when={error()}>
        <div class="error" role="alert">
          {error()}
        </div>
      </Show>
      <Show when={message()}>
        <p role="status">{message()}</p>
      </Show>
      <Show when={members.loading}>
        <p role="status">{t('Loading members…')}</p>
      </Show>
      <ul class="member-list">
        <For each={members()}>
          {(member) => (
            <li>
              <div>
                <strong>{member.email}</strong>
                <span>
                  {member.role === 'owner' ? t('Owner') : t('Member')} ·{' '}
                  {statusLabels[member.status]}
                </span>
              </div>
              <Show when={member.role !== 'owner'}>
                <div class="member-actions">
                  <Show when={member.status !== 'approved'}>
                    <button
                      class="button primary small"
                      disabled={busy()}
                      onClick={() => change(member, 'approved')}
                    >
                      {t('Approve')}
                    </button>
                  </Show>
                  <Show when={member.status === 'pending'}>
                    <button
                      class="button secondary small"
                      disabled={busy()}
                      onClick={() => change(member, 'rejected')}
                    >
                      {t('Reject')}
                    </button>
                  </Show>
                  <Show when={member.status === 'approved'}>
                    <button
                      class="button secondary small danger"
                      disabled={busy()}
                      onClick={() => change(member, 'revoked')}
                    >
                      {t('Revoke')}
                    </button>
                  </Show>
                </div>
              </Show>
            </li>
          )}
        </For>
      </ul>
      <Show when={!members.loading && !members()?.length && !error()}>
        <p>{t('No members yet.')}</p>
      </Show>
    </section>
  );
}
