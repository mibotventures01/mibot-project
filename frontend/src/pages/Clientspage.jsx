import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import {
    Plus, Trash2, X, Download, Search, Building2, Users,
    MapPin, Lock, Edit3, Phone, Mail, ShieldCheck, Bell,
    MessageSquare, Smartphone, ChevronDown, ChevronUp, AlertTriangle
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';

// ── Safety Officer Panel ───────────────────────────────────────────────────────
const SafetyOfficerPanel = ({ client, onClose }) => {
    const [officers, setOfficers] = useState([]);
    const [showForm, setShowForm] = useState(false);
    const [editOfficer, setEditOfficer] = useState(null);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({
        name: '', role: 'Safety Officer', email: '', phone: '', whatsapp: '',
        alert_email: true, alert_sms: false, alert_whatsapp: false, min_severity: 'Low'
    });

    useEffect(() => { fetchOfficers(); }, []);

    const fetchOfficers = async () => {
        try {
            const { data } = await api.get(`/api/alerts/officers/${client.id}`);
            setOfficers(data);
        } catch { setOfficers([]); }
    };

    const openAdd = () => {
        setEditOfficer(null);
        setForm({
            name: '', role: 'Safety Officer', email: '', phone: '', whatsapp: '',
            alert_email: true, alert_sms: false, alert_whatsapp: false, min_severity: 'Low'
        });
        setShowForm(true);
    };

    const openEdit = (o) => {
        setEditOfficer(o);
        setForm({
            name: o.name, role: o.role, email: o.email || '', phone: o.phone || '',
            whatsapp: o.whatsapp || '', alert_email: o.alert_email, alert_sms: o.alert_sms,
            alert_whatsapp: o.alert_whatsapp, min_severity: o.min_severity
        });
        setShowForm(true);
    };

    const handleSave = async () => {
        if (!form.name) return alert('Name is required');
        if (!form.email && !form.phone) return alert('At least email or phone required');
        setSaving(true);
        try {
            const payload = { ...form, client_id: client.id };
            if (editOfficer) await api.put(`/api/alerts/officers/${editOfficer.id}`, payload);
            else await api.post('/api/alerts/officers', payload);
            setShowForm(false);
            fetchOfficers();
        } catch (e) { alert(e.response?.data?.detail || 'Save failed'); }
        finally { setSaving(false); }
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Remove this safety officer?')) return;
        await api.delete(`/api/alerts/officers/${id}`);
        fetchOfficers();
    };

    const channelBadge = (o) => {
        const ch = [];
        if (o.alert_email) ch.push({ icon: <Mail size={10} />, label: 'Email', color: 'bg-blue-100 text-blue-700' });
        if (o.alert_sms) ch.push({ icon: <Smartphone size={10} />, label: 'SMS', color: 'bg-green-100 text-green-700' });
        if (o.alert_whatsapp) ch.push({ icon: <MessageSquare size={10} />, label: 'WhatsApp', color: 'bg-emerald-100 text-emerald-700' });
        return ch;
    };

    const severityColor = { Low: 'bg-blue-100 text-blue-700', Medium: 'bg-amber-100 text-amber-700', High: 'bg-red-100 text-red-700' };

    return (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-50 flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
                {/* Header */}
                <div className="px-8 py-6 border-b border-slate-100 flex items-center justify-between flex-shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-rose-50 rounded-xl flex items-center justify-center">
                            <ShieldCheck size={18} className="text-rose-600" />
                        </div>
                        <div>
                            <h2 className="text-base font-black text-slate-800 uppercase tracking-tight">Safety Officers</h2>
                            <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-widest">{client.name}</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button onClick={openAdd}
                            className="bg-rose-600 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-rose-700 transition-all">
                            <Plus size={14} /> Add Officer
                        </button>
                        <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-xl text-slate-400">
                            <X size={20} />
                        </button>
                    </div>
                </div>

                {/* Officer list */}
                <div className="flex-1 overflow-y-auto px-8 py-5 space-y-3">
                    {officers.length === 0 && !showForm && (
                        <div className="text-center py-12">
                            <ShieldCheck size={32} className="text-slate-200 mx-auto mb-3" />
                            <p className="text-sm font-semibold text-slate-400">No safety officers assigned</p>
                            <p className="text-xs text-slate-300 mt-1">Add officers to receive anomaly alerts</p>
                        </div>
                    )}

                    {officers.map(o => (
                        <div key={o.id} className="border border-slate-100 rounded-2xl p-4 hover:border-slate-200 transition-all">
                            <div className="flex items-start justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 bg-slate-100 rounded-xl flex items-center justify-center text-slate-600 font-black text-xs">
                                        {o.name.charAt(0)}
                                    </div>
                                    <div>
                                        <p className="text-sm font-bold text-slate-800">{o.name}</p>
                                        <p className="text-[10px] text-slate-400 font-semibold uppercase">{o.role}</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${severityColor[o.min_severity] || 'bg-gray-100 text-gray-600'}`}>
                                        {o.min_severity}+
                                    </span>
                                    <button onClick={() => openEdit(o)} className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-700 transition-all">
                                        <Edit3 size={13} />
                                    </button>
                                    <button onClick={() => handleDelete(o.id)} className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-500 transition-all">
                                        <Trash2 size={13} />
                                    </button>
                                </div>
                            </div>
                            <div className="mt-3 flex items-center gap-3 flex-wrap">
                                {o.email && <span className="text-[11px] text-slate-500 flex items-center gap-1"><Mail size={10} /> {o.email}</span>}
                                {o.phone && <span className="text-[11px] text-slate-500 flex items-center gap-1"><Phone size={10} /> {o.phone}</span>}
                            </div>
                            <div className="mt-2 flex gap-1.5 flex-wrap">
                                {channelBadge(o).map(ch => (
                                    <span key={ch.label} className={`flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${ch.color}`}>
                                        {ch.icon} {ch.label}
                                    </span>
                                ))}
                            </div>
                        </div>
                    ))}

                    {/* Add/Edit form */}
                    {showForm && (
                        <div className="border-2 border-rose-200 rounded-2xl p-5 bg-rose-50/30">
                            <p className="text-xs font-black text-slate-600 uppercase tracking-widest mb-4">
                                {editOfficer ? 'Edit Officer' : 'New Safety Officer'}
                            </p>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="col-span-2">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Full Name *</label>
                                    <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}
                                        placeholder="Officer name" className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-rose-400 bg-white" />
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Role</label>
                                    <input value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}
                                        placeholder="e.g. Fire Marshal" className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-rose-400 bg-white" />
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Min Severity</label>
                                    <select value={form.min_severity} onChange={e => setForm({ ...form, min_severity: e.target.value })}
                                        className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-rose-400 bg-white">
                                        <option value="Low">Low (all alerts)</option>
                                        <option value="Medium">Medium & High</option>
                                        <option value="High">High only</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Email</label>
                                    <input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })}
                                        placeholder="officer@company.com" className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-rose-400 bg-white" />
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Phone / SMS</label>
                                    <input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })}
                                        placeholder="+91 9876543210" className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-rose-400 bg-white" />
                                </div>
                                <div className="col-span-2">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">WhatsApp Number</label>
                                    <input value={form.whatsapp} onChange={e => setForm({ ...form, whatsapp: e.target.value })}
                                        placeholder="+91 9876543210 (leave blank if same as phone)" className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-rose-400 bg-white" />
                                </div>

                                {/* Alert channels */}
                                <div className="col-span-2">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 block">Alert Channels</label>
                                    <div className="flex gap-3">
                                        {[
                                            { key: 'alert_email', icon: <Mail size={13} />, label: 'Email' },
                                            { key: 'alert_sms', icon: <Smartphone size={13} />, label: 'SMS' },
                                            { key: 'alert_whatsapp', icon: <MessageSquare size={13} />, label: 'WhatsApp' },
                                        ].map(ch => (
                                            <button key={ch.key}
                                                type="button"
                                                onClick={() => setForm({ ...form, [ch.key]: !form[ch.key] })}
                                                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all
                                                    ${form[ch.key]
                                                        ? 'bg-rose-600 text-white border-rose-600'
                                                        : 'bg-white text-slate-400 border-slate-200 hover:border-slate-300'}`}>
                                                {ch.icon} {ch.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            <div className="flex gap-2 mt-4">
                                <button onClick={handleSave} disabled={saving}
                                    className="flex-1 py-2.5 bg-rose-600 text-white rounded-xl text-sm font-bold hover:bg-rose-700 transition-all disabled:opacity-50">
                                    {saving ? 'Saving…' : (editOfficer ? 'Update Officer' : 'Add Officer')}
                                </button>
                                <button onClick={() => setShowForm(false)}
                                    className="px-4 py-2.5 border border-slate-200 text-slate-500 rounded-xl text-sm font-bold hover:bg-slate-50 transition-all">
                                    Cancel
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};


// ── Main Clients Page ─────────────────────────────────────────────────────────
const ClientsPage = () => {
    const [clients, setClients] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingClient, setEditingClient] = useState(null);
    const [officerPanel, setOfficerPanel] = useState(null); // client object
    const [loading, setLoading] = useState(false);

    useEffect(() => { fetchClients(); }, []);

    const fetchClients = async () => {
        try {
            const res = await api.get('/api/clients/');
            const data = res.data.clients || (Array.isArray(res.data) ? res.data : []);
            setClients(data);
        } catch { setClients([]); }
    };

    const handleDeleteClient = async (id) => {
        if (!window.confirm('Delete this client? This cannot be undone.')) return;
        try { await api.delete(`/api/clients/${id}`); fetchClients(); }
        catch { alert('Delete failed.'); }
    };

    const handleSaveClient = async (e) => {
        e.preventDefault();
        setLoading(true);
        const data = Object.fromEntries(new FormData(e.target).entries());
        if (!editingClient && data.password !== data.confirm_password) {
            alert('Passwords do not match'); setLoading(false); return;
        }
        try {
            if (editingClient) await api.put(`/api/clients/${editingClient.id}`, data);
            else await api.post('/api/clients/register', data);
            setIsModalOpen(false);
            setEditingClient(null);
            fetchClients();
        } catch (err) {
            const detail = err.response?.data?.detail;
            alert(detail === 'Email already registered' ? 'Email already in use.' : detail || 'Error saving client.');
        } finally { setLoading(false); }
    };

    const filteredClients = Array.isArray(clients)
        ? clients.filter(c =>
            c.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            c.contact_person?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            c.email?.toLowerCase().includes(searchTerm.toLowerCase()))
        : [];

    const exportToExcel = () => {
        const ws = XLSX.utils.json_to_sheet(filteredClients);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Clients');
        saveAs(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })]), `Clients_${Date.now()}.xlsx`);
    };

    return (
        <div className="p-8 bg-white min-h-screen">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
                <div>
                    <h1 className="text-xl font-black uppercase tracking-tight text-slate-800">
                        Client <span className="text-indigo-600">Directory</span>
                    </h1>
                    <p className="text-[10px] text-slate-400 font-bold uppercase mt-1 tracking-widest">
                        Industrial Robotics Portal — Safety Management
                    </p>
                </div>
                <div className="flex items-center gap-3 w-full md:w-auto">
                    <div className="relative flex-1 md:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                        <input type="text" placeholder="Search organization…"
                            className="w-full bg-slate-50 border border-slate-100 rounded-xl pl-9 pr-4 py-2.5 text-xs outline-none focus:ring-2 focus:ring-indigo-500/10"
                            value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
                    </div>
                    <button onClick={exportToExcel} className="bg-emerald-50 text-emerald-600 border border-emerald-100 px-4 py-2.5 rounded-xl font-bold text-xs uppercase flex items-center gap-2 hover:bg-emerald-600 hover:text-white transition-all">
                        <Download size={16} /> Export
                    </button>
                    <button onClick={() => { setEditingClient(null); setIsModalOpen(true); }}
                        className="bg-indigo-600 text-white px-5 py-2.5 rounded-xl font-bold text-xs uppercase flex items-center gap-2 hover:bg-black shadow-lg shadow-indigo-100 transition-all">
                        <Plus size={16} /> Register Client
                    </button>
                </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-8">
                <div className="bg-slate-50 p-6 rounded-[2rem] border border-slate-100">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Authorized Clients</p>
                            <h3 className="text-3xl font-black text-slate-800 mt-1">{clients.length}</h3>
                        </div>
                        <div className="p-3 bg-white rounded-2xl shadow-sm text-indigo-600"><Building2 size={20} /></div>
                    </div>
                </div>
                <div className="bg-slate-50 p-6 rounded-[2rem] border border-slate-100">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Portal Status</p>
                            <h3 className="text-3xl font-black text-emerald-600 mt-1">Active</h3>
                        </div>
                        <div className="p-3 bg-white rounded-2xl shadow-sm text-emerald-600"><Users size={20} /></div>
                    </div>
                </div>
                <div className="bg-rose-50 p-6 rounded-[2rem] border border-rose-100">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-[10px] font-black uppercase text-rose-400 tracking-widest">Safety Network</p>
                            <h3 className="text-3xl font-black text-rose-600 mt-1">Protected</h3>
                        </div>
                        <div className="p-3 bg-white rounded-2xl shadow-sm text-rose-600"><ShieldCheck size={20} /></div>
                    </div>
                </div>
            </div>

            {/* Table */}
            <div className="bg-white border border-slate-100 rounded-[2rem] overflow-hidden shadow-sm">
                <table className="w-full text-left">
                    <thead className="bg-slate-50/50 text-[10px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100">
                        <tr>
                            <th className="px-8 py-5">Organization</th>
                            <th className="px-8 py-5">Key Contact</th>
                            <th className="px-8 py-5">Communication</th>
                            <th className="px-8 py-5">Location</th>
                            <th className="px-8 py-5">Safety Officers</th>
                            <th className="px-8 py-5 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                        {filteredClients.map(client => (
                            <tr key={client.id} className="group hover:bg-slate-50/50 transition-colors">
                                <td className="px-8 py-6">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600 font-black text-xs">
                                            {client.name?.charAt(0)}
                                        </div>
                                        <p className="font-bold text-slate-800 text-sm">{client.name}</p>
                                    </div>
                                </td>
                                <td className="px-8 py-6 text-sm text-slate-600 font-medium">{client.contact_person}</td>
                                <td className="px-8 py-6">
                                    <div className="flex flex-col gap-1">
                                        <span className="text-xs text-indigo-600 font-bold flex items-center gap-1.5"><Mail size={12} /> {client.email}</span>
                                        <span className="text-[10px] text-slate-400 font-bold flex items-center gap-1.5"><Phone size={10} /> {client.phone || 'N/A'}</span>
                                    </div>
                                </td>
                                <td className="px-8 py-6">
                                    <div className="flex items-center gap-1.5 text-slate-400 text-xs font-bold">
                                        <MapPin size={12} /> {client.location}
                                    </div>
                                </td>
                                <td className="px-8 py-6">
                                    <button
                                        onClick={() => setOfficerPanel(client)}
                                        className="flex items-center gap-2 bg-rose-50 hover:bg-rose-600 border border-rose-200 hover:border-rose-600 text-rose-600 hover:text-white px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all">
                                        <ShieldCheck size={12} />
                                        Manage Officers
                                    </button>
                                </td>
                                <td className="px-8 py-6 text-right">
                                    <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button onClick={() => { setEditingClient(client); setIsModalOpen(true); }}
                                            className="p-2 text-slate-400 hover:text-indigo-600 bg-white rounded-lg border border-slate-100 shadow-sm transition-all">
                                            <Edit3 size={14} />
                                        </button>
                                        <button onClick={() => handleDeleteClient(client.id)}
                                            className="p-2 text-slate-400 hover:text-rose-500 bg-white rounded-lg border border-slate-100 shadow-sm transition-all">
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Register/Edit Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-50 flex items-center justify-center p-4">
                    <div className="bg-white w-full max-w-xl rounded-[3rem] p-10 relative shadow-2xl overflow-y-auto max-h-[90vh]">
                        <button onClick={() => setIsModalOpen(false)} className="absolute top-8 right-8 text-slate-300 hover:text-black"><X size={24} /></button>
                        <div className="mb-8">
                            <h2 className="text-xl font-black uppercase text-slate-800 tracking-tight">
                                {editingClient ? 'Edit Client' : 'Client Registration'}
                            </h2>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Industrial Robotics Portal Access</p>
                        </div>
                        <form onSubmit={handleSaveClient} className="grid grid-cols-2 gap-x-6 gap-y-5">
                            <div className="col-span-2 space-y-1">
                                <label className="text-[10px] font-black uppercase text-slate-400 ml-1">Organization Name</label>
                                <input name="name" defaultValue={editingClient?.name} placeholder="Company Name"
                                    className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-5 py-3.5 outline-none text-sm font-bold" required />
                            </div>
                            <div className="space-y-1">
                                <label className="text-[10px] font-black uppercase text-slate-400 ml-1">Primary Contact</label>
                                <input name="contact_person" defaultValue={editingClient?.contact_person} placeholder="Full Name"
                                    className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-5 py-3.5 outline-none text-sm" required />
                            </div>
                            <div className="space-y-1">
                                <label className="text-[10px] font-black uppercase text-slate-400 ml-1">Phone Number</label>
                                <input name="phone" defaultValue={editingClient?.phone} placeholder="+91 …"
                                    className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-5 py-3.5 outline-none text-sm" required />
                            </div>
                            <div className="col-span-2 space-y-1">
                                <label className="text-[10px] font-black uppercase text-slate-400 ml-1">Location</label>
                                <input name="location" defaultValue={editingClient?.location} placeholder="City, Country"
                                    className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-5 py-3.5 outline-none text-sm" required />
                            </div>
                            <div className="col-span-2 space-y-1">
                                <label className="text-[10px] font-black uppercase text-indigo-400 ml-1">
                                    Login Email {editingClient && '(Non-Editable)'}
                                </label>
                                <input name="email" type="email" defaultValue={editingClient?.email}
                                    placeholder="auth@domain.com" disabled={!!editingClient}
                                    className={`w-full border rounded-2xl px-5 py-3.5 outline-none text-sm font-bold
                                        ${editingClient ? 'bg-slate-100 text-slate-400 cursor-not-allowed border-slate-200' : 'bg-indigo-50/30 border-indigo-100 text-indigo-900'}`}
                                    required />
                            </div>
                            {!editingClient && (<>
                                <div className="space-y-1">
                                    <label className="text-[10px] font-black uppercase text-slate-400 ml-1">Password</label>
                                    <div className="relative">
                                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={14} />
                                        <input name="password" type="password" placeholder="Min 6 chars"
                                            className="w-full bg-slate-50 border border-slate-100 rounded-2xl pl-10 pr-5 py-3.5 outline-none text-sm" required minLength={6} />
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[10px] font-black uppercase text-slate-400 ml-1">Confirm</label>
                                    <div className="relative">
                                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={14} />
                                        <input name="confirm_password" type="password" placeholder="Confirm"
                                            className="w-full bg-slate-50 border border-slate-100 rounded-2xl pl-10 pr-5 py-3.5 outline-none text-sm" required minLength={6} />
                                    </div>
                                </div>
                            </>)}
                            <button type="submit" disabled={loading}
                                className="col-span-2 py-4 bg-indigo-600 text-white rounded-2xl font-black uppercase tracking-widest hover:bg-black transition-all shadow-xl shadow-indigo-100 mt-4 disabled:bg-slate-200">
                                {loading ? 'Processing…' : (editingClient ? 'Update Client' : 'Create Account')}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* Safety Officer Panel */}
            {officerPanel && (
                <SafetyOfficerPanel
                    client={officerPanel}
                    onClose={() => setOfficerPanel(null)}
                />
            )}
        </div>
    );
};

export default ClientsPage;