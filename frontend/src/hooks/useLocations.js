import { useState, useEffect } from 'react';
// import axios from 'axios'; 

export const useLocations = () => {
    const [locations, setLocations] = useState([]);
    const [loading, setLoading] = useState(true);

    const fetchLocations = async () => {
        try {
            // const response = await axios.get('/api/locations');
            // setLocations(response.data);

            // Mock for now:
            setLocations([
                { id: '1', name: 'Chennai Hub', region: 'South', sites: 3, rovers: 8, status: 'Operational' }
            ]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchLocations(); }, []);

    return { locations, loading, refresh: fetchLocations };
};