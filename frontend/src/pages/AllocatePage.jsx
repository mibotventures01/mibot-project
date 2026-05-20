import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import ClientList from './ClientList';
import AllocationMenu from './AllocationMenu';
import AllocationConfiguration from './AllocationConfiguration';
import AnomalyAllocation from './AnomalyAllocation';

export default function AllocatePage() {
    const [view, setView] = useState('list');
    const [clients, setClients] = useState([]);
    const [selectedClient, setSelectedClient] = useState(null);
    const [searchTerm, setSearchTerm] = useState("");

    useEffect(() => {
        api.get('/api/clients/')
            .then(res => {
                const data = res.data.clients || res.data.data || (Array.isArray(res.data) ? res.data : []);
                setClients(data);
            })
            .catch(err => console.error("Directory Fetch Error:", err));
    }, []);

    return (
        <div className="min-h-full bg-[#f8fafc]">
            {view === 'list' && (
                <ClientList
                    clients={clients}
                    searchTerm={searchTerm}
                    setSearchTerm={setSearchTerm}
                    onSelect={(client) => {
                        setSelectedClient(client);
                        setView('menu'); // Shows the Two Options
                    }}
                />
            )}

            {view === 'menu' && (
                <AllocationMenu
                    client={selectedClient}
                    onChoose={(type) => setView(type)} // Receives 'robot' or 'anomalies'
                    onBack={() => {
                        setView('list');
                        setSelectedClient(null);
                    }}
                />
            )}

            {/* Path 1: Hardware */}
            {view === 'robot' && (
                <AllocationConfiguration
                    client={selectedClient}
                    onBack={() => setView('menu')}
                />
            )}

            {/* Path 2: Anomalies */}
            {view === 'anomalies' && (
                <AnomalyAllocation
                    client={selectedClient}
                    onBack={() => setView('menu')}
                />
            )}
        </div>
    );
}