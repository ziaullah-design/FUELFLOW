import React from 'react';
import { Shield, Database } from 'lucide-react';
import type { AuthUser, StationInfo } from '../api/types';

interface SettingsViewProps {
  station: StationInfo | null;
  currentUser: AuthUser;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ station, currentUser }) => {
  return (
    <div className="space-y-8 animate-fadeIn">
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <h2 className="text-xl font-bold text-gray-900">System Settings & Station Profile</h2>
        <p className="text-xs text-gray-500 mt-0.5">Station particulars, currency (PKR), and authenticated PostgreSQL status.</p>
      </div>

      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 space-y-6">
        <div>
          <h3 className="text-lg font-bold text-gray-900 mb-2">Station Information</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm mt-4">
            <div className="p-4 bg-gray-50 rounded-xl border border-gray-200">
              <p className="text-xs text-gray-400 font-semibold uppercase">Station Name</p>
              <p className="font-bold text-gray-900 mt-1">{station?.name || '—'}</p>
              <p className="text-xs text-gray-500 mt-0.5">Code: {station?.code || currentUser.stationCode}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-xl border border-gray-200">
              <p className="text-xs text-gray-400 font-semibold uppercase">Base Currency</p>
              <p className="font-bold text-blue-600 mt-1">{station?.currency || 'PKR'} (Pakistani Rupee)</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-xl border border-gray-200">
              <p className="text-xs text-gray-400 font-semibold uppercase">Database Architecture</p>
              <p className="font-bold text-gray-900 mt-1 flex items-center">
                <Database className="w-4 h-4 text-emerald-600 mr-1.5" /> PostgreSQL + Prisma ORM (ACID)
              </p>
            </div>
            <div className="p-4 bg-gray-50 rounded-xl border border-gray-200">
              <p className="text-xs text-gray-400 font-semibold uppercase">Authenticated User</p>
              <p className="font-bold text-indigo-600 mt-1 capitalize flex items-center">
                <Shield className="w-4 h-4 mr-1.5" /> {currentUser.fullName} ({currentUser.role})
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
