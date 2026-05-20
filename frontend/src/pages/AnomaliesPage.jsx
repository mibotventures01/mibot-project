import React, { useState, useEffect, useMemo } from 'react';
import api from '../api/axios';
import {
    Plus, Trash2, X, UploadCloud, Edit3,
    Search, Filter, Tag, Cpu, Package,
    MoreHorizontal, ChevronDown, Calendar, Database
} from 'lucide-react';

const AnomaliesPage = () => {
    const [models, setModels] = useState([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedTag, setSelectedTag] = useState("All");
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const [editingModel, setEditingModel] = useState(null);

    // Form States
    const [name, setName] = useState("");
    const [version, setVersion] = useState("");
    const [classLabels, setClassLabels] = useState("");
    const [tags, setTags] = useState([]);
    const [tagInput, setTagInput] = useState("");
    const [file, setFile] = useState(null);

    const fetchModels = async () => {
        try {
            const res = await api.get('/api/anomalies/models');
            setModels(res.data);
        } catch (err) {
            console.error("Registry Fetch Error:", err);
        }
    };

    useEffect(() => { fetchModels(); }, []);

    // ── Tag Handling Logic ───────────────────────────────────────────────────

    const handleTagInput = (e) => {
        if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            const val = tagInput.trim().replace(/#/g, '');
            if (val && !tags.includes(val)) {
                setTags([...tags, val]);
                setTagInput("");
            }
        }
    };

    const removeTag = (indexToRemove) => {
        setTags(tags.filter((_, index) => index !== indexToRemove));
    };

    // Get unique tags for the filter dropdown
    const uniqueTags = useMemo(() => {
        const allTags = models.flatMap(m => m.tags ? m.tags.split(',') : []);
        return ["All", ...new Set(allTags)];
    }, [models]);

    // ── Filtering Logic ──────────────────────────────────────────────────────

    const filteredModels = useMemo(() => {
        return models.filter(m => {
            const matchesSearch = m.name.toLowerCase().includes(searchTerm.toLowerCase());
            const modelTags = m.tags ? m.tags.split(',') : [];
            const matchesTag = selectedTag === "All" || modelTags.includes(selectedTag);
            return matchesSearch && matchesTag;
        });
    }, [models, searchTerm, selectedTag]);

    // ── Form Actions ─────────────────────────────────────────────────────────

    const openModal = (model = null) => {
        if (model) {
            setEditingModel(model);
            setName(model.name);
            setVersion(model.version);
            setClassLabels(model.class_labels || "");
            setTags(model.tags ? model.tags.split(',') : []);
        } else {
            setEditingModel(null);
            setName("");
            setVersion("");
            setClassLabels("");
            setTags([]);
            setFile(null);
        }
        setIsModalOpen(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const formData = new FormData();
        formData.append('name', name);
        formData.append('version', version);
        formData.append('class_labels', classLabels);
        formData.append('tags', tags.join(','));

        if (file) formData.append('file', file);

        try {
            if (editingModel) {
                await api.put(`/api/anomalies/models/${editingModel.id}`, formData);
            } else {
                await api.post('/api/anomalies/models/upload', formData);
            }
            fetchModels();
            setIsModalOpen(false);
        } catch (err) {
            alert("Deployment failed. Check console.");
        }
    };

    const deleteModel = async (id) => {
        if (!window.confirm("Purge this neural link?")) return;
        try {
            await api.delete(`/api/anomalies/models/${id}`);
            fetchModels();
        } catch (err) { console.error(err); }
    };

    return (
        <div className="p-8 bg-[#F8FAFC] min-h-screen font-sans text-slate-900">
            {/* Header Section */}
            <div className="flex justify-between items-start mb-8">
                <div>
                    <h1 className="text-3xl font-black tracking-tight text-slate-900 mb-1">NEURAL REGISTRY</h1>
                    <p className="text-slate-400 font-bold text-[10px] uppercase tracking-[0.2em]">Edge Model Versioning & Deployment</p>
                </div>
                <button
                    onClick={() => openModal()}
                    className="bg-indigo-600 hover:bg-black text-white px-5 py-3.5 rounded-xl flex items-center gap-3 transition-all shadow-lg shadow-indigo-100 group"
                >
                    <Plus size={18} className="group-hover:rotate-90 transition-transform" />
                    <span className="font-black uppercase text-[10px] tracking-widest">Register New Core</span>
                </button>
            </div>

            {/* Control Bar */}
            <div className="flex flex-col md:flex-row gap-4 mb-6">
                <div className="relative flex-1">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input
                        type="text"
                        placeholder="Search models by name..."
                        className="w-full bg-white border border-slate-200 rounded-xl py-3.5 pl-12 pr-6 text-xs font-bold outline-none focus:ring-2 ring-indigo-500/10 transition-all"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>

                {/* Tag Filter Dropdown */}
                <div className="relative">
                    <button
                        onClick={() => setIsFilterOpen(!isFilterOpen)}
                        className="bg-white border border-slate-200 px-4 py-3.5 rounded-xl flex items-center gap-3 text-xs font-black uppercase tracking-widest text-slate-600 hover:border-indigo-500 transition-all min-w-[160px] justify-between"
                    >
                        <div className="flex items-center gap-2">
                            <Filter size={14} className="text-indigo-500" />
                            <span>{selectedTag === "All" ? "Filter Tags" : selectedTag}</span>
                        </div>
                        <ChevronDown size={14} className={`transition-transform ${isFilterOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {isFilterOpen && (
                        <div className="absolute top-full right-0 mt-2 w-48 bg-white border border-slate-100 rounded-xl shadow-xl z-20 overflow-hidden animate-in fade-in slide-in-from-top-1">
                            <div className="py-2">
                                {uniqueTags.map((tag) => (
                                    <button
                                        key={tag}
                                        onClick={() => { setSelectedTag(tag); setIsFilterOpen(false); }}
                                        className={`w-full text-left px-4 py-2.5 text-[10px] font-black uppercase tracking-widest hover:bg-indigo-50 transition-colors ${selectedTag === tag ? 'text-indigo-600 bg-indigo-50/50' : 'text-slate-500'}`}
                                    >
                                        {tag === "All" ? "Clear Filters" : `#${tag}`}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Table/List View */}
            <div className="bg-white rounded-[1.5rem] shadow-sm border border-slate-100 overflow-hidden">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="bg-slate-50/50 border-b border-slate-100">
                            <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Model Info</th>
                            <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Version</th>
                            <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Classification Tags</th>
                            <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Registered</th>
                            <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                        {filteredModels.map(model => (
                            <tr key={model.id} className="hover:bg-slate-50/50 transition-colors group">
                                <td className="px-6 py-5">
                                    <div className="flex items-center gap-4">
                                        <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-lg">
                                            <Cpu size={18} />
                                        </div>
                                        <div>
                                            <div className="text-sm font-black text-slate-900">{model.name}</div>
                                            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">{model.file_type} weight file</div>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-6 py-5">
                                    <span className="bg-slate-100 text-slate-600 px-2.5 py-1 rounded-md text-[10px] font-black tracking-widest uppercase border border-slate-200">
                                        v{model.version}
                                    </span>
                                </td>
                                <td className="px-6 py-5">
                                    <div className="flex flex-wrap gap-1.5">
                                        {model.tags ? model.tags.split(',').map((tag, i) => (
                                            <span key={i} className="text-[9px] font-black text-indigo-500 uppercase">#{tag}</span>
                                        )) : <span className="text-slate-300 text-[10px]">No Tags</span>}
                                    </div>
                                </td>
                                <td className="px-6 py-5">
                                    <div className="flex items-center gap-2 text-slate-400">
                                        <Calendar size={12} />
                                        <span className="text-[10px] font-bold">{new Date(model.created_at).toLocaleDateString()}</span>
                                    </div>
                                </td>
                                <td className="px-6 py-5 text-right">
                                    <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button onClick={() => openModal(model)} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-white rounded-lg border border-transparent hover:border-slate-200 shadow-sm transition-all">
                                            <Edit3 size={16} />
                                        </button>
                                        <button onClick={() => deleteModel(model.id)} className="p-2 text-slate-400 hover:text-red-600 hover:bg-white rounded-lg border border-transparent hover:border-slate-200 shadow-sm transition-all">
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {filteredModels.length === 0 && (
                    <div className="p-20 text-center">
                        <Database className="mx-auto text-slate-200 mb-4" size={48} />
                        <p className="text-xs font-black text-slate-400 uppercase tracking-[0.2em]">No neural cores found in registry</p>
                    </div>
                )}
            </div>

            {/* Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-6">
                    <div className="bg-white w-full max-w-xl rounded-[2rem] p-10 shadow-2xl relative">
                        <button onClick={() => setIsModalOpen(false)} className="absolute top-8 right-8 text-slate-300 hover:text-black transition-colors">
                            <X size={20} />
                        </button>

                        <div className="mb-8">
                            <h2 className="text-xl font-black tracking-tight text-slate-900 uppercase">
                                {editingModel ? "Edit Configuration" : "Deploy New Core"}
                            </h2>
                            <div className="h-1 w-12 bg-indigo-500 mt-2 rounded-full" />
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-5">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Core Name</label>
                                    <input value={name} onChange={e => setName(e.target.value)} required
                                        className="w-full bg-slate-50 border border-slate-100 rounded-xl px-4 py-3.5 text-xs font-bold outline-none focus:bg-white focus:ring-2 ring-indigo-500/10" />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Version ID</label>
                                    <input value={version} onChange={e => setVersion(e.target.value)} required placeholder="1.0.0"
                                        className="w-full bg-slate-50 border border-slate-100 rounded-xl px-4 py-3.5 text-xs font-bold outline-none focus:bg-white focus:ring-2 ring-indigo-500/10" />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Detection Logic (JSON labels)</label>
                                <textarea value={classLabels} onChange={e => setClassLabels(e.target.value)}
                                    placeholder="0: safety_vest, 1: helmet..."
                                    className="w-full bg-slate-900 text-emerald-400 border-none rounded-xl px-4 py-4 text-[11px] font-mono h-20 outline-none" />
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Tags (Space to separate)</label>
                                <div className="flex flex-wrap gap-2 bg-slate-50 border border-slate-100 p-2.5 rounded-xl min-h-[50px]">
                                    {tags.map((tag, index) => (
                                        <span key={index} className="bg-slate-200 text-slate-700 text-[9px] font-black uppercase px-2.5 py-1.5 rounded-md flex items-center gap-2">
                                            {tag}
                                            <X size={10} className="cursor-pointer" onClick={() => removeTag(index)} />
                                        </span>
                                    ))}
                                    <input
                                        value={tagInput}
                                        onChange={(e) => setTagInput(e.target.value)}
                                        onKeyDown={handleTagInput}
                                        placeholder="Add tag..."
                                        className="bg-transparent border-none outline-none text-[11px] font-bold flex-1"
                                    />
                                </div>
                            </div>

                            {!editingModel && (
                                <div className="border-2 border-dashed border-slate-100 rounded-2xl p-6 text-center relative hover:bg-indigo-50/30 transition-all group cursor-pointer">
                                    <input type="file" className="absolute inset-0 opacity-0 cursor-pointer" onChange={e => setFile(e.target.files[0])} required />
                                    <UploadCloud className="mx-auto text-slate-300 mb-2 group-hover:text-indigo-500" size={32} />
                                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">
                                        {file ? file.name : "Drop weights file (.pt)"}
                                    </p>
                                </div>
                            )}

                            <button type="submit" className="w-full py-4 bg-indigo-600 text-white rounded-xl font-black uppercase tracking-widest hover:bg-black transition-all shadow-xl shadow-indigo-100">
                                {editingModel ? "Update Fleet Core" : "Initialize Hardware Link"}
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AnomaliesPage;