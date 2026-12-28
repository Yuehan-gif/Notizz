import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { t } from '@/lib/i18n';
import type { Note } from '@/store/useStore';
import { stripHtml } from '@/lib/utils';

const REMINDER_CHANNEL_ID = 'notizz-reminders';
let channelInitialized = false;

/**
 * Convert a string note UUID into a deterministic positive 31-bit integer
 * suitable for Android LocalNotifications IDs.
 */
export function noteIdToNotificationId(noteId: string): number {
  let hash = 0;
  for (let i = 0; i < noteId.length; i++) {
    hash = ((hash << 5) - hash + noteId.charCodeAt(i)) | 0;
  }
  return (Math.abs(hash) % 2147483000) + 1;
}

function buildSnippet(content: string): string {
  const bodyText = stripHtml(content).trim();
  if (!bodyText) return t('No content');
  return bodyText.length > 100 ? bodyText.slice(0, 100) + '…' : bodyText;
}

async function ensureReminderChannel(): Promise<void> {
  if (channelInitialized || !Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.createChannel({
      id: REMINDER_CHANNEL_ID,
      name: t('Reminders'),
      description: t('Reminders for your notes'),
      importance: 4,
      visibility: 1,
      vibration: true,
    });
    channelInitialized = true;
  } catch (error) {
    console.error('Failed to create notification channel:', error);
  }
}

/**
 * Request permission for showing notifications (native Android or browser).
 */
export async function requestNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  if (Capacitor.isNativePlatform()) {
    try {
      const current = await LocalNotifications.checkPermissions();
      if (current.display === 'granted') return true;
      const requested = await LocalNotifications.requestPermissions();
      return requested.display === 'granted';
    } catch (error) {
      console.error('Failed to request native notification permission:', error);
      return false;
    }
  }

  if (!('Notification' in window)) {
    return false;
  }
  if (Notification.permission === 'granted') {
    return true;
  }
  if (Notification.permission === 'denied') {
    return false;
  }
  const permission = await Notification.requestPermission();
  return permission === 'granted';
}

/**
 * Schedule an offline/local notification using Android LocalNotifications when
 * running as a Capacitor APK, or Service Worker TimestampTrigger on supported browsers.
 */
export async function scheduleNotification(note: Note): Promise<void> {
  if (
    typeof window === 'undefined' ||
    !note.reminder ||
    note.reminderFired ||
    note.isArchived ||
    note.reminder <= Date.now()
  ) {
    return;
  }

  const hasPermission = await requestNotificationPermission();
  if (!hasPermission) return;

  if (Capacitor.isNativePlatform()) {
    try {
      await ensureReminderChannel();
      await cancelNotification(note.id);

      await LocalNotifications.schedule({
        notifications: [
          {
            id: noteIdToNotificationId(note.id),
            title: note.title || t('Reminder'),
            body: buildSnippet(note.content),
            channelId: REMINDER_CHANNEL_ID,
            schedule: {
              at: new Date(note.reminder),
              allowWhileIdle: true,
            },
            extra: { noteId: note.id },
          },
        ],
      });
    } catch (error) {
      console.error('Failed to schedule native local notification:', error);
    }
    return;
  }

  // Check if PWA Service Worker is ready
  if (!('serviceWorker' in navigator)) return;

  try {
    const reg = await navigator.serviceWorker.ready;

    // Check if Notification Triggers are supported
    const supportsTriggers = 'showTrigger' in Notification.prototype || 'TimestampTrigger' in window;

    if (supportsTriggers) {
      await cancelNotification(note.id);

      await reg.showNotification(note.title || t('Reminder'), {
        body: buildSnippet(note.content),
        tag: `reminder-${note.id}`,
        icon: '/icon-192x192.png',
        badge: '/icon-192x192.png',
        vibrate: [100, 50, 100],
        data: { noteId: note.id },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        showTrigger: new (window as any).TimestampTrigger(note.reminder),
      } as NotificationOptions);
    }
  } catch (error) {
    console.error('Failed to schedule offline notification:', error);
  }
}

/**
 * Cancel a scheduled notification (native Android or Service Worker).
 */
export async function cancelNotification(noteId: string): Promise<void> {
  if (typeof window === 'undefined') return;

  if (Capacitor.isNativePlatform()) {
    try {
      await LocalNotifications.cancel({
        notifications: [{ id: noteIdToNotificationId(noteId) }],
      });
    } catch (error) {
      console.error('Failed to cancel native local notification:', error);
    }
    return;
  }

  if (!('serviceWorker' in navigator)) return;

  try {
    const reg = await navigator.serviceWorker.ready;
    const notifications = await reg.getNotifications({ tag: `reminder-${noteId}` });
    for (const n of notifications) {
      n.close();
    }
  } catch (error) {
    console.error('Failed to cancel offline notification:', error);
  }
}

/**
 * Listen for native notification taps and foreground deliveries on Capacitor.
 * Returns a cleanup function.
 */
export function initNativeNotificationListeners(handlers: {
  onOpenNote: (noteId: string) => void;
  onNotificationReceived?: (noteId: string) => void;
}): () => void {
  if (typeof window === 'undefined' || !Capacitor.isNativePlatform()) {
    return () => {};
  }

  let disposed = false;
  const removers: Array<() => Promise<void>> = [];

  void LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
    const noteId = action.notification.extra?.noteId;
    if (typeof noteId === 'string' && noteId) {
      handlers.onOpenNote(noteId);
    }
  }).then((handle) => {
    if (disposed) {
      void handle.remove();
    } else {
      removers.push(() => handle.remove());
    }
  });

  if (handlers.onNotificationReceived) {
    void LocalNotifications.addListener('localNotificationReceived', (notification) => {
      const noteId = notification.extra?.noteId;
      if (typeof noteId === 'string' && noteId) {
        handlers.onNotificationReceived?.(noteId);
      }
    }).then((handle) => {
      if (disposed) {
        void handle.remove();
      } else {
        removers.push(() => handle.remove());
      }
    });
  }

  return () => {
    disposed = true;
    for (const remove of removers) {
      void remove();
    }
  };
}
