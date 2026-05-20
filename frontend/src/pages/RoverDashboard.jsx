import React, { useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    getRoverById,
    getSiteById,
    getLocationById,
    getHazardsByRover,
    hazardCategories,
} from '../data/mock-data';
import { RefreshCw, Download, FileText, Maximize2, Search, Eye, Filter, ArrowLeft } from 'lucide-react';
import { format } from 'date-fns';

export default function RoverDashboard() {
    const { locationId, siteId, roverId } = useParams();
    const navigate = useNavigate();

    const [searchQuery, setSearchQuery] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('all');
    const [showCriticalOnly, setShowCriticalOnly] = useState(false);

    const rover = getRoverById(roverId);
    const site = getSiteById(siteId);
    const location = getLocationById(locationId);
    const allHazards = getHazardsByRover(roverId) || [];

    const filteredHazards = useMemo(() => {
        return allHazards.filter((h) => {
            const matchesCategory = categoryFilter === 'all' || h.category === categoryFilter;
            const matchesCritical = !showCriticalOnly || h.severity === 'High';
            const matchesSearch = h.ucCode?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                h.description?.toLowerCase().includes(searchQuery.toLowerCase());
            return matchesCategory && matchesCritical && matchesSearch;
        });
    }, [allHazards, categoryFilter, searchQuery, showCriticalOnly]);

    if (!rover) return <div className="p-10 text-center font-mono text-slate-400 italic">Initializing Uplink...</div>;

    return (
        <div className="min-h-screen bg-[#fcfcfc] text-slate-800 font-sans">
            {/* 1. Top Navigation & Breadcrumbs */}
            <div className="px-6 pt-4 flex justify-between items-center text-[11px] text-slate-500 font-medium">
                <div className="flex items-center gap-4">
                    {/* Back Button */}
                    <button
                        onClick={() => navigate(-1)}
                        className="flex items-center gap-1 hover:text-blue-600 transition-colors bg-white border border-slate-200 px-2 py-1 rounded shadow-sm"
                    >
                        <ArrowLeft className="w-3 h-3" /> Back
                    </button>
                    <div className="flex gap-2">
                        <span>{location?.name}</span> / <span>{site?.name}</span> / <span className="text-slate-900 font-bold">{rover.name}</span>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <span className="bg-green-500 text-white px-2 py-0.5 rounded text-[10px] font-bold">ACTIVE</span>
                    <span>Last Seen: {format(new Date(), 'MMM dd, yyyy, hh:mm a')}</span>
                </div>
            </div>

            <div className="max-w-[1600px] mx-auto px-6 py-4 space-y-6">

                {/* 2. Header & Action Buttons */}
                <div className="flex justify-between items-end">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900 leading-tight">{rover.name} Dashboard</h1>
                        <p className="text-sm text-slate-500">Real-time safety monitoring and hazard investigation</p>
                    </div>
                    <div className="flex gap-2">
                        <button className="flex items-center px-4 py-1.5 bg-white border border-slate-200 rounded-md text-xs font-semibold hover:bg-slate-50 shadow-sm transition-all">
                            <RefreshCw className="w-3.5 h-3.5 mr-2" /> Refresh
                        </button>
                        <button className="flex items-center px-4 py-1.5 bg-white border border-slate-200 rounded-md text-xs font-semibold hover:bg-slate-50 shadow-sm transition-all">
                            <Download className="w-3.5 h-3.5 mr-2" /> Export Logs
                        </button>
                        <button className="flex items-center px-4 py-1.5 bg-white border border-slate-200 rounded-md text-xs font-semibold hover:bg-slate-50 shadow-sm transition-all">
                            <FileText className="w-3.5 h-3.5 mr-2" /> Mark Incident
                        </button>
                    </div>
                </div>

                {/* 3. Latest Snapshot Card */}
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                    <div className="px-5 py-3 border-b border-slate-100 flex justify-between items-center">
                        <h3 className="text-sm font-bold text-slate-700 uppercase tracking-tight">Latest Snapshot</h3>
                        <button className="text-[10px] flex items-center bg-slate-100 px-3 py-1 rounded hover:bg-slate-200 font-bold uppercase tracking-wider">
                            <Maximize2 className="w-3 h-3 mr-1" /> Fullscreen
                        </button>
                    </div>
                    <div className="relative">
                        <img
                            src="https://images.unsplash.com/photo-1541888946425-d81bb19240f5?w=1200"
                            className="w-full h-[300px] object-cover"
                            alt="Visual Feed"
                        />
                        <div className="absolute bottom-4 left-4 bg-black/70 text-white text-[10px] px-3 py-1.5 rounded-lg backdrop-blur-md font-mono border border-white/10">
                            {format(new Date(), 'MMM dd, yyyy, hh:mm:ss a')} | Camera: CAM-EAST-01
                        </div>
                    </div>
                </div>

                {/* 4. Hazard Summary Cards - ALL IN SINGLE LINE GRID */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    {hazardCategories.map((cat) => {
                        const hazards = allHazards.filter(h => h.category === cat);
                        const count = hazards.length;
                        const hasHighSeverity = hazards.some(h => h.severity === 'High');

                        return (
                            <div
                                key={cat}
                                onClick={() => setCategoryFilter(cat === categoryFilter ? 'all' : cat)}
                                className={`bg-white p-4 rounded-xl border transition-all cursor-pointer shadow-sm hover:shadow-md ${categoryFilter === cat ? 'ring-2 ring-blue-500 border-transparent' : 'border-slate-200'
                                    }`}
                            >
                                <div className="flex flex-col h-full justify-between gap-3">
                                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest truncate">{cat}</p>
                                    <div className="flex justify-between items-end">
                                        <span className={`text-[10px] font-black px-2 py-0.5 rounded ${count === 0 ? 'bg-green-500 text-white' :
                                            hasHighSeverity ? 'bg-red-600 text-white' : 'bg-amber-500 text-white'
                                            }`}>
                                            {count === 0 ? 'SAFE' : 'UNSAFE'}
                                        </span>
                                        <span className="text-3xl font-bold text-slate-800 tabular-nums leading-none">{count}</span>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* 5. Hazard Log Table */}
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className="p-4 border-b border-slate-100 flex items-center gap-3">
                        <div className="relative flex-1 max-w-sm">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Search by UC Code or keywords..."
                                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 ring-blue-500/10 outline-none transition-all"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>
                        <div className="flex items-center gap-2">
                            <Filter className="w-4 h-4 text-slate-400" />
                            <select
                                className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold outline-none"
                                value={categoryFilter}
                                onChange={(e) => setCategoryFilter(e.target.value)}
                            >
                                <option value="all">All Categories</option>
                                {hazardCategories.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                        </div>
                        <button
                            onClick={() => setShowCriticalOnly(!showCriticalOnly)}
                            className={`px-4 py-2 rounded-lg text-xs font-bold border transition-all ${showCriticalOnly ? 'bg-red-600 border-red-600 text-white' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                }`}
                        >
                            Critical Only
                        </button>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead className="bg-slate-50/80 border-b border-slate-100">
                                <tr className="text-[10px] font-black uppercase text-slate-400 tracking-[0.1em]">
                                    <th className="px-6 py-4">Sl No</th>
                                    <th className="px-6 py-4">Timestamp</th>
                                    <th className="px-6 py-4">Category</th>
                                    <th className="px-6 py-4">UC Code</th>
                                    <th className="px-6 py-4">Hazard Description</th>
                                    <th className="px-6 py-4 text-center">Severity</th>
                                    <th className="px-6 py-4 text-center">Evidence</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-sm">
                                {filteredHazards.map((h, i) => (
                                    <tr key={h.id} className="hover:bg-slate-50/50 transition-colors">
                                        <td className="px-6 py-4 text-slate-300 font-mono text-xs">{i + 1}</td>
                                        <td className="px-6 py-4 text-slate-500 whitespace-nowrap">{format(new Date(h.timestamp), 'HH:mm')}</td>
                                        <td className="px-6 py-4 font-medium">{h.category}</td>
                                        <td className="px-6 py-4"><span className="bg-blue-50 text-blue-700 px-2 py-1 rounded text-xs font-bold">{h.ucCode}</span></td>
                                        <td className="px-6 py-4 text-slate-600 italic">"{h.description}"</td>
                                        <td className="px-6 py-4 text-center">
                                            <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase border ${h.severity === 'High' ? 'bg-red-50 border-red-100 text-red-600' : 'bg-green-50 border-green-100 text-green-600'
                                                }`}>
                                                {h.severity}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            <button className="p-2 hover:bg-blue-50 rounded-full transition-colors">
                                                <Eye className="w-4 h-4 text-slate-400" />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
}