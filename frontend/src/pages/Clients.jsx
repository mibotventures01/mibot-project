import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import {
    Plus, Trash2, X, Download, Search,
    Building2, Users, MapPin, Lock,
    Edit3, Phone, Mail, UserX, RefreshCcw,
    CheckCircle, XCircle, AlertTriangle, Circle
} from 'lucide-react'
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';

const ClientsPage = () => {
    const [clients, setClients] = useState([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [showInactive, setShowInactive] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingClient, setEditingClient] = useState(null);
    const [loading, setLoading] = useState(false);

    // Live password validation tracking state
    const [passwordInput, setPasswordInput] = useState("");

    useEffect(() => {
        fetchClients();
    }, [showInactive]); // Refetch when toggle changes

    const fetchClients = async () => {
        setLoading(true);
        try {
            // Updated to use the query param for inactive clients
            const res = await api.get(`/api/clients/?show_inactive=${showInactive}`);
            const data = res.data.clients || (Array.isArray(res.data) ? res.data : []);
            setClients(data);
        } catch (err) {
            console.error("Fetch Error:", err);
            setClients([]);
        } finally {
            setLoading(false);
        }
    };

    // ── ACTION LOGIC ──────────────────────────────────────────────────────────

    const handleSoftDelete = async (id) => {
        if (!window.confirm("Deactivate Client? This will block their dashboard access but keep their data.")) return;
        try {
            await api.delete(`/api/clients/${id}/soft`);
            fetchClients();
        } catch (err) {
            alert("Failed to deactivate client.");
        }
    };

    const handleReactivate = async (id) => {
        try {
            await api.put(`/api/clients/${id}/reactivate`);
            fetchClients();
        } catch (err) {
            alert("Failed to reactivate client.");
        }
    };

    const handleHardDelete = async (id) => {
        const confirmFirst = window.confirm("PERMANENT DELETE? This will erase ALL robots, officers, and logs for this client.");
        if (!confirmFirst) return;

        const confirmSecond = window.confirm("FINAL WARNING: This action is irreversible. Proceed?");
        if (!confirmSecond) return;

        try {
            await api.delete(`/api/clients/${id}/hard`);
            alert("Client and all associated data purged.");
            fetchClients();
        } catch (err) {
            alert("Hard delete failed. Check server logs.");
        }
    };

    const handleSaveClient = async (e) => {
        e.preventDefault();
        setLoading(true);

        const formData = new FormData(e.target);
        const clientData = Object.fromEntries(formData.entries());

        if (!editingClient) {
            if (clientData.password !== clientData.confirm_password) {
                alert("Passwords do not match!");
                setLoading(false);
                return;
            }

            // Strong password verification on submission
            const hasLength = clientData.password.length >= 6;
            const hasUpper = /[A-Z]/.test(clientData.password);
            const hasLower = /[a-z]/.test(clientData.password);
            const hasNumber = /\d/.test(clientData.password);
            const hasSpecial = /[@$!%*?&]/.test(clientData.password);

            if (!(hasLength && hasUpper && hasLower && hasNumber && hasSpecial)) {
                alert("Password does not meet all verification rules.");
                setLoading(false);
                return;
            }
        }

        try {
            if (editingClient) {
                await api.put(`/api/clients/${editingClient.id}`, clientData);
            } else {
                await api.post('/api/clients/register', clientData);
            }

            setIsModalOpen(false);
            setEditingClient(null);
            setPasswordInput(""); // Clear field state
            fetchClients();
        } catch (err) {
            const detail = err.response?.data?.detail;
            alert(detail || "An unexpected error occurred.");
        } finally {
            setLoading(false);
        }
    };

    // ── HELPERS ──────────────────────────────────────────────────────────────

    const filteredClients = clients.filter(c =>
        c.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.contact_person?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.email?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const exportToExcel = () => {
        const worksheet = XLSX.utils.json_to_sheet(filteredClients);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Clients");
        const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
        saveAs(new Blob([excelBuffer]), `Client_Directory_${Date.now()}.xlsx`);
    };

    const openModal = (client = null) => {
        setEditingClient(client);
        setIsModalOpen(true);
        setPasswordInput(""); // Clear state when switching screens
    };

    // Individual Criteria Validation Tests
    const checkRules = {
        length: passwordInput.length >= 6,
        upper: /[A-Z]/.test(passwordInput),
        lower: /[a-z]/.test(passwordInput),
        number: /\d/.test(passwordInput),
        special: /[@$!%*?&]/.test(passwordInput)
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
                        Industrial Robotics Portal Access Control
                    </p>
                </div>

                <div className="flex items-center gap-3 w-full md:w-auto">
                    {/* Status Toggle UI */}
                    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl mr-2">
                        <button
                            onClick={() => setShowInactive(false)}
                            className={`px-3 py-2 text-[10px] font-bold uppercase rounded-lg transition-all ${!showInactive ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400'}`}
                        >
                            Active
                        </button>
                        <button
                            onClick={() => setShowInactive(true)}
                            className={`px-3 py-2 text-[10px] font-bold uppercase rounded-lg transition-all ${showInactive ? 'bg-white text-rose-600 shadow-sm' : 'text-slate-400'}`}
                        >
                            All
                        </button>
                    </div>

                    <div className="relative flex-1 md:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                        <input
                            type="text"
                            placeholder="Search organization..."
                            className="w-full bg-slate-50 border border-slate-100 rounded-xl pl-9 pr-4 py-2.5 text-xs outline-none focus:border-indigo-200 transition-colors"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                    <button onClick={exportToExcel} className="bg-emerald-50 text-emerald-600 border border-emerald-100 px-4 py-2.5 rounded-xl font-bold text-xs uppercase flex items-center gap-2 hover:bg-emerald-600 hover:text-white transition-all">
                        <Download size={16} /> Export
                    </button>
                    <button onClick={() => openModal()} className="bg-indigo-600 text-white px-5 py-2.5 rounded-xl font-bold text-xs uppercase flex items-center gap-2 hover:bg-black shadow-lg shadow-indigo-100 transition-all">
                        <Plus size={16} /> Register Client
                    </button>
                </div>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                <div className="bg-slate-50 p-6 rounded-[2rem] border border-slate-100">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Authorized Partners</p>
                            <h3 className="text-3xl font-black text-slate-800 mt-1">{clients.length}</h3>
                        </div>
                        <div className="p-3 bg-white rounded-2xl shadow-sm text-indigo-600"><Building2 size={20} /></div>
                    </div>
                </div>
                <div className="bg-slate-50 p-6 rounded-[2rem] border border-slate-100">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest">System Status</p>
                            <h3 className="text-3xl font-black text-emerald-600 mt-1">Live</h3>
                        </div>
                        <div className="p-3 bg-white rounded-2xl shadow-sm text-emerald-600"><Users size={20} /></div>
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
                            <th className="px-8 py-5">Auth & Communication</th>
                            <th className="px-8 py-5">Status</th>
                            <th className="px-8 py-5 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                        {filteredClients.map(client => (
                            <tr key={client.id} className={`group transition-colors ${!client.is_active ? 'bg-slate-50/80 opacity-75' : 'hover:bg-slate-50/50'}`}>
                                <td className="px-8 py-6">
                                    <div className="flex items-center gap-3">
                                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-xs ${client.is_active ? 'bg-indigo-50 text-indigo-600' : 'bg-slate-200 text-slate-500'}`}>
                                            {client.name?.charAt(0)}
                                        </div>
                                        <p className={`font-bold text-sm ${client.is_active ? 'text-slate-800' : 'text-slate-500'}`}>{client.name}</p>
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
                                    {client.is_active ? (
                                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-600 text-[10px] font-black uppercase tracking-wider">
                                            <CheckCircle size={10} /> Active
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 text-rose-600 text-[10px] font-black uppercase tracking-wider">
                                            <XCircle size={10} /> Deactivated
                                        </span>
                                    )}
                                </td>
                                <td className="px-8 py-6 text-right">
                                    <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                        {client.is_active ? (
                                            <>
                                                <button onClick={() => openModal(client)} title="Edit Profile" className="p-2 text-slate-400 hover:text-indigo-600 bg-white rounded-lg border border-slate-100 shadow-sm transition-all">
                                                    <Edit3 size={14} />
                                                </button>
                                                <button onClick={() => handleSoftDelete(client.id)} title="Deactivate Access" className="p-2 text-slate-400 hover:text-amber-600 bg-white rounded-lg border border-slate-100 shadow-sm transition-all">
                                                    <UserX size={14} />
                                                </button>
                                            </>
                                        ) : (
                                            <button onClick={() => handleReactivate(client.id)} title="Reactivate Account" className="p-2 text-slate-400 hover:text-emerald-600 bg-white rounded-lg border border-slate-100 shadow-sm transition-all">
                                                <RefreshCcw size={14} />
                                            </button>
                                        )}
                                        <button onClick={() => handleHardDelete(client.id)} title="Permanent Purge" className="p-2 text-slate-400 hover:text-rose-500 bg-white rounded-lg border border-slate-100 shadow-sm transition-all">
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {filteredClients.length === 0 && !loading && (
                    <div className="py-20 text-center">
                        <AlertTriangle className="mx-auto text-slate-200 mb-4" size={48} />
                        <p className="text-slate-400 text-xs font-bold uppercase tracking-widest">
                            No clients found matching your criteria
                        </p>
                    </div>
                )}
            </div>

            {/* Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-50 flex items-center justify-center p-4">
                    <div className="bg-white w-full max-w-xl rounded-[3rem] p-10 relative shadow-2xl overflow-y-auto max-h-[90vh]">
                        <button onClick={() => setIsModalOpen(false)} className="absolute top-8 right-8 text-slate-300 hover:text-black">
                            <X size={24} />
                        </button>

                        <div className="mb-8">
                            <h2 className="text-xl font-black uppercase text-slate-800 tracking-tight">
                                {editingClient ? "Edit Client" : "Client Registration"}
                            </h2>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Industrial Robotics Portal Access</p>
                        </div>

                        <form onSubmit={handleSaveClient} className="grid grid-cols-2 gap-x-6 gap-y-5">
                            <div className="col-span-2 space-y-1">
                                <label className="text-[10px] font-black uppercase text-slate-400 ml-1">Organization Name</label>
                                <input name="name" defaultValue={editingClient?.name} placeholder="Company Name" className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-5 py-3.5 outline-none text-sm font-bold focus:border-indigo-200" required />
                            </div>

                            <div className="space-y-1">
                                <label className="text-[10px] font-black uppercase text-slate-400 ml-1">Primary Contact</label>
                                <input name="contact_person" defaultValue={editingClient?.contact_person} placeholder="Full Name" className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-5 py-3.5 outline-none text-sm font-medium focus:border-indigo-200" required />
                            </div>

                            <div className="space-y-1">
                                <label className="text-[10px] font-black uppercase text-slate-400 ml-1">Phone Number</label>
                                <input name="phone" defaultValue={editingClient?.phone} placeholder="+91 ..." className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-5 py-3.5 outline-none text-sm font-medium focus:border-indigo-200" required />
                            </div>

                            <div className="col-span-2 space-y-1">
                                <label className="text-[10px] font-black uppercase text-slate-400 ml-1">Physical Location</label>
                                <input name="location" defaultValue={editingClient?.location} placeholder="City, Country" className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-5 py-3.5 outline-none text-sm font-medium focus:border-indigo-200" required />
                            </div>

                            <div className="col-span-2 space-y-1">
                                <label className="text-[10px] font-black uppercase text-indigo-400 ml-1">
                                    Login Email {editingClient && "(Account ID - Non-Editable)"}
                                </label>
                                <input
                                    name="email"
                                    type="email"
                                    defaultValue={editingClient?.email}
                                    placeholder="auth@domain.com"
                                    disabled={!!editingClient}
                                    className={`w-full border rounded-2xl px-5 py-3.5 outline-none text-sm font-bold ${editingClient
                                        ? "bg-slate-100 text-slate-400 cursor-not-allowed border-slate-200"
                                        : "bg-indigo-50/30 border-indigo-100 text-indigo-900 focus:border-indigo-300"
                                        }`}
                                    required
                                />
                            </div>

                            {!editingClient && (
                                <>

                                    <div className="space-y-1">
                                        <label className="text-[10px] font-black uppercase text-slate-400 ml-1">Password</label>
                                        <div className="relative">
                                            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={14} />
                                            <input
                                                name="password"
                                                type="password"
                                                placeholder="••••••••"
                                                onChange={(e) => setPasswordInput(e.target.value)}
                                                className="w-full bg-slate-50 border border-slate-100 rounded-2xl pl-10 pr-5 py-3.5 outline-none text-sm font-medium focus:border-indigo-200"
                                                required
                                            />
                                        </div>
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-[10px] font-black uppercase text-slate-400 ml-1">Confirm</label>
                                        <div className="relative">
                                            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={14} />
                                            <input
                                                name="confirm_password"
                                                type="password"
                                                placeholder="••••••••"
                                                className="w-full bg-slate-50 border border-slate-100 rounded-2xl pl-10 pr-5 py-3.5 outline-none text-sm font-medium focus:border-indigo-200"
                                                required
                                            />
                                        </div>
                                    </div>
                                    {/* Password field indicator grid layout matching your visual */}
                                    <div className="col-span-2 grid grid-cols-2 gap-x-4 gap-y-2 px-2 py-1 select-none">
                                        <div className={`flex items-center gap-2 text-[11px] font-bold tracking-wide uppercase transition-colors duration-200 ${checkRules.length ? 'text-indigo-600' : 'text-slate-400'}`}>
                                            {checkRules.length ? <CheckCircle size={14} className="fill-indigo-50" /> : <Circle size={14} className="text-slate-200" />}
                                            6+ Characters
                                        </div>
                                        <div className={`flex items-center gap-2 text-[11px] font-bold tracking-wide uppercase transition-colors duration-200 ${checkRules.upper ? 'text-indigo-600' : 'text-slate-400'}`}>
                                            {checkRules.upper ? <CheckCircle size={14} className="fill-indigo-50" /> : <Circle size={14} className="text-slate-200" />}
                                            Upper Case
                                        </div>
                                        <div className={`flex items-center gap-2 text-[11px] font-bold tracking-wide uppercase transition-colors duration-200 ${checkRules.lower ? 'text-indigo-600' : 'text-slate-400'}`}>
                                            {checkRules.lower ? <CheckCircle size={14} className="fill-indigo-50" /> : <Circle size={14} className="text-slate-200" />}
                                            Lower Case
                                        </div>
                                        <div className={`flex items-center gap-2 text-[11px] font-bold tracking-wide uppercase transition-colors duration-200 ${checkRules.number ? 'text-indigo-600' : 'text-slate-400'}`}>
                                            {checkRules.number ? <CheckCircle size={14} className="fill-indigo-50" /> : <Circle size={14} className="text-slate-200" />}
                                            One Number
                                        </div>
                                        <div className={`col-span-2 flex items-center gap-2 text-[11px] font-bold tracking-wide uppercase transition-colors duration-200 ${checkRules.special ? 'text-indigo-600' : 'text-slate-400'}`}>
                                            {checkRules.special ? <CheckCircle size={14} className="fill-indigo-50" /> : <Circle size={14} className="text-slate-200" />}
                                            Special Symbol
                                        </div>
                                    </div>


                                </>
                            )}

                            <button type="submit" disabled={loading} className="col-span-2 py-4 bg-indigo-600 text-white rounded-2xl font-black uppercase tracking-widest hover:bg-black transition-all shadow-xl shadow-indigo-100 mt-4 disabled:bg-slate-200">
                                {loading ? "Processing..." : (editingClient ? "Update Client Profile" : "Create Account")}
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ClientsPage;