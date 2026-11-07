import { For, Show } from 'solid-js';
import type { Assignee } from '../../../../shared/planning/model';
export function AssigneeSelect(props: {
  members: Assignee[];
  value: string | null;
  change: (value: string | null) => void;
}) {
  return (
    <label>
      Для кого
      <select
        value={props.value ?? ''}
        onChange={(e) => props.change(e.currentTarget.value || null)}
      >
        <option value="">Уся сім’я</option>
        <Show
          when={props.value && !props.members.some((m) => m.id === props.value)}
        >
          <option value={props.value!}>Учасник без доступу</option>
        </Show>
        <For each={props.members}>
          {(m) => <option value={m.id}>{m.email}</option>}
        </For>
      </select>
    </label>
  );
}
