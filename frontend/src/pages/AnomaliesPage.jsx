import React, { useState, useEffect, useMemo } from 'react';
import api from '../api/axios';
import {
    Plus, Trash2, X, UploadCloud, Edit3,
    Search, Filter, Tag, Cpu, Package,
    ChevronDown, Calendar, Database, FileCode, CheckCircle2, AlertCircle
} from 'lucide-react';

const AnomaliesPage = () => {
    const [models, setModels] = useState([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedTag, setSelectedTag] = useState("All");
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const [editingModel, setEditingModel] = useState(null);

    // Form states
    const [name, setName] = useState("");
    const [version, setVersion] = useState("");
    const [tags, setTags] = useState([]);
    const [tagInput, setTagInput] = useState("");
    const [file, setFile] = useState(null);
    const [scriptFile, setScriptFile] = useState(null);

    const fetchModels = async () => {
        try {
            const res = await api.get('/api/anomalies/models');
            setModels(res.data);
        } catch (err) {
            console.error("Registry Fetch Error:", err);
        }
    };

    useEffect(() => { fetchModels(); }, []);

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

    const uniqueTags = useMemo(() => {
        const allTags = models.flatMap(m => m.tags ? m.tags.split(',') : []);
        return ["All", ...new Set(allTags)];
    }, [models]);

    const filteredModels = useMemo(() => {
        return models.filter(m => {
            const matchesSearch = m.name.toLowerCase().includes(searchTerm.toLowerCase());
            const modelTags = m.tags ? m.tags.split(',') : [];
            const matchesTag = selectedTag === "All" || modelTags.includes(selectedTag);
            return matchesSearch && matchesTag;
        });
    }, [models, searchTerm, selectedTag]);

    const openModal = (model = null) => {
        if (model) {
            setEditingModel(model);
            setName(model.name);
            setVersion(model.version);
            setTags(model.tags ? model.tags.split(',') : []);
            setFile(null);
            setScriptFile(null);
        } else {
            setEditingModel(null);
            setName("");
            setVersion("");
            setTags([]);
            setFile(null);
            setScriptFile(null);
        }
        setIsModalOpen(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const formData = new FormData();
        formData.append('name', name);
        formData.append('version', version);
        formData.append('tags', tags.join(','));

        if (file) formData.append('file', file);
        if (scriptFile) formData.append('script_file', scriptFile);

        try {
            if (editingModel) {
                await api.put(`/api/anomalies/models/${editingModel.id}`, formData);
            } else {
                if (!file || !scriptFile) {
                    alert("Initialization rejected: Both neural weights (.pt) and architecture scripts (.py) are required for new builds.");
                    return;
                }
                await api.post('/api/anomalies/models/upload', formData);
            }
            fetchModels();
            setIsModalOpen(false);
        } catch (err) {
            alert("Deployment pipeline synchronization failed. Review terminal matrix outputs.");
        }
    };

    const deleteModel = async (id) => {
        if (!window.confirm("Purge this operational deployment cluster safely from standard routing arrays?")) return;
        try {
            await api.delete(`/api/anomalies/models/${id}`);
            fetchModels();
        } catch (err) { console.error(err); }
    };

    return (
        <div className="p-8 bg-[#F8FAFC] min-h-screen font-sans text-slate-900">
            {/* Header Platform */}
            <div className="flex justify-between items-start mb-8">
                <div>
                    <h1 className="text-3xl font-black tracking-tight text-slate-900 mb-1">NEURAL REGISTRY</h1>
                    <p className="text-slate-400 font-bold text-[10px] uppercase tracking-[0.2em]">Edge Model Versioning & Deployment Matrix</p>
                </div>
                <button
                    onClick={() => openModal()}
                    className="bg-indigo-600 hover:bg-slate-900 text-white px-5 py-3.5 rounded-xl flex items-center gap-3 transition-all shadow-lg shadow-indigo-100 group"
                >
                    <Plus size={18} className="group-hover:rotate-90 transition-transform" />
                    <span className="font-black uppercase text-[10px] tracking-widest">Add Yolo & Script</span>
                </button>
            </div>

            {/* Control Filtering Arrays */}
            <div className="flex flex-col md:flex-row gap-4 mb-6">
                <div className="relative flex-1">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input
                        type="text"
                        placeholder="Filter edge architecture arrays by tracking name..."
                        className="w-full bg-white border border-slate-200 rounded-xl py-3.5 pl-12 pr-6 text-xs font-bold outline-none focus:ring-2 ring-indigo-500/10 transition-all"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>

                <div className="relative">
                    <button
                        onClick={() => setIsFilterOpen(!isFilterOpen)}
                        className="bg-white border border-slate-200 px-4 py-3.5 rounded-xl flex items-center gap-3 text-xs font-black uppercase tracking-widest text-slate-600 hover:border-indigo-500 transition-all min-w-[160px] justify-between"
                    >
                        <div className="flex items-center gap-2">
                            <Filter size={14} className="text-indigo-500" />
                            <span>{selectedTag === "All" ? "Filter Core Tags" : selectedTag}</span>
                        </div>
                        <ChevronDown size={14} className={`transition-transform ${isFilterOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {isFilterOpen && (
                        <div className="absolute top-full right-0 mt-2 w-48 bg-white border border-slate-200 rounded-xl shadow-xl z-20 overflow-hidden">
                            <div className="py-2">
                                {uniqueTags.map((tag) => (
                                    <button
                                        key={tag}
                                        onClick={() => { setSelectedTag(tag); setIsFilterOpen(false); }}
                                        className={`w-full text-left px-4 py-2.5 text-[10px] font-black uppercase tracking-widest hover:bg-indigo-50 transition-colors ${selectedTag === tag ? 'text-indigo-600 bg-indigo-50/50' : 'text-slate-500'}`}
                                    >
                                        {tag === "All" ? "Clear Pipeline Filters" : `#${tag}`}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Main Deployment Registry Table */}
            <div className="bg-white rounded-[1.5rem] shadow-sm border border-slate-100 overflow-hidden">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="bg-slate-50/50 border-b border-slate-100">
                            <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Model Processing Engine</th>
                            <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Version Target</th>
                            <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Operational Context Tags</th>
                            <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Initialized timestamp</th>
                            <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">System Configuration Actions</th>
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
                                            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">
                                                {model.file_type ? model.file_type.toUpperCase() : 'Weights'} Engine Asset Core Bound
                                            </div>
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
                                        )) : <span className="text-slate-300 text-[10px]">No Class Allocation Matrix Set</span>}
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
                        <p className="text-xs font-black text-slate-400 uppercase tracking-[0.2em]">No hardware architecture models registered in this array cluster</p>
                    </div>
                )}
            </div>

            {/* High Fidelity Modular Control Panel Form (Register / Patch Matrix) */}
            {isModalOpen && (
                <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-md z-50 flex items-center justify-center p-4 overflow-y-auto">
                    <div className="bg-white w-full max-w-2xl rounded-[2.5rem] p-10 shadow-2xl relative my-auto border border-slate-100">
                        <button onClick={() => setIsModalOpen(false)} className="absolute top-8 right-8 text-slate-400 hover:text-slate-900 transition-colors p-1.5 hover:bg-slate-50 rounded-full">
                            <X size={18} />
                        </button>

                        <div className="mb-6">
                            <span className="text-[9px] font-black tracking-widest text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full uppercase">
                                {editingModel ? "Core Patch Configuration Panel" : "Fleet core initial deployment"}
                            </span>
                            <h2 className="text-2xl font-black tracking-tight text-slate-900 uppercase mt-2">
                                {editingModel ? `Modify: ${editingModel.name}` : "Yolo Model"}
                            </h2>
                            <p className="text-xs font-bold text-slate-400 mt-1">Specify tracking fields, identity descriptors, and pipeline file execution modules.</p>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-5">
                            {/* Metadata input layout matrix blocks */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider ml-1">Model Name</label>
                                    <input value={name} onChange={e => setName(e.target.value)} required placeholder="e.g., L&T Safety Core"
                                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs font-bold outline-none focus:bg-white focus:ring-2 ring-indigo-500/10 transition-all border-solid" />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider ml-1">Version</label>
                                    <input value={version} onChange={e => setVersion(e.target.value)} required placeholder="e.g., 2.4.0-prod"
                                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs font-bold outline-none focus:bg-white focus:ring-2 ring-indigo-500/10 transition-all border-solid" />
                                </div>
                            </div>

                            {/* Tags Configuration Interface Layout Wrapper */}
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider ml-1">System Allocation Target Identification Tags (Space Separated)</label>
                                <div className="flex flex-wrap gap-2 bg-slate-50 border border-slate-200 border-solid p-3 rounded-xl min-h-[52px] focus-within:bg-white focus-within:ring-2 ring-indigo-500/10 transition-all">
                                    {tags.map((tag, index) => (
                                        <span key={index} className="bg-slate-200 text-slate-700 text-[9px] font-black uppercase px-2.5 py-1 rounded-md flex items-center gap-1.5 border border-slate-300/30">
                                            #{tag}
                                            <X size={12} className="cursor-pointer text-slate-400 hover:text-slate-900" onClick={() => removeTag(index)} />
                                        </span>
                                    ))}
                                    <input
                                        value={tagInput}
                                        onChange={(e) => setTagInput(e.target.value)}
                                        onKeyDown={handleTagInput}
                                        placeholder={tags.length === 0 ? "Type parameter context and hit Space..." : "Add more context..."}
                                        className="bg-transparent border-none outline-none text-xs font-bold flex-1 min-w-[120px]"
                                    />
                                </div>
                            </div>

                            {/* Info Banner if Updating Layer */}
                            {editingModel && (
                                <div className="bg-amber-50 border border-amber-200/60 rounded-xl p-3.5 flex items-start gap-3">
                                    <AlertCircle className="text-amber-500 shrink-0 mt-0.5" size={16} />
                                    <p className="text-[11px] font-bold text-amber-800 leading-relaxed">
                                        <span className="font-black">Dynamic Overlay Mode:</span> Leave files empty if you don't want to change them. Uploading a new script or weight file replaces the current active assets on disk.
                                    </p>
                                </div>
                            )}

                            {/* Flexible Binary Upload Management Grid Block Interfaces */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {/* Architecture Python Pipeline Drop Zone System */}
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider ml-1">AI Processing Logic Script File (.py)</label>
                                    <div className={`border-2 border-dashed rounded-2xl p-5 text-center relative transition-all group cursor-pointer h-36 flex flex-col justify-center items-center ${scriptFile ? 'border-emerald-500 bg-emerald-50/20' : 'border-slate-200 hover:bg-slate-50'}`}>
                                        <input type="file" accept=".py" className="absolute inset-0 opacity-0 cursor-pointer z-10" onChange={e => setScriptFile(e.target.files[0])} required={!editingModel} />
                                        <FileCode className={`mb-2 transition-transform group-hover:scale-105 ${scriptFile ? 'text-emerald-500' : 'text-slate-400 group-hover:text-indigo-600'}`} size={28} />
                                        <p className="text-[11px] font-black text-slate-700 max-w-[200px] truncate px-2">
                                            {scriptFile ? scriptFile.name : "Select Orchestration Python Module"}
                                        </p>
                                        <p className="text-[9px] font-bold text-slate-400 uppercase mt-0.5 tracking-wider">
                                            {scriptFile ? `${(scriptFile.size / 1024).toFixed(1)} KB Loaded` : "Upload logic configuration (.py)"}
                                        </p>
                                    </div>
                                </div>

                                {/* Neural Layer Binary Weight Profile Drop Zone System */}
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider ml-1">Yolo Weights profile File (.pt)</label>
                                    <div className={`border-2 border-dashed rounded-2xl p-5 text-center relative transition-all group cursor-pointer h-36 flex flex-col justify-center items-center ${file ? 'border-indigo-500 bg-indigo-50/20' : 'border-slate-200 hover:bg-slate-50'}`}>
                                        <input type="file" accept=".pt" className="absolute inset-0 opacity-0 cursor-pointer z-10" onChange={e => setFile(e.target.files[0])} required={!editingModel} />
                                        <UploadCloud className={`mb-2 transition-transform group-hover:scale-105 ${file ? 'text-indigo-500' : 'text-slate-400 group-hover:text-indigo-600'}`} size={28} />
                                        <p className="text-[11px] font-black text-slate-700 max-w-[200px] truncate px-2">
                                            {file ? file.name : "Select Network Weights Engine Layers"}
                                        </p>
                                        <p className="text-[9px] font-bold text-slate-400 uppercase mt-0.5 tracking-wider">
                                            {file ? `${(file.size / (1024 * 1024)).toFixed(1)} MB Loaded` : "Upload network parameters weights (.pt)"}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* Execution Synchronization Button Panel Component Module */}
                            <button type="submit" className="w-full mt-2 py-4 bg-indigo-600 text-white rounded-xl font-black uppercase tracking-widest hover:bg-slate-900 transition-all shadow-xl shadow-indigo-100 active:scale-[0.99]">
                                {editingModel ? "Synchronize and Deploy Layer Core Patches" : "Initialize Hardware Integration Array Core"}
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AnomaliesPage;