import { createSignal } from 'solid-js';

const [notice, setNotice] = createSignal('');
let noticeTimer: ReturnType<typeof setTimeout>;
function toast(message: string) {
  setNotice(message);
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => setNotice(''), 5000);
}

export { notice, toast };
