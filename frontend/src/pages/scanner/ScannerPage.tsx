import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, CheckCircle2, XCircle, AlertTriangle, QrCode, Search, Users } from 'lucide-react';
import { api, extractErrorMessage } from '../../services/api';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { Navbar } from '../../components/Navbar';

interface ScanResult {
  valid: boolean;
  status: string;
  message: string;
  ticket?: {
    ticket_code: string;
    attendee_name: string;
    attendee_email: string;
    ticket_type_name: string;
    seat_code?: string;
    booking_reference: string;
    event_title: string;
    checked_in_at?: string;
  };
}

export function ScannerPage() {
  const { socket } = useSocket();
  const toast = useToast();
  const [events, setEvents] = useState<Array<{ id: number; title: string; venue_name: string; city: string; total_tickets: number; checked_in_count: number }>>([]);
  const [selectedEventId, setSelectedEventId] = useState<number>(0);
  const [manualCode, setManualCode] = useState('');
  const [gateName, setGateName] = useState('Main Gate A');
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [recentCheckIns, setRecentCheckIns] = useState<Array<Record<string, unknown>>>([]);
  const [stats, setStats] = useState<{ total_tickets: number; checked_in: number; remaining: number }>({ total_tickets: 0, checked_in: 0, remaining: 0 });
  const qrRef = useRef<Html5Qrcode | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    api.get('/tickets/scanner/events')
      .then(({ data }) => {
        const list = data.data.events || [];
        setEvents(list);
        if (list.length > 0) setSelectedEventId(list[0].id);
      })
      .catch((err) => toast.error(extractErrorMessage(err)));
  }, [toast]);

  const loadCheckIns = useCallback(async (evId: number) => {
    if (!evId) return;
    try {
      const { data } = await api.get(`/tickets/scanner/events/${evId}/check-ins`);
      setRecentCheckIns(data.data.check_ins || []);
      setStats(data.data.stats || { total_tickets: 0, checked_in: 0, remaining: 0 });
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadCheckIns(selectedEventId);
    if (!socket || !selectedEventId) return;
    socket.emit('join:event:ops', selectedEventId);
    const onCheckIn = () => loadCheckIns(selectedEventId);
    socket.on('checkin:new', onCheckIn);
    return () => {
      socket.off('checkin:new', onCheckIn);
    };
  }, [selectedEventId, socket, loadCheckIns]);

  const handleCheckIn = useCallback(async (code: string) => {
    if (!code.trim() || busyRef.current) return;
    busyRef.current = true;
    try {
      const { data } = await api.post('/tickets/check-in', {
        code: code.trim(),
        event_id: selectedEventId || undefined,
        gate_name: gateName,
      });
      setResult({ valid: true, status: 'checked_in', message: data.message, ticket: data.data.ticket });
      toast.success('Ticket checked in!');
      loadCheckIns(selectedEventId);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string; data?: ScanResult } } };
      const payload = axiosErr.response?.data;
      setResult({
        valid: false,
        status: payload?.data?.status || 'invalid',
        message: payload?.message || extractErrorMessage(err),
        ticket: payload?.data?.ticket,
      });
      toast.error(payload?.message || 'Invalid ticket');
    } finally {
      setTimeout(() => { busyRef.current = false; }, 1200);
    }
  }, [selectedEventId, gateName, toast, loadCheckIns]);

  const startCamera = async () => {
    try {
      const instance = new Html5Qrcode('qr-reader');
      qrRef.current = instance;
      await instance.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          handleCheckIn(decodedText);
        },
        () => {}
      );
      setScanning(true);
    } catch {
      toast.error('Camera unavailable or permission denied. Use manual ticket code entry below.');
    }
  };

  const stopCamera = async () => {
    try {
      if (qrRef.current?.isScanning) {
        await qrRef.current.stop();
      }
      qrRef.current?.clear();
    } catch {
      // ignore
    }
    setScanning(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120]">
      <Navbar />
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
              <QrCode className="h-4 w-4" /> Gate Staff Scanner Console
            </p>
            <h1 className="mt-1 font-display text-3xl font-extrabold text-slate-900 dark:text-white">
              QR Ticket Check-In
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(Number(e.target.value))}
              className="input-field w-auto min-w-[240px]"
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>{ev.title} ({ev.city})</option>
              ))}
            </select>
            <input value={gateName} onChange={(e) => setGateName(e.target.value)} className="input-field w-36" placeholder="Gate name" />
          </div>
        </div>

        {/* Live Stats */}
        <div className="mb-6 grid grid-cols-3 gap-4">
          <div className="card-elevated p-4 text-center">
            <p className="text-xs font-semibold uppercase text-slate-400">Total Tickets</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">{stats.total_tickets || 0}</p>
          </div>
          <div className="card-elevated p-4 text-center">
            <p className="text-xs font-semibold uppercase text-emerald-600">Checked In</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-600">{stats.checked_in || 0}</p>
          </div>
          <div className="card-elevated p-4 text-center">
            <p className="text-xs font-semibold uppercase text-indigo-600">Remaining</p>
            <p className="mt-1 text-2xl font-extrabold text-indigo-700 dark:text-indigo-400">{stats.remaining || 0}</p>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Scanner & Manual Entry */}
          <div className="space-y-5 lg:col-span-6">
            <div className="card-elevated p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Camera QR Scanner</h2>
                {scanning ? (
                  <button onClick={stopCamera} className="btn-secondary border-red-200 py-1.5 text-xs text-red-600">
                    <CameraOff className="h-4 w-4" /> Stop Camera
                  </button>
                ) : (
                  <button onClick={startCamera} className="btn-primary py-1.5 text-xs">
                    <Camera className="h-4 w-4" /> Start Camera
                  </button>
                )}
              </div>
              <div id="qr-reader" className="mx-auto min-h-[240px] w-full overflow-hidden rounded-2xl bg-slate-950/90" />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCheckIn(manualCode);
                setManualCode('');
              }}
              className="card-elevated p-5"
            >
              <label className="label-text">Manual Ticket ID / QR Code Entry</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="e.g. TKT-A1B2C3D4E5"
                    className="input-field pl-10 font-mono"
                  />
                </div>
                <button type="submit" className="btn-primary">Verify & Check In</button>
              </div>
            </form>

            {/* Verification Result */}
            {result && (
              <div
                className={`rounded-2xl border-2 p-5 shadow-md ${
                  result.valid
                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/15'
                    : result.status === 'already_used'
                    ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/15'
                    : 'border-red-500 bg-red-50 dark:bg-red-500/15'
                }`}
              >
                <div className="flex items-start gap-3">
                  {result.valid ? (
                    <CheckCircle2 className="h-8 w-8 shrink-0 text-emerald-600" />
                  ) : result.status === 'already_used' ? (
                    <AlertTriangle className="h-8 w-8 shrink-0 text-amber-600" />
                  ) : (
                    <XCircle className="h-8 w-8 shrink-0 text-red-600" />
                  )}
                  <div>
                    <p className="text-lg font-extrabold text-slate-900 dark:text-white">
                      {result.valid ? 'VALID — CHECKED IN' : result.status === 'already_used' ? 'ALREADY USED' : 'INVALID TICKET'}
                    </p>
                    <p className="text-sm text-slate-700 dark:text-slate-200">{result.message}</p>
                    {result.ticket && (
                      <div className="mt-3 space-y-1 text-xs text-slate-700 dark:text-slate-200">
                        <p><strong>Attendee:</strong> {result.ticket.attendee_name}</p>
                        <p><strong>Ticket:</strong> {result.ticket.ticket_code} ({result.ticket.ticket_type_name})</p>
                        {result.ticket.seat_code && <p><strong>Seat:</strong> {result.ticket.seat_code}</p>}
                        <p><strong>Booking Ref:</strong> {result.ticket.booking_reference}</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Live Check-in Log */}
          <div className="card-elevated p-5 lg:col-span-6">
            <div className="mb-4 flex items-center gap-2">
              <Users className="h-5 w-5 text-indigo-700 dark:text-indigo-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Live Check-In Activity</h2>
            </div>
            {recentCheckIns.length === 0 ? (
              <p className="py-16 text-center text-sm text-slate-500">No attendees checked in yet for this event.</p>
            ) : (
              <div className="max-h-[520px] space-y-2.5 overflow-y-auto pr-1">
                {recentCheckIns.map((ci, idx) => (
                  <div key={idx} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-800/50">
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{String(ci.attendee_name)}</p>
                      <p className="font-mono text-slate-500">{String(ci.ticket_code)} • {String(ci.ticket_type_name)}{ci.seat_code ? ` • Seat ${ci.seat_code}` : ''}</p>
                    </div>
                    <div className="text-right text-slate-500">
                      <p className="font-semibold text-emerald-600">{String(ci.gate_name)}</p>
                      <p>{new Date(String(ci.checked_in_at)).toLocaleTimeString()}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
