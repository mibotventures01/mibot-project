import React, { useState, useEffect, useCallback, useMemo } from 'react';
import api from '../api/axios';
import {
    Cpu, ArrowLeft, Loader2,
    ShieldAlert, Zap, Trash2,
    Activity, BrainCircuit, Box, AlertTriangle
} from 'lucide-react';

const AnomalyAllocation = ({ client, onBack }) => {
    const [clientRobots, setClientRobots] = useState([]);
    const [aiModels, setAiModels] = useState([]);
    const [activeLinks, setActiveLinks] = useState([]);
    const [loading, setLoading] = useState(false);
    const [syncing, setSyncing] = useState(true);

    const [selectedRobot, setSelectedRobot] = useState("");
    const [selectedModel, setSelectedModel] = useState("");

    const fetchSyncData = useCallback(async () => {
        if (!client?.id) return;
        setSyncing(true);
        try {
            const [robotRes, modelRes, allocRes] = await Promise.all([
                api.get(`/api/allocations/client/${client.id}`),
                api.get('/api/anomalies/models'),
                api.get(`/api/anomalies/allocations/client/${client.id}`)
            ]);

            setClientRobots(robotRes.data.assignments || []);
            setAiModels(modelRes.data || []);
            setActiveLinks(allocRes.data || []);
        } catch (err) {
            console.error("Sync Error:", err);
        } finally {
            setSyncing(false);
        }
    }, [client?.id]);

    useEffect(() => { fetchSyncData(); }, [fetchSyncData]);

    // ── DYNAMIC DROPDOWN FILTER LAYER ────────────────────────────────────────
    // Compares fleet assignments against active allocations and extracts ONLY completely idle nodes.
    const availableRobots = useMemo(() => {
        return clientRobots.filter(assignment => {
            const isRobotLinked = activeLinks.some(
                link => link.robot_id === assignment.robot.robot_id
            );
            return !isRobotLinked;
        });
    }, [clientRobots, activeLinks]);

    const handleLinkAI = async (e) => {
        e.preventDefault();
        if (!selectedRobot || !selectedModel) return;
        setLoading(true);
        try {
            await api.post('/api/anomalies/allocate', {
                robot_id: selectedRobot,
                model_id: parseInt(selectedModel),
                client_id: client.id
            });
            setSelectedRobot("");
            setSelectedModel("");
            fetchSyncData();
        } catch (err) {
            if (err.response?.status === 400) {
                alert(`Deployment Error: ${err.response.data.detail}`);
            } else {
                alert("Deployment Error: Model allocation initialization rejected.");
            }
        } finally {
            setLoading(false);
        }
    };

    const handleSeverLink = async (id) => {
        if (!window.confirm("Sever AI connection? This will safely stop running scripts on edge hardware.")) return;
        try {
            await api.delete(`/api/anomalies/allocations/${id}`);
            fetchSyncData();
        } catch (err) {
            alert("Failed to remove AI model.");
        }
    };

    return (
        <div className="max-w-7xl mx-auto p-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-10 gap-4">
                <div>
                    <button onClick={onBack} className="flex items-center gap-2 text-slate-400 hover:text-indigo-600 mb-2 group transition-colors">
                        <ArrowLeft size={14} className="group-hover:-translate-x-1 transition-transform" />
                        <span className="text-[10px] font-black uppercase tracking-widest">Client Control Panel</span>
                    </button>
                    <h2 className="text-3xl font-black uppercase tracking-tighter text-slate-800">
                        AI Intelligence <span className="text-indigo-600">Overlay</span>
                    </h2>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1 flex items-center gap-2">
                        <span className="w-2 h-2 bg-indigo-500 rounded-full"></span>
                        Client: {client.name}
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Control Panel Forms */}
                <div className="lg:col-span-4 bg-slate-900 rounded-[2.5rem] p-8 text-white shadow-2xl h-fit">
                    <form onSubmit={handleLinkAI} className="space-y-8">
                        <div>
                            <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-3 block">Hardware Target Platform</label>
                            <div className="relative">
                                <Cpu className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
                                <select
                                    value={selectedRobot}
                                    onChange={(e) => setSelectedRobot(e.target.value)}
                                    className="w-full bg-slate-800/50 border border-slate-700/50 rounded-2xl pl-12 pr-5 py-4 text-xs font-bold outline-none focus:ring-2 focus:ring-indigo-500 appearance-none text-white cursor-pointer disabled:opacity-40"
                                    required
                                    disabled={availableRobots.length === 0}
                                >
                                    {availableRobots.length === 0 ? (
                                        <option value="">No idle nodes available...</option>
                                    ) : (
                                        <option value="">Identify Available Unit...</option>
                                    )}
                                    {availableRobots.map(item => (
                                        <option key={item.id} value={item.robot.robot_id} className="text-slate-900 bg-white font-bold">
                                            {item.robot.name} ({item.robot.robot_id})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-3 block">AI Architecture Core Module</label>
                            <div className="relative">
                                <BrainCircuit className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
                                <select
                                    value={selectedModel}
                                    onChange={(e) => setSelectedModel(e.target.value)}
                                    className="w-full bg-slate-800/50 border border-slate-700/50 rounded-2xl pl-12 pr-5 py-4 text-xs font-bold outline-none focus:ring-2 focus:ring-indigo-500 appearance-none text-white cursor-pointer"
                                    required
                                >
                                    <option value="">Select Target Core Module...</option>
                                    {aiModels.map(m => (
                                        <option key={m.id} value={m.id} className="text-slate-900 bg-white font-bold">{m.name} v{m.version}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {/* Interactive Warning banner block if allocations are maxed out */}
                        {availableRobots.length === 0 && clientRobots.length > 0 && (
                            <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-4 flex gap-3 items-start">
                                <AlertTriangle className="text-amber-400 shrink-0 mt-0.5" size={15} />
                                <p className="text-[11px] font-medium text-amber-200/80 leading-relaxed">
                                    All deployed client hardware nodes are active. Sever an operational link from the right panel to reallocate running processing resources.
                                </p>
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading || availableRobots.length === 0 || !selectedRobot || !selectedModel}
                            className={`w-full py-5 rounded-2xl font-black uppercase tracking-[0.2em] text-[10px] transition-all flex items-center justify-center gap-3 ${
                                loading || availableRobots.length === 0 ? "bg-slate-800 text-slate-600 cursor-not-allowed" : "bg-indigo-600 hover:bg-white hover:text-indigo-600 text-white active:scale-[0.99]"
                            }`}
                        >
                            {loading ? <Loader2 size={16} className="animate-spin" /> : <ShieldAlert size={16} />}
                            {loading ? "Authorizing Pipeline..." : "Authorize Model Link"}
                        </button>
                    </form>
                </div>

                {/* Status Registry Table View */}
                <div className="lg:col-span-8 bg-white border border-slate-100 rounded-[2.5rem] shadow-sm overflow-hidden flex flex-col">
                    <div className="p-8 border-b border-slate-50 flex justify-between items-center bg-slate-50/30">
                        <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Active Pipeline Deployments</h4>
                        {syncing && <Loader2 size={14} className="animate-spin text-indigo-500" />}
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead>
                                <tr className="bg-slate-50/50">
                                    <th className="px-8 py-5 text-[9px] font-black uppercase text-slate-400 tracking-[0.2em]">Robot Name</th>
                                    <th className="px-8 py-5 text-[9px] font-black uppercase text-slate-400 tracking-[0.2em]">Yolo Model</th>
                                    <th className="px-8 py-5 text-[9px] font-black uppercase text-slate-400 tracking-[0.2em]">Status</th>
                                    <th className="px-8 py-5 text-right text-[9px] font-black uppercase text-slate-400 tracking-[0.2em]">Control Matrix</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50">
                                {activeLinks.length === 0 ? (
                                    <tr>
                                        <td colSpan="4" className="py-32 text-center">
                                            <Box size={40} className="mx-auto text-slate-100 mb-4" />
                                            <p className="text-[10px] font-black text-slate-300 uppercase tracking-[0.3em]">No Active Hardware Overlays Linked</p>
                                        </td>
                                    </tr>
                                ) : (
                                    activeLinks.map((link) => (
                                        <tr key={link.id} className="group hover:bg-slate-50/80 transition-all">
                                            <td className="px-8 py-6">
                                                <div className="flex items-center gap-4">
                                                    <div className="w-10 h-10 bg-slate-900 rounded-xl flex items-center justify-center text-white shadow-sm">
                                                        <Activity size={16} />
                                                    </div>
                                                    <div>
                                                        <span className="block font-black text-xs uppercase text-slate-700 tracking-tight">
                                                            {link.robot?.name ||
                                                                clientRobots.find(r => r.robot.robot_id === link.robot_id)?.robot.name ||
                                                                "Active Unit"}
                                                        </span>
                                                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-tight block mt-0.5">
                                                            Node Ref: {link.robot_id}
                                                        </span>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-8 py-6">
                                                <div className="inline-flex items-center gap-2 bg-indigo-50 px-4 py-2 rounded-xl border border-indigo-100/50">
                                                    <BrainCircuit size={12} className="text-indigo-600" />
                                                    <span className="font-black text-[10px] text-indigo-700 uppercase tracking-tight">
                                                        {link.model?.name || "YOLO Model"} (v{link.model?.version || "1.0"})
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="px-8 py-6">
                                                <span className="flex items-center gap-2 text-[9px] font-black uppercase text-emerald-500 bg-emerald-50 px-3 py-1.5 rounded-lg w-fit border border-emerald-100/50">
                                                    <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                                                    Core Sync Active
                                                </span>
                                            </td>
                                            <td className="px-8 py-6 text-right">
                                                <button onClick={() => handleSeverLink(link.id)} className="p-2.5 text-slate-300 hover:text-rose-500 rounded-xl hover:bg-rose-50 transition-all">
                                                    <Trash2 size={16} />
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AnomalyAllocation;