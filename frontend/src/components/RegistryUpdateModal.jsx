import React, { useState } from 'react';
import api from '../api/axios';
import { Database, UploadCloud, X, Zap } from 'lucide-react';

const RegistryUpdateModal = ({ isOpen, onClose, onSuccess }) => {
    const [file, setFile] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [progress, setProgress] = useState(0);

    const handleUpload = async (e) => {
        e.preventDefault();
        const formData = new FormData(e.target);
        formData.append('file', file);

        try {
            setUploading(true);
            await api.post('/api/anomalies/models/upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            onSuccess();
            onClose();
        } catch (err) {
            alert("Upload failed. Ensure .pt, .onnx, or .engine file type.");
        } finally {
            setUploading(false);
            setProgress(0);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-300">
            {/* Dark Slate Inner Container (Mirrors Image 1 style) */}
            <div className="bg-[#5c687e] border border-slate-600 rounded-2xl w-full max-w-2xl shadow-2xl relative p-8 text-white">
                <button onClick={onClose} className="absolute top-4 right-4 text-slate-300 hover:text-white">
                    <X size={20} />
                </button>

                {/* Section Header */}
                <div className="flex items-center gap-3 mb-6">
                    <Database className="text-white" size={24} />
                    <h2 className="text-xl font-bold tracking-tight text-white">Registry Update</h2>
                </div>

                <form onSubmit={handleUpload} className="space-y-6">
                    {/* Inner Grey Form Area */}
                    <div className="bg-[#4d576b] p-6 rounded-xl border border-slate-600">
                        <div className="flex items-center gap-2 mb-4">
                            <Zap className="text-indigo-400" size={16} />
                            <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Deploy New AI Engine</h3>
                        </div>

                        {/* 2x2 Input Grid */}
                        <div className="grid grid-cols-2 gap-4">
                            <input name="name" placeholder="Model Name" required className="bg-[#363f53] border border-slate-500 rounded-lg p-3 text-sm text-white placeholder:text-slate-400 focus:border-indigo-500 outline-none" />
                            <input name="version" placeholder="Version (e.g. 1.0.0)" required className="bg-[#363f53] border border-slate-500 rounded-lg p-3 text-sm text-white placeholder:text-slate-400" />
                            <input name="client_id" placeholder="Client Name" className="bg-[#363f53] border border-slate-500 rounded-lg p-3 text-sm text-white placeholder:text-slate-400" />
                            <input name="robot_id" placeholder="Target Robot ID" className="bg-[#363f53] border border-slate-500 rounded-lg p-3 text-sm text-white placeholder:text-slate-400" />
                        </div>

                        {/* Dotted Drag & Drop Zone */}
                        <div className="mt-4 border-2 border-dashed border-slate-500 rounded-xl p-4 text-center hover:border-indigo-400 relative transition-colors cursor-pointer group">
                            <UploadCloud className="mx-auto text-slate-400 group-hover:text-indigo-300 mb-2" size={24} />
                            <p className="text-xs text-slate-400 group-hover:text-white">{file ? file.name : "Drag & Drop AI File (.pt, .onnx, .engine)"}</p>
                            <input type="file" required className="absolute inset-0 opacity-0 cursor-pointer" onChange={e => setFile(e.target.files[0])} />
                        </div>
                    </div>

                    {uploading && (
                        <div className="w-full bg-slate-700 h-1.5 rounded-full overflow-hidden">
                            <div className="bg-indigo-500 h-full transition-all" style={{ width: `${progress}%` }}></div>
                        </div>
                    )}

                    {/* Deploy Button */}
                    <button type="submit" disabled={uploading} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3.5 rounded-xl transition-all active:scale-95 disabled:opacity-50 shadow-lg shadow-indigo-600/20">
                        {uploading ? `Processing ${progress}%` : "Deploy Model to Fleet"}
                    </button>
                </form>
            </div>
        </div>
    );
};

export default RegistryUpdateModal;