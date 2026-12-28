import { defaultCache } from '@serwist/next/worker';
import type { PrecacheEntry, SerwistGlobalConfig } from 'serwist';
import { Serwist } from 'serwist';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: WorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: defaultCache,
});

serwist.addEventListeners();

// The project compiles with the DOM types, which do not know the worker side
interface WindowClient {
  postMessage(message: unknown): void;
  focus(): Promise<unknown>;
}
interface Clients {
  matchAll(options: { type: 'window'; includeUncontrolled: boolean }): Promise<WindowClient[]>;
  openWindow(url: string): Promise<unknown>;
}
interface NotificationClickEvent extends Event {
  notification: Notification;
  waitUntil(promise: Promise<unknown>): void;
}

self.addEventListener('notificationclick', (e) => {
  const event = e as NotificationClickEvent;
  event.notification.close();
  const noteId = event.notification.data?.noteId;
  if (!noteId) return;
  const { clients } = self as unknown as { clients: Clients };

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(([client]) => {
      if (!client) return clients.openWindow(`/?openNoteId=${noteId}`);
      client.postMessage({ type: 'OPEN_NOTE', noteId });
      return client.focus();
    }),
  );
});
