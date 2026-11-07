import { createSignal, Show } from 'solid-js';
import {
  eventSchema,
  eventDetailsSchema,
  shiftDay,
  type Assignee,
  type EventInput,
  type Occurrence,
  type PlanningEvent,
} from '../../../../shared/planning/model';
import { Modal } from '../../../components/ui/Modal';
import { ErrorBox } from '../../../components/ui/ErrorBox';
import { api } from '../../../lib/api';
import { AssigneeSelect } from './AssigneeSelect';
export function EventEditor(props: {
  date: string;
  event?: PlanningEvent;
  occurrence?: Occurrence;
  members: Assignee[];
  close: () => void;
  saved: () => void;
}) {
  const [scope, setScope] = createSignal<'series' | 'occurrence'>(
    props.event?.recurrence ? 'occurrence' : 'series',
  );
  const initial = (): EventInput => {
    const source = scope() === 'occurrence' ? props.occurrence : props.event;
    return source
      ? {
          title: source.title,
          notes: source.notes,
          location: source.location,
          allDay: source.allDay,
          start: source.start,
          end: source.end,
          assigneeId: source.assigneeId,
          recurrence: source.recurrence,
        }
      : {
          title: '',
          notes: '',
          location: '',
          allDay: true,
          start: props.date,
          end: shiftDay(props.date, 1),
          assigneeId: null,
          recurrence: null,
        };
  };
  const [form, setForm] = createSignal(initial());
  const [error, setError] = createSignal<unknown>();
  const [busy, setBusy] = createSignal(false);
  const [reset, setReset] = createSignal(false);
  const [deleting, setDeleting] = createSignal(false);
  const field = <K extends keyof EventInput>(name: K, value: EventInput[K]) =>
    setForm((f) => ({ ...f, [name]: value }));
  function allDay(value: boolean) {
    setForm((f) => ({
      ...f,
      allDay: value,
      start: value ? f.start.slice(0, 10) : `${f.start}T09:00`,
      end: value
        ? shiftDay(f.end.slice(0, 10), 1)
        : `${shiftDay(f.end, -1)}T10:00`,
    }));
  }
  async function save(remove = false) {
    setError(undefined);
    setBusy(true);
    try {
      const input = remove
        ? undefined
        : (scope() === 'occurrence' ? eventDetailsSchema : eventSchema).parse(
            form(),
          );
      if (props.event)
        await api(`/planning/events/${props.event.id}`, {
          method: remove ? 'DELETE' : 'PUT',
          body: {
            version: props.event.version,
            scope: scope(),
            occurrenceStart: props.occurrence?.occurrenceStart,
            resetOverrides: reset(),
            data: input,
          },
        });
      else await api('/planning/events', { method: 'POST', body: input });
      props.saved();
    } catch (e) {
      setError(
        e instanceof Error && 'issues' in e
          ? 'Перевірте поля та дати події. Час — за Києвом.'
          : e,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={props.event ? 'Редагувати подію' : 'Нова подія'}
      close={props.close}
    >
      <form
        class="recipe-form planning-editor"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Show when={props.event?.recurrence}>
          <label>
            Що змінити
            <select
              value={scope()}
              onChange={(e) => {
                setScope(e.currentTarget.value as 'series' | 'occurrence');
                setForm(initial());
                setReset(false);
                setDeleting(false);
              }}
            >
              <option value="occurrence">Це повторення</option>
              <option value="series">Усю серію</option>
            </select>
          </label>
        </Show>
        <label>
          Назва
          <input
            required
            maxlength="200"
            value={form().title}
            onInput={(e) => field('title', e.currentTarget.value)}
          />
        </label>
        <label class="planning-check">
          <input
            type="checkbox"
            checked={form().allDay}
            onChange={(e) => allDay(e.currentTarget.checked)}
          />{' '}
          Увесь день
        </label>
        <div class="form-row">
          <label>
            Початок
            <input
              required
              type={form().allDay ? 'date' : 'datetime-local'}
              value={form().start}
              onInput={(e) => field('start', e.currentTarget.value)}
            />
          </label>
          <label>
            {form().allDay ? 'Останній день' : 'Кінець'}
            <input
              required
              type={form().allDay ? 'date' : 'datetime-local'}
              value={form().allDay ? shiftDay(form().end, -1) : form().end}
              onInput={(e) => {
                if (e.currentTarget.value)
                  field(
                    'end',
                    form().allDay
                      ? shiftDay(e.currentTarget.value, 1)
                      : e.currentTarget.value,
                  );
              }}
            />
          </label>
        </div>
        <p class="muted">Часовий пояс: Київ · Europe/Kyiv</p>
        <label>
          Місце
          <input
            maxlength="300"
            value={form().location}
            onInput={(e) => field('location', e.currentTarget.value)}
          />
        </label>
        <label>
          Нотатки
          <textarea
            rows="3"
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
        <Show when={scope() === 'series'}>
          <label>
            Повторення
            <select
              value={form().recurrence?.frequency ?? ''}
              onChange={(e) =>
                field(
                  'recurrence',
                  e.currentTarget.value
                    ? {
                        frequency: e.currentTarget.value as NonNullable<
                          EventInput['recurrence']
                        >['frequency'],
                        interval: 1,
                        until: null,
                      }
                    : null,
                )
              }
            >
              <option value="">Не повторювати</option>
              <option value="daily">Щодня</option>
              <option value="weekly">Щотижня</option>
              <option value="monthly">Щомісяця</option>
              <option value="yearly">Щороку</option>
            </select>
          </label>
          <Show when={form().recurrence}>
            <div class="form-row">
              <label>
                Інтервал
                <input
                  required
                  type="number"
                  min="1"
                  max="99"
                  value={form().recurrence!.interval}
                  onInput={(e) =>
                    field('recurrence', {
                      ...form().recurrence!,
                      interval: e.currentTarget.valueAsNumber,
                    })
                  }
                />
              </label>
              <label>
                Повторювати до (необов’язково)
                <input
                  type="date"
                  value={form().recurrence!.until ?? ''}
                  onInput={(e) =>
                    field('recurrence', {
                      ...form().recurrence!,
                      until: e.currentTarget.value || null,
                    })
                  }
                />
              </label>
            </div>
            <p class="muted">
              Місячні та річні повторення пропускають дати, яких немає в
              календарі.
            </p>
          </Show>
          <Show when={Object.keys(props.event?.exceptions ?? {}).length}>
            <label class="planning-check">
              <input
                type="checkbox"
                checked={reset()}
                onChange={(e) => setReset(e.currentTarget.checked)}
              />{' '}
              Підтверджую скидання окремих змін повторень, якщо зміню розклад
              серії.
            </label>
          </Show>
        </Show>
        <ErrorBox error={error()} />
        <Show when={deleting()}>
          <div class="error">
            {scope() === 'occurrence'
              ? 'Прибрати це повторення?'
              : 'Видалити подію та всі її повторення?'}{' '}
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
          <Show when={props.event}>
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
