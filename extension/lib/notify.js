// notify.js -- tells you when Spider needs you or finished something: a
// Windows notification, and (if you set it up) a short alert on your phone
// through ntfy.sh. The phone alert never carries page details, only what
// kind of thing happened and the task number.
import { emit } from './records.js';

export async function notify(kind, title, message, settings, extra = {}) {
  const s = settings || {};
  if (s.notify === false) return null;
  const id = `spider-${kind}-${Date.now()}`;
  const quick = (p) => Promise.race([p, new Promise((r) => setTimeout(r, 3000))]);    // never hold Spider up
  try {
    await quick(chrome.notifications.create(id, { type: 'basic', iconUrl: chrome.runtime.getURL('icons/128.png'), title: String(title).slice(0, 80),
      message: String(message || '').slice(0, 250), priority: kind === 'waiting' ? 2 : 0, requireInteraction: kind === 'waiting' }));
  } catch (e) { /* this browser shows no notifications */ }
  let phone = false;
  if (s.phoneUrl && /^https?:\/\//.test(s.phoneUrl)) {
    const short = { waiting: 'Spider is waiting for your OK', done: 'Spider finished a task', failed: 'A Spider task did not finish', watch: 'A page you watch changed', loop: 'A Spider work loop ended' }[kind] || 'Spider';
    try {
      // Settings, Notifications: task details go to your phone only if you switched that on.
      const body = `${short}${extra.tid ? ' (' + extra.tid + ')' : ''}${s.phoneDetails === true ? `\n${String(title).slice(0, 80)}: ${String(message || '').slice(0, 300)}` : ''}`;
      await quick(fetch(s.phoneUrl, { method: 'POST', body, headers: { Title: 'Spider', Priority: kind === 'waiting' ? 'high' : 'default', Tags: 'spider' } }));
      phone = true;
    } catch (e) { /* no network */ }
  }
  emit('notify', { kind, title, message, phone });
  return { id, phone };
}
