import React, { useState, useEffect } from 'react';
import {
  Bell,
  CheckCircle2,
  Clock,
  Pill,
  Calendar,
  AlertCircle,
  Truck,
  Check,
} from 'lucide-react';
import { CustomerNotificationItem, UserSession } from '../../types';
import { api } from '../../services/api';

interface CustomerNotificationsViewProps {
  currentUser: UserSession;
  onNavigate: (tabId: string, options?: { rxMode?: 'upload' | 'history'; ticketId?: string; orderId?: string }) => void;
}

export const CustomerNotificationsView: React.FC<CustomerNotificationsViewProps> = ({
  currentUser,
  onNavigate,
}) => {
  const [notifications, setNotifications] = useState<CustomerNotificationItem[]>([]);

  useEffect(() => {
    loadNotifications();
  }, [currentUser.id]);

  const loadNotifications = async () => {
    try {
      const data = await api.getCustomerNotifications(currentUser.id);
      setNotifications(data);
    } catch (err) {
      console.error('Failed to load notifications:', err);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markCustomerNotificationRead('all');
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch (err) {
      console.error('Failed to mark read:', err);
    }
  };

  const getIcon = (type: CustomerNotificationItem['type']) => {
    switch (type) {
      case 'prescription':
        return <Pill className="w-4 h-4 text-purple-600" />;
      case 'order':
        return <Truck className="w-4 h-4 text-emerald-600" />;
      case 'consultation':
        return <Calendar className="w-4 h-4 text-indigo-600" />;
      case 'reminder':
        return <Clock className="w-4 h-4 text-amber-600" />;
      case 'alert':
        return <AlertCircle className="w-4 h-4 text-rose-600" />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Bell className="w-5 h-5 text-emerald-600" />
            Patient Notifications &amp; Alerts
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Real-time updates regarding your prescription quotations, dispensary dispatches, and appointment links.
          </p>
        </div>

        <button
          onClick={handleMarkAllRead}
          className="py-2 px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition-colors cursor-pointer flex items-center gap-1.5 self-start md:self-auto"
        >
          <Check className="w-4 h-4" />
          <span>Mark All as Read</span>
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs divide-y divide-slate-100 overflow-hidden">
        {notifications.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            No notifications at this time.
          </div>
        ) : (
          notifications.map((n: any) => {
            const isRead = n.is_read ?? n.read ?? false;
            return (
            <div
              key={n.id}
              onClick={() => {
                const targetTab = n.link_tab || (n.type === 'prescription' || n.category === 'prescription' ? 'prescriptions' : n.type === 'order' || n.category === 'order' ? 'orders' : 'home');
                if (targetTab === 'prescriptions') {
                  onNavigate('prescriptions', { rxMode: 'history', ticketId: n.reference_id });
                } else if (targetTab === 'orders') {
                  onNavigate('orders', { orderId: n.reference_id });
                } else {
                  onNavigate(targetTab);
                }
              }}
              className={`p-4 flex items-start gap-3.5 transition-colors cursor-pointer ${
                isRead ? 'bg-white hover:bg-slate-50' : 'bg-emerald-50/40 hover:bg-emerald-50/70'
              }`}
            >
              <div className="p-2 rounded-xl bg-slate-100 shrink-0 mt-0.5">
                {getIcon(n.type || n.category)}
              </div>

              <div className="flex-1 space-y-1">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900">{n.title}</h4>
                  <span className="text-[10px] text-slate-400">{new Date(n.created_at || n.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{n.message}</p>
              </div>

              {!isRead && (
                <div className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 mt-2" />
              )}
            </div>
            );
          })
        )}
      </div>
    </div>
  );
};
