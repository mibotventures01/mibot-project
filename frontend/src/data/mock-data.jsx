// D:/MiBOT-Project/frontend/src/data/mock-data.jsx

export const locations = [
    { id: 'loc-1', name: 'Chennai Industrial Park', status: 'safe', alerts: 0, alertHistory: [2, 1, 0, 0, 0, 0, 0], trend: 12 },
    { id: 'loc-2', name: 'Nagercoil Facility', status: 'warning', alerts: 3, alertHistory: [0, 1, 4, 2, 5, 3, 3], trend: -5 }
];

export const sites = [
    {
        id: 'site-1',
        locationId: 'loc-1',
        name: 'Warehouse Alpha',
        status: 'Operational',
        onlineRovers: 4,
        totalRovers: 5,
        criticalHazards: 0,
        healthScore: 95,
        lastActivity: new Date()
    }
];

export const rovers = [
    {
        id: 'rov-01',
        siteId: 'site-1',
        name: 'Qairo-Bot 01',
        status: 'ACTIVE',
        battery: 85,
        alertCount: 0,
        signalStrength: 92,
        uptime: 99.8,
        lastDataReceived: new Date(),
        lastImageUrl: 'https://images.unsplash.com/photo-1581094794329-c8112a89af12?w=200&h=150&fit=crop'
    }
];

export const hazards = [
    // Example in mock-data.js
    {
        id: "HZ-001",
        roverId: "rover-1",
        ucCode: "ANOMALY_DET_01", // <--- Ensure this key is exactly 'ucCode'
        category: "Industrial",
        severity: "High",
        description: "Unidentified object near turbine base.",
        confidence: 98,
        timestamp: new Date(),
        evidenceUrl: "https://example.com/image.jpg"
    }
];

export const hazardCategories = ['Work at Height', 'PPE Compliance', 'Excavation', 'Electrical', 'Obstruction', 'Others'];

// --- Helper Functions (Named Exports) ---

export const getLocationById = (id) => locations.find(l => l.id === id);
export const getSiteById = (id) => sites.find(s => s.id === id);
export const getRoverById = (id) => rovers.find(r => r.id === id);
export const getHazardsByRover = (id) => hazards.filter(h => h.roverId === id);
export const getSitesByLocation = (locationId) => sites.filter(s => s.locationId === locationId);

// The function your error was complaining about:
export const getRoversBySite = (siteId) => rovers.filter(r => r.siteId === siteId);