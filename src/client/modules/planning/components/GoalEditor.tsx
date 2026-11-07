import { createSignal, Show } from 'solid-js';
import {
  goalSchema,
  weekStart,
  type GoalInput,
  type Goal,
  type Assignee,
} from '../../../../shared/planning/model';
import { Modal } from '../../../components/ui/Modal';
import { ErrorBox } from '../../../components/ui/ErrorBox';
import { api } from '../../../lib/api';
import { AssigneeSelect } from './AssigneeSelect';
export function GoalEditor(props: {
  date: string;
  period: GoalInput['period'];
  goal?: Goal;
  members: Assignee[];
  close: () => void;
  saved: () => void;
}) {
  const canonical = (date: string, period: GoalInput['period']) =>
    period === 'year'
      ? `${date.slice(0, 4)}-01-01`
      : period === 'month'
        ? `${date.slice(0, 7)}-01`
        : weekStart(date);
  const [form, setForm] = createSignal<GoalInput>(
    props.goal ?? {
      title: '',
      notes: '',
      assigneeId: null,
      completed: false,
      period: props.period,
      periodStart: canonical(props.date, props.period),
    },
  );
  const field = <K extends keyof GoalInput>(key: K, value: GoalInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  const [error, setError] = createSignal<unknown>(),
    [busy, setBusy] = createSignal(false),
    [deleting, setDeleting] = createSignal(false);
  async function save(remove = false) {
    setError(undefined);
    setBusy(true);
    try {
      const data = remove ? undefined : goalSchema.parse(form());
      await api(
        props.goal ? `/planning/goals/${props.goal.id}` : '/planning/goals',
        {
          method: remove ? 'DELETE' : props.goal ? 'PUT' : 'POST',
          body: props.goal ? { version: props.goal.version, data } : data,
        },
      );
      props.saved();
    } catch (e) {
      setError(
        e instanceof Error && 'issues' in e
          ? 'Перевірте назву та період цілі.'
          : e,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={props.goal ? 'Редагувати ціль' : 'Нова ціль'}
      close={props.close}
    >
      <form
        class="recipe-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label>
          Назва
          <input
            required
            maxlength="200"
            value={form().title}
            onInput={(e) => field('title', e.currentTarget.value)}
          />
        </label>
        <label>
          Період
          <select
            value={form().period}
            onChange={(e) => {
              const period = e.currentTarget.value as GoalInput['period'];
              setForm((f) => ({
                ...f,
                period,
                periodStart: canonical(f.periodStart, period),
              }));
            }}
          >
            <option value="year">Рік</option>
            <option value="month">Місяць</option>
            <option value="week">Тиждень</option>
          </select>
        </label>
        <label>
          {form().period === 'year'
            ? 'Рік'
            : form().period === 'month'
              ? 'Місяць'
              : 'Тиждень (від понеділка)'}
          <input
            required
            type={
              form().period === 'year'
                ? 'number'
                : form().period === 'month'
                  ? 'month'
                  : 'date'
            }
            min={form().period === 'year' ? '1900' : undefined}
            max={form().period === 'year' ? '2100' : undefined}
            value={
              form().period === 'year'
                ? form().periodStart.slice(0, 4)
                : form().period === 'month'
                  ? form().periodStart.slice(0, 7)
                  : form().periodStart
            }
            onChange={(e) => {
              const value = e.currentTarget.value;
              if (value)
                field(
                  'periodStart',
                  canonical(
                    form().period === 'year'
                      ? `${value.padStart(4, '0')}-01-01`
                      : form().period === 'month'
                        ? `${value}-01`
                        : value,
                    form().period,
                  ),
                );
            }}
          />
        </label>
        <label>
          Нотатки
          <textarea
            rows="4"
            maxlength="4000"
            value={form().notes}
            onInput={(e) => field('notes', e.currentTarget.value)}
          />
        </label>
        <AssigneeSelect
          members={props.members}
          value={form().assigneeId}
          change={(v) => field('assigneeId', v)}
        />
        <label class="planning-check">
          <input
            type="checkbox"
            checked={form().completed}
            onChange={(e) => field('completed', e.currentTarget.checked)}
          />{' '}
          Досягнуто
        </label>
        <ErrorBox error={error()} />
        <Show when={deleting()}>
          <div class="error">
            Видалити ціль?{' '}
            <button
              type="button"
              class="text-button"
              disabled={busy()}
              onClick={() => void save(true)}
            >
              Підтвердити видалення
            </button>
          </div>
        </Show>
        <div class="modal-actions">
          <Show when={props.goal}>
            <button
              type="button"
              class="button secondary danger"
              disabled={busy()}
              onClick={() => setDeleting(!deleting())}
            >
              Видалити
            </button>
          </Show>
          <button type="button" class="button secondary" onClick={props.close}>
            Скасувати
          </button>
          <button class="button primary" disabled={busy()}>
            {busy() ? 'Зберігаємо…' : 'Зберегти'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
