import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    MapPin, Search, Globe, ChevronRight,
    MoreHorizontal, Download, Activity, X, FileText, Table, Building2
} from 'lucide-react';

// Internal Components
import { handleExcelExport, handlePDFExport } from '../utils/exportUtils';

export default function LocationsPage() {
    const navigate = useNavigate();

    // --- STATE MANAGEMENT ---
    const [isDownloadOpen, setIsDownloadOpen] = useState(false);
    const [locations, setLocations] = useState([]);
    const [loading, setLoading] = useState(true);
    const downloadRef = useRef(null);

    // Filter States
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");
    const [regionFilter, setRegionFilter] = useState("All");

    // --- DATA FETCHING ---
    useEffect(() => {
        const fetchLocations = async () => {
            try {
                setLoading(true);
                const dummyData = [
                    { id: 'loc-1', name: 'Chennai North Plant', client: 'Astra Group', region: 'IND-TN', sites: 4, rovers: 12, health: 'Healthy' },
                    { id: 'loc-2', name: 'Bengaluru Logistics Hub', client: 'Oiltech Engineering', region: 'IND-KA', sites: 2, rovers: 5, health: 'Warning' },
                    { id: 'loc-3', name: 'Mumbai Metro Line 3', client: 'Astra Group', region: 'IND-MH', sites: 6, rovers: 17, health: 'Healthy' },
                    { id: 'loc-4', name: 'Kochi Port Terminal', client: 'Independent Maritime', region: 'IND-KL', sites: 1, rovers: 3, health: 'Offline' },
                ];
                setLocations(dummyData);
            } finally {
                setLoading(false);
            }
        };
        fetchLocations();
    }, []);

    // Close dropdown on click-outside
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (downloadRef.current && !downloadRef.current.contains(event.target)) {
                setIsDownloadOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    // --- FILTER LOGIC ---
    const filteredLocations = locations.filter(loc => {
        const matchesSearch =
            loc.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            loc.region.toLowerCase().includes(searchTerm.toLowerCase()) ||
            loc.client.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus = statusFilter === "All" || loc.health === statusFilter;
        const matchesRegion = regionFilter === "All" || loc.region === regionFilter;
        return matchesSearch && matchesStatus && matchesRegion;
    });

    const regions = ["All", ...new Set(locations.map(l => l.region))];
    const statuses = ["All", "Healthy", "Warning", "Offline"];

    return (
        <div className="min-h-screen bg-[#F8FAFC] font-sans antialiased text-slate-900">
            {/* 1. Breadcrumbs (Reduced Padding) */}
            <div className="px-6 py-3 flex justify-between items-center border-b border-slate-200 bg-white sticky top-0 z-30">
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest">
                    <span className="text-slate-400">Infrastructure</span>
                    <ChevronRight className="w-3 h-3 text-slate-300" strokeWidth={3} />
                    <span className="text-blue-600">Location Management</span>
                </div>
                <div className="flex items-center gap-2 px-2.5 py-1 bg-blue-50 rounded-md border border-blue-100">
                    <div className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-pulse" />
                    <span className="text-[9px] font-black text-blue-700 uppercase">System Live</span>
                </div>
            </div>

            <div className="p-6 space-y-5">
                {/* 2. Header (Medium Typography / Tight Layout) */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-xl font-black text-slate-900 tracking-tight">Deployment Hubs</h1>
                        <p className="text-xs text-slate-500 font-medium tracking-tight">Monitoring {locations.length} regional sectors.</p>
                    </div>

                    <div className="flex items-center gap-3 relative" ref={downloadRef}>
                        <button
                            onClick={() => setIsDownloadOpen(!isDownloadOpen)}
                            className="bg-white px-4 py-2 rounded-xl border border-slate-200 text-[10px] font-black uppercase tracking-widest text-slate-600 hover:bg-slate-50 transition-all flex items-center gap-2 shadow-sm"
                        >
                            <Download className="w-3.5 h-3.5" strokeWidth={3} /> Export Report
                        </button>

                        {isDownloadOpen && (
                            <div className="absolute top-11 right-0 w-52 bg-white border border-slate-200 shadow-xl rounded-xl z-50 overflow-hidden ring-1 ring-black/5">
                                <button
                                    onClick={() => { handleExcelExport(filteredLocations); setIsDownloadOpen(false); }}
                                    className="w-full flex items-center gap-3 px-4 py-3 text-[10px] font-bold text-slate-700 hover:bg-slate-50 border-b border-slate-100 transition-colors uppercase tracking-tight"
                                >
                                    <Table className="w-4 h-4 text-emerald-500" /> Excel (.xlsx)
                                </button>
                                <button
                                    onClick={() => { handlePDFExport(filteredLocations); setIsDownloadOpen(false); }}
                                    className="w-full flex items-center gap-3 px-4 py-3 text-[10px] font-bold text-slate-700 hover:bg-slate-50 transition-colors uppercase tracking-tight"
                                >
                                    <FileText className="w-4 h-4 text-rose-500" /> PDF (.pdf)
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {/* 3. Global Stats (Medium Size / Reduced Height) */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <StatBox label="Total Regions" value={locations.length} icon={<Globe size={18} />} />
                    <StatBox label="Active Sites" value={locations.reduce((acc, l) => acc + l.sites, 0)} icon={<MapPin size={18} />} />
                    <StatBox label="Live Fleet" value={locations.reduce((acc, l) => acc + l.rovers, 0)} color="text-blue-600" icon={<Activity size={18} />} />
                    <StatBox label="Anomalies" value="02" color="text-rose-600" icon={<Activity size={18} />} />
                </div>

                {/* 4. Filter Bar (Compact Layout) */}
                <div className="flex flex-col lg:flex-row gap-3">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Search hubs, regions, or clients..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold outline-none focus:border-blue-400 transition-all shadow-sm"
                        />
                    </div>
                    <div className="flex gap-2">
                        <select value={regionFilter} onChange={(e) => setRegionFilter(e.target.value)} className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-[10px] font-black uppercase tracking-tight text-slate-600 outline-none focus:border-blue-400 shadow-sm">
                            {regions.map(r => <option key={r} value={r}>{r}</option>)}
                        </select>
                        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-[10px] font-black uppercase tracking-tight text-slate-600 outline-none focus:border-blue-400 shadow-sm">
                            {statuses.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                        {(searchTerm || statusFilter !== "All" || regionFilter !== "All") && (
                            <button onClick={() => { setSearchTerm(""); setStatusFilter("All"); setRegionFilter("All"); }} className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition-colors border border-rose-100">
                                <X size={16} strokeWidth={3} />
                            </button>
                        )}
                    </div>
                </div>

                {/* 5. Results Table (Tight Spacing / Reduced Rows) */}
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                    {loading ? (
                        <div className="py-20 text-center text-slate-400 text-xs font-bold animate-pulse uppercase tracking-widest">Syncing Infrastructure...</div>
                    ) : (
                        <table className="w-full text-left">
                            <thead>
                                <tr className="bg-slate-50 border-b border-slate-200">
                                    <th className="px-6 py-3 text-[10px] font-black uppercase tracking-widest text-slate-400">Hub / Client</th>
                                    <th className="px-6 py-3 text-[10px] font-black uppercase tracking-widest text-slate-400">Region</th>
                                    <th className="px-6 py-3 text-[10px] font-black uppercase tracking-widest text-slate-400 text-center text-nowrap">Active Sites</th>
                                    <th className="px-6 py-3 text-[10px] font-black uppercase tracking-widest text-slate-400 text-center text-nowrap">Fleet Size</th>
                                    <th className="px-6 py-3 text-[10px] font-black uppercase tracking-widest text-slate-400">Health</th>
                                    <th className="px-6 py-3 text-[10px] font-black uppercase tracking-widest text-slate-400 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {filteredLocations.map((loc) => (
                                    <tr
                                        key={loc.id}
                                        onClick={() => navigate(`/location/${loc.id}`)}
                                        className="group hover:bg-slate-50/80 cursor-pointer transition-all"
                                    >
                                        <td className="px-6 py-3">
                                            <div className="flex items-center gap-3">
                                                <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400 group-hover:bg-slate-900 group-hover:text-white transition-all">
                                                    <MapPin size={16} />
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="text-sm font-bold text-slate-900 leading-none">{loc.name}</span>
                                                    <span className="text-[10px] font-black text-blue-500 uppercase mt-1 tracking-tight flex items-center gap-1">
                                                        <Building2 size={10} /> {loc.client}
                                                    </span>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-3">
                                            <span className="text-[10px] font-black text-slate-500 bg-slate-100 px-2 py-0.5 rounded uppercase tracking-tight">
                                                {loc.region}
                                            </span>
                                        </td>
                                        <td className="px-6 py-3 text-center text-sm font-black text-slate-800">{loc.sites}</td>
                                        <td className="px-6 py-3 text-center">
                                            <div className="inline-flex items-center gap-1.5">
                                                <span className="text-sm font-black text-slate-900">{loc.rovers}</span>
                                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter">Units</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-3"><HealthBadge status={loc.health} /></td>
                                        <td className="px-6 py-3 text-right">
                                            <button className="p-2 text-slate-400 hover:text-slate-900 transition-all">
                                                <MoreHorizontal size={16} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>
        </div>
    );
}

// --- REUSABLE COMPACT COMPONENTS ---

function StatBox({ label, value, color = "text-slate-900", icon }) {
    return (
        <div className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col justify-between h-28 hover:border-blue-400 transition-all group shadow-sm">
            <div className="flex justify-between items-start">
                <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">{label}</span>
                <span className="text-slate-300 group-hover:text-blue-500 transition-colors">{icon}</span>
            </div>
            <span className={`text-3xl font-black tracking-tighter ${color}`}>{value}</span>
        </div>
    );
}

function HealthBadge({ status }) {
    const styles = {
        Healthy: "bg-emerald-50 text-emerald-700 border-emerald-100",
        Warning: "bg-amber-50 text-amber-700 border-amber-100",
        Offline: "bg-rose-50 text-rose-700 border-rose-100"
    };
    return (
        <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border ${styles[status]} text-[9px] font-black uppercase tracking-tight`}>
            <span className={`w-1 h-1 rounded-full ${status === 'Healthy' ? 'bg-emerald-500' : status === 'Warning' ? 'bg-amber-500' : 'bg-rose-500'}`} />
            {status}
        </div>
    );
}