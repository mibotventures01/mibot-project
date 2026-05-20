import React from 'react';
import { Users, Search, ChevronRight, Box, UserCheck } from 'lucide-react';

const ClientList = ({ clients, searchTerm, setSearchTerm, onSelect }) => {
    const safeClients = Array.isArray(clients) ? clients : [];

    return (
        <div className="max-w-7xl mx-auto py-8 px-4 animate-in fade-in duration-500">
            <div className="mb-10 flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-black uppercase text-slate-900 tracking-tight">
                        Client <span className="text-blue-600">Allocation</span>
                    </h1>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">
                        Select an organization to manage Mi-Bot deployments
                    </p>
                </div>
                <div className="relative w-full md:w-80">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input
                        type="text"
                        placeholder="Search by company name..."
                        className="w-full bg-white border border-slate-200 rounded-2xl pl-12 pr-4 py-3 text-sm font-bold shadow-sm outline-none focus:ring-2 focus:ring-blue-500/10"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {safeClients
                    .filter(c => c.name?.toLowerCase().includes(searchTerm.toLowerCase()))
                    .map(client => (
                        <div
                            key={client.id}
                            onClick={() => onSelect(client)}
                            className="group bg-white border border-slate-200 p-6 rounded-[2.5rem] hover:border-blue-500 hover:shadow-2xl hover:shadow-blue-100/50 transition-all cursor-pointer"
                        >
                            <div className="flex justify-between items-start mb-6">
                                <div className="w-14 h-14 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-400 group-hover:bg-blue-600 group-hover:text-white transition-all">
                                    <Users size={28} />
                                </div>
                                <div className="px-3 py-1 rounded-full bg-slate-100 text-slate-400 text-[9px] font-black tracking-widest uppercase">
                                    ID: {client.id}
                                </div>
                            </div>
                            <h3 className="font-black text-slate-800 uppercase text-base tracking-tight">{client.name}</h3>
                            <div className="mt-2 space-y-1">
                                <p className="text-[10px] text-slate-400 font-bold uppercase flex items-center gap-1">
                                    <Box size={10} /> {client.location || 'Remote'}
                                </p>
                                <p className="text-[10px] text-blue-500 font-bold uppercase flex items-center gap-1">
                                    <UserCheck size={10} /> {client.contact_person || 'N/A'}
                                </p>
                            </div>
                            <div className="mt-6 flex items-center justify-between border-t border-slate-50 pt-4">
                                <span className="text-[10px] font-black text-slate-900 uppercase">Manage Hardware</span>
                                <ChevronRight className="text-slate-300 group-hover:text-blue-600 transition-all group-hover:translate-x-1" size={18} />
                            </div>
                        </div>
                    ))}
            </div>
        </div>
    );
};

export default ClientList;