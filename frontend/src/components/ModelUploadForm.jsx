import React, { useState } from 'react';
import api from '../api/axios';
import { UploadCloud } from 'lucide-react';

const ModelUploadForm = ({ onUploadSuccess }) => {
    const [file, setFile] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [progress, setProgress] = useState(0);

    // Inside ModelUploadForm.jsx
    const handleUpload = async (e) => {
        e.preventDefault();
        if (!file) return alert("Please select a file");

        setUploading(true);
        const formData = new FormData(e.target);
        formData.append('file', file);

        try {
            // Updated URL to match your ai_services router
            await api.post('/api/anomalies/models/upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });

            onUploadSuccess();
            setFile(null);
            e.target.reset();
            alert("Model deployed successfully!");
        } catch (err) {
            console.error("Upload Error:", err.response);
            alert(`Upload failed: ${err.response?.data?.detail || "Check console"}`);
        } finally {
            setUploading(false);
            setProgress(0);
        }
    };

    return (
        <form onSubmit={handleUpload} className="bg-slate-900/50 p-6 rounded-2xl border border-slate-800 shadow-xl grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="col-span-2 flex items-center gap-2 mb-2">
                <UploadCloud className="text-indigo-400" />
                <h2 className="font-bold text-white">Deploy New AI Engine</h2>
            </div>

            <input name="name" placeholder="Model Name" className="bg-slate-800 border-slate-700 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500 text-white" required />
            <input name="version" placeholder="Version (e.g. 1.0.0)" className="bg-slate-800 border-slate-700 rounded-lg p-2.5 text-sm outline-none text-white" required />
            <input name="client_id" placeholder="Client Name" className="bg-slate-800 border-slate-700 rounded-lg p-2.5 text-sm outline-none text-white" />
            <input name="robot_id" placeholder="Target Robot ID" className="bg-slate-800 border-slate-700 rounded-lg p-2.5 text-sm outline-none text-white" />

            <div className="col-span-2 border-2 border-dashed border-slate-700 rounded-xl p-4 text-center hover:border-indigo-500 transition-colors relative">
                <input type="file" className="absolute inset-0 opacity-0 cursor-pointer" onChange={e => setFile(e.target.files[0])} />
                <p className="text-sm text-slate-400">{file ? file.name : "Drag & Drop AI File (.pt, .onnx, .engine)"}</p>
            </div>

            {uploading && (
                <div className="col-span-2 w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                    <div className="bg-indigo-500 h-full transition-all" style={{ width: `${progress}%` }}></div>
                </div>
            )}

            <button type="submit" disabled={uploading} className="col-span-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-lg transition-all active:scale-95 disabled:opacity-50">
                {uploading ? `Uploading ${progress}%` : "Deploy Model to Fleet"}
            </button>
        </form>
    );
};

export default ModelUploadForm;