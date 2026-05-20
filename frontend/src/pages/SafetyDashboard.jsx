import React, { useState, useEffect, useRef } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import {
    ShieldAlert, CheckCircle, Clock, Mail, Smartphone,
    MessageSquare, AlertTriangle, RefreshCw, X, Send, Bot, Check
} from 'lucide-react';
// Assuming HSEResolutionPanel is in the same directory or adjusted path
import HSEResolutionPanel from './HSEResolutionPanel';

const SEVERITY_CONFIG = {
    High: { bg: 'bg-red-50', border: 'border-red-200', badge: 'bg-red-100 text-red-700', dot: 'bg-red-500', icon: '🔴' },
    Medium: { bg: 'bg-amber-50', border: 'border-amber-200', badge: 'bg-amber-100 text-amber-700', dot: 'bg-amber-500', icon: '🟡' },
    Low: { bg: 'bg-blue-50', border: 'border-blue-100', badge: 'bg-blue-100 text-blue-700', dot: 'bg-blue-500', icon: '🔵' },
};

const CHANNEL_ICON = {
    email: <Mail size={11} />,
    sms: <Smartphone size={11} />,
    whatsapp: <MessageSquare size={11} />,
};

const SafetyDashboard = () => {
    const { user } = useAuth();
    const clientId = user?.client_id || user?.id || null;
    const [anomalies, setAnomalies] = useState([]);
    const [alertLogs, setAlertLogs] = useState([]);
    const [officers, setOfficers] = useState([]);
    const [robots, setRobots] = useState([]);
    const [filter, setFilter] = useState('All');
    const [sending, setSending] = useState(false);
    const [selectedAnomaly, setSelectedAnomaly] = useState(null);
    const [manualForm, setManualForm] = useState({ robot_id: '', severity: 'High', type: 'Manual Alert', description: '' });
    const [showManual, setShowManual] = useState(false);

    // Resolution State
    const [showResolution, setShowResolution] = useState(false);
    const [anomalyToResolve, setAnomalyToResolve] = useState(null);

    const pollRef = useRef(null);

    useEffect(() => {
        if (!clientId) return;
        fetchAll();
        pollRef.current = setInterval(fetchAll, 15000);
        return () => clearInterval(pollRef.current);
    }, [clientId]);

    const fetchAll = async () => {
        try {
            const [anom, logs, offs, robs] = await Promise.all([
                api.get(`/api/anomaly/client/${clientId}`),
                api.get(`/api/alerts/logs/${clientId}`),
                api.get(`/api/alerts/officers/${clientId}`),
                api.get('/api/robots/'),
            ]);
            setAnomalies(anom.data || []);
            setAlertLogs(logs.data || []);
            setOfficers(offs.data || []);
            const clientRobots = (robs.data || []).filter(r => r.client_id === clientId);
            setRobots(clientRobots);
        } catch (e) {
            console.error('SafetyDashboard fetch error:', e);
        }
    };

    const sendManualAlert = async () => {
        if (!manualForm.robot_id || !manualForm.description) return alert('Robot and description required');
        setSending(true);
        try {
            const { data } = await api.post('/api/alerts/trigger', {
                client_id: clientId,
                ...manualForm,
            });
            alert(`✅ Alert dispatched to ${data.officers_notified} officer(s)`);
            setShowManual(false);
            setManualForm({ robot_id: '', severity: 'High', type: 'Manual Alert', description: '' });
            fetchAll();
        } catch (e) {
            alert(e.response?.data?.detail || 'Failed to send alert');
        } finally { setSending(false); }
    };

    const handleReAlert = async (e, anomaly) => {
        e.stopPropagation();
        setSending(true);
        try {
            await api.post('/api/alerts/trigger', {
                client_id: clientId,
                robot_id: anomaly.robot_id,
                anomaly_id: anomaly.id,
                severity: anomaly.severity,
                type: anomaly.type,
                description: anomaly.description,
                image_url: anomaly.image_url,
            });
            alert(`✅ Alert resent to safety officers`);
            fetchAll();
        } catch (err) {
            alert('Failed to send alert');
        } finally { setSending(false); }
    };

    const filtered = filter === 'All' ? anomalies : anomalies.filter(a => a.severity === filter);

    const stats = {
        total: anomalies.length,
        high: anomalies.filter(a => a.severity === 'High').length,
        medium: anomalies.filter(a => a.severity === 'Medium').length,
        low: anomalies.filter(a => a.severity === 'Low').length,
        sent: alertLogs.filter(l => l.status === 'sent').length,
        failed: alertLogs.filter(l => l.status === 'failed').length,
    };

    return (
        <div className="min-h-screen bg-gray-50 p-6 space-y-5">

            {/* ── Header ── */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl font-black text-gray-900 tracking-tight">Safety Dashboard</h1>
                    <p className="text-xs text-gray-400 font-medium mt-0.5">Real-time anomaly monitoring & alert management</p>
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={fetchAll} className="p-2 rounded-lg hover:bg-gray-200 text-gray-400 hover:text-gray-700 transition-all">
                        <RefreshCw size={16} />
                    </button>
                    <button onClick={() => setShowManual(true)}
                        className="flex items-center gap-2 bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-xl text-sm font-bold transition-all">
                        <Send size={14} /> Send Alert
                    </button>
                </div>
            </div>

            {/* ── Stats row ── */}
            <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
                {[
                    { label: 'Total Anomalies', value: stats.total, color: 'text-gray-700', bg: 'bg-white' },
                    { label: 'High', value: stats.high, color: 'text-red-600', bg: 'bg-red-50' },
                    { label: 'Medium', value: stats.medium, color: 'text-amber-600', bg: 'bg-amber-50' },
                    { label: 'Low', value: stats.low, color: 'text-blue-600', bg: 'bg-blue-50' },
                    { label: 'Alerts Sent', value: stats.sent, color: 'text-green-600', bg: 'bg-green-50' },
                    { label: 'Failed', value: stats.failed, color: 'text-red-500', bg: 'bg-red-50' },
                ].map(s => (
                    <div key={s.label} className={`${s.bg} rounded-xl border border-gray-100 p-4 shadow-sm`}>
                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">{s.label}</p>
                        <p className={`text-2xl font-black mt-1 ${s.color}`}>{s.value}</p>
                    </div>
                ))}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">

                {/* ── Anomaly feed ── */}
                <div className="xl:col-span-2 space-y-3">
                    <div className="flex items-center justify-between">
                        <h2 className="text-sm font-bold text-gray-700">Anomaly Feed</h2>
                        <div className="flex items-center gap-1.5">
                            {['All', 'High', 'Medium', 'Low'].map(f => (
                                <button key={f} onClick={() => setFilter(f)}
                                    className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all
                                        ${filter === f ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 text-gray-500 hover:border-gray-400'}`}>
                                    {f}
                                </button>
                            ))}
                        </div>
                    </div>

                    {filtered.length === 0 ? (
                        <div className="bg-white rounded-xl border border-gray-200 py-16 text-center">
                            <ShieldAlert size={32} className="text-gray-200 mx-auto mb-3" />
                            <p className="text-sm font-semibold text-gray-400">No anomalies detected</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {filtered.map(ano => {
                                const cfg = SEVERITY_CONFIG[ano.severity] || SEVERITY_CONFIG.Low;
                                const log = alertLogs.find(l => l.anomaly_id === ano.id);
                                const isSelected = selectedAnomaly?.id === ano.id;
                                const isResolved = ano.status === 'resolved';

                                return (
                                    <div key={ano.id}
                                        onClick={() => setSelectedAnomaly(isSelected ? null : ano)}
                                        className={`bg-white border ${cfg.border} rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all duration-200 cursor-pointer ${isResolved ? 'opacity-75 grayscale-[0.5]' : ''}`}>
                                        <div className="p-4">
                                            <div className="flex items-center justify-between mb-3">
                                                <span className="bg-slate-900 text-white px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider">
                                                    {ano.type}
                                                </span>
                                                <div className="flex gap-2">
                                                    {isResolved && (
                                                        <span className="bg-emerald-100 text-emerald-700 px-2 py-1 rounded-lg text-[9px] font-black uppercase border border-emerald-200 flex items-center gap-1">
                                                            <Check size={10} /> Resolved
                                                        </span>
                                                    )}
                                                    <span className={`px-2 py-1 rounded-lg text-[9px] font-black uppercase border ${cfg.badge} ${cfg.border}`}>
                                                        {ano.severity}
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="space-y-1">
                                                <h4 className="font-black text-slate-800 text-sm uppercase flex items-center gap-2">
                                                    <Bot size={14} className="text-slate-400" />
                                                    {ano.robot_id}
                                                </h4>
                                                <p className="text-xs text-slate-500 leading-relaxed italic line-clamp-2">
                                                    "{ano.description}"
                                                </p>
                                            </div>

                                            {/* Action buttons show only when card is selected */}
                                            {isSelected && (
                                                <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2">
                                                    <button
                                                        onClick={(e) => handleReAlert(e, ano)}
                                                        disabled={sending || isResolved}
                                                        className="flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 rounded-lg text-xs font-bold transition-all disabled:opacity-50">
                                                        <Send size={12} /> {sending ? '...' : 'Re-Alert'}
                                                    </button>
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setAnomalyToResolve(ano);
                                                            setShowResolution(true);
                                                        }}
                                                        disabled={isResolved}
                                                        className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-all ${isResolved ? 'bg-gray-100 text-gray-400' : 'bg-emerald-600 hover:bg-emerald-700 text-white'}`}>
                                                        <CheckCircle size={12} /> {isResolved ? 'Resolved' : 'Resolve'}
                                                    </button>
                                                </div>
                                            )}

                                            <div className="mt-4 pt-3 border-t border-slate-50 flex items-center justify-between">
                                                <div className="flex items-center gap-2 text-[10px] text-slate-400 font-bold">
                                                    <Clock size={12} />
                                                    {new Date(ano.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                </div>

                                                <div className="flex items-center gap-1.5">
                                                    {log ? (
                                                        <span className={`flex items-center gap-1 text-[10px] font-bold ${log.status === 'sent' ? 'text-green-600' : 'text-red-500'}`}>
                                                            {log.status === 'sent' ? <CheckCircle size={10} /> : <AlertTriangle size={10} />}
                                                            {log.status === 'sent' ? 'NOTIFIED' : 'FAILED'}
                                                        </span>
                                                    ) : (
                                                        <span className="text-[10px] font-bold text-slate-300 uppercase">Alert Pending</span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {ano.image_url && (
                                            <div className="h-32 w-full bg-slate-100 overflow-hidden border-t border-slate-50">
                                                <img
                                                    src={ano.image_url}
                                                    alt="Anomaly context"
                                                    className="w-full h-full object-cover opacity-90 hover:opacity-100 transition-opacity"
                                                />
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* ── Right panel ── */}
                <div className="space-y-4">
                    <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
                        <h3 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-3">
                            Safety Officers — {officers.length}
                        </h3>
                        {officers.length === 0 ? (
                            <p className="text-xs text-gray-300 text-center py-4">No officers configured</p>
                        ) : officers.map(o => (
                            <div key={o.id} className="flex items-center justify-between py-2.5 border-b border-gray-50 last:border-0">
                                <div className="flex items-center gap-2.5">
                                    <div className="w-8 h-8 bg-slate-100 rounded-lg flex items-center justify-center text-slate-600 font-black text-xs">
                                        {o.name.charAt(0)}
                                    </div>
                                    <div>
                                        <p className="text-xs font-bold text-gray-800">{o.name}</p>
                                        <p className="text-[10px] text-gray-400">{o.role}</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1">
                                    {o.alert_email && <span className="p-1 bg-blue-50 text-blue-600 rounded-md">{CHANNEL_ICON.email}</span>}
                                    {o.alert_sms && <span className="p-1 bg-green-50 text-green-600 rounded-md">{CHANNEL_ICON.sms}</span>}
                                    {o.alert_whatsapp && <span className="p-1 bg-emerald-50 text-emerald-600 rounded-md">{CHANNEL_ICON.whatsapp}</span>}
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
                        <h3 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-3">Recent Alerts</h3>
                        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                            {alertLogs.length === 0 ? (
                                <p className="text-xs text-gray-300 text-center py-4">No alerts sent yet</p>
                            ) : alertLogs.slice(0, 20).map(log => (
                                <div key={log.id} className="flex items-start gap-2.5 py-2 border-b border-gray-50 last:border-0">
                                    <span className={`mt-0.5 ${log.status === 'sent' ? 'text-green-500' : 'text-red-400'}`}>
                                        {log.status === 'sent' ? <CheckCircle size={12} /> : <AlertTriangle size={12} />}
                                    </span>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-[10px] bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded font-bold">
                                                {log.channel?.toUpperCase()}
                                            </span>
                                            <span className="text-[11px] font-medium text-gray-700 truncate">{log.recipient}</span>
                                        </div>
                                        <p className="text-[10px] text-gray-400 mt-0.5 font-mono">
                                            {new Date(log.sent_at).toLocaleString()}
                                        </p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            {/* ── Manual alert modal ── */}
            {showManual && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl">
                        <div className="flex items-center justify-between mb-6">
                            <div>
                                <h2 className="text-base font-black text-gray-900 uppercase tracking-tight">Manual Safety Alert</h2>
                                <p className="text-xs text-gray-400 mt-0.5">Sends to all assigned safety officers</p>
                            </div>
                            <button onClick={() => setShowManual(false)} className="p-2 hover:bg-gray-100 rounded-xl text-gray-400"><X size={18} /></button>
                        </div>
                        <div className="space-y-4">
                            <div>
                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Robot</label>
                                <select value={manualForm.robot_id} onChange={e => setManualForm({ ...manualForm, robot_id: e.target.value })}
                                    className="mt-1.5 w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-red-400 bg-white">
                                    <option value="">Select robot…</option>
                                    {robots.map(r => <option key={r.id} value={r.id}>{r.name || r.id}</option>)}
                                </select>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Severity</label>
                                    <select value={manualForm.severity} onChange={e => setManualForm({ ...manualForm, severity: e.target.value })}
                                        className="mt-1.5 w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-red-400 bg-white">
                                        <option>High</option><option>Medium</option><option>Low</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Type</label>
                                    <select value={manualForm.type} onChange={e => setManualForm({ ...manualForm, type: e.target.value })}
                                        className="mt-1.5 w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-red-400 bg-white">
                                        <option>Manual Alert</option><option>Fire</option><option>Person Detected</option>
                                        <option>Smoke</option><option>Equipment Failure</option><option>Intrusion</option>
                                    </select>
                                </div>
                            </div>
                            <div>
                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Description</label>
                                <textarea value={manualForm.description} onChange={e => setManualForm({ ...manualForm, description: e.target.value })}
                                    placeholder="Describe the situation…" rows={3}
                                    className="mt-1.5 w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-red-400 resize-none" />
                            </div>
                            <button onClick={sendManualAlert} disabled={sending}
                                className="w-full py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50">
                                <Send size={14} /> {sending ? 'Sending…' : `Send Alert to ${officers.length} Officer(s)`}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── HSE Resolution Modal ── */}
            {showResolution && (
                <HSEResolutionPanel
                    anomaly={anomalyToResolve}
                    onResolved={() => {
                        setShowResolution(false);
                        setAnomalyToResolve(null);
                        fetchAll(); // Refresh logs and anomalies
                    }}
                    onCancel={() => {
                        setShowResolution(false);
                        setAnomalyToResolve(null);
                    }}
                />
            )}
        </div>
    );
};

export default SafetyDashboard;