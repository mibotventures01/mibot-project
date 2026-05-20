import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';

const SiteSelection = () => {
  const [sites, setSites] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/locations').then(res => setSites(res.data));
  }, []);

  return (
    <div className="min-h-screen bg-gray-900 flex flex-col items-center justify-center p-6">
      <h1 className="text-3xl font-bold text-white mb-8">Select Operational Site</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 w-full max-w-5xl">
        {sites.map(site => (
          <div
            key={site.id}
            onClick={() => navigate(`/rover-selection/${site.id}`)}
            className="bg-gray-800 p-6 rounded-xl border border-gray-700 hover:border-blue-500 cursor-pointer transition transform hover:-translate-y-1 shadow-lg"
          >
            <h2 className="text-xl font-bold text-blue-400">{site.name}</h2>
            <p className="text-gray-400 mt-2">{site.address}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

export default SiteSelection;