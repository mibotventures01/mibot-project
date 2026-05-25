import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import {
    ArrowLeft, Loader2, Activity, X,
    HardDrive, Microchip, Info,
    Trash2, Monitor, Box,
    ShieldCheck, Cpu, Copy, Check, AlertTriangle
} from 'lucide-react';

const API_BASE = "/api/allocations";

const AllocationConfiguration = ({ client, onBack }) => {
    const [availableRobots, setAvailableRobots] = useState([]);
    const [isAssigning, setIsAssigning] = useState(false);
    const [selectedRobotId, setSelectedRobotId] = useState("");
    const [loading, setLoading] = useState(false);
    const [assignments, setAssignments] = useState([]);
    const [aiAllocations, setAiAllocations] = useState([]); // Tracks linked overlay profiles
    const [viewingRobot, setViewingRobot] = useState(null);
    const [copiedId, setCopiedId] = useState(null);

    const fetchResources = async () => {
        if (!client?.id) return;
        setLoading(true);
        try {
            const [invRes, statusRes, aiRes] = await Promise.all([
                api.get('/api/robots/available'),
                api.get(`${API_BASE}/client/${client.id}`),
                api.get(`/api/anomalies/allocations/client/${client.id}`) // Fetch active intelligence links
            ]);
            setAvailableRobots(invRes.data || []);
            setAssignments(statusRes.data.assignments || []);
            setAiAllocations(aiRes.data || []);
        } catch (err) {
            console.error("Critical Sync Error:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchResources();
    }, [client?.id]);

    const handleCopy = (text, id) => {
        if (!text) return;
        navigator.clipboard.writeText(text);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2000);
    };

    const handleAssign = async () => {
        if (!selectedRobotId) return;
        setLoading(true);
        try {
            await api.post(`${API_BASE}/assign`, null, {
                params: { client_id: client.id, robot_id: selectedRobotId }
            });
            await fetchResources();
            setIsAssigning(false);
            setSelectedRobotId("");
        } catch (err) {
            alert("Handshake Failed: Resource may be locked or unavailable.");
        } finally {
            setLoading(false);
        }
    };

    const handleUnassign = async (assignment) => {
        const hasActiveAi = aiAllocations.some(a => a.robot_id === assignment.robot?.id);
        
        if (hasActiveAi) {
            alert("RESTRICTION ACTIVE: This unit cannot be decommissioned while an active AI Intelligence Script Profile is assigned to it. Please sever the link in your Overlay settings first.");
            return;
        }

        const confirmMessage = `CAUTION: Decommissioning Unit ${assignment.robot?.robot_id}\n\nThis will remove the robot from ${client.name}'s fleet. Proceed?`;
        if (!window.confirm(confirmMessage)) return;

        setLoading(true);
        try {
            await api.delete(`${API_BASE}/${assignment.id}`);
            await fetchResources();
        } catch (err) {
            alert("Access Denied: Could not remove unit. Ensure all dependencies are cleared.");
        } finally {
            setLoading(false);
        }
    };

    // Helper to check if a robot dropdown item has an active core script allocation
    const getRobotAiStatus = (robotId) => {
        return aiAllocations.find(a => a.robot_id === robotId);
    };

    return (
        <div className="max-w-6xl mx-auto p-4 md:p-6 font-sans text-slate-900 animate-in fade-in duration-500">
            {/* Header section wrapper */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end mb-6 gap-4">
                <div>
                    <button onClick={onBack} className="flex items-center gap-1.5 text-slate-400 hover:text-blue-600 transition-all mb-1 group">
                        <ArrowLeft size={12} className="group-hover:-translate-x-1 transition-transform" />
                        <span className="text-[9px] font-bold uppercase tracking-widest">Back to Directory</span>
                    </button>
                    <div className="flex items-center gap-2.5">
                        <div className="p-2 bg-slate-900 text-white rounded-xl shadow-md">
                            <Monitor size={18} />
                        </div>
                        <div>
                            <h2 className="text-xl md:text-2xl font-black tracking-tight uppercase leading-none text-slate-800">
                                {client.name}
                            </h2>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em] mt-1">Fleet Management Terminal</p>
                        </div>
                    </div>
                </div>

                <button
                    onClick={() => setIsAssigning(!isAssigning)}
                    className={`group flex items-center gap-2 px-5 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all shadow-sm ${isAssigning ? 'bg-slate-100 text-slate-600' : 'bg-blue-600 text-white hover:bg-blue-700 shadow-blue-100'}`}
                >
                    {isAssigning ? <X size={14} /> : <Activity size={14} className="animate-pulse" />}
                    {isAssigning ? "Abort Setup" : "Deploy New Unit"}
                </button>
            </div>

            {/* Premium Refactored Quick Assign Dropdown Interface Panel */}
            {isAssigning && (
                <div className="bg-white border-2 border-blue-100 rounded-[2rem] p-6 mb-6 shadow-xl shadow-blue-50/50 animate-in slide-in-from-top-2 duration-300">
                    <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-end">
                        <div className="flex-1">
                            <label className="text-[10px] font-black uppercase text-blue-600 ml-1 mb-2 block tracking-widest">Identify Available Hardware Platform</label>
                            <div className="relative">
                                <select
                                    className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl font-bold text-xs outline-none focus:ring-2 focus:ring-blue-500/20 transition-all appearance-none cursor-pointer"
                                    value={selectedRobotId}
                                    onChange={(e) => setSelectedRobotId(e.target.value)}
                                >
                                    <option value="">Choose node infrastructure from register...</option>
                                    {availableRobots.map(r => {
                                        const allocatedAi = getRobotAiStatus(r.id);
                                        return (
                                            <option key={r.id} value={r.id}>
                                                {r.name || 'Unit'} [{r.robot_id}] — {r.category} {allocatedAi ? `(Active: ${allocatedAi.model?.name})` : '(No AI Core Linked)'}
                                            </option>
                                        );
                                    })}
                                </select>
                                <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                                    <Box size={14} />
                                </div>
                            </div>
                        </div>
                        <button
                            onClick={handleAssign}
                            disabled={!selectedRobotId || loading}
                            className="bg-slate-900 text-white px-8 py-4 rounded-xl font-black text-[10px] uppercase tracking-widest disabled:opacity-30 hover:bg-blue-600 transition-all flex items-center justify-center gap-2"
                        >
                            {loading ? <Loader2 size={16} className="animate-spin" /> : "Confirm Fleet Allocation"}
                        </button>
                    </div>

                    {/* Live Warning Notice context layer */}
                    {selectedRobotId && getRobotAiStatus(selectedRobotId) && (
                        <div className="mt-3 bg-amber-50 border border-amber-200/70 p-3 rounded-xl flex items-center gap-2 text-amber-800 text-[11px] font-bold">
                            <AlertTriangle size={14} className="text-amber-500 shrink-0" />
                            <span>Notice: The selected machine profile is currently bound to an intelligence configuration core ({getRobotAiStatus(selectedRobotId).model?.name}).</span>
                        </div>
                    )}
                </div>
            )}

            {/* Core Fleet Allocation Monitoring Table View Grid Matrix */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[800px]">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-100">
                                <th className="px-6 py-4 text-[9px] font-black uppercase text-slate-400 tracking-widest">Unit Specification</th>
                                <th className="px-4 py-4 text-[9px] font-black uppercase text-slate-400 tracking-widest text-center">Runtime AI Status</th>
                                <th className="px-4 py-4 text-[9px] font-black uppercase text-slate-400 tracking-widest text-center">Security Activation Key</th>
                                <th className="px-4 py-4 text-[9px] font-black uppercase text-slate-400 tracking-widest text-center">Hardware Banks</th>
                                <th className="px-6 py-4 text-[9px] font-black uppercase text-slate-400 tracking-widest text-right">System Control</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                            {assignments.length === 0 ? (
                                <tr>
                                    <td colSpan="5" className="py-16 text-center">
                                        <Box size={32} className="mx-auto text-slate-200 mb-2" />
                                        <p className="text-[10px] font-black text-slate-300 uppercase tracking-widest">No nodes assigned to client infrastructure</p>
                                    </td>
                                </tr>
                            ) : (
                                assignments.map((assign) => {
                                    const robot = assign.robot || {};
                                    const activeAi = getRobotAiStatus(robot.id);
                                    return (
                                        <tr key={assign.id} className="group hover:bg-blue-50/30 transition-colors">
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-9 h-9 bg-slate-100 flex items-center justify-center rounded-lg text-slate-500 group-hover:bg-white group-hover:shadow-sm transition-all border border-transparent group-hover:border-slate-200">
                                                        <Activity size={16} />
                                                    </div>
                                                    <div>
                                                        <h4 className="font-black text-xs uppercase text-slate-800">{robot.name || "System Base Node"}</h4>
                                                        <p className="font-mono text-[9px] text-blue-500 font-bold">{robot.robot_id || "ID-UNKNOWN"}</p>
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="px-4 py-4 text-center">
                                                {activeAi ? (
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-600 border border-indigo-100 text-[9px] font-black uppercase tracking-tight">
                                                        <Cpu size={10} className="animate-spin duration-3000" />
                                                        {activeAi.model?.name || 'Core Running'}
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-400 text-[9px] font-black uppercase tracking-tight">
                                                        Idle Logic Stack
                                                    </span>
                                                )}
                                            </td>

                                            <td className="px-4 py-4 text-center">
                                                <div className="inline-flex items-center gap-2">
                                                    <code className="text-[10px] font-black bg-slate-900 text-white px-2.5 py-1.5 rounded-lg shadow-sm tracking-tighter">
                                                        {assign.activation_code || '---'}
                                                    </code>
                                                    <button
                                                        onClick={() => handleCopy(assign.activation_code, assign.id)}
                                                        className={`p-1.5 rounded-md transition-all ${copiedId === assign.id ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-400 hover:bg-blue-600 hover:text-white'}`}
                                                    >
                                                        {copiedId === assign.id ? <Check size={12} /> : <Copy size={12} />}
                                                    </button>
                                                </div>
                                            </td>

                                            <td className="px-4 py-4 text-center">
                                                <div className="flex justify-center gap-4">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="text-[10px] font-black text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md uppercase">{robot.ram || '8'}G RAM</span>
                                                    </div>
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="text-[10px] font-black text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md uppercase">{robot.storage || '128'}G SSD</span>
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="px-6 py-4 text-right">
                                                <div className="flex justify-end gap-1">
                                                    <button onClick={() => setViewingRobot(robot)} className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all"><Info size={16} /></button>
                                                    <button
                                                        onClick={() => handleUnassign(assign)}
                                                        disabled={loading}
                                                        className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all disabled:opacity-20"
                                                    >
                                                        {loading ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Structural Profiling Specifications Info Drawer Modal */}
            {viewingRobot && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white w-full max-w-lg rounded-[2.5rem] shadow-2xl border border-slate-100 overflow-hidden animate-in zoom-in-95">
                        <div className="p-6 bg-slate-900 text-white flex justify-between items-center">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-blue-500/20 rounded-lg">
                                    <ShieldCheck size={20} className="text-blue-400" />
                                </div>
                                <div>
                                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block leading-none mb-1">Hardware DNA</span>
                                    <h3 className="text-xl font-black tracking-tighter uppercase leading-none">{viewingRobot.robot_id}</h3>
                                </div>
                            </div>
                            <button onClick={() => setViewingRobot(null)} className="p-2 hover:bg-white/10 rounded-full transition-all text-slate-400 hover:text-white">
                                <X size={20} />
                            </button>
                        </div>

                        <div className="p-8">
                            <div className="grid grid-cols-2 gap-4 mb-8">
                                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                                    <div className="flex items-center gap-2 mb-3">
                                        <Cpu size={16} className="text-blue-500" />
                                        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Compute</span>
                                    </div>
                                    <p className="text-sm font-black text-slate-800">{viewingRobot.jetson_model || 'Nvidia Jetson'}</p>
                                    <p className="text-[10px] font-bold text-slate-500 mt-1 uppercase">SoC Architecture</p>
                                </div>
                                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                                    <div className="flex items-center gap-2 mb-3">
                                        <Microchip size={16} className="text-blue-500" />
                                        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Resources</span>
                                    </div>
                                    <p className="text-sm font-black text-slate-800">{viewingRobot.ram}GB / {viewingRobot.storage}GB</p>
                                    <p className="text-[10px] font-bold text-slate-500 mt-1 uppercase">RAM/SSD Bank</p>
                                </div>
                                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                                    <div className="flex items-center gap-2 mb-3">
                                        <Box size={16} className="text-blue-500" />
                                        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Class</span>
                                    </div>
                                    <p className="text-sm font-black text-slate-800 uppercase tracking-tight">{viewingRobot.category || 'Industrial'}</p>
                                    <p className="text-[10px] font-bold text-slate-500 mt-1 uppercase">Unit Category</p>
                                </div>
                            </div>
                            <button onClick={() => setViewingRobot(null)} className="w-full bg-slate-900 text-white py-5 rounded-2xl font-black text-[11px] uppercase tracking-[0.2em] hover:bg-blue-600 transition-all flex items-center justify-center gap-2">
                                Close Profile Matrix
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AllocationConfiguration;