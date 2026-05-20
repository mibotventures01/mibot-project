import React from 'react';
import api from '../api/axios';
import { Power } from 'lucide-react';

const ModelTable = ({ models, onRefresh }) => {
    const toggleStatus = async (id) => {
        try {
            await api.put(`/models/${id}/toggle`);
            onRefresh();
        } catch (err) {
            console.error("Failed to toggle model", err);
        }
    };

    return (
        <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-300">
                <thead className="text-slate-500 font-bold border-b border-slate-800">
                    <tr>
                        <th className="p-4 uppercase tracking-wider">Name</th>
                        <th className="p-4 uppercase tracking-wider">Version</th>
                        <th className="p-4 uppercase tracking-wider">Type</th>
                        <th className="p-4 uppercase tracking-wider">Assigned To</th>
                        <th className="p-4 uppercase tracking-wider">Status</th>
                        <th className="p-4 text-right uppercase tracking-wider">Action</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                    {models.map(m => (
                        <tr key={m.id} className="hover:bg-white/5 transition-colors">
                            <td className="p-4 font-bold text-indigo-300">{m.name}</td>
                            <td className="p-4"><span className="bg-slate-800 px-2 py-1 rounded text-xs">{m.version}</span></td>
                            <td className="p-4 text-slate-400 font-mono text-xs">{m.file_type}</td>
                            <td className="p-4">
                                <div className="text-xs">
                                    <div className="text-white font-medium">{m.client_id}</div>
                                    <div className="text-slate-500">{m.robot_id}</div>
                                </div>
                            </td>
                            <td className="p-4">
                                <span className={`flex items-center gap-1.5 ${m.is_active ? 'text-emerald-400' : 'text-slate-500'}`}>
                                    <span className={`h-1.5 w-1.5 rounded-full ${m.is_active ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`}></span>
                                    {m.is_active ? 'Active' : 'Inactive'}
                                </span>
                            </td>
                            <td className="p-4 text-right">
                                <button onClick={() => toggleStatus(m.id)} className={`p-2 rounded-md transition ${m.is_active ? 'text-rose-400 hover:bg-rose-400/10' : 'text-emerald-400 hover:bg-emerald-400/10'}`}>
                                    <Power size={18} />
                                </button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
};

export default ModelTable;