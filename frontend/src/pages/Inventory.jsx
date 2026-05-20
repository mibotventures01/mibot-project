import React, { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, Box, Cpu, X, Camera } from 'lucide-react';

// Unified imports into a single, clean declaration
import api, { IMG_BASE } from '../api/axios'; // ✅ Corrected (no extension needed)
import { useRobots } from '../context/RobotContext';

const Inventory = () => {
    const { refreshRobots } = useRobots();  // force context refresh after delete/add

    const [robots, setRobots] = useState([]);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [selectedFile, setSelectedFile] = useState(null);
    const [previewUrl, setPreviewUrl] = useState(null);
    const [loading, setLoading] = useState(false);

    const [formData, setFormData] = useState({
        id: '', name: '', category: 'indoor', model: 'v1',
        jetson_model: '', ram: 8, storage: '128GB NVMe'
    });

    const fetchRobots = async () => {
        try {
            const res = await api.get('/api/robots');
            setRobots(res.data);
        } catch (err) {
            console.error('Inventory fetch error:', err);
        }
    };

    useEffect(() => { fetchRobots(); }, []);

    const handleFileChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            setSelectedFile(file);
            setPreviewUrl(URL.createObjectURL(file));
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Decommission this robot?')) return;
        try {
            await api.delete(`/api/robots/${id}`);
            setRobots(prev => prev.filter(r => r.id !== id));
            refreshRobots(); // immediately remove from dashboard context
        } catch (err) {
            alert('Error deleting robot');
        }
    };

    const openEditModal = (robot) => {
        setFormData(robot);
        setIsEditing(true);
        setIsModalOpen(true);
        setPreviewUrl(robot.image_url ? `${IMG_BASE}${robot.image_url}` : null);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            let robotId = formData.id;
            if (isEditing) {
                await api.put(`/api/robots/${formData.id}`, formData);
            } else {
                const res = await api.post('/api/robots', formData);
                robotId = res.data.id;
            }
            if (selectedFile && robotId) {
                const imageFormData = new FormData();
                imageFormData.append('file', selectedFile);
                await api.post(`/api/robots/${robotId}/upload-photo`, imageFormData);
            }
            setIsModalOpen(false);
            fetchRobots();
            refreshRobots(); // sync dashboard context
            resetForm();
        } catch (err) {
            alert(err.response?.data?.detail || 'Failed to save changes.');
        } finally {
            setLoading(false);
        }
    };

    const resetForm = () => {
        setFormData({ id: '', name: '', category: 'indoor', model: 'v1', jetson_model: '', ram: 8, storage: '128GB NVMe' });
        setSelectedFile(null);
        setPreviewUrl(null);
    };

    return (
        <div className="min-h-screen bg-slate-50 p-4 md:p-8 text-slate-900">
            <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-start md:items-end gap-4 mb-8">
                <div>
                    <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-900">Fleet Inventory</h1>
                    <p className="text-slate-500 mt-1">Manage and monitor your autonomous robot assets.</p>
                </div>
                <button onClick={() => { resetForm(); setIsEditing(false); setIsModalOpen(true); }}
                    className="w-full md:w-auto flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-lg font-semibold transition shadow-sm active:scale-95">
                    <Plus size={18} /> Add Robot
                </button>
            </div>

            {/* Stats */}
            <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-6 mb-8">
                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
                    <div className="p-3 bg-indigo-50 text-indigo-600 rounded-lg"><Box size={24} /></div>
                    <div>
                        <p className="text-sm text-slate-500 font-medium">Total Fleet</p>
                        <p className="text-2xl font-bold">{robots.length}</p>
                    </div>
                </div>
                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
                    <div className="p-3 bg-green-50 text-green-600 rounded-lg"><Box size={24} /></div>
                    <div>
                        <p className="text-sm text-slate-500 font-medium">Active</p>
                        <p className="text-2xl font-bold text-green-600">
                            {robots.filter(r => r.status === 'Active').length}
                        </p>
                    </div>
                </div>
                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
                    <div className="p-3 bg-slate-100 text-slate-500 rounded-lg"><Box size={24} /></div>
                    <div>
                        <p className="text-sm text-slate-500 font-medium">Inactive</p>
                        <p className="text-2xl font-bold text-slate-500">
                            {robots.filter(r => r.status !== 'Active').length}
                        </p>
                    </div>
                </div>
            </div>

            {/* Table */}
            <div className="max-w-7xl mx-auto bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[800px]">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200">
                                <th className="p-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Robot</th>
                                <th className="p-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Serial / ID</th>
                                <th className="p-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Specs</th>
                                <th className="p-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                                <th className="p-4 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {robots.length === 0 ? (
                                <tr><td colSpan={5} className="p-12 text-center text-slate-400 text-sm">No robots registered</td></tr>
                            ) : robots.map(robot => (
                                <tr key={robot.id} className="hover:bg-slate-50/50 transition-colors group">
                                    <td className="p-4">
                                        <div className="flex items-center gap-3">
                                            <div className="h-10 w-10 rounded-lg bg-slate-100 overflow-hidden border border-slate-200 flex-shrink-0">
                                                {robot.image_url
                                                    ? <img src={`${IMG_BASE}${robot.image_url}`} alt="" className="h-full w-full object-cover" />
                                                    : <div className="h-full w-full flex items-center justify-center text-slate-400"><Box size={20} /></div>
                                                }
                                            </div>
                                            <div className="font-bold text-slate-800">{robot.name}</div>
                                        </div>
                                    </td>
                                    <td className="p-4">
                                        <span className="text-xs font-mono bg-slate-100 px-2 py-1 rounded text-slate-600 border border-slate-200">
                                            {robot.id}
                                        </span>
                                    </td>
                                    <td className="p-4">
                                        <div className="flex flex-col gap-1 text-slate-600">
                                            <div className="flex items-center gap-1 text-xs"><Cpu size={12} /> {robot.jetson_model}</div>
                                            <div className="flex items-center gap-2">
                                                <span className="text-[10px] font-bold bg-indigo-50 text-indigo-700 px-1.5 rounded">{robot.ram}GB</span>
                                                <span className="text-[10px] font-bold bg-slate-50 text-slate-700 px-1.5 rounded">{robot.storage}</span>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="p-4">
                                        <div className="flex items-center gap-2">
                                            <span className={`h-2 w-2 rounded-full ${robot.status === 'Active' ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                                            <span className="text-sm font-medium text-slate-700">{robot.status || 'Inactive'}</span>
                                        </div>
                                    </td>
                                    <td className="p-4 text-right">
                                        <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <button onClick={() => openEditModal(robot)}
                                                className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-md transition">
                                                <Pencil size={18} />
                                            </button>
                                            <button onClick={() => handleDelete(robot.id)}
                                                className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition">
                                                <Trash2 size={18} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto border border-slate-200">
                        <div className="sticky top-0 px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-white/80 backdrop-blur-md z-10">
                            <h2 className="text-xl font-bold text-slate-800">{isEditing ? 'Update Robot' : 'Register New Robot'}</h2>
                            <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600"><X size={20} /></button>
                        </div>
                        <form onSubmit={handleSubmit} className="p-6 space-y-5">
                            <div className="flex flex-col items-center justify-center border-2 border-dashed border-slate-200 rounded-xl p-4 hover:bg-slate-50 transition relative">
                                {previewUrl
                                    ? <img src={previewUrl} className="h-24 w-24 object-cover rounded-lg mb-2 shadow-md" alt="Preview" />
                                    : <Camera size={32} className="text-slate-300 mb-2" />
                                }
                                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Upload Robot Photo</span>
                                <input type="file" accept="image/*" onChange={handleFileChange} className="absolute inset-0 opacity-0 cursor-pointer" />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="col-span-2">
                                    <label className="text-xs font-bold text-slate-500 uppercase mb-1 block">Serial / ID</label>
                                    <input value={formData.id || ''} readOnly
                                        placeholder={isEditing ? '' : 'ROB-AUTO-GENERATING...'}
                                        className="w-full p-2.5 border border-slate-200 rounded-lg bg-slate-50 text-slate-600 font-mono text-sm cursor-not-allowed outline-none" />
                                </div>
                                <div className="col-span-2">
                                    <label className="text-xs font-bold text-slate-500 uppercase mb-1 block">Robot Name</label>
                                    <input value={formData.name} required
                                        className="w-full p-2.5 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                                        onChange={e => setFormData({ ...formData, name: e.target.value })} />
                                </div>
                                <div className="col-span-2 sm:col-span-1">
                                    <label className="text-xs font-bold text-slate-500 uppercase mb-1 block">Category</label>
                                    <select value={formData.category}
                                        className="w-full p-2.5 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                                        onChange={e => setFormData({ ...formData, category: e.target.value })}>
                                        <option value="indoor">Indoor</option>
                                        <option value="outdoor">Outdoor</option>
                                        <option value="drone">Drone</option>
                                    </select>
                                </div>
                            </div>

                            <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-4">
                                <p className="text-xs font-bold text-indigo-600 uppercase tracking-widest">Hardware Spec</p>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="col-span-2">
                                        <input placeholder="Jetson Orin Nano" value={formData.jetson_model} required
                                            className="w-full p-2.5 bg-white border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500"
                                            onChange={e => setFormData({ ...formData, jetson_model: e.target.value })} />
                                    </div>
                                    <div>
                                        <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">RAM</label>
                                        <select value={formData.ram} className="w-full p-2.5 bg-white border border-slate-200 rounded-lg outline-none"
                                            onChange={e => setFormData({ ...formData, ram: parseInt(e.target.value) })}>
                                            {[4, 8, 16, 32, 64, 128].map(s => <option key={s} value={s}>{s} GB</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">Storage</label>
                                        <select value={formData.storage} className="w-full p-2.5 bg-white border border-slate-200 rounded-lg outline-none"
                                            onChange={e => setFormData({ ...formData, storage: e.target.value })}>
                                            {['64GB eMMC', '128GB NVMe', '256GB NVMe', '512GB NVMe', '1TB NVMe', '2TB NVMe'].map(o => <option key={o} value={o}>{o}</option>)}
                                        </select>
                                    </div>
                                </div>
                            </div>

                            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                                <button type="button" onClick={() => setIsModalOpen(false)}
                                    className="px-5 py-2 text-slate-500 font-semibold hover:text-slate-700 transition">Cancel</button>
                                <button type="submit" disabled={loading}
                                    className="bg-indigo-600 hover:bg-indigo-700 text-white px-8 py-2.5 rounded-lg font-bold shadow-lg shadow-indigo-100 transition active:scale-95 disabled:opacity-50">
                                    {loading ? 'Processing...' : isEditing ? 'Save Changes' : 'Confirm Registration'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Inventory;