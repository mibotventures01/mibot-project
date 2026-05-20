import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../api/axios';

const RobotContext = createContext();
const WS_LIVE_TTL = 20_000;

export const RobotProvider = ({ children }) => {
    const [robots, setRobots] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const refreshRobots = useCallback(async () => {
        try {
            const { data } = await api.get('/api/robots/');
            const all = Array.isArray(data) ? data : [];

            setRobots(prev => {
                const now = Date.now();

                // Merge REST data preserving live WS state
                const merged = all.map(fresh => {
                    const existing = prev.find(p => p.id === fresh.id);
                    return {
                        ...fresh,
                        is_online: existing?.is_online ?? (fresh.is_online ?? false),
                        ws_battery: existing?.ws_battery ?? null,
                        ws_cams: existing?.ws_cams ?? null,
                        ws_active: existing?.ws_active ?? null,
                        ws_temp: existing?.ws_temp ?? null,
                        _lastHb: existing?._lastHb ?? null,
                    };
                });

                // Keep WS-only robots (transmitting but not in REST list yet)
                const restIds = new Set(all.map(r => r.id));
                const wsOnly = prev.filter(r => {
                    if (restIds.has(r.id)) return false;
                    const wsLive = r._lastHb && (now - r._lastHb) < WS_LIVE_TTL;
                    return wsLive;
                });

                const combined = [...merged, ...wsOnly];

                // Show only robots that are truly live
                return combined.filter(r => {
                    const hasClient = r.client_id !== null && r.client_id !== undefined;
                    const dbLive = r.is_online === true && r.status === 'Active';
                    const wsLive = r._lastHb && (now - r._lastHb) < WS_LIVE_TTL;
                    // Only show robots that have an assigned client
                    return hasClient && (dbLive || wsLive);
                });
            });

            setError(null);
        } catch (err) {
            console.error('Robot registry sync failed:', err);
            setError('Could not sync with Robot Registry');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        refreshRobots();
        const interval = setInterval(refreshRobots, 10_000);
        return () => clearInterval(interval);
    }, [refreshRobots]);

    const mergeTelemetry = useCallback((robotId, data) => {
        setRobots(prev => {
            const exists = prev.find(r => r.id === robotId);
            if (exists) {
                // Update existing robot
                return prev.map(r =>
                    r.id === robotId
                        ? {
                            ...r,
                            is_online: true,
                            ws_battery: data.battery ?? r.ws_battery,
                            ws_cams: data.cams ?? r.ws_cams,
                            ws_active: data.active ?? r.ws_active,
                            ws_temp: data.temp ?? r.ws_temp,
                            _lastHb: Date.now(),
                        }
                        : r
                );
            }
            // Robot not in REST list — inject it as a live card
            return [...prev, {
                id: robotId,
                name: robotId,
                status: 'Active',
                is_online: true,
                ws_battery: data.battery ?? null,
                ws_cams: data.cams ?? null,
                ws_active: data.active ?? null,
                ws_temp: data.temp ?? null,
                _lastHb: Date.now(),
            }];
        });
    }, []);

    const addRobot = async (newRobot) => {
        try {
            const { data } = await api.post('/api/robots/', newRobot);
            setRobots(prev => [...prev, {
                ...data, is_online: false,
                ws_battery: null, ws_cams: null, ws_active: null, ws_temp: null, _lastHb: null,
            }]);
            return { success: true };
        } catch (err) {
            return { success: false, error: err.response?.data?.detail || 'Server Error' };
        }
    };

    const removeRobot = async (id) => {
        try {
            await api.delete(`/api/robots/${id}`);
            setRobots(prev => prev.filter(r => r.id !== id));
        } catch (err) {
            console.error('Failed to remove robot:', err);
        }
    };

    const updateRobot = async (updatedRobot) => {
        try {
            const { data } = await api.put(`/api/robots/${updatedRobot.id}`, updatedRobot);
            setRobots(prev => prev.map(r =>
                r.id === updatedRobot.id
                    ? {
                        ...data, is_online: r.is_online, ws_battery: r.ws_battery,
                        ws_cams: r.ws_cams, ws_active: r.ws_active, ws_temp: r.ws_temp, _lastHb: r._lastHb
                    }
                    : r
            ));
        } catch (err) {
            console.error('Failed to update robot:', err);
        }
    };

    return (
        <RobotContext.Provider value={{
            robots, loading, error,
            addRobot, removeRobot, updateRobot,
            refreshRobots, mergeTelemetry,
        }}>
            {children}
        </RobotContext.Provider>
    );
};

export const useRobots = () => {
    const context = useContext(RobotContext);
    if (!context) throw new Error('useRobots must be used within a RobotProvider');
    return context;
};