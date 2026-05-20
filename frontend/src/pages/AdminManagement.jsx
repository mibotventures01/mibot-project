import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import {
    UserPlus, Trash2, Shield, MapPin,
    Search, X, Loader2, Download, Edit3, CheckCircle2, Circle
} from 'lucide-react';

export default function AdminManagement() {
    const [users, setUsers] = useState([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState(null);
    const [loading, setLoading] = useState(false);
    const [actionLoading, setActionLoading] = useState(false);

    const [formData, setFormData] = useState({
        name: '', email: '', password: '', role: 'admin', phone: '', location: ''
    });

    // --- PASSWORD VALIDATION RULES ---
    const passwordRules = [
        { regex: /.{8,}/, msg: "8+ Characters" },
        { regex: /[A-Z]/, msg: "Upper Case" },
        { regex: /[a-z]/, msg: "Lower Case" },
        { regex: /[0-9]/, msg: "One Number" },
        { regex: /[^A-Za-z0-9]/, msg: "Special Symbol" }
    ];

    const validatePassword = (pass) => {
        if (!pass && editingUser) return { valid: true, failed: [] };
        const failed = passwordRules.filter(r => !r.regex.test(pass));
        return {
            valid: failed.length === 0,
            failed: failed.map(f => f.msg)
        };
    };

    const fetchUsers = async () => {
        setLoading(true);
        try {
            const res = await api.get('/api/admin/users');
            // Filter to only show admins in the list
            setUsers(res.data.filter(u => u.role === 'admin'));
        } catch (err) {
            console.error("Failed to load users");
        } finally {
            setLoading(false);
        }
    };

    const handleOpenAdd = () => {
        setEditingUser(null);
        setFormData({ name: '', email: '', password: '', role: 'admin', phone: '', location: '' });
        setIsModalOpen(true);
    };

    const handleOpenEdit = (user) => {
        setEditingUser(user.id);
        setFormData({
            name: user.name,
            email: user.email,
            password: '',
            role: 'admin',
            phone: user.phone || '',
            location: user.location || ''
        });
        setIsModalOpen(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        const passCheck = validatePassword(formData.password);
        if (!passCheck.valid) return;

        setActionLoading(true);
        try {
            if (editingUser) {
                await api.put(`/api/admin/users/${editingUser}`, formData);
            } else {
                await api.post('/api/admin/users', formData);
            }
            setIsModalOpen(false);
            fetchUsers();
        } catch (err) {
            alert(err.response?.data?.detail || "Action failed");
        } finally {
            setActionLoading(false);
        }
    };

    const handleDelete = async (id) => {
        if (window.confirm("Permanently remove access for this admin?")) {
            try {
                await api.delete(`/api/admin/users/${id}`);
                fetchUsers();
            } catch (err) {
                alert("Failed to delete record.");
            }
        }
    };

    const exportToCSV = () => {
        const headers = ["Name,Email,Phone,Location\n"];
        const rows = filteredUsers.map(u =>
            `${u.name},${u.email},${u.phone || 'N/A'},${u.location || 'Remote'}`
        ).join("\n");

        const blob = new Blob([headers + rows], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.setAttribute('hidden', '');
        a.setAttribute('href', url);
        a.setAttribute('download', `Admin_Export_${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    };

    useEffect(() => { fetchUsers(); }, []);

    const filteredUsers = users.filter(u =>
        u.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        u.email?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const isPasswordValid = validatePassword(formData.password).valid;

    return (
        <div className="min-h-screen bg-slate-50 p-4 md:p-8 font-sans">
            <div className="max-w-7xl mx-auto">
                {/* Header Section */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
                    <div>
                        <h1 className="text-2xl md:text-3xl font-black text-slate-900 flex items-center gap-3 tracking-tight">
                            <Shield className="text-indigo-600" size={32} /> ADMIN PANEL
                        </h1>
                        <p className="text-slate-500 font-medium">Manage system administrators and security access</p>
                    </div>
                    <div className="flex gap-3">
                        <button onClick={exportToCSV} className="flex items-center gap-2 bg-white border border-slate-200 text-slate-600 px-5 py-3 rounded-2xl font-bold hover:bg-slate-50 transition-all">
                            <Download size={18} /> Export
                        </button>
                        <button onClick={handleOpenAdd} className="flex items-center gap-2 bg-indigo-600 hover:bg-black text-white px-6 py-3 rounded-2xl font-bold transition-all shadow-lg shadow-indigo-100">
                            <UserPlus size={20} /> New Admin
                        </button>
                    </div>
                </div>

                {/* Stats Card */}
                <div className="mb-8">
                    <div className="bg-white p-5 w-fit min-w-[200px] rounded-3xl border border-slate-100 shadow-sm">
                        <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Active Administrators</p>
                        <p className="text-3xl font-black text-indigo-600">{filteredUsers.length}</p>
                    </div>
                </div>

                {/* Search Bar */}
                <div className="flex flex-col md:flex-row gap-4 mb-6">
                    <div className="relative flex-1">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                        <input type="text" placeholder="Search by name or email..." className="w-full pl-12 pr-4 py-4 bg-white border border-slate-200 rounded-2xl focus:ring-2 ring-indigo-500 outline-none font-medium transition-all"
                            value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                    </div>
                </div>

                {/* Desktop Table */}
                <div className="bg-white rounded-3xl border border-slate-100 overflow-hidden shadow-sm">
                    {loading ? (
                        <div className="p-20 flex flex-col items-center justify-center gap-4">
                            <Loader2 className="animate-spin text-indigo-600" size={40} />
                            <p className="text-slate-400 font-bold uppercase text-xs tracking-widest">Loading Admins...</p>
                        </div>
                    ) : (
                        <table className="w-full text-left">
                            <thead className="bg-slate-50">
                                <tr>
                                    <th className="p-5 text-[10px] uppercase font-black text-slate-400 tracking-widest">User Details</th>
                                    <th className="p-5 text-[10px] uppercase font-black text-slate-400 tracking-widest">Location</th>
                                    <th className="p-5 text-[10px] uppercase font-black text-slate-400 tracking-widest text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50">
                                {filteredUsers.length > 0 ? filteredUsers.map(u => (
                                    <tr key={u.id} className="hover:bg-slate-50/50 transition-colors">
                                        <td className="p-5">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-black">{u.name.charAt(0)}</div>
                                                <div>
                                                    <p className="font-bold text-slate-900">{u.name}</p>
                                                    <p className="text-xs text-slate-400">{u.email}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="p-5">
                                            <div className="flex items-center gap-1 text-xs text-slate-500 font-medium">
                                                <MapPin size={12} /> {u.location || 'Remote'}
                                            </div>
                                        </td>
                                        <td className="p-5 text-right space-x-2">
                                            <button onClick={() => handleOpenEdit(u)} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all">
                                                <Edit3 size={18} />
                                            </button>
                                            <button onClick={() => handleDelete(u.id)} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all">
                                                <Trash2 size={18} />
                                            </button>
                                        </td>
                                    </tr>
                                )) : (
                                    <tr>
                                        <td colSpan="3" className="p-10 text-center text-slate-400 font-medium">No administrators found.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>

            {/* Sidebar Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-900/60 backdrop-blur-sm p-0 md:p-4">
                    <div className="bg-white w-full max-w-md h-full md:rounded-3xl shadow-2xl p-8 overflow-y-auto animate-in slide-in-from-right relative">
                        {actionLoading && (
                            <div className="absolute inset-0 bg-white/80 z-10 flex flex-col items-center justify-center">
                                <Loader2 className="animate-spin text-indigo-600 mb-2" />
                                <span className="text-[10px] font-black uppercase text-slate-400">Processing...</span>
                            </div>
                        )}
                        <div className="flex justify-between items-center mb-8">
                            <h2 className="text-xl font-black text-slate-900 uppercase tracking-tight">
                                {editingUser ? 'Edit Admin' : 'New Admin'}
                            </h2>
                            <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-slate-100 rounded-full text-slate-400 transition-colors"><X /></button>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-5">
                            <div>
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Full Name</label>
                                <input required className="w-full p-4 bg-slate-50 rounded-2xl border-none ring-1 ring-slate-100 focus:ring-2 focus:ring-indigo-500 outline-none mt-1 font-medium"
                                    type="text" value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} />
                            </div>
                            <div>
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Email Address</label>
                                <input required className="w-full p-4 bg-slate-50 rounded-2xl border-none ring-1 ring-slate-100 focus:ring-2 focus:ring-indigo-500 outline-none mt-1 font-medium"
                                    type="email" value={formData.email} onChange={e => setFormData({ ...formData, email: e.target.value })} />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Phone</label>
                                    <input className="w-full p-4 bg-slate-50 rounded-2xl border-none ring-1 ring-slate-100 focus:ring-2 focus:ring-indigo-500 outline-none mt-1 text-sm"
                                        type="text" value={formData.phone} onChange={e => setFormData({ ...formData, phone: e.target.value })} />
                                </div>
                                <div>
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Location</label>
                                    <input className="w-full p-4 bg-slate-50 rounded-2xl border-none ring-1 ring-slate-100 focus:ring-2 focus:ring-indigo-500 outline-none mt-1 text-sm"
                                        type="text" value={formData.location} onChange={e => setFormData({ ...formData, location: e.target.value })} />
                                </div>
                            </div>

                            <div className="pt-2">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">
                                    {editingUser ? 'New Password (Optional)' : 'Password'}
                                </label>
                                <input required={!editingUser} maxLength={72} className="w-full p-4 bg-slate-50 rounded-2xl border-none ring-1 ring-slate-100 focus:ring-2 focus:ring-indigo-500 outline-none mt-1 font-mono"
                                    type="password" placeholder="••••••••" value={formData.password} onChange={e => setFormData({ ...formData, password: e.target.value })} />

                                <div className="grid grid-cols-2 gap-y-2 gap-x-4 mt-4 px-1">
                                    {passwordRules.map((rule, idx) => {
                                        const isMet = rule.regex.test(formData.password);
                                        return (
                                            <div key={idx} className="flex items-center gap-2">
                                                {isMet ?
                                                    <CheckCircle2 size={14} className="text-emerald-500" /> :
                                                    <Circle size={14} className="text-slate-200" />
                                                }
                                                <span className={`text-[10px] font-bold uppercase tracking-tight transition-colors ${isMet ? 'text-slate-900' : 'text-slate-400'}`}>
                                                    {rule.msg}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={!isPasswordValid}
                                className="w-full py-5 mt-4 bg-indigo-600 hover:bg-black disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-2xl font-black uppercase tracking-widest shadow-lg shadow-indigo-200 transition-all active:scale-[0.98] disabled:cursor-not-allowed"
                            >
                                {editingUser ? 'Update Admin' : 'Create Admin'}
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}