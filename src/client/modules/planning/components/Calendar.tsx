import { For, Show } from 'solid-js';
import {
  day,
  shiftDay,
  today,
  type Occurrence,
} from '../../../../shared/planning/model';
export const dateLabel = (
  value: string,
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' },
) =>
  new Date(`${value.slice(0, 10)}T12:00:00Z`).toLocaleDateString('uk-UA', {
    ...options,
    timeZone: 'UTC',
  });
export const inDay = (e: Occurrence, value: string) =>
  e.start < shiftDay(value, 1) && e.end > (e.allDay ? value : `${value}T00:00`);
export function MonthCalendar(props: {
  month: string;
  events: Occurrence[];
  compact?: boolean;
  selected?: string;
  choose: (date: string) => void;
}) {
  const start = () => day(props.month).with({ day: 1 }).toString();
  const cells = () =>
    [
      ...Array(day(start()).dayOfWeek - 1).fill(null),
      ...Array.from({ length: day(start()).daysInMonth }, (_, i) =>
        shiftDay(start(), i),
      ),
    ] as (string | null)[];
  return (
    <div classList={{ 'planning-month': true, 'planning-mini': props.compact }}>
      <div class="planning-weekdays" aria-hidden="true">
        <For each={['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд']}>
          {(s) => <span>{s}</span>}
        </For>
      </div>
      <div class="planning-days">
        <For each={cells()}>
          {(value) =>
            value ? (
              <button
                type="button"
                classList={{
                  'planning-day': true,
                  'is-today': value === today(),
                  'is-selected': value === props.selected,
                }}
                aria-label={`${dateLabel(value, { day: 'numeric', month: 'long', year: 'numeric' })}, подій: ${props.events.filter((e) => inDay(e, value)).length}`}
                aria-pressed={value === props.selected}
                onClick={() => props.choose(value)}
              >
                <span class="planning-date">{day(value).day}</span>
                <Show
                  when={props.compact}
                  fallback={
                    <>
                      <For
                        each={props.events
                          .filter((e) => inDay(e, value))
                          .slice(0, 2)}
                      >
                        {(e) => (
                          <span class="planning-day-event">
                            {e.allDay ? '' : `${e.start.slice(11)} `}
                            {e.title}
                          </span>
                        )}
                      </For>
                      <Show
                        when={
                          props.events.filter((e) => inDay(e, value)).length > 2
                        }
                      >
                        <span class="planning-more">
                          +
                          {props.events.filter((e) => inDay(e, value)).length -
                            2}
                        </span>
                      </Show>
                    </>
                  }
                >
                  <Show when={props.events.some((e) => inDay(e, value))}>
                    <span class="planning-dot" />
                  </Show>
                </Show>
              </button>
            ) : (
              <span />
            )
          }
        </For>
      </div>
    </div>
  );
}
export function Agenda(props: {
  dates: string[];
  events: Occurrence[];
  assignee: (id: string | null) => string;
  open: (event: Occurrence) => void;
  add: (date: string) => void;
}) {
  const events = (date: string) =>
    props.events
      .filter((e) => inDay(e, date))
      .sort(
        (a, b) =>
          Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start),
      );
  return (
    <div class="planning-agenda">
      <For each={props.dates}>
        {(date) => (
          <section class="planning-agenda-day">
            <header>
              <h3>
                {dateLabel(date, {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'long',
                })}
              </h3>
              <button class="text-button" onClick={() => props.add(date)}>
                + Подія
              </button>
            </header>
            <Show
              when={events(date).length}
              fallback={<p class="muted">Поки без подій</p>}
            >
              <For each={events(date)}>
                {(e) => (
                  <button class="planning-event" onClick={() => props.open(e)}>
                    <span class="planning-event-time">
                      {e.allDay
                        ? 'Увесь день'
                        : e.start.slice(0, 10) === date
                          ? e.start.slice(11)
                          : 'Триває'}
                      {e.recurrence ? ' ↻' : ''}
                    </span>
                    <span>
                      <strong>{e.title}</strong>
                      <small>
                        {props.assignee(e.assigneeId)}
                        {e.location ? ` · ${e.location}` : ''}
                      </small>
                      <Show when={e.notes}>
                        <span class="planning-event-notes">{e.notes}</span>
                      </Show>
                    </span>
                  </button>
                )}
              </For>
            </Show>
          </section>
        )}
      </For>
    </div>
  );
}
