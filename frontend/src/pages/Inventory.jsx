import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Pencil, Trash2, Box, Cpu, X, Camera, Search, Filter, ChevronDown } from 'lucide-react';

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

    // Filter & Search Workspace States
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedCategory, setSelectedCategory] = useState("All");
    const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState(false);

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

    // ── HIGH-PERFORMANCE REACTIVE SEARCH AND FILTER MATRICES ────────────────
    const filteredRobots = useMemo(() => {
        return robots.filter(robot => {
            const matchQuery = searchTerm.toLowerCase().trim();
            const matchesSearch = 
                robot.name?.toLowerCase().includes(matchQuery) ||
                robot.id?.toLowerCase().includes(matchQuery);
            
            const matchesCategory = 
                selectedCategory === "All" || 
                robot.category?.toLowerCase() === selectedCategory.toLowerCase();

            return matchesSearch && matchesCategory;
        });
    }, [robots, searchTerm, selectedCategory]);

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
        loading(true);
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
            {/* Header section panel */}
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

            {/* Stats Summary Panel Cards */}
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

            {/* Dynamic Real-time Searching & Filtering Tools Layout Array */}
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row gap-4 mb-6 z-20 relative">
                <div className="relative flex-1">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input
                        type="text"
                        placeholder="Search assets by hardware name or serial ID..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl py-3 pl-12 pr-6 text-xs font-bold outline-none focus:ring-2 ring-indigo-500/10 transition-all shadow-sm"
                    />
                </div>

                <div className="relative">
                    <button
                        type="button"
                        onClick={() => setIsFilterDropdownOpen(!isFilterDropdownOpen)}
                        className="w-full sm:w-48 bg-white border border-slate-200 px-4 py-3 rounded-xl flex items-center justify-between text-xs font-bold tracking-tight text-slate-700 hover:border-indigo-500 transition-all shadow-sm"
                    >
                        <div className="flex items-center gap-2">
                            <Filter size={14} className="text-indigo-500" />
                            <span className="capitalize">Category: {selectedCategory}</span>
                        </div>
                        <ChevronDown size={14} className={`text-slate-400 transition-transform ${isFilterDropdownOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {isFilterDropdownOpen && (
                        <div className="absolute top-full right-0 mt-2 w-full sm:w-48 bg-white border border-slate-200 rounded-xl shadow-xl z-30 overflow-hidden py-1">
                            {["All", "Indoor", "Outdoor", "Drone"].map((cat) => (
                                <button
                                    key={cat}
                                    type="button"
                                    onClick={() => { setSelectedCategory(cat); setIsFilterDropdownOpen(false); }}
                                    className={`w-full text-left px-4 py-2.5 text-xs font-semibold transition-colors hover:bg-slate-50 ${selectedCategory === cat ? 'text-indigo-600 bg-indigo-50/40 font-bold' : 'text-slate-600'}`}
                                >
                                    {cat === "All" ? "All Categories" : cat}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Registry Inventory Table Presentation Grid */}
            <div className="max-w-7xl mx-auto bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden z-10 relative">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[800px]">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200">
                                <th className="p-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Robot Platform Description</th>
                                <th className="p-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Serial / Node ID</th>
                                <th className="p-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Specification Allocation</th>
                                <th className="p-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Operational Status</th>
                                <th className="p-4 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">Actions Matrix</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {filteredRobots.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="p-16 text-center text-slate-400 text-sm font-semibold uppercase tracking-wider">
                                        No machine components match selected criteria
                                    </td>
                                </tr>
                            ) : (
                                filteredRobots.map(robot => (
                                    <tr key={robot.id} className="hover:bg-slate-50/50 transition-colors group">
                                        <td className="p-4">
                                            <div className="flex items-center gap-3">
                                                <div className="h-10 w-10 rounded-lg bg-slate-100 overflow-hidden border border-slate-200 flex-shrink-0">
                                                    {robot.image_url
                                                        ? <img src={`${IMG_BASE}${robot.image_url}`} alt="" className="h-full w-full object-cover" />
                                                        : <div className="h-full w-full flex items-center justify-center text-slate-400"><Box size={20} /></div>
                                                    }
                                                </div>
                                                <div>
                                                    <div className="font-bold text-slate-800 leading-none mb-1">{robot.name}</div>
                                                    <span className="text-[9px] font-black tracking-widest bg-slate-100 text-slate-500 rounded px-1.5 py-0.5 uppercase border border-slate-200/40">{robot.category}</span>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="p-4">
                                            <span className="text-xs font-mono bg-slate-100 px-2 py-1 rounded text-slate-600 border border-slate-200 font-bold shadow-sm">
                                                {robot.id}
                                            </span>
                                        </td>
                                        <td className="p-4">
                                            <div className="flex flex-col gap-1 text-slate-600">
                                                <div className="flex items-center gap-1 text-xs font-bold text-slate-700"><Cpu size={12} className="text-indigo-500" /> {robot.jetson_model}</div>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-[10px] font-black bg-indigo-50 text-indigo-700 px-1.5 rounded">{robot.ram}GB RAM</span>
                                                    <span className="text-[10px] font-black bg-slate-100 text-slate-700 px-1.5 rounded">{robot.storage}</span>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="p-4">
                                            <div className="flex items-center gap-2">
                                                <span className={`h-2 w-2 rounded-full ${robot.status === 'Active' ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'}`} />
                                                <span className="text-xs font-bold text-slate-700">{robot.status || 'Inactive'}</span>
                                            </div>
                                        </td>
                                        <td className="p-4 text-right">
                                            <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                                <button onClick={() => openEditModal(robot)}
                                                    className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-md transition">
                                                    <Pencil size={16} />
                                                </button>
                                                <button onClick={() => handleDelete(robot.id)}
                                                    className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition">
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Dynamic Creation / Modification Modal Context Area */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto border border-slate-200">
                        <div className="sticky top-0 px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-white/80 backdrop-blur-md z-10">
                            <h2 className="text-xl font-bold text-slate-800">{isEditing ? 'Update Asset Specs' : 'Register New Fleet Platform'}</h2>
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
                                        className="w-full p-2.5 border border-slate-200 rounded-lg bg-slate-50 text-slate-600 font-mono text-sm cursor-not-allowed outline-none font-bold" />
                                </div>
                                <div className="col-span-2">
                                    <label className="text-xs font-bold text-slate-500 uppercase mb-1 block">Robot Name</label>
                                    <input value={formData.name} required
                                        className="w-full p-2.5 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none font-bold text-xs"
                                        onChange={e => setFormData({ ...formData, name: e.target.value })} />
                                </div>
                                <div className="col-span-2 sm:col-span-1">
                                    <label className="text-xs font-bold text-slate-500 uppercase mb-1 block">Category Matrix</label>
                                    <select value={formData.category}
                                        className="w-full p-2.5 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none font-bold text-xs"
                                        onChange={e => setFormData({ ...formData, category: e.target.value })}>
                                        <option value="indoor">Indoor Unit</option>
                                        <option value="outdoor">Outdoor Unit</option>
                                        <option value="drone">Autonomous Drone</option>
                                    </select>
                                </div>
                            </div>

                            <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-4">
                                <p className="text-xs font-black text-indigo-600 uppercase tracking-widest">Hardware Architecture Specifications</p>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="col-span-2">
                                        <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">Compute Core Processor SoC</label>
                                        <input placeholder="e.g., Jetson Orin Nano (8GB)" value={formData.jetson_model} required
                                            className="w-full p-2.5 bg-white border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-xs"
                                            onChange={e => setFormData({ ...formData, jetson_model: e.target.value })} />
                                    </div>
                                    <div>
                                        <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">RAM Bank</label>
                                        <select value={formData.ram} className="w-full p-2.5 bg-white border border-slate-200 rounded-lg outline-none font-bold text-xs"
                                            onChange={e => setFormData({ ...formData, ram: parseInt(e.target.value) })}>
                                            {[4, 8, 16, 32, 64, 128].map(s => <option key={s} value={s}>{s} GB</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">Storage SSD</label>
                                        <select value={formData.storage} className="w-full p-2.5 bg-white border border-slate-200 rounded-lg outline-none font-bold text-xs"
                                            onChange={e => setFormData({ ...formData, storage: e.target.value })}>
                                            {['64GB eMMC', '128GB NVMe', '256GB NVMe', '512GB NVMe', '1TB NVMe', '2TB NVMe'].map(o => <option key={o} value={o}>{o}</option>)}
                                        </select>
                                    </div>
                                </div>
                            </div>

                            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                                <button type="button" onClick={() => setIsModalOpen(false)}
                                    className="px-5 py-2 text-slate-500 font-semibold hover:text-slate-700 transition text-xs uppercase tracking-wider">Cancel</button>
                                <button type="submit" disabled={loading}
                                    className="bg-indigo-600 hover:bg-indigo-700 text-white px-8 py-2.5 rounded-lg font-bold shadow-lg shadow-indigo-100 transition active:scale-95 disabled:opacity-50 text-xs uppercase tracking-wider">
                                    {loading ? 'Processing Array...' : isEditing ? 'Commit Overwrite' : 'Register Platform'}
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