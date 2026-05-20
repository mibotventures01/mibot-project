import React, { useState, useEffect, useRef } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import {
    ShieldAlert, CheckCircle, AlertTriangle, Clock, Mail,
    Smartphone, MessageSquare, RefreshCw, X, Send, Plus,
    Edit3, Trash2, Settings, Eye, EyeOff, Shield, Activity, Bot, Save,
    User, Flame, Wind, Zap, Lock, Camera, HelpCircle, Filter, Bell,
    LayoutList, Table2, TrendingUp, ChevronRight
} from 'lucide-react';

// ── Base URL helper ───────────────────────────────────────────────────────────
const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const resolveImageUrl = (path) => {
    if (!path) return null;
    if (path.startsWith('http') || path.startsWith('data:')) return path;
    let clean = path.replace(/\\/g, '/');
    if (clean.startsWith('.')) clean = clean.substring(1);
    if (!clean.startsWith('/')) clean = '/' + clean;
    return `${BASE_URL}${clean}`;
};

// ── Anomaly type definitions ──────────────────────────────────────────────────
const ANOMALY_TYPES = {
    'person': { label: 'Person Detected', icon: <User size={11} />, color: 'bg-violet-100 text-violet-700 border-violet-200' },
    'person detected': { label: 'Person Detected', icon: <User size={11} />, color: 'bg-violet-100 text-violet-700 border-violet-200' },
    'intrusion': { label: 'Intrusion', icon: <Lock size={11} />, color: 'bg-red-100    text-red-700    border-red-200' },
    'fire': { label: 'Fire', icon: <Flame size={11} />, color: 'bg-orange-100 text-orange-700 border-orange-200' },
    'smoke': { label: 'Smoke', icon: <Wind size={11} />, color: 'bg-gray-100   text-gray-700   border-gray-200' },
    'equipment failure': { label: 'Equip. Failure', icon: <Zap size={11} />, color: 'bg-yellow-100 text-yellow-700 border-yellow-200' },
    'manual alert': { label: 'Manual Alert', icon: <Bell size={11} />, color: 'bg-blue-100   text-blue-700   border-blue-200' },
    'motion': { label: 'Motion', icon: <Activity size={11} />, color: 'bg-teal-100   text-teal-700   border-teal-200' },
};

const getAnomalyType = (type = '') => {
    const key = type.toLowerCase();
    return ANOMALY_TYPES[key] || {
        label: type || 'Unknown',
        icon: <HelpCircle size={11} />,
        color: 'bg-slate-100 text-slate-600 border-slate-200',
    };
};

// ── SMTP preset configs ───────────────────────────────────────────────────────
const SMTP_PRESETS = {
    gmail: { host: 'smtp.gmail.com', port: 587, label: 'Gmail', hint: 'Use App Password (not login password)' },
    outlook: { host: 'smtp.office365.com', port: 587, label: 'Outlook/Office365', hint: 'Use your Microsoft account password' },
    yahoo: { host: 'smtp.mail.yahoo.com', port: 587, label: 'Yahoo Mail', hint: 'Use App Password from Yahoo Security' },
    zoho: { host: 'smtp.zoho.com', port: 587, label: 'Zoho Mail', hint: 'Use your Zoho password' },
    custom: { host: '', port: 587, label: 'Custom SMTP', hint: 'Enter your mail server details' },
};

const CHANNEL_ICON = {
    email: <Mail size={11} />,
    sms: <Smartphone size={11} />,
    whatsapp: <MessageSquare size={11} />,
};

// ── FIXED: Severity config — single source of truth ──────────────────────────
const SEVERITY_CONFIG = {
    High: { bg: 'bg-red-50', border: 'border-red-200', badge: 'bg-red-100   text-red-700', dot: 'bg-red-500', ring: 'ring-red-200', text: 'text-red-600', label: 'High' },
    Medium: { bg: 'bg-amber-50', border: 'border-amber-200', badge: 'bg-amber-100 text-amber-700', dot: 'bg-amber-500', ring: 'ring-amber-200', text: 'text-amber-600', label: 'Medium' },
    Low: { bg: 'bg-blue-50', border: 'border-blue-100', badge: 'bg-blue-100  text-blue-700', dot: 'bg-blue-500', ring: 'ring-blue-100', text: 'text-blue-600', label: 'Low' },
};

// ── Normalise severity so mixed-case from DB always maps correctly ────────────
const normaliseSeverity = (raw = '') => {
    const s = String(raw).trim();
    const cap = s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
    return ['High', 'Medium', 'Low'].includes(cap) ? cap : 'Low';
};

// ── Email Config Panel ────────────────────────────────────────────────────────
const EmailConfigPanel = ({ clientId, onClose }) => {
    const [preset, setPreset] = useState('gmail');
    const [saving, setSaving] = useState(false);
    const [testing, setTesting] = useState(false);
    const [testEmail, setTestEmail] = useState('');
    const [showPass, setShowPass] = useState(false);
    const [cfg, setCfg] = useState({
        smtp_host: 'smtp.gmail.com', smtp_port: 587,
        smtp_user: '', smtp_pass: '', sender_name: 'Safety Alert',
        use_tls: true,
        twilio_sid: '', twilio_token: '', twilio_from: '', twilio_wa_from: '',
    });

    useEffect(() => {
        if (!clientId) return;
        api.get(`/api/alerts/email-config/${clientId}`)
            .then(r => {
                setCfg(prev => ({ ...prev, ...r.data, smtp_pass: '' }));
                const matched = Object.entries(SMTP_PRESETS).find(([, v]) => v.host === r.data.smtp_host);
                setPreset(matched ? matched[0] : 'custom');
            })
            .catch(() => { });
    }, [clientId]);

    const applyPreset = (key) => {
        setPreset(key);
        const p = SMTP_PRESETS[key];
        setCfg(prev => ({ ...prev, smtp_host: p.host, smtp_port: p.port }));
    };

    const save = async () => {
        setSaving(true);
        try {
            await api.post(`/api/alerts/email-config?client_id=${clientId}`, cfg);
            alert('✅ Configuration saved');
        } catch (e) {
            alert(e.response?.data?.detail || 'Failed to save');
        } finally { setSaving(false); }
    };

    const testConfig = async () => {
        if (!testEmail) return alert('Enter a test recipient email');
        setTesting(true);
        try {
            await api.post(`/api/alerts/email-config/test/${clientId}?test_recipient=${encodeURIComponent(testEmail)}`);
            alert('✅ Test email sent! Check your inbox.');
        } catch (e) {
            alert(e.response?.data?.detail || 'Test failed');
        } finally { setTesting(false); }
    };

    return (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden">
                <div className="flex items-center justify-between px-8 py-6 border-b border-slate-100">
                    <div>
                        <h2 className="text-base font-black text-slate-900 uppercase tracking-tight">Alert Settings</h2>
                        <p className="text-[10px] text-slate-400 font-medium mt-0.5">Configure email & SMS delivery</p>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 transition-colors"><X size={18} /></button>
                </div>
                <div className="px-8 py-6 space-y-6 max-h-[70vh] overflow-y-auto">
                    <div>
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Email Provider</label>
                        <div className="grid grid-cols-3 gap-2">
                            {Object.entries(SMTP_PRESETS).map(([key, p]) => (
                                <button key={key} onClick={() => applyPreset(key)}
                                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all ${preset === key ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300'}`}>
                                    {p.label}
                                </button>
                            ))}
                        </div>
                        {preset && SMTP_PRESETS[preset]?.hint && (
                            <p className="text-[10px] text-amber-600 bg-amber-50 rounded-xl px-3 py-2 mt-2">
                                💡 {SMTP_PRESETS[preset].hint}
                            </p>
                        )}
                    </div>
                    <div className="space-y-3">
                        <div className="grid grid-cols-3 gap-3">
                            <div className="col-span-2">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">SMTP Host</label>
                                <input value={cfg.smtp_host} onChange={e => setCfg({ ...cfg, smtp_host: e.target.value })}
                                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-blue-400" />
                            </div>
                            <div>
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">Port</label>
                                <input type="number" value={cfg.smtp_port} onChange={e => setCfg({ ...cfg, smtp_port: parseInt(e.target.value) })}
                                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-blue-400" />
                            </div>
                        </div>
                        <div>
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">Email Address</label>
                            <input value={cfg.smtp_user} onChange={e => setCfg({ ...cfg, smtp_user: e.target.value })}
                                placeholder="your@email.com"
                                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-blue-400" />
                        </div>
                        <div>
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">Password / App Password</label>
                            <div className="relative">
                                <input type={showPass ? 'text' : 'password'} value={cfg.smtp_pass}
                                    onChange={e => setCfg({ ...cfg, smtp_pass: e.target.value })}
                                    placeholder="Leave blank to keep existing"
                                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 pr-10 text-sm outline-none focus:border-blue-400" />
                                <button onClick={() => setShowPass(!showPass)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                                    {showPass ? <EyeOff size={14} /> : <Eye size={14} />}
                                </button>
                            </div>
                        </div>
                        <div>
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">Sender Name</label>
                            <input value={cfg.sender_name} onChange={e => setCfg({ ...cfg, sender_name: e.target.value })}
                                placeholder="Safety Alert"
                                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-blue-400" />
                        </div>
                        <label className="flex items-center gap-3 cursor-pointer">
                            <input type="checkbox" checked={cfg.use_tls} onChange={e => setCfg({ ...cfg, use_tls: e.target.checked })} className="w-4 h-4 rounded" />
                            <span className="text-sm font-medium text-slate-700">Use TLS (recommended)</span>
                        </label>
                    </div>
                    <div className="border-t border-slate-100 pt-5">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Send Test Email</label>
                        <div className="flex gap-2">
                            <input value={testEmail} onChange={e => setTestEmail(e.target.value)} placeholder="recipient@email.com"
                                className="flex-1 border border-slate-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-blue-400" />
                            <button onClick={testConfig} disabled={testing}
                                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold transition-all disabled:opacity-50 whitespace-nowrap">
                                {testing ? 'Sending…' : 'Test'}
                            </button>
                        </div>
                    </div>
                </div>
                <div className="px-8 py-5 border-t border-slate-100 flex justify-end gap-3">
                    <button onClick={onClose} className="px-5 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-100 rounded-xl transition-all">Cancel</button>
                    <button onClick={save} disabled={saving}
                        className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold transition-all disabled:opacity-50">
                        <Save size={14} /> {saving ? 'Saving…' : 'Save Settings'}
                    </button>
                </div>
            </div>
        </div>
    );
};

// ── Officer Panel ─────────────────────────────────────────────────────────────
const OfficerPanel = ({ clientId, onClose }) => {
    const [officers, setOfficers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [editingId, setEditingId] = useState(undefined);
    const BLANK = {
        client_id: clientId, name: '', role: 'Safety Officer',
        email: '', phone: '', whatsapp: '',
        alert_email: true, alert_sms: false, alert_whatsapp: false,
        min_severity: 'Low',
    };
    const [form, setForm] = useState(BLANK);

    const load = async () => {
        setLoading(true);
        try { const r = await api.get(`/api/alerts/officers/${clientId}`); setOfficers(r.data || []); }
        catch (e) { console.error(e); }
        finally { setLoading(false); }
    };
    useEffect(() => { load(); }, [clientId]);

    const startEdit = (o) => { setEditingId(o.id); setForm({ ...o, client_id: clientId }); };
    const startNew = () => { setEditingId(null); setForm({ ...BLANK, client_id: clientId }); };
    const cancelEdit = () => { setEditingId(undefined); setForm(BLANK); };

    const save = async () => {
        if (!form.name) return alert('Name is required');
        if (form.alert_email && !form.email) return alert('Email required when email alerts enabled');
        setSaving(true);
        try {
            editingId
                ? await api.put(`/api/alerts/officers/${editingId}`, form)
                : await api.post('/api/alerts/officers', form);
            cancelEdit(); load();
        } catch (e) { alert(e.response?.data?.detail || 'Failed to save'); }
        finally { setSaving(false); }
    };

    const remove = async (id) => {
        if (!window.confirm('Remove this officer?')) return;
        await api.delete(`/api/alerts/officers/${id}`); load();
    };

    const Field = ({ label, value, onChange, placeholder, type = 'text' }) => (
        <div className="flex flex-col">
            <label className="text-[10px] font-bold text-slate-500 uppercase mb-1 ml-1">{label}</label>
            <input type={type} value={value || ''} onChange={onChange} placeholder={placeholder}
                className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all" />
        </div>
    );

    return (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
                <div className="flex items-center justify-between px-8 py-6 border-b border-slate-100 flex-shrink-0">
                    <div>
                        <h2 className="text-base font-black text-slate-900 uppercase tracking-tight">Safety Officers</h2>
                        <p className="text-[10px] text-slate-400 font-medium mt-0.5">Who receives anomaly alerts</p>
                    </div>
                    <div className="flex items-center gap-2">
                        {editingId === undefined && (
                            <button onClick={startNew} className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all">
                                <Plus size={12} /> Add Officer
                            </button>
                        )}
                        <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 transition-colors"><X size={18} /></button>
                    </div>
                </div>
                <div className="overflow-y-auto flex-1 px-8 py-6 space-y-4">
                    {editingId !== undefined && (
                        <div className="bg-slate-50 rounded-2xl p-5 border border-slate-200 space-y-3">
                            <h3 className="text-xs font-black text-slate-700 uppercase">
                                {editingId ? 'Edit Officer' : 'New Officer'}
                            </h3>
                            <div className="grid grid-cols-2 gap-3">
                                <Field label="Full Name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="John Smith" />
                                <Field label="Role" value={form.role} onChange={e => setForm({ ...form, role: e.target.value })} placeholder="Safety Officer" />
                            </div>
                            <Field label="Email Address" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="officer@company.com" />
                            <div>
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Alert Channels</label>
                                <div className="flex gap-3">
                                    {[['alert_email', 'Email']].map(([k, l]) => (
                                        <label key={k} className="flex items-center gap-2 cursor-pointer">
                                            <input type="checkbox" checked={form[k]} onChange={e => setForm({ ...form, [k]: e.target.checked })} className="w-4 h-4 rounded" />
                                            <span className="text-xs font-medium text-slate-600">{l}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                            <div>
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">Min Severity to Alert</label>
                                <select value={form.min_severity} onChange={e => setForm({ ...form, min_severity: e.target.value })}
                                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm bg-white outline-none">
                                    <option>Low</option><option>Medium</option><option>High</option>
                                </select>
                            </div>
                            <div className="flex gap-2 pt-1">
                                <button onClick={cancelEdit} className="flex-1 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-100 rounded-xl transition-all border border-slate-200">Cancel</button>
                                <button onClick={save} disabled={saving} className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold transition-all disabled:opacity-50">
                                    {saving ? 'Saving…' : editingId ? 'Update' : 'Add Officer'}
                                </button>
                            </div>
                        </div>
                    )}
                    {loading ? (
                        <div className="py-10 text-center text-slate-300 text-sm">Loading…</div>
                    ) : officers.length === 0 ? (
                        <div className="py-16 text-center">
                            <Shield size={32} className="mx-auto text-slate-200 mb-3" />
                            <p className="text-sm font-bold text-slate-400">No officers yet</p>
                            <p className="text-xs text-slate-300 mt-1">Add officers to receive anomaly alerts</p>
                        </div>
                    ) : officers.map(o => (
                        <div key={o.id} className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-100">
                            <div className="flex items-center gap-3">
                                <div className="w-9 h-9 bg-blue-100 rounded-xl flex items-center justify-center text-blue-700 font-black text-sm">
                                    {o.name.charAt(0).toUpperCase()}
                                </div>
                                <div>
                                    <p className="text-sm font-bold text-slate-800">{o.name}</p>
                                    <p className="text-[10px] text-slate-400">{o.role} · Min: {o.min_severity}</p>
                                    <div className="flex items-center gap-1 mt-1">
                                        {o.alert_email && <span className="p-1 bg-blue-50 text-blue-600 rounded-md" title={o.email}>{CHANNEL_ICON.email}</span>}
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center gap-1">
                                <button onClick={() => startEdit(o)} className="p-2 hover:bg-blue-50 text-slate-400 hover:text-blue-600 rounded-xl transition-all"><Edit3 size={14} /></button>
                                <button onClick={() => remove(o.id)} className="p-2 hover:bg-red-50  text-slate-400 hover:text-red-500  rounded-xl transition-all"><Trash2 size={14} /></button>
                            </div>
                        </div>
                    ))}
                </div>
                <div className="px-8 py-4 border-t border-slate-100 flex-shrink-0">
                    <button onClick={onClose} className="w-full py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-100 rounded-xl transition-all">Done</button>
                </div>
            </div>
        </div>
    );
};

// ── Anomaly Card ──────────────────────────────────────────────────────────────
const AnomalyCard = ({ a, isSelected, onSelect, onLightbox, onReAlert, sending }) => {
    // FIX: normalise severity before lookup so mixed-case DB values always resolve
    const severity = normaliseSeverity(a.severity);
    const sc = SEVERITY_CONFIG[severity] || SEVERITY_CONFIG.Low;
    const at = getAnomalyType(a.type);
    const imgUrl = resolveImageUrl(a.image_url);

    return (
        <div
            className={`bg-white border rounded-2xl p-5 hover:shadow-md transition-all cursor-pointer ${isSelected ? 'border-blue-300 shadow-md' : 'border-slate-100'}`}
            onClick={() => onSelect(a)}>
            <div className="flex items-start gap-4">
                {imgUrl ? (
                    <button
                        onClick={e => { e.stopPropagation(); onLightbox(imgUrl); }}
                        className="flex-shrink-0 w-16 h-16 rounded-xl overflow-hidden border border-slate-100 hover:border-blue-300 transition-all group relative"
                        title="Click to enlarge">
                        <img src={imgUrl} alt="capture" className="w-full h-full object-cover"
                            onError={e => { e.target.parentElement.style.display = 'none'; }} />
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-all flex items-center justify-center">
                            <Eye size={14} className="text-white opacity-0 group-hover:opacity-100 transition-all" />
                        </div>
                    </button>
                ) : (
                    <div className="flex-shrink-0 w-16 h-16 rounded-xl bg-slate-50 border border-dashed border-slate-200 flex flex-col items-center justify-center gap-1">
                        <Camera size={16} className="text-slate-300" />
                        <span className="text-[8px] text-slate-300 font-medium">NO IMG</span>
                    </div>
                )}

                <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                            <div className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${sc.dot}`} />
                            <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${sc.badge}`}>
                                {severity}
                            </span>
                            <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${at.color}`}>
                                {at.icon}
                                {at.label}
                            </span>
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 bg-slate-50 px-2 py-1 rounded-md flex-shrink-0 flex items-center gap-1">
                            <Bot size={10} className="text-slate-300" />
                            {a.robot_id}
                        </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1.5 line-clamp-2">{a.description}</p>
                    <div className="flex items-center gap-3 mt-1.5 flex-wrap">
                        <p className="text-[10px] text-slate-400 font-mono">
                            {new Date(a.timestamp).toLocaleString()}
                        </p>
                        {a.confidence != null && (
                            <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                                {Math.round(a.confidence * 100)}% conf
                            </span>
                        )}
                    </div>
                </div>
            </div>

            {isSelected && (
                <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
                    {imgUrl && (
                        <div className="w-full rounded-xl overflow-hidden border border-slate-100 cursor-zoom-in"
                            onClick={e => { e.stopPropagation(); onLightbox(imgUrl); }}>
                            <img src={imgUrl} alt="Anomaly capture" className="w-full max-h-64 object-cover" />
                        </div>
                    )}
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div className="bg-slate-50 rounded-xl p-3">
                            <p className="text-slate-400 font-bold uppercase text-[9px] mb-1">Anomaly Type</p>
                            <p className="font-bold text-slate-700 flex items-center gap-1">{at.icon} {at.label}</p>
                        </div>
                        <div className="bg-slate-50 rounded-xl p-3">
                            <p className="text-slate-400 font-bold uppercase text-[9px] mb-1">Severity</p>
                            <p className={`font-bold ${sc.text}`}>{severity}</p>
                        </div>
                        <div className="bg-slate-50 rounded-xl p-3">
                            <p className="text-slate-400 font-bold uppercase text-[9px] mb-1">Robot</p>
                            <p className="font-mono font-bold text-slate-700 text-[10px]">{a.robot_id}</p>
                        </div>
                        {a.confidence != null && (
                            <div className="bg-slate-50 rounded-xl p-3">
                                <p className="text-slate-400 font-bold uppercase text-[9px] mb-1">Confidence</p>
                                <p className="font-bold text-slate-700">{Math.round(a.confidence * 100)}%</p>
                            </div>
                        )}
                    </div>
                    <div className="flex items-center justify-end">
                        <button
                            onClick={e => { e.stopPropagation(); onReAlert(a); }}
                            disabled={sending}
                            className="flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition-all disabled:opacity-50 shadow-sm">
                            <Send size={12} /> {sending ? 'Sending…' : 'Re-alert Officers'}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

// ── Anomaly Table ─────────────────────────────────────────────────────────────
const AnomalyTable = ({ anomalies, onLightbox }) => {
    if (anomalies.length === 0) {
        return (
            <div className="bg-white border-2 border-dashed border-slate-200 rounded-3xl py-20 text-center">
                <CheckCircle size={40} className="mx-auto text-emerald-500 opacity-20 mb-4" />
                <p className="text-slate-900 font-bold">Environment Secure</p>
                <p className="text-xs text-slate-400">No incidents match your filters.</p>
            </div>
        );
    }

    return (
        <div className="bg-white border border-slate-100 rounded-3xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="border-b border-slate-100 text-[10px] font-black uppercase text-slate-400 tracking-widest">
                            <th className="py-4 px-4">Timestamp</th>
                            <th className="py-4 px-4">Robot ID</th>
                            <th className="py-4 px-4">Detection Type</th>
                            <th className="py-4 px-4">Severity</th>
                            <th className="py-4 px-4 text-right">Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        {anomalies.map((ano) => {
                            const severity = normaliseSeverity(ano.severity);
                            const sc = SEVERITY_CONFIG[severity] || SEVERITY_CONFIG.Low;
                            const at = getAnomalyType(ano.type);
                            const imgUrl = resolveImageUrl(ano.image_url);
                            return (
                                <tr key={ano.id} className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors">
                                    <td className="py-4 px-4 text-[11px] font-bold text-slate-500">
                                        {new Date(ano.timestamp).toLocaleTimeString()}
                                    </td>
                                    <td className="py-4 px-4 text-[11px] font-black text-slate-900 uppercase">
                                        {ano.robot_id}
                                    </td>
                                    <td className="py-4 px-4">
                                        <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-full border ${at.color}`}>
                                            {at.icon}
                                            {at.label}
                                        </span>
                                    </td>
                                    <td className="py-4 px-4">
                                        <span className={`px-2 py-1 rounded-full text-[9px] font-black uppercase ${sc.badge}`}>
                                            {severity}
                                        </span>
                                    </td>
                                    <td className="py-4 px-4 text-right">
                                        <button
                                            onClick={() => imgUrl && onLightbox(imgUrl)}
                                            disabled={!imgUrl}
                                            className={`p-2 rounded-lg transition-colors ${imgUrl ? 'hover:bg-indigo-50 text-indigo-600' : 'text-slate-200 cursor-not-allowed'}`}
                                            title={imgUrl ? 'View capture' : 'No image available'}>
                                            <Eye size={16} />
                                        </button>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

// ── FIX: Severity Breakdown Panel (new dedicated sidebar widget) ──────────────
/**
 * Correctly classifies anomalies into High / Medium / Low using normaliseSeverity().
 * Each tier shows:
 *   - count badge
 *   - percentage bar
 *   - one-click filter shortcut
 * Active filter tier is highlighted with a ring.
 */
const SeverityBreakdown = ({ anomalies, severityFilter, onFilterChange }) => {
    const total = anomalies.length;

    // Count by normalised severity — this is the fix for wrong counts
    const counts = anomalies.reduce((acc, a) => {
        const s = normaliseSeverity(a.severity);
        acc[s] = (acc[s] || 0) + 1;
        return acc;
    }, { High: 0, Medium: 0, Low: 0 });

    const tiers = ['High', 'Medium', 'Low'];

    return (
        <div className="bg-white border border-slate-100 rounded-3xl p-6 shadow-sm">
            {/* Header row */}
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Severity Breakdown
                </h3>
                {severityFilter !== 'All' && (
                    <button
                        onClick={() => onFilterChange('All')}
                        className="text-[10px] text-blue-500 font-bold hover:text-blue-700 transition-colors">
                        Clear
                    </button>
                )}
            </div>

            {total === 0 ? (
                <div className="text-center py-4">
                    <CheckCircle size={24} className="mx-auto text-emerald-400 mb-2" />
                    <p className="text-xs text-slate-400 font-medium">No incidents recorded</p>
                </div>
            ) : (
                <div className="space-y-2">
                    {tiers.map(tier => {
                        const cfg = SEVERITY_CONFIG[tier];
                        const count = counts[tier];
                        const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                        const isActive = severityFilter === tier;

                        return (
                            <button
                                key={tier}
                                onClick={() => onFilterChange(isActive ? 'All' : tier)}
                                className={`w-full text-left p-3 rounded-2xl border-2 transition-all ${isActive
                                    ? `${cfg.bg} ${cfg.border} ring-2 ${cfg.ring}`
                                    : 'bg-slate-50 border-transparent hover:border-slate-200'
                                    }`}>
                                <div className="flex items-center justify-between mb-1.5">
                                    {/* Dot + label */}
                                    <div className="flex items-center gap-2">
                                        <span className={`w-2 h-2 rounded-full flex-shrink-0 ${cfg.dot}`} />
                                        <span className="text-xs font-bold text-slate-700">{tier}</span>
                                    </div>
                                    {/* Count badge */}
                                    <div className="flex items-center gap-1.5">
                                        <span className={`text-xs font-black px-2 py-0.5 rounded-full ${cfg.badge}`}>
                                            {count}
                                        </span>
                                        <span className="text-[10px] text-slate-400 font-medium w-8 text-right">
                                            {pct}%
                                        </span>
                                    </div>
                                </div>
                                {/* Progress bar */}
                                <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                    <div
                                        className={`h-full rounded-full transition-all duration-500 ${cfg.dot}`}
                                        style={{ width: `${pct}%` }}
                                    />
                                </div>
                            </button>
                        );
                    })}
                </div>
            )}

            {/* Total footer */}
            {total > 0 && (
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wide">Total Incidents</span>
                    <span className="text-sm font-black text-slate-700">{total}</span>
                </div>
            )}
        </div>
    );
};

// ── Main Client Dashboard ─────────────────────────────────────────────────────
const ClientDashboard = () => {
    const { user } = useAuth();
    const clientId = user?.client_id ? parseInt(user.client_id) : null;

    const [activeView, setActiveView] = useState('dashboard');
    const [anomalies, setAnomalies] = useState([]);
    const [alertLogs, setAlertLogs] = useState([]);
    const [officers, setOfficers] = useState([]);
    const [robots, setRobots] = useState([]);
    const [severityFilter, setSeverityFilter] = useState('All');
    const [robotFilter, setRobotFilter] = useState('All');
    const [typeFilter, setTypeFilter] = useState('All');
    const [sending, setSending] = useState(false);
    const [selectedAnomaly, setSelectedAnomaly] = useState(null);
    const [showManual, setShowManual] = useState(false);
    const [showEmail, setShowEmail] = useState(false);
    const [showOfficers, setShowOfficers] = useState(false);
    const [lightboxImg, setLightboxImg] = useState(null);
    const [layoutMode, setLayoutMode] = useState('cards');
    const [manualForm, setManualForm] = useState({ robot_id: '', severity: 'High', type: 'Manual Alert', description: '' });
    const pollRef = useRef(null);

    useEffect(() => {
        if (!clientId) return;
        fetchAll();
        pollRef.current = setInterval(fetchAll, 15000);
        return () => clearInterval(pollRef.current);
    }, [clientId]);

    const fetchAll = async () => {
        if (!clientId) return;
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
            setRobots((robs.data || []).filter(r => String(r.client_id) === String(clientId)));
        } catch (e) { console.error('Dashboard error:', e); }
    };

    const sendManualAlert = async () => {
        if (!manualForm.robot_id || !manualForm.description) return alert('Robot and description required');
        if (officers.length === 0) return alert('⚠️ No safety officers configured. Please add officers via the Officers button first.');
        setSending(true);
        try {
            const { data } = await api.post('/api/alerts/trigger', { client_id: clientId, ...manualForm });
            alert(`✅ Alert dispatched to ${data.officers_notified} officer(s)`);
            setShowManual(false);
            setManualForm({ robot_id: '', severity: 'High', type: 'Manual Alert', description: '' });
            fetchAll();
        } catch (e) {
            alert(e.response?.data?.detail || 'Failed to send alert');
        } finally { setSending(false); }
    };

    const reAlertAnomaly = async (a) => {
        setSending(true);
        try {
            const { data } = await api.post('/api/alerts/trigger', {
                client_id: clientId, robot_id: a.robot_id, anomaly_id: a.id,
                severity: a.severity, type: a.type, description: a.description, image_url: a.image_url,
            });
            alert(`✅ Re-alerted ${data.officers_notified} officer(s)`);
            fetchAll();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed');
        } finally { setSending(false); }
    };

    if (!clientId) return (
        <div className="p-10 text-center text-gray-400">
            <Shield size={48} className="mx-auto mb-4 opacity-20" />
            <p className="font-bold text-slate-500">No client account linked to your profile.</p>
            <p className="text-sm text-slate-400 mt-1">Contact your administrator.</p>
        </div>
    );

    // FIX: stats use normaliseSeverity so mixed-case DB values are counted correctly
    const stats = {
        total: anomalies.length,
        high: anomalies.filter(a => normaliseSeverity(a.severity) === 'High').length,
        medium: anomalies.filter(a => normaliseSeverity(a.severity) === 'Medium').length,
        low: anomalies.filter(a => normaliseSeverity(a.severity) === 'Low').length,
        sent: alertLogs.filter(l => l.status === 'sent').length,
    };

    const robotIds = ['All', ...new Set(anomalies.map(a => a.robot_id).filter(Boolean))];
    const anomalyTypes = ['All', ...new Set(anomalies.map(a => a.type).filter(Boolean))];

    // FIX: filter uses normaliseSeverity for consistent comparison
    const filteredAnomalies = anomalies.filter(a => {
        if (severityFilter !== 'All' && normaliseSeverity(a.severity) !== severityFilter) return false;
        if (robotFilter !== 'All' && a.robot_id !== robotFilter) return false;
        if (typeFilter !== 'All' && a.type !== typeFilter) return false;
        return true;
    });

    const robotAnomalyCounts = robots.reduce((acc, r) => {
        acc[r.id] = anomalies.filter(a => a.robot_id === r.id).length;
        return acc;
    }, {});

    return (
        <div className="flex flex-col min-h-screen bg-[#F8FAFC]">
            {/* ── Sub-Header ── */}
            <div className="bg-white border-b border-gray-200 px-8 py-4 flex items-center justify-between sticky top-0 z-20 shadow-sm">
                <div className="flex items-center gap-8">
                    <div>
                        <h1 className="text-xl font-black text-slate-900 uppercase tracking-tight">Safety Portal</h1>
                        <p className="text-[10px] font-bold text-green-500 uppercase">System: Operational</p>
                    </div>
                    <nav className="flex gap-1 bg-slate-100 p-1 rounded-xl">
                        {['dashboard', 'history'].map(v => (
                            <button key={v} onClick={() => setActiveView(v)}
                                className={`px-4 py-2 text-xs font-bold rounded-lg capitalize transition-all ${activeView === v ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                                {v === 'dashboard' ? 'Dashboard' : 'Alert History'}
                            </button>
                        ))}
                    </nav>
                </div>
                <div className="flex items-center gap-3">
                    <button onClick={() => setShowOfficers(true)}
                        className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all">
                        <Shield size={14} />
                        Officers ({officers.length})
                        {officers.length === 0 && <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />}
                    </button>
                    <button onClick={() => setShowEmail(true)}
                        className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all">
                        <Settings size={14} /> Settings
                    </button>
                    <button onClick={() => setShowManual(true)}
                        className="flex items-center gap-2 px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold shadow-lg shadow-red-100 transition-all">
                        <Send size={14} /> PANIC ALERT
                    </button>
                </div>
            </div>

            {officers.length === 0 && (
                <div className="bg-amber-50 border-b border-amber-200 px-8 py-3 flex items-center gap-3">
                    <AlertTriangle size={16} className="text-amber-500 flex-shrink-0" />
                    <p className="text-xs font-bold text-amber-700">
                        No safety officers configured — alerts won't be delivered.{' '}
                        <button onClick={() => setShowOfficers(true)} className="underline hover:no-underline">Add officers now →</button>
                    </p>
                </div>
            )}

            <div className="p-8 max-w-[1600px] mx-auto w-full space-y-8">

                {/* ── Stats Grid ── */}
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                    {[
                        { label: 'Total Incidents', val: stats.total, color: 'text-slate-900', bg: 'bg-white' },
                        { label: 'High Priority', val: stats.high, color: 'text-red-600', bg: 'bg-red-50' },
                        { label: 'Medium', val: stats.medium, color: 'text-amber-600', bg: 'bg-amber-50' },
                        { label: 'Low', val: stats.low, color: 'text-blue-600', bg: 'bg-blue-50' },
                        { label: 'Alerts Sent', val: stats.sent, color: 'text-emerald-600', bg: 'bg-emerald-50' },
                    ].map(s => (
                        <div key={s.label} className={`${s.bg} border border-slate-100 rounded-3xl p-6 shadow-sm`}>
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{s.label}</p>
                            <p className={`text-3xl font-black mt-2 ${s.color}`}>{s.val}</p>
                        </div>
                    ))}
                </div>

                {/* ── Dashboard View ── */}
                {activeView === 'dashboard' && (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                        {/* ── Main Activity Feed ── */}
                        <div className="lg:col-span-2 space-y-4">
                            <div className="flex items-center justify-between flex-wrap gap-3">
                                <h2 className="text-sm font-black text-slate-800 uppercase">Recent Activity</h2>

                                <div className="flex items-center gap-2 flex-wrap">
                                    {/* Layout toggle */}
                                    <div className="flex gap-1 bg-slate-200/50 p-1 rounded-xl">
                                        <button onClick={() => setLayoutMode('cards')} title="Card view"
                                            className={`p-1.5 rounded-lg transition-all ${layoutMode === 'cards' ? 'bg-slate-900 text-white shadow-md' : 'text-slate-500 hover:text-slate-700'}`}>
                                            <LayoutList size={13} />
                                        </button>
                                        <button onClick={() => setLayoutMode('table')} title="Table view"
                                            className={`p-1.5 rounded-lg transition-all ${layoutMode === 'table' ? 'bg-slate-900 text-white shadow-md' : 'text-slate-500 hover:text-slate-700'}`}>
                                            <Table2 size={13} />
                                        </button>
                                    </div>

                                    {/* Severity filter buttons */}
                                    <div className="flex gap-1 bg-slate-200/50 p-1 rounded-xl">
                                        {['All', 'High', 'Medium', 'Low'].map(f => (
                                            <button key={f} onClick={() => setSeverityFilter(f)}
                                                className={`px-3 py-1.5 text-[10px] font-bold rounded-lg transition-all ${severityFilter === f
                                                    ? 'bg-slate-900 text-white shadow-md'
                                                    : 'text-slate-500 hover:text-slate-700'
                                                    }`}>
                                                {f}
                                                {/* Show live count per severity button */}
                                                {f !== 'All' && stats[f.toLowerCase()] > 0 && (
                                                    <span className="ml-1 text-[9px] opacity-70">({stats[f.toLowerCase()]})</span>
                                                )}
                                            </button>
                                        ))}
                                    </div>

                                    {/* Robot filter dropdown */}
                                    {robotIds.length > 2 && (
                                        <div className="relative">
                                            <select value={robotFilter} onChange={e => setRobotFilter(e.target.value)}
                                                className="appearance-none pl-7 pr-6 py-1.5 text-[10px] font-bold bg-white border border-slate-200 rounded-xl text-slate-600 outline-none cursor-pointer">
                                                {robotIds.map(id => <option key={id} value={id}>{id === 'All' ? 'All Robots' : id}</option>)}
                                            </select>
                                            <Bot size={10} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                        </div>
                                    )}

                                    {/* Type filter dropdown */}
                                    {anomalyTypes.length > 2 && (
                                        <div className="relative">
                                            <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}
                                                className="appearance-none pl-7 pr-6 py-1.5 text-[10px] font-bold bg-white border border-slate-200 rounded-xl text-slate-600 outline-none cursor-pointer">
                                                {anomalyTypes.map(t => <option key={t} value={t}>{t === 'All' ? 'All Types' : t}</option>)}
                                            </select>
                                            <Filter size={10} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Active filter chips */}
                            {(severityFilter !== 'All' || robotFilter !== 'All' || typeFilter !== 'All') && (
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-[10px] text-slate-400 font-bold">Filtered:</span>
                                    {severityFilter !== 'All' && (
                                        <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-slate-800 text-white px-2 py-1 rounded-full">
                                            {severityFilter} <button onClick={() => setSeverityFilter('All')}><X size={9} /></button>
                                        </span>
                                    )}
                                    {robotFilter !== 'All' && (
                                        <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-blue-600 text-white px-2 py-1 rounded-full">
                                            <Bot size={9} /> {robotFilter} <button onClick={() => setRobotFilter('All')}><X size={9} /></button>
                                        </span>
                                    )}
                                    {typeFilter !== 'All' && (
                                        <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-violet-600 text-white px-2 py-1 rounded-full">
                                            {typeFilter} <button onClick={() => setTypeFilter('All')}><X size={9} /></button>
                                        </span>
                                    )}
                                    <button onClick={() => { setSeverityFilter('All'); setRobotFilter('All'); setTypeFilter('All'); }}
                                        className="text-[10px] text-slate-400 hover:text-red-500 font-bold transition-colors">
                                        Clear all
                                    </button>
                                </div>
                            )}

                            {/* Cards or Table */}
                            {layoutMode === 'cards' ? (
                                <div className="space-y-4">
                                    {filteredAnomalies.length === 0 ? (
                                        <div className="bg-white border-2 border-dashed border-slate-200 rounded-3xl py-20 text-center">
                                            <CheckCircle size={40} className="mx-auto text-emerald-500 opacity-20 mb-4" />
                                            <p className="text-slate-900 font-bold">Environment Secure</p>
                                            <p className="text-xs text-slate-400">No incidents match your filters.</p>
                                        </div>
                                    ) : filteredAnomalies.map(a => (
                                        <AnomalyCard
                                            key={a.id}
                                            a={a}
                                            isSelected={selectedAnomaly?.id === a.id}
                                            onSelect={x => setSelectedAnomaly(selectedAnomaly?.id === x.id ? null : x)}
                                            onLightbox={setLightboxImg}
                                            onReAlert={reAlertAnomaly}
                                            sending={sending}
                                        />
                                    ))}
                                </div>
                            ) : (
                                <AnomalyTable anomalies={filteredAnomalies} onLightbox={setLightboxImg} />
                            )}
                        </div>

                        {/* ── Sidebar ── */}
                        <div className="space-y-6">
                            {/* ── FIX: Severity Breakdown — new dedicated widget ── */}
                            <SeverityBreakdown
                                anomalies={anomalies}
                                severityFilter={severityFilter}
                                onFilterChange={setSeverityFilter}
                            />

                            {/* Robot Fleet */}
                            <div className="bg-white border border-slate-100 rounded-3xl p-6 shadow-sm">
                                <div className="flex items-center justify-between mb-4">
                                    <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                        Robot Fleet ({robots.length})
                                    </h3>
                                    {robotFilter !== 'All' && (
                                        <button onClick={() => setRobotFilter('All')} className="text-[10px] text-blue-500 font-bold hover:text-blue-700">Show All</button>
                                    )}
                                </div>
                                {robots.length === 0 ? (
                                    <p className="text-xs text-slate-300 text-center py-4">No robots assigned</p>
                                ) : (
                                    <div className="space-y-2">
                                        {robots.map(r => {
                                            const cnt = robotAnomalyCounts[r.id] || 0;
                                            const isFiltered = robotFilter === r.id;
                                            return (
                                                <button key={r.id}
                                                    onClick={() => setRobotFilter(isFiltered ? 'All' : r.id)}
                                                    className={`w-full flex items-center justify-between p-3 rounded-2xl border transition-all text-left ${isFiltered ? 'bg-blue-50 border-blue-200' : 'bg-slate-50 border-slate-100 hover:border-blue-200'}`}>
                                                    <div className="flex items-center gap-3">
                                                        <div className={`w-2 h-2 rounded-full ${r.is_online ? 'bg-green-500 animate-pulse' : 'bg-slate-300'}`} />
                                                        <div>
                                                            <span className="text-xs font-bold text-slate-700 block">{r.name || r.id}</span>
                                                            <span className="text-[9px] font-mono text-slate-400">{r.id}</span>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        {cnt > 0 && (
                                                            <span className="text-[10px] font-black bg-red-100 text-red-600 px-2 py-0.5 rounded-full">{cnt}</span>
                                                        )}
                                                        <Activity size={12} className={r.is_online ? 'text-blue-500' : 'text-slate-300'} />
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            {/* Anomaly type breakdown */}
                            {anomalies.length > 0 && (
                                <div className="bg-white border border-slate-100 rounded-3xl p-6 shadow-sm">
                                    <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Anomaly Types</h3>
                                    <div className="space-y-2">
                                        {Object.entries(
                                            anomalies.reduce((acc, a) => { const t = a.type || 'Unknown'; acc[t] = (acc[t] || 0) + 1; return acc; }, {})
                                        ).sort((a, b) => b[1] - a[1]).map(([type, count]) => {
                                            const at = getAnomalyType(type);
                                            return (
                                                <button key={type}
                                                    onClick={() => setTypeFilter(typeFilter === type ? 'All' : type)}
                                                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border transition-all text-left ${typeFilter === type ? 'bg-violet-50 border-violet-200' : 'hover:bg-slate-50 border-transparent'}`}>
                                                    <span className={`inline-flex items-center gap-1.5 text-[10px] font-bold px-2 py-0.5 rounded-full border ${at.color}`}>
                                                        {at.icon} {at.label}
                                                    </span>
                                                    <span className="text-xs font-black text-slate-600">{count}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* Alert Logs */}
                            <div className="bg-white border border-slate-100 rounded-3xl p-6 shadow-sm">
                                <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Alert Logs</h3>
                                <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                                    {alertLogs.length === 0 ? (
                                        <p className="text-xs text-slate-300 text-center py-4">No alerts sent yet</p>
                                    ) : alertLogs.slice(0, 8).map(log => (
                                        <div key={log.id} className="flex gap-3 pb-3 border-b border-slate-50 last:border-0">
                                            <div className={`mt-1 p-1 rounded-full flex-shrink-0 ${log.status === 'sent' ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'}`}>
                                                {log.status === 'sent' ? <CheckCircle size={10} /> : <AlertTriangle size={10} />}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-[11px] font-bold text-slate-700 truncate">{log.recipient}</p>
                                                <p className="text-[9px] text-slate-400 uppercase">
                                                    {log.channel} · {new Date(log.sent_at).toLocaleTimeString()}
                                                </p>
                                                {log.status === 'failed' && log.error_detail && (
                                                    <p className="text-[9px] text-red-400 truncate mt-0.5">{log.error_detail}</p>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Officers quick list */}
                            <div className="bg-white border border-slate-100 rounded-3xl p-6 shadow-sm">
                                <div className="flex items-center justify-between mb-4">
                                    <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                        Safety Officers ({officers.length})
                                    </h3>
                                    <button onClick={() => setShowOfficers(true)} className="text-[10px] font-bold text-blue-500 hover:text-blue-700 transition-colors">Manage →</button>
                                </div>
                                {officers.length === 0 ? (
                                    <button onClick={() => setShowOfficers(true)}
                                        className="w-full py-3 border-2 border-dashed border-slate-200 rounded-2xl text-xs font-bold text-slate-400 hover:border-blue-300 hover:text-blue-500 transition-all flex items-center justify-center gap-2">
                                        <Plus size={12} /> Add First Officer
                                    </button>
                                ) : officers.slice(0, 4).map(o => (
                                    <div key={o.id} className="flex items-center justify-between py-2 border-b border-slate-50 last:border-0">
                                        <div className="flex items-center gap-2">
                                            <div className="w-7 h-7 bg-blue-100 rounded-lg flex items-center justify-center text-blue-700 font-black text-xs">
                                                {o.name.charAt(0)}
                                            </div>
                                            <div>
                                                <p className="text-xs font-bold text-slate-700">{o.name}</p>
                                                <p className="text-[9px] text-slate-400">{o.role}</p>
                                            </div>
                                        </div>
                                        <div className="flex gap-0.5">
                                            {o.alert_email && <span className="p-1 bg-blue-50    text-blue-600    rounded">{CHANNEL_ICON.email}</span>}
                                            {o.alert_sms && <span className="p-1 bg-green-50   text-green-600   rounded">{CHANNEL_ICON.sms}</span>}
                                            {o.alert_whatsapp && <span className="p-1 bg-emerald-50 text-emerald-600 rounded">{CHANNEL_ICON.whatsapp}</span>}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* ── History View ── */}
                {activeView === 'history' && (
                    <div className="bg-white border border-slate-100 rounded-3xl shadow-sm overflow-hidden">
                        <div className="px-6 py-4 border-b border-slate-100">
                            <h2 className="text-sm font-black text-slate-800 uppercase">Full Alert History</h2>
                        </div>
                        <div className="divide-y divide-slate-50">
                            {alertLogs.length === 0 ? (
                                <div className="py-16 text-center">
                                    <Clock size={32} className="mx-auto text-slate-200 mb-3" />
                                    <p className="text-sm font-bold text-slate-400">No alert history yet</p>
                                </div>
                            ) : alertLogs.map(log => (
                                <div key={log.id} className="flex items-start gap-4 px-6 py-4 hover:bg-slate-50 transition-colors">
                                    <span className={`mt-0.5 flex-shrink-0 ${log.status === 'sent' ? 'text-green-500' : 'text-red-400'}`}>
                                        {log.status === 'sent' ? <CheckCircle size={14} /> : <AlertTriangle size={14} />}
                                    </span>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-bold uppercase">{log.channel}</span>
                                            <span className="text-sm font-bold text-slate-700">{log.recipient}</span>
                                            {log.subject && <span className="text-xs text-slate-400 truncate">{log.subject}</span>}
                                        </div>
                                        {log.status === 'failed' && log.error_detail && (
                                            <p className="text-xs text-red-400 mt-1">{log.error_detail}</p>
                                        )}
                                    </div>
                                    <p className="text-[10px] text-slate-400 font-mono flex-shrink-0">
                                        {new Date(log.sent_at).toLocaleString()}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* ── Panic Alert Modal ── */}
            {showManual && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl">
                        <div className="flex items-center justify-between mb-6">
                            <h2 className="text-base font-black text-gray-900 uppercase">Panic Alert</h2>
                            <button onClick={() => setShowManual(false)} className="p-2 hover:bg-gray-100 rounded-xl text-gray-400"><X size={18} /></button>
                        </div>
                        {officers.length === 0 && (
                            <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2">
                                <AlertTriangle size={14} className="text-amber-500 mt-0.5 flex-shrink-0" />
                                <p className="text-xs text-amber-700 font-medium">
                                    No safety officers configured.{' '}
                                    <button onClick={() => { setShowManual(false); setShowOfficers(true); }} className="underline font-bold">Add officers first →</button>
                                </p>
                            </div>
                        )}
                        <div className="space-y-4">
                            <div>
                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-1">Robot Location</label>
                                <select value={manualForm.robot_id} onChange={e => setManualForm({ ...manualForm, robot_id: e.target.value })}
                                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm bg-white outline-none focus:border-red-400">
                                    <option value="">Select Robot</option>
                                    {robots.map(r => <option key={r.id} value={r.id}>{r.name || r.id}</option>)}
                                </select>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-1">Severity</label>
                                    <select value={manualForm.severity} onChange={e => setManualForm({ ...manualForm, severity: e.target.value })}
                                        className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm bg-white outline-none">
                                        <option>High</option><option>Medium</option><option>Low</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-1">Type</label>
                                    <select value={manualForm.type} onChange={e => setManualForm({ ...manualForm, type: e.target.value })}
                                        className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm bg-white outline-none">
                                        <option>Manual Alert</option><option>Fire</option>
                                        <option>Person Detected</option><option>Smoke</option>
                                        <option>Equipment Failure</option><option>Intrusion</option>
                                    </select>
                                </div>
                            </div>
                            <div>
                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-1">Description</label>
                                <textarea value={manualForm.description} onChange={e => setManualForm({ ...manualForm, description: e.target.value })}
                                    placeholder="What is the emergency?" rows={3}
                                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none resize-none focus:border-red-400" />
                            </div>
                            <button onClick={sendManualAlert} disabled={sending}
                                className="w-full py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold text-sm shadow-lg shadow-red-200 transition-all disabled:opacity-50 flex items-center justify-center gap-2">
                                <Send size={14} />
                                {sending ? 'Dispatching…' : `DISPATCH ALERT → ${officers.length} Officer(s)`}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showEmail && <EmailConfigPanel clientId={clientId} onClose={() => setShowEmail(false)} />}
            {showOfficers && <OfficerPanel clientId={clientId} onClose={() => { setShowOfficers(false); fetchAll(); }} />}

            {/* ── Image Lightbox ── */}
            {lightboxImg && (
                <div className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4" onClick={() => setLightboxImg(null)}>
                    <button className="absolute top-4 right-4 p-2 bg-white/10 hover:bg-white/20 rounded-full text-white transition-all" onClick={() => setLightboxImg(null)}>
                        <X size={20} />
                    </button>
                    <img src={lightboxImg} alt="Anomaly capture"
                        className="max-w-full max-h-[90vh] rounded-2xl shadow-2xl object-contain"
                        onClick={e => e.stopPropagation()} />
                </div>
            )}
        </div>
    );
};

export default ClientDashboard;