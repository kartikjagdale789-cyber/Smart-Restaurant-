import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChefHat,
  Clock,
  Flame,
  LogOut,
  Maximize2,
  Play,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { NotificationCenter } from '../../components/common/NotificationCenter';
import { Badge } from '../../components/ui/Badge';
import { PageLoader } from '../../components/ui/Spinner';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { getStoredToken } from '../../services/api';
import { kitchenService } from '../../services/kitchenService';
import { createStaffSocket, playAlertChime } from '../../services/socketClient';
import { extractApiError } from '../../utils/formatters';
import { PERMISSIONS, hasUserPermission } from '../../utils/roles';

function formatElapsed(startDate, nowMs) {
  if (!startDate) return '00:00';
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(startDate).getTime()) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function KdsDisplayPage() {
  const { user, restaurant, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const canManageStations = hasUserPermission(user, PERMISSIONS.MANAGE_STATIONS);
  const canManagePriority = hasUserPermission(user, PERMISSIONS.MANAGE_PRIORITY);

  const [stations, setStations] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [selectedStationId, setSelectedStationId] = useState('');
  const [sectionFilter, setSectionFilter] = useState('ACTIVE');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [connected, setConnected] = useState(false);
  const [socket, setSocket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyTicketId, setBusyTicketId] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // 1-second tick for live clock and server-timestamped elapsed timers
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const loadStationsAndTickets = useCallback(async () => {
    try {
      const [stationRes, ticketList] = await Promise.all([
        kitchenService.listStations({ isActive: 'true' }),
        kitchenService.listTickets({
          stationId: selectedStationId || undefined,
          status: 'ALL',
        }),
      ]);
      setStations(stationRes.stations || []);
      setTickets(ticketList || []);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load Kitchen Display data.'));
    } finally {
      setLoading(false);
    }
  }, [selectedStationId, toast]);

  useEffect(() => {
    loadStationsAndTickets();
  }, [loadStationsAndTickets]);

  // Real-time Socket.IO connection & station subscription
  useEffect(() => {
    const token = getStoredToken();
    if (!token) return;

    const s = createStaffSocket(token);
    setSocket(s);

    const onConnect = () => {
      setConnected(true);
      loadStationsAndTickets();
    };
    const onDisconnect = () => setConnected(false);

    const onNewTicket = ({ ticket }) => {
      if (soundEnabled) playAlertChime('info');
      toast.info(`New ticket ${ticket.orderNumber} (${ticket.stationName})`, 'New KDS Ticket');
      loadStationsAndTickets();
    };

    const onPriorityOrDelay = ({ ticket }) => {
      if (soundEnabled) playAlertChime('urgent');
      toast.info(
        `Ticket ${ticket.orderNumber} (${ticket.stationName}) updated`,
        'Kitchen Alert'
      );
      loadStationsAndTickets();
    };

    const onSync = () => loadStationsAndTickets();

    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    s.on('kitchen:new-ticket', onNewTicket);
    s.on('kitchen:ticket-accepted', onSync);
    s.on('kitchen:ticket-started', onSync);
    s.on('kitchen:ticket-ready', onSync);
    s.on('kitchen:ticket-cancelled', onSync);
    s.on('kitchen:ticket-priority', onPriorityOrDelay);
    s.on('kitchen:ticket-delayed', onPriorityOrDelay);

    return () => {
      s.off('connect', onConnect);
      s.off('disconnect', onDisconnect);
      s.off('kitchen:new-ticket', onNewTicket);
      s.off('kitchen:ticket-accepted', onSync);
      s.off('kitchen:ticket-started', onSync);
      s.off('kitchen:ticket-ready', onSync);
      s.off('kitchen:ticket-cancelled', onSync);
      s.off('kitchen:ticket-priority', onPriorityOrDelay);
      s.off('kitchen:ticket-delayed', onPriorityOrDelay);
      s.disconnect();
    };
  }, [loadStationsAndTickets, soundEnabled, toast]);

  const handleStationChange = (stationId) => {
    setSelectedStationId(stationId);
    if (socket && stationId) {
      socket.emit('kitchen:subscribe-station', { stationId });
    }
  };

  const visibleTickets = useMemo(() => {
    return tickets.filter((t) => {
      if (selectedStationId && t.kitchenStationId !== selectedStationId) return false;
      const elapsedExceeded =
        t.status === 'PREPARING' &&
        t.startedAt &&
        nowMs - new Date(t.startedAt).getTime() >
          (t.estimatedPreparationTime || 15) * 60 * 1000;
      const isDelayed = t.isDelayed || elapsedExceeded;

      if (sectionFilter === 'ACTIVE') {
        return ['NEW', 'ACCEPTED', 'PREPARING'].includes(t.status);
      }
      if (sectionFilter === 'NEW') return t.status === 'NEW';
      if (sectionFilter === 'PREPARING') {
        return ['ACCEPTED', 'PREPARING'].includes(t.status);
      }
      if (sectionFilter === 'READY') return t.status === 'READY';
      if (sectionFilter === 'DELAYED') return isDelayed && t.status === 'PREPARING';
      return true;
    });
  }, [tickets, selectedStationId, sectionFilter, nowMs]);

  const counts = useMemo(() => {
    const relevant = selectedStationId
      ? tickets.filter((t) => t.kitchenStationId === selectedStationId)
      : tickets;
    return {
      newCount: relevant.filter((t) => t.status === 'NEW').length,
      prepCount: relevant.filter((t) => ['ACCEPTED', 'PREPARING'].includes(t.status)).length,
      readyCount: relevant.filter((t) => t.status === 'READY').length,
      delayedCount: relevant.filter(
        (t) =>
          t.status === 'PREPARING' &&
          (t.isDelayed ||
            (t.startedAt &&
              nowMs - new Date(t.startedAt).getTime() >
                (t.estimatedPreparationTime || 15) * 60 * 1000))
      ).length,
      pendingCount: relevant.filter((t) =>
        ['NEW', 'ACCEPTED', 'PREPARING'].includes(t.status)
      ).length,
    };
  }, [tickets, selectedStationId, nowMs]);

  const runTicketAction = async (ticketId, actionFn, successMsg) => {
    setBusyTicketId(ticketId);
    try {
      await actionFn(ticketId);
      toast.success(successMsg);
      await loadStationsAndTickets();
    } catch (err) {
      toast.error(extractApiError(err, 'Ticket update failed.'));
    } finally {
      setBusyTicketId('');
    }
  };

  const handlePriority = async (ticketId, priority) => {
    try {
      await kitchenService.updateTicketPriority(ticketId, priority);
      toast.success(`Priority set to ${priority}.`);
      await loadStationsAndTickets();
    } catch (err) {
      toast.error(extractApiError(err, 'Could not change priority.'));
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  };

  const activeStationObj = stations.find((s) => s._id === selectedStationId);
  const currentTimeStr = new Date(nowMs).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top KDS Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900/95 px-4 py-3 backdrop-blur-sm sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500 text-slate-950 shadow-md">
              <ChefHat className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-lg font-bold text-white sm:text-xl">
                  {restaurant?.name || 'RestaurantOS'} · KDS
                </h1>
                <Badge variant={connected ? 'emerald' : 'rose'}>
                  {connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                  {connected ? 'Connected' : 'Reconnecting'}
                </Badge>
              </div>
              <p className="text-xs text-slate-400">
                {activeStationObj
                  ? `Station: ${activeStationObj.name}`
                  : stations.length === 1
                  ? `Station: ${stations[0].name}`
                  : 'All Assigned Kitchen Stations'}{' '}
                · Pending Orders: <strong className="text-amber-400">{counts.pendingCount}</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 font-mono text-sm font-bold text-emerald-400">
              {currentTimeStr}
            </div>

            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                soundEnabled
                  ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300'
                  : 'border-slate-700 bg-slate-800 text-slate-400'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
              Sound {soundEnabled ? 'On' : 'Off'}
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-300 hover:bg-slate-700"
              title="Toggle Fullscreen"
            >
              <Maximize2 className="h-4 w-4" />
            </button>

            <div className="text-slate-900">
              <NotificationCenter socket={socket} />
            </div>

            {canManageStations && (
              <Link
                to="/staff/overview"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Staff Desk
              </Link>
            )}

            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/login', { replace: true });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </div>
        </div>

        {/* Station Filter & Section Tabs */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">
          <div className="flex flex-wrap gap-2">
            {[
              { key: 'ACTIVE', label: `All Active (${counts.pendingCount})` },
              { key: 'NEW', label: `New Orders (${counts.newCount})` },
              { key: 'PREPARING', label: `Preparing (${counts.prepCount})` },
              { key: 'READY', label: `Ready (${counts.readyCount})` },
              { key: 'DELAYED', label: `Delayed (${counts.delayedCount})` },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSectionFilter(tab.key)}
                className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                  sectionFilter === tab.key
                    ? tab.key === 'DELAYED'
                      ? 'bg-rose-600 text-white'
                      : 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {stations.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleStationChange('')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  selectedStationId === ''
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                All Stations
              </button>
              {stations.map((st) => (
                <button
                  key={st._id}
                  type="button"
                  onClick={() => handleStationChange(st._id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    selectedStationId === st._id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {st.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {/* Main Ticket Grid */}
      <main className="flex-1 p-4 sm:p-6">
        {loading ? (
          <div className="flex min-h-[50vh] items-center justify-center">
            <PageLoader label="Connecting to Kitchen Display..." />
          </div>
        ) : stations.length === 0 ? (
          <div className="mx-auto max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center">
            <ChefHat className="mx-auto mb-3 h-10 w-10 text-amber-400" />
            <h2 className="text-lg font-bold text-white">No Kitchen Station Assigned</h2>
            <p className="mt-1 text-sm text-slate-400">
              Ask your Restaurant Owner or Manager to assign your account to a kitchen station in
              Kitchen Station Management.
            </p>
          </div>
        ) : visibleTickets.length === 0 ? (
          <div className="flex min-h-[50vh] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 text-center p-10">
            <ChefHat className="mb-3 h-12 w-12 text-slate-600" />
            <h2 className="text-lg font-bold text-slate-300">All Caught Up!</h2>
            <p className="mt-1 text-sm text-slate-500">
              No kitchen tickets in this filter right now. New tickets appear instantaneously.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {visibleTickets.map((ticket) => {
              const timerRef = ticket.startedAt || ticket.createdAt;
              const elapsedStr = formatElapsed(timerRef, nowMs);
              const elapsedMins = Math.floor(
                Math.max(0, nowMs - new Date(timerRef).getTime()) / 60000
              );
              const isOverdue =
                ticket.status === 'PREPARING' &&
                (ticket.isDelayed || elapsedMins >= (ticket.estimatedPreparationTime || 15));

              const busy = busyTicketId === ticket._id;

              const borderClass =
                isOverdue
                  ? 'border-rose-500 ring-2 ring-rose-500/30'
                  : ticket.status === 'NEW'
                  ? 'border-amber-500 ring-1 ring-amber-500/30'
                  : ticket.status === 'READY'
                  ? 'border-emerald-500'
                  : 'border-sky-500';

              return (
                <div
                  key={ticket._id}
                  className={`flex flex-col justify-between rounded-2xl border-2 bg-slate-900 p-5 shadow-lg ${borderClass}`}
                >
                  <div className="space-y-4">
                    {/* Ticket Header */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-amber-400">
                          {ticket.stationName}
                        </p>
                        <h2 className="font-display text-xl font-extrabold text-white">
                          {ticket.orderNumber}
                        </h2>
                        <p className="text-sm font-semibold text-slate-300">
                          TABLE {ticket.tableNumber}
                        </p>
                      </div>

                      <div className="text-right space-y-1">
                        <div
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-base font-bold ${
                            isOverdue
                              ? 'bg-rose-600 text-white animate-pulse'
                              : ticket.status === 'PREPARING'
                              ? 'bg-sky-500/20 text-sky-300'
                              : 'bg-slate-800 text-slate-200'
                          }`}
                        >
                          <Clock className="h-4 w-4" />
                          {elapsedStr}
                        </div>
                        <p className="text-[11px] text-slate-400">
                          Est. {ticket.estimatedPreparationTime}m ·{' '}
                          {new Date(ticket.createdAt).toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                    </div>

                    {/* Priority + Status Strip */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            ticket.status === 'NEW'
                              ? 'amber'
                              : ticket.status === 'ACCEPTED'
                              ? 'indigo'
                              : ticket.status === 'PREPARING'
                              ? 'blue'
                              : ticket.status === 'READY'
                              ? 'emerald'
                              : 'rose'
                          }
                        >
                          {ticket.status}
                        </Badge>
                        {ticket.priority !== 'Normal' && (
                          <Badge variant={ticket.priority === 'Urgent' ? 'rose' : 'amber'}>
                            {ticket.priority}
                          </Badge>
                        )}
                      </div>

                      {canManagePriority &&
                        !['READY', 'CANCELLED'].includes(ticket.status) && (
                          <select
                            value={ticket.priority}
                            onChange={(e) => handlePriority(ticket._id, e.target.value)}
                            className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-xs font-semibold text-slate-200"
                          >
                            <option value="Normal">Normal</option>
                            <option value="High">High</option>
                            <option value="Urgent">Urgent</option>
                          </select>
                        )}
                    </div>

                    {isOverdue && (
                      <div className="flex items-center gap-2 rounded-xl bg-rose-500/20 border border-rose-500/40 px-3 py-2 text-xs font-bold text-rose-200">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                        DELAYED: Exceeded {ticket.estimatedPreparationTime} min target
                      </div>
                    )}

                    {/* Dish Items */}
                    <div className="divide-y divide-slate-800 rounded-xl bg-slate-950/70 p-3.5">
                      {ticket.items.map((item, idx) => (
                        <div key={idx} className="py-2.5 first:pt-0 last:pb-0">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-base font-bold text-white">
                              {item.quantity} × {item.name}
                            </p>
                            <span className="shrink-0 rounded bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-300">
                              {item.portionName}
                            </span>
                          </div>
                          {item.spiceLevel && (
                            <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-orange-300">
                              <Flame className="h-3.5 w-3.5" />
                              Spice: {item.spiceLevel}
                            </p>
                          )}
                          {item.customizations?.length > 0 && (
                            <p className="mt-1 text-xs text-sky-300">
                              {item.customizations
                                .map(
                                  (c) =>
                                    `${c.groupName}: ${c.selectedOptions
                                      .map((o) => o.label)
                                      .join(', ')}`
                                )
                                .join(' · ')}
                            </p>
                          )}
                          {item.specialInstructions && (
                            <p className="mt-1 rounded bg-amber-500/15 px-2 py-1 text-xs font-semibold text-amber-300">
                              Note: {item.specialInstructions}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>

                    {ticket.specialInstructions && (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs font-semibold text-amber-200">
                        Order Instructions: {ticket.specialInstructions}
                      </div>
                    )}
                  </div>

                  {/* Large Touch-Friendly Action Buttons */}
                  <div className="mt-5 grid grid-cols-1 gap-2.5 pt-3 border-t border-slate-800">
                    {ticket.status === 'NEW' && (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runTicketAction(
                              ticket._id,
                              kitchenService.acceptTicket,
                              `Accepted ${ticket.orderNumber}`
                            )
                          }
                          className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3.5 text-sm font-bold text-white hover:bg-indigo-500 active:scale-[0.99] disabled:opacity-60"
                        >
                          <Check className="h-4 w-4" />
                          Accept
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runTicketAction(
                              ticket._id,
                              kitchenService.startTicket,
                              `Started preparing ${ticket.orderNumber}`
                            )
                          }
                          className="flex items-center justify-center gap-2 rounded-xl bg-sky-600 py-3.5 text-sm font-bold text-white hover:bg-sky-500 active:scale-[0.99] disabled:opacity-60"
                        >
                          <Play className="h-4 w-4" />
                          Start Prep
                        </button>
                      </div>
                    )}

                    {ticket.status === 'ACCEPTED' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runTicketAction(
                            ticket._id,
                            kitchenService.startTicket,
                            `Started preparing ${ticket.orderNumber}`
                          )
                        }
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 py-3.5 text-sm font-bold text-white hover:bg-sky-500 active:scale-[0.99] disabled:opacity-60"
                      >
                        <Play className="h-4 w-4" />
                        Start Preparing
                      </button>
                    )}

                    {['ACCEPTED', 'PREPARING'].includes(ticket.status) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runTicketAction(
                            ticket._id,
                            kitchenService.markTicketReady,
                            `${ticket.orderNumber} marked READY!`
                          )
                        }
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-sm font-bold text-white hover:bg-emerald-500 active:scale-[0.99] disabled:opacity-60"
                      >
                        <Check className="h-5 w-5" />
                        Mark Ready
                      </button>
                    )}

                    {canManageStations &&
                      ['NEW', 'ACCEPTED', 'PREPARING'].includes(ticket.status) && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runTicketAction(
                              ticket._id,
                              kitchenService.cancelTicket,
                              `Ticket ${ticket.orderNumber} cancelled.`
                            )
                          }
                          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/15 disabled:opacity-60"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel Ticket
                        </button>
                      )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
