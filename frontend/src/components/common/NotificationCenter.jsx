import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, Volume2 } from 'lucide-react';
import { notificationService } from '../../services/notificationService';
import { formatDateTime } from '../../utils/formatters';

export function NotificationCenter({ socket, onNotificationReceived }) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = useCallback(async () => {
    try {
      const data = await notificationService.listNotifications({ limit: 25 });
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // Ignore if role lacks notification permission
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!socket) return;
    const handleNew = ({ notification }) => {
      if (!notification) return;
      setNotifications((prev) => {
        if (prev.some((n) => n._id === notification._id)) return prev;
        return [{ ...notification, isRead: false }, ...prev].slice(0, 30);
      });
      setUnreadCount((c) => c + 1);
      onNotificationReceived?.(notification);
    };

    const handleReconnect = () => {
      loadNotifications();
    };

    socket.on('notification:new', handleNew);
    socket.on('connect', handleReconnect);
    return () => {
      socket.off('notification:new', handleNew);
      socket.off('connect', handleReconnect);
    };
  }, [socket, loadNotifications, onNotificationReceived]);

  const handleMarkRead = async (id) => {
    try {
      await notificationService.markRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // Ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // Ignore
    }
  };

  const requestBrowserNotifications = async () => {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
        aria-label="Notifications"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-96">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Live Notifications</h3>
                <p className="text-[11px] text-slate-500">{unreadCount} unread alert(s)</p>
              </div>
              <div className="flex items-center gap-1.5">
                {typeof Notification !== 'undefined' && Notification.permission === 'default' && (
                  <button
                    type="button"
                    onClick={requestBrowserNotifications}
                    className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-200"
                    title="Enable browser desktop alerts"
                  >
                    <Volume2 className="inline h-3 w-3 mr-1" />
                    Enable Alerts
                  </button>
                )}
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Read All
                  </button>
                )}
              </div>
            </div>

            <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="px-4 py-10 text-center text-xs text-slate-500">
                  No notifications yet. Live order &amp; kitchen alerts will appear here.
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n._id}
                    onClick={() => !n.isRead && handleMarkRead(n._id)}
                    className={`cursor-pointer px-4 py-3 transition-colors hover:bg-slate-50 ${
                      !n.isRead ? 'bg-indigo-50/50' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                      {!n.isRead && (
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-indigo-600" />
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">{n.message}</p>
                    <p className="mt-1 text-[10px] text-slate-400">
                      {formatDateTime(n.createdAt)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
