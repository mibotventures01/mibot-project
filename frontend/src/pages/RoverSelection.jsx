import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/axios';

const RoverSelection = () => {
  const { siteId } = useParams();
  const [rovers, setRovers] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    api.get(`/robots?location_id=${siteId}`).then(res => setRovers(res.data));
  }, [siteId]);

  return (
    <div className="p-10 bg-gray-900 min-h-screen text-white">
      <h1 className="text-2xl font-bold mb-6">Select a Rover at this Site</h1>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {rovers.map(rover => (
          <button
            key={rover.id}
            onClick={() => navigate(`/rover-dashboard/${rover.id}`)}
            className={`p-4 rounded-lg border-2 ${rover.status === 'online' ? 'border-green-500 bg-green-900/20' : 'border-gray-600 bg-gray-800'}`}
          >
            <span className="block font-bold">{rover.name}</span>
            <span className="text-xs uppercase">{rover.status}</span>
          </button>
        ))}
      </div>
    </div>
  );
};

export default RoverSelection;