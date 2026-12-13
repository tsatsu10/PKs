import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => {
  const channels: Array<{ name: string; handlers: Array<{ filter: unknown; cb: () => void }>; statusCb?: (s: string) => void }> = [];
  const db = {
    channel: vi.fn((name: string) => {
      const ch = { name, handlers: [] as Array<{ filter: unknown; cb: () => void }>, statusCb: undefined as undefined | ((s: string) => void) };
      channels.push(ch);
      const api = {
        on: vi.fn((_type: string, filter: unknown, cb: () => void) => { ch.handlers.push({ filter, cb }); return api; }),
        subscribe: vi.fn((cb?: (s: string) => void) => { ch.statusCb = cb; return api; }),
        _ch: ch,
      };
      return api;
    }),
    removeChannel: vi.fn(() => Promise.resolve('ok')),
  };
  return { channels, db };
});
vi.mock('./client', () => ({ db: h.db }));

import { subscribeToNotifications } from './notificationsRealtime';

beforeEach(() => { h.channels.length = 0; vi.clearAllMocks(); });

describe('subscribeToNotifications', () => {
  it('registers the INSERT filter for the user and calls back on insert', () => {
    const cb = vi.fn();
    subscribeToNotifications('u1', cb);
    const ch = h.channels[0];
    expect(ch.name.startsWith('notifications:u1')).toBe(true);
    expect(ch.handlers[0].filter).toEqual({ event: 'INSERT', schema: 'public', table: 'notifications', filter: 'user_id=eq.u1' });
    ch.handlers[0].cb();
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('removes the channel on cleanup', () => {
    const unsubscribe = subscribeToNotifications('u1', vi.fn());
    const api = h.db.channel.mock.results[0].value;
    unsubscribe();
    expect(h.db.removeChannel).toHaveBeenCalledWith(api);
  });

  it('subscribes without a status callback, so channel errors cannot throw into the app', () => {
    subscribeToNotifications('u1', vi.fn());
    const api = h.db.channel.mock.results[0].value;
    expect(api.subscribe).toHaveBeenCalledTimes(1);
    expect(api.subscribe.mock.calls[0]).toHaveLength(0);
  });

  it('uses a fresh channel name per subscription so a re-mount never reuses a closing channel', () => {
    subscribeToNotifications('u1', vi.fn());
    subscribeToNotifications('u1', vi.fn());
    expect(h.channels[0].name).not.toBe(h.channels[1].name);
  });
});
