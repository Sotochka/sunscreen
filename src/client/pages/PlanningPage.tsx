import { useSearchParams } from '@solidjs/router';
import { createMemo, createResource, createSignal, For, Show } from 'solid-js';
import {
  date,
  day,
  shiftDay,
  today,
  visibleRange,
  type CalendarView,
  type Assignee,
  type PlanningData,
  type PlanningEvent,
  type Occurrence,
  type Goal,
} from '../../shared/planning/model';
import { api } from '../lib/api';
import { ErrorBox } from '../components/ui/ErrorBox';
import { Icon } from '../components/ui/Icon';
import { EventEditor } from '../modules/planning/components/EventEditor';
import { GoalEditor } from '../modules/planning/components/GoalEditor';
import {
  Agenda,
  dateLabel,
  MonthCalendar,
} from '../modules/planning/components/Calendar';
export function PlanningPage() {
  const [params, setParams] = useSearchParams();
  const view = (): CalendarView =>
    ['year', 'month', 'week'].includes(String(params.view))
      ? (params.view as CalendarView)
      : 'month';
  const anchor = () =>
    date.safeParse(params.date).success ? String(params.date) : today();
  const range = createMemo(() => visibleRange(anchor(), view()));
  const [selected, setSelected] = createSignal<string>();
  const selectedDate = () =>
    selected() && selected()! >= range().start && selected()! <= range().end
      ? selected()!
      : anchor();
  const [error, setError] = createSignal<unknown>();
  const [memberError, setMemberError] = createSignal<unknown>();
  const [members, { refetch: refreshMembers }] = createResource(async () => {
    setMemberError(undefined);
    try {
      return await api<Assignee[]>('/planning/members');
    } catch (e) {
      setMemberError(e);
      return [];
    }
  });
  const [data, { refetch }] = createResource(
    () => `${range().start}/${range().end}`,
    async (value) => {
      setError(undefined);
      try {
        const [start, end] = value.split('/');
        return await api<PlanningData>(`/planning?start=${start}&end=${end}`);
      } catch (e) {
        setError(e);
        return undefined;
      }
    },
  );
  const [assignee, setAssignee] = createSignal('all'),
    [hideCompleted, setHideCompleted] = createSignal(false);
  const matches = (id: string | null) =>
    assignee() === 'all' ||
    (assignee() === 'family' ? id === null : id === assignee());
  const events = () =>
    (data()?.occurrences ?? []).filter((e) => matches(e.assigneeId));
  const goals = () =>
    (data()?.goals ?? [])
      .filter(
        (g) => matches(g.assigneeId) && (!hideCompleted() || !g.completed),
      )
      .sort(
        (a, b) =>
          a.periodStart.localeCompare(b.periodStart) ||
          a.title.localeCompare(b.title),
      );
  const assigneeLabel = (id: string | null) =>
    id
      ? (members()?.find((m) => m.id === id)?.email ?? 'Учасник без доступу')
      : 'Уся сім’я';
  const unavailable = () => [
    ...new Set(
      [...(data()?.goals ?? []), ...(data()?.occurrences ?? [])]
        .map((e) => e.assigneeId)
        .filter(
          (id): id is string => !!id && !members()?.some((m) => m.id === id),
        ),
    ),
  ];
  const [eventEditor, setEventEditor] = createSignal<{
    date: string;
    event?: PlanningEvent;
    occurrence?: Occurrence;
  }>();
  const [goalEditor, setGoalEditor] = createSignal<{ goal?: Goal }>();
  const [opening, setOpening] = createSignal(false),
    [savingGoal, setSavingGoal] = createSignal<string>();
  async function openEvent(occurrence: Occurrence) {
    setOpening(true);
    setError(undefined);
    try {
      const event = await api<PlanningEvent>(
        `/planning/events/${occurrence.eventId}`,
      );
      if (event.version !== occurrence.version) {
        await refetch();
        throw new Error('Подія змінилася. Відкрийте її ще раз.');
      }
      setEventEditor({
        date: occurrence.start.slice(0, 10),
        event,
        occurrence,
      });
    } catch (e) {
      setError(e);
    } finally {
      setOpening(false);
    }
  }
  async function complete(goal: Goal, completed: boolean) {
    setSavingGoal(goal.id);
    try {
      await api(`/planning/goals/${goal.id}`, {
        method: 'PUT',
        body: { version: goal.version, data: { ...goal, completed } },
      });
      await refetch();
    } catch (e) {
      setError(e);
    } finally {
      setSavingGoal(undefined);
    }
  }
  function navigate(direction: number) {
    const d = day(anchor())
      .add(
        view() === 'year'
          ? { years: direction }
          : view() === 'month'
            ? { months: direction }
            : { weeks: direction },
      )
      .toString();
    if (date.safeParse(d).success) {
      setParams({ date: d, view: view() });
      setSelected(undefined);
    }
  }
  function choose(value: string) {
    setSelected(value);
    if (view() === 'year') setParams({ date: value, view: 'month' });
  }
  const saved = () => {
    setEventEditor(undefined);
    setGoalEditor(undefined);
    void refetch();
    void refreshMembers();
  };
  const title = () =>
    view() === 'year'
      ? String(day(anchor()).year)
      : view() === 'month'
        ? dateLabel(anchor(), { month: 'long', year: 'numeric' })
        : `${dateLabel(range().start)} — ${dateLabel(range().end)}`;
  return (
    <>
      <section class="page-heading">
        <div>
          <span class="eyebrow">НАШІ ПЛАНИ. НАШ СПІЛЬНИЙ ЧАС.</span>
          <h1>
            Планування<span class="accent-dot">.</span>
          </h1>
          <p>Важливі події та цілі для всієї сім’ї.</p>
        </div>
        <div class="planning-actions">
          <button class="button secondary" onClick={() => setGoalEditor({})}>
            + Ціль
          </button>
          <button
            class="button primary"
            onClick={() => setEventEditor({ date: selectedDate() })}
          >
            <Icon name="plus" /> Подія
          </button>
        </div>
      </section>
      <div class="planning-toolbar">
        <div class="planning-view" role="group" aria-label="Вигляд календаря">
          <For
            each={
              [
                ['year', 'Рік'],
                ['month', 'Місяць'],
                ['week', 'Тиждень'],
              ] as const
            }
          >
            {([value, label]) => (
              <button
                classList={{ active: view() === value }}
                aria-pressed={view() === value}
                onClick={() => setParams({ view: value, date: anchor() })}
              >
                {label}
              </button>
            )}
          </For>
        </div>
        <div class="planning-navigation">
          <button
            class="icon-button"
            aria-label="Попередній період"
            onClick={() => navigate(-1)}
          >
            ←
          </button>
          <h2 aria-live="polite">{title()}</h2>
          <button
            class="icon-button"
            aria-label="Наступний період"
            onClick={() => navigate(1)}
          >
            →
          </button>
          <button
            class="button secondary"
            onClick={() => {
              setParams({ date: today(), view: view() });
              setSelected(undefined);
            }}
          >
            Сьогодні
          </button>
        </div>
      </div>
      <div class="planning-filters">
        <label>
          Плани для
          <select
            value={assignee()}
            onChange={(e) => setAssignee(e.currentTarget.value)}
          >
            <option value="all">Усі</option>
            <option value="family">Уся сім’я</option>
            <For each={members()}>
              {(m) => <option value={m.id}>{m.email}</option>}
            </For>
            <For each={unavailable()}>
              {(id) => <option value={id}>Учасник без доступу</option>}
            </For>
          </select>
        </label>
        <span class="muted">Час за Києвом · Europe/Kyiv</span>
      </div>
      <ErrorBox error={error()} retry={() => void refetch()} />
      <ErrorBox error={memberError()} retry={() => void refreshMembers()} />
      <Show when={data.loading || opening()}>
        <p class="loading-line" role="status">
          Завантажуємо плани…
        </p>
      </Show>
      <div class="planning-layout" aria-busy={data.loading}>
        <div class="planning-calendar">
          <Show when={view() === 'year'}>
            <div class="planning-year">
              <For
                each={Array.from(
                  { length: 12 },
                  (_, i) =>
                    `${day(anchor()).year}-${String(i + 1).padStart(2, '0')}-01`,
                )}
              >
                {(month) => (
                  <section class="planning-year-month">
                    <button
                      class="planning-month-heading"
                      onClick={() => choose(month)}
                    >
                      {dateLabel(month, { month: 'long' })}
                    </button>
                    <MonthCalendar
                      compact
                      month={month}
                      events={events()}
                      choose={choose}
                    />
                  </section>
                )}
              </For>
            </div>
          </Show>
          <Show when={view() === 'month'}>
            <MonthCalendar
              month={anchor()}
              events={events()}
              selected={selectedDate()}
              choose={choose}
            />
            <section class="planning-selected">
              <Agenda
                dates={[selectedDate()]}
                events={events()}
                assignee={assigneeLabel}
                open={(e) => void openEvent(e)}
                add={(date) => setEventEditor({ date })}
              />
            </section>
          </Show>
          <Show when={view() === 'week'}>
            <Agenda
              dates={Array.from({ length: 7 }, (_, i) =>
                shiftDay(range().start, i),
              )}
              events={events()}
              assignee={assigneeLabel}
              open={(e) => void openEvent(e)}
              add={(date) => setEventEditor({ date })}
            />
          </Show>
        </div>
        <aside class="planning-goals">
          <header>
            <h2>Наші цілі</h2>
            <button class="text-button" onClick={() => setGoalEditor({})}>
              + Додати
            </button>
          </header>
          <label class="planning-check">
            <input
              type="checkbox"
              checked={hideCompleted()}
              onChange={(e) => setHideCompleted(e.currentTarget.checked)}
            />{' '}
            Сховати досягнуті
          </label>
          <Show
            when={goals().length}
            fallback={
              <p class="planning-goals-empty muted">
                {data.loading
                  ? 'Завантажуємо…'
                  : 'Поки немає цілей для цього періоду. Додайте те, до чого хочете йти разом.'}
              </p>
            }
          >
            <For each={['year', 'month', 'week'] as const}>
              {(period) => (
                <Show when={goals().some((g) => g.period === period)}>
                  <h3 class="planning-goal-group">
                    {
                      {
                        year: 'На рік',
                        month: 'На місяць',
                        week: 'На тиждень',
                      }[period]
                    }
                  </h3>
                  <For each={goals().filter((g) => g.period === period)}>
                    {(goal) => (
                      <article
                        class="planning-goal"
                        classList={{ completed: goal.completed }}
                      >
                        <input
                          type="checkbox"
                          checked={goal.completed}
                          disabled={savingGoal() === goal.id}
                          aria-label={`Досягнуто: ${goal.title}`}
                          onChange={(e) =>
                            (() => {
                              const checked = e.currentTarget.checked;
                              e.currentTarget.checked = goal.completed;
                              void complete(goal, checked);
                            })()
                          }
                        />
                        <button onClick={() => setGoalEditor({ goal })}>
                          <strong>{goal.title}</strong>
                          <small>
                            {period === 'year'
                              ? goal.periodStart.slice(0, 4)
                              : period === 'month'
                                ? dateLabel(goal.periodStart, {
                                    month: 'long',
                                    year: 'numeric',
                                  })
                                : `${dateLabel(goal.periodStart)} — ${dateLabel(shiftDay(goal.periodStart, 6))}`}
                          </small>
                          <small>{assigneeLabel(goal.assigneeId)}</small>
                          <Show when={goal.notes}>
                            <p>{goal.notes}</p>
                          </Show>
                        </button>
                      </article>
                    )}
                  </For>
                </Show>
              )}
            </For>
          </Show>
        </aside>
      </div>
      <Show when={eventEditor()} keyed>
        {(editor) => (
          <EventEditor
            {...editor}
            members={members() ?? []}
            close={() => setEventEditor(undefined)}
            saved={saved}
          />
        )}
      </Show>
      <Show when={goalEditor()} keyed>
        {(editor) => (
          <GoalEditor
            {...editor}
            date={anchor()}
            period={view()}
            members={members() ?? []}
            close={() => setGoalEditor(undefined)}
            saved={saved}
          />
        )}
      </Show>
    </>
  );
}
