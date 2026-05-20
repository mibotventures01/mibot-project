import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, Battery, Shield, Video, Thermometer } from 'lucide-react';

const RobotCard = ({ robot }) => {
    const navigate = useNavigate();
    const robotId = robot.robot_id || robot.id;

    const isOnline = robot.is_online === true;
    const battery = robot.ws_battery ?? null;
    const camCount = robot.ws_cams ?? null;
    const temp = robot.ws_temp ?? null;
    const hasCamera = camCount !== null && camCount > 0;

    // Three states: fully live, connected but no cam, offline
    const statusLevel =
        isOnline && hasCamera ? 'live' :
            isOnline ? 'partial' : 'offline';

    const handleViewLive = (e) => {
        e.stopPropagation();
        if (robotId) navigate(`/telemetry/${robotId}`);
    };


    const batteryColor =
        battery === null ? 'text-gray-300' :
            battery > 50 ? 'text-green-600' :
                battery > 20 ? 'text-amber-500' : 'text-red-500';

    const batteryBg =
        battery === null ? 'bg-gray-100' :
            battery > 50 ? 'bg-green-500' :
                battery > 20 ? 'bg-amber-500' : 'bg-red-500';

    const statusConfig = {
        live: { dot: 'bg-green-500 animate-pulse', badge: 'bg-green-50 text-green-700 border-green-200', label: 'Operational', border: 'border-green-200 hover:border-green-400' },
        partial: { dot: 'bg-amber-400', badge: 'bg-amber-50  text-amber-700 border-amber-200', label: 'Online — No Camera', border: 'border-amber-200  hover:border-amber-400' },
        offline: { dot: 'bg-gray-300', badge: 'bg-gray-100  text-gray-500  border-gray-200', label: 'Offline', border: 'border-gray-200   hover:border-gray-400' },
    }[statusLevel];

    return (
        <div className={`bg-white rounded-xl border transition-all duration-200 shadow-sm hover:shadow-md overflow-hidden ${statusConfig.border}`}>

            {/* ── Top accent line ── */}
            <div className={`h-0.5 w-full ${statusLevel === 'live' ? 'bg-green-400' :
                    statusLevel === 'partial' ? 'bg-amber-400' : 'bg-gray-200'
                }`} />

            <div className="p-5">
                {/* ── Header ── */}
                <div className="flex items-start justify-between mb-4">
                    <div className="flex items-start gap-3">
                        <div className={`mt-1 w-2 h-2 rounded-full flex-shrink-0 ${statusConfig.dot}`} />
                        <div>
                            <h3 className="text-sm font-bold text-gray-900 leading-tight">
                                {robot.name || robotId}
                            </h3>
                            <p className="text-[11px] text-gray-400 font-mono mt-0.5">{robotId}</p>
                        </div>
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-1 rounded-md border ${statusConfig.badge}`}>
                        {statusConfig.label}
                    </span>
                </div>

                {/* ── Metrics row ── */}
                <div className="grid grid-cols-3 gap-2 mb-4">

                    {/* Battery */}
                    <div className="bg-gray-50 rounded-lg p-2.5">
                        <div className="flex items-center gap-1 text-[9px] text-gray-400 font-semibold uppercase tracking-wide mb-1.5">
                            <Battery size={9} /> Batt
                        </div>
                        <p className={`text-sm font-bold leading-none ${batteryColor}`}>
                            {battery === null ? '—' : `${battery}%`}
                        </p>
                        <div className="mt-1.5 h-0.5 bg-gray-200 rounded-full overflow-hidden">
                            <div className={`h-full rounded-full transition-all duration-700 ${batteryBg}`}
                                style={{ width: battery !== null ? `${battery}%` : '0%' }} />
                        </div>
                    </div>

                    {/* Cameras */}
                    <div className="bg-gray-50 rounded-lg p-2.5">
                        <div className="flex items-center gap-1 text-[9px] text-gray-400 font-semibold uppercase tracking-wide mb-1.5">
                            <Video size={9} /> Cams
                        </div>
                        <p className="text-sm font-bold leading-none text-blue-600">
                            {camCount === null ? '—' : camCount}
                        </p>
                        <p className="text-[9px] text-gray-400 mt-1.5">
                            {camCount === null ? 'no data' : camCount === 0 ? 'no feed' : 'active'}
                        </p>
                    </div>

                    {/* Temp */}
                    <div className="bg-gray-50 rounded-lg p-2.5">
                        <div className="flex items-center gap-1 text-[9px] text-gray-400 font-semibold uppercase tracking-wide mb-1.5">
                            <Thermometer size={9} /> Temp
                        </div>
                        <p className={`text-sm font-bold leading-none ${temp === null ? 'text-gray-300' :
                                temp < 60 ? 'text-blue-600' :
                                    temp < 80 ? 'text-amber-500' : 'text-red-500'
                            }`}>
                            {temp === null ? '—' : `${temp}°`}
                        </p>
                        <p className="text-[9px] text-gray-400 mt-1.5">
                            {temp === null ? 'no data' : temp < 60 ? 'normal' : temp < 80 ? 'elevated' : 'critical'}
                        </p>
                    </div>
                </div>

                {/* ── Actions ── */}
                <button
                    onClick={handleViewLive}
                    className={`w-full py-2.5 rounded-lg text-xs font-bold tracking-wide flex items-center justify-center gap-2 transition-all mb-2
                        ${isOnline
                            ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm'
                            : 'bg-gray-100 hover:bg-gray-200 text-gray-500 border border-gray-200'
                        }`}
                >
                    <Activity size={13} />
                    {isOnline ? 'Open Live Telemetry' : 'View Telemetry'}
                </button>

            </div>
        </div>
    );
};

export default RobotCard;