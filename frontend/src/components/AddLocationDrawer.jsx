import React, { useState } from 'react';
import { X, MapPin, Globe, Shield, Save, Navigation } from 'lucide-react';

export default function AddLocationDrawer({ isOpen, onClose, onSave }) {
    const [formData, setFormData] = useState({
        name: '',
        regionCode: '',
        latitude: '',
        longitude: '',
        description: '',
        status: 'Operational'
    });

    if (!isOpen) return null;

    const handleSubmit = (e) => {
        e.preventDefault();
        onSave(formData); // This would trigger your Backend API call
        onClose();
    };

    return (
        <>
            {/* Backdrop */}
            <div
                className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-40 transition-opacity"
                onClick={onClose}
            />

            {/* Drawer */}
            <div className="fixed inset-y-0 right-0 w-full max-w-xl bg-white shadow-2xl z-50 flex flex-col transform transition-transform duration-300 ease-in-out">

                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                    <div>
                        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                            <MapPin className="w-5 h-5 text-blue-600" />
                            Register New Location
                        </h2>
                        <p className="text-[11px] text-slate-500 uppercase font-bold tracking-wider">MiBOT Infrastructure Deployment</p>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-slate-200 rounded-full transition-colors">
                        <X className="w-5 h-5 text-slate-400" />
                    </button>
                </div>

                {/* Form Content */}
                <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-8 space-y-8">

                    {/* Section 1: Primary Identification */}
                    <div className="space-y-4">
                        <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                            <Globe className="w-3 h-3" /> General Identification
                        </h3>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-slate-700">Location Name</label>
                                <input
                                    type="text"
                                    placeholder="e.g. Chennai North Plant"
                                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 ring-blue-500/10 outline-none border-focus:border-blue-500 transition-all"
                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                    required
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-slate-700">Region Code</label>
                                <input
                                    type="text"
                                    placeholder="IND-TN-04"
                                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 ring-blue-500/10 outline-none transition-all"
                                    onChange={(e) => setFormData({ ...formData, regionCode: e.target.value })}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Section 2: Geospatial Coordinates */}
                    <div className="space-y-4">
                        <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                            <Navigation className="w-3 h-3" /> Geographic Telemetry
                        </h3>
                        <div className="grid grid-cols-2 gap-4 p-4 bg-blue-50/30 border border-blue-100 rounded-xl">
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-blue-900">Latitude</label>
                                <input
                                    type="text"
                                    placeholder="13.0827"
                                    className="w-full px-4 py-2.5 bg-white border border-blue-100 rounded-lg text-sm outline-none"
                                    onChange={(e) => setFormData({ ...formData, latitude: e.target.value })}
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-blue-900">Longitude</label>
                                <input
                                    type="text"
                                    placeholder="80.2707"
                                    className="w-full px-4 py-2.5 bg-white border border-blue-100 rounded-lg text-sm outline-none"
                                    onChange={(e) => setFormData({ ...formData, longitude: e.target.value })}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Section 3: Operational Status */}
                    <div className="space-y-4">
                        <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                            <Shield className="w-3 h-3" /> Deployment Configuration
                        </h3>
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-slate-700">Description</label>
                            <textarea
                                rows="3"
                                placeholder="Briefly describe the industrial environment..."
                                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 ring-blue-500/10 outline-none"
                                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-slate-700">Initial Status</label>
                            <select
                                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none"
                                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                            >
                                <option value="Operational">Operational</option>
                                <option value="Under Maintenance">Under Maintenance</option>
                                <option value="Proposed">Proposed Deployment</option>
                            </select>
                        </div>
                    </div>
                </form>

                {/* Footer Actions */}
                <div className="p-6 border-t border-slate-100 flex gap-3 bg-slate-50/50">
                    <button
                        onClick={onClose}
                        className="flex-1 px-4 py-2.5 border border-slate-200 rounded-lg text-xs font-bold text-slate-600 hover:bg-white transition-all"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleSubmit}
                        className="flex-1 px-4 py-2.5 bg-blue-600 text-white rounded-lg text-xs font-bold shadow-lg shadow-blue-600/20 hover:bg-blue-700 flex items-center justify-center gap-2 transition-all"
                    >
                        <Save className="w-3.5 h-3.5" /> Save Location
                    </button>
                </div>
            </div>
        </>
    );
}