import { useCallback, useEffect, useRef, useState } from 'react';
import { InAppNotification } from '../types';
import { api } from '../services/api';

interface UseNotificationStreamOptions {
  enabled: boolean;
  userId?: string;
  pharmacyId?: string;
  role?: string;
}

const SOUND_PREF_KEY = 'afya_notif_sound_enabled';
const SYNC_CHANNEL = 'afya_notifications_sync';

function playClinicalAlertChime(isCritical: boolean) {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const playTone = (freq: number, startOffset: number, duration: number, gainPeak: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainPeak, ctx.currentTime + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + startOffset);
      osc.stop(ctx.currentTime + startOffset + duration + 0.02);
    };

    if (isCritical) {
      playTone(880, 0, 0.16, 0.1);
      playTone(1174.66, 0.18, 0.22, 0.12);
    } else {
      playTone(783.99, 0, 0.14, 0.07);
      playTone(1046.5, 0.14, 0.16, 0.08);
    }

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 800);
  } catch {
    // Browser autoplay policy may block Web Audio until user interaction
  }
}

export function useNotificationStream({
  enabled,
  userId,
  pharmacyId,
  role,
}: UseNotificationStreamOptions) {
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [popupAlerts, setPopupAlerts] = useState<InAppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [actionableCount, setActionableCount] = useState<number>(0);
  const [overdueCount, setOverdueCount] = useState<number>(0);
  const [connected, setConnected] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem(SOUND_PREF_KEY);
      return stored === null ? true : stored === 'true';
    } catch {
      return true;
    }
  });

  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const seenIdsRef = useRef<Set<string>>(new Set());
  const initialLoadedRef = useRef<boolean>(false);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const applySummaryCounts = useCallback((list: InAppNotification[]) => {
    setUnreadCount(list.filter((n) => !n.read).length);
    setOverdueCount(list.filter((n) => n.lifecycle_status === 'OVERDUE').length);
    setActionableCount(
      list.filter(
        (n) =>
          !n.read &&
          n.lifecycle_status !== 'COMPLETED' &&
          n.lifecycle_status !== 'REJECTED'
      ).length
    );
    setPopupAlerts(
      list.filter(
        (n) =>
          !n.read &&
          !n.dismissed_at &&
          n.lifecycle_status !== 'COMPLETED' &&
          n.lifecycle_status !== 'REJECTED'
      )
    );
  }, []);

  const fetchCatchUp = useCallback(async () => {
    if (!enabled || !userId) return;
    try {
      const res = await api.getNotifications({ page: 1, pageSize: 50 });
      const items = res.notifications || [];
      for (const item of items) {
        seenIdsRef.current.add(item.id);
      }
      initialLoadedRef.current = true;
      setNotifications(items);
      setUnreadCount(res.unread_count ?? items.filter((n) => !n.read).length);
      setActionableCount(res.actionable_count ?? 0);
      setOverdueCount(res.overdue_count ?? 0);
      setPopupAlerts(
        res.popup_alerts ||
          items.filter(
            (n) =>
              !n.read &&
              !n.dismissed_at &&
              n.lifecycle_status !== 'COMPLETED' &&
              n.lifecycle_status !== 'REJECTED'
          )
      );
    } catch {
      // silent catch-up retry on next focus/reconnect
    }
  }, [enabled, userId]);

  const broadcastSync = useCallback((type: string, payload?: unknown) => {
    try {
      channelRef.current?.postMessage({ type, payload });
    } catch {
      // ignore BroadcastChannel failures
    }
  }, []);

  const toggleSound = useCallback(
    async (next?: boolean) => {
      const target = typeof next === 'boolean' ? next : !soundEnabledRef.current;
      setSoundEnabled(target);
      soundEnabledRef.current = target;
      try {
        localStorage.setItem(SOUND_PREF_KEY, String(target));
      } catch {
        // ignore
      }
      broadcastSync('sound_pref', { soundEnabled: target });
      try {
        await api.updateMyNotificationPreferences({ sound_enabled: target });
      } catch {
        // local preference remains active even if offline
      }
    },
    [broadcastSync]
  );

  const acknowledge = useCallback(
    async (notifId: string) => {
      const nowIso = new Date().toISOString();
      setNotifications((prev) => {
        const next = prev.map((n) =>
          n.id === notifId
            ? {
                ...n,
                read: true,
                read_at: n.read_at || nowIso,
                acknowledged_at: n.acknowledged_at || nowIso,
                lifecycle_status:
                  n.lifecycle_status === 'NEW' || n.lifecycle_status === 'OVERDUE'
                    ? ('READ' as const)
                    : n.lifecycle_status,
              }
            : n
        );
        applySummaryCounts(next);
        return next;
      });
      broadcastSync('acknowledge', { id: notifId });
      try {
        await api.acknowledgeNotification(notifId);
      } catch {
        fetchCatchUp();
      }
    },
    [applySummaryCounts, broadcastSync, fetchCatchUp]
  );

  const dismiss = useCallback(
    async (notifId: string) => {
      const nowIso = new Date().toISOString();
      setNotifications((prev) => {
        const next = prev.map((n) => (n.id === notifId ? { ...n, dismissed_at: nowIso } : n));
        applySummaryCounts(next);
        return next;
      });
      broadcastSync('dismiss', { id: notifId });
      try {
        await api.dismissInAppNotification(notifId);
      } catch {
        fetchCatchUp();
      }
    },
    [applySummaryCounts, broadcastSync, fetchCatchUp]
  );

  const markAllRead = useCallback(async () => {
    const nowIso = new Date().toISOString();
    setNotifications((prev) => {
      const next = prev.map((n) =>
        n.read
          ? n
          : {
              ...n,
              read: true,
              read_at: n.read_at || nowIso,
              acknowledged_at: n.acknowledged_at || nowIso,
              lifecycle_status: n.lifecycle_status === 'NEW' ? ('READ' as const) : n.lifecycle_status,
            }
      );
      applySummaryCounts(next);
      return next;
    });
    broadcastSync('read_all');
    try {
      await api.readAllNotifications();
    } catch {
      fetchCatchUp();
    }
  }, [applySummaryCounts, broadcastSync, fetchCatchUp]);

  // Initial preference + multi-tab BroadcastChannel setup
  useEffect(() => {
    if (!enabled || !userId) {
      setNotifications([]);
      setPopupAlerts([]);
      setUnreadCount(0);
      setConnected(false);
      return;
    }

    api
      .getMyNotificationPreferences()
      .then((res) => {
        if (typeof res?.preferences?.sound_enabled === 'boolean') {
          setSoundEnabled(res.preferences.sound_enabled);
          soundEnabledRef.current = res.preferences.sound_enabled;
          try {
            localStorage.setItem(SOUND_PREF_KEY, String(res.preferences.sound_enabled));
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {});

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel(SYNC_CHANNEL);
        channelRef.current = bc;
        bc.onmessage = (evt) => {
          const msg = evt.data || {};
          if (msg.type === 'sound_pref' && typeof msg.payload?.soundEnabled === 'boolean') {
            setSoundEnabled(msg.payload.soundEnabled);
            soundEnabledRef.current = msg.payload.soundEnabled;
          } else if (
            msg.type === 'acknowledge' ||
            msg.type === 'dismiss' ||
            msg.type === 'read_all' ||
            msg.type === 'incoming'
          ) {
            fetchCatchUp();
          }
        };
      } catch {
        // BroadcastChannel unsupported
      }
    }

    return () => {
      bc?.close();
      channelRef.current = null;
    };
  }, [enabled, userId, fetchCatchUp]);

  // SSE stream with exponential backoff reconnect + focus/online catch-up
  useEffect(() => {
    if (!enabled || !userId) return;

    let stopped = false;
    let es: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryDelayMs = 2000;

    fetchCatchUp();

    const connectStream = () => {
      if (stopped || typeof EventSource === 'undefined') return;
      try {
        es = new EventSource(api.getNotificationStreamUrl());

        es.addEventListener('connected', () => {
          retryDelayMs = 2000;
          setConnected(true);
          fetchCatchUp();
        });

        es.addEventListener('notification', (event: MessageEvent) => {
          try {
            const payload = JSON.parse(event.data || '{}');
            const notif: InAppNotification | undefined = payload?.notification;
            if (!notif?.id) return;

            const isNew = !seenIdsRef.current.has(notif.id);
            seenIdsRef.current.add(notif.id);

            setNotifications((prev) => {
              const filtered = prev.filter((n) => n.id !== notif.id);
              const next = [notif, ...filtered].slice(0, 80);
              applySummaryCounts(next);
              return next;
            });

            if (isNew && initialLoadedRef.current && soundEnabledRef.current && !document.hidden) {
              const prio = notif.priority_level || (notif.priority === 'urgent' ? 'CRITICAL' : 'HIGH');
              if (prio === 'CRITICAL' || prio === 'HIGH') {
                playClinicalAlertChime(prio === 'CRITICAL');
              }
            }
          } catch {
            fetchCatchUp();
          }
        });

        es.addEventListener('notification_updated', (event: MessageEvent) => {
          try {
            const payload = JSON.parse(event.data || '{}');
            const notif: InAppNotification | undefined = payload?.notification;
            if (!notif?.id) return;
            setNotifications((prev) => {
              const exists = prev.some((n) => n.id === notif.id);
              const next = exists ? prev.map((n) => (n.id === notif.id ? notif : n)) : [notif, ...prev];
              applySummaryCounts(next);
              return next;
            });
          } catch {
            fetchCatchUp();
          }
        });

        es.addEventListener('notification_dismissed', (event: MessageEvent) => {
          try {
            const payload = JSON.parse(event.data || '{}');
            const notif: InAppNotification | undefined = payload?.notification;
            if (!notif?.id) return;
            setNotifications((prev) => {
              const next = prev.map((n) => (n.id === notif.id ? notif : n));
              applySummaryCounts(next);
              return next;
            });
          } catch {
            fetchCatchUp();
          }
        });

        es.addEventListener('notifications_read_all', () => {
          fetchCatchUp();
        });

        es.onerror = () => {
          setConnected(false);
          es?.close();
          es = null;
          if (stopped) return;
          const wait = retryDelayMs;
          retryDelayMs = Math.min(30000, retryDelayMs * 2);
          if (retryTimer) clearTimeout(retryTimer);
          retryTimer = setTimeout(() => {
            fetchCatchUp();
            connectStream();
          }, wait);
        };
      } catch {
        setConnected(false);
      }
    };

    connectStream();

    const onWindowSync = () => fetchCatchUp();
    const fallbackPoll = setInterval(fetchCatchUp, 25000);
    window.addEventListener('focus', onWindowSync);
    window.addEventListener('online', onWindowSync);
    window.addEventListener('afya-notifications-updated', onWindowSync);

    return () => {
      stopped = true;
      setConnected(false);
      es?.close();
      if (retryTimer) clearTimeout(retryTimer);
      clearInterval(fallbackPoll);
      window.removeEventListener('focus', onWindowSync);
      window.removeEventListener('online', onWindowSync);
      window.removeEventListener('afya-notifications-updated', onWindowSync);
    };
  }, [enabled, userId, pharmacyId, role, fetchCatchUp, applySummaryCounts]);

  return {
    notifications,
    popupAlerts,
    unreadCount,
    actionableCount,
    overdueCount,
    connected,
    soundEnabled,
    toggleSound,
    acknowledge,
    dismiss,
    markAllRead,
    refresh: fetchCatchUp,
  };
}
