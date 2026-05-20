import React from 'react';
import { Bot, BrainCircuit, ArrowLeft, ChevronRight } from 'lucide-react';

const AllocationMenu = ({ client, onChoose, onBack }) => {
    return (
        <div className="max-w-5xl mx-auto py-12 px-6 animate-in fade-in zoom-in duration-500">
            <button
                onClick={onBack}
                className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 hover:text-blue-600 transition-all mb-8"
            >
                <ArrowLeft size={14} /> Back to Clients
            </button>

            <div className="mb-12">
                <h2 className="text-3xl font-black text-slate-900 uppercase tracking-tight">
                    Manage <span className="text-blue-600">{client?.name}</span>
                </h2>
                <p className="text-xs text-slate-500 font-medium mt-2">Select the allocation pipeline for this organization.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* Option 1: Robot Deployment (Triggers AllocationConfiguration) */}
                <div
                    onClick={() => onChoose('robot')}
                    className="group relative bg-white border-2 border-slate-100 p-10 rounded-[3rem] hover:border-blue-600 hover:shadow-2xl transition-all cursor-pointer overflow-hidden"
                >
                    <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:scale-110 transition-transform text-blue-900">
                        <Bot size={120} />
                    </div>
                    <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mb-8 group-hover:bg-blue-600 group-hover:text-white transition-all">
                        <Bot size={32} />
                    </div>
                    <h3 className="text-xl font-black text-slate-900 uppercase mb-2">Robot Deployment</h3>
                    <p className="text-sm text-slate-500 font-medium leading-relaxed mb-8">
                        Assign physical hardware units (MX/Qairo) and manage inventory locations for the client.
                    </p>
                    <div className="flex items-center gap-2 text-blue-600 text-[10px] font-black uppercase tracking-widest">
                        Initialize Hardware <ChevronRight size={14} />
                    </div>
                </div>

                {/* Option 2: AI Model Allocation (Triggers AnomalyAllocation) */}
                <div
                    onClick={() => onChoose('anomalies')}
                    className="group relative bg-slate-900 border-2 border-slate-900 p-10 rounded-[3rem] hover:shadow-2xl transition-all cursor-pointer overflow-hidden"
                >
                    <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:scale-110 transition-transform text-white">
                        <BrainCircuit size={120} />
                    </div>
                    <div className="w-16 h-16 bg-white/10 text-white rounded-2xl flex items-center justify-center mb-8 group-hover:bg-indigo-500 transition-all">
                        <BrainCircuit size={32} />
                    </div>
                    <h3 className="text-xl font-black text-white uppercase mb-2">AI Model Link</h3>
                    <p className="text-sm text-slate-400 font-medium leading-relaxed mb-8">
                        Allocate YOLO models and anomaly detection logic to existing deployed robots.
                    </p>
                    <div className="flex items-center gap-2 text-indigo-400 text-[10px] font-black uppercase tracking-widest">
                        Manage Intelligence <ChevronRight size={14} />
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AllocationMenu;