import React, { useEffect, useState } from 'react';
import { BrandLogo } from './BrandLogo';

interface SplashScreenProps {
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onFinish }) => {
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
    }, 1750);

    const doneTimer = window.setTimeout(() => {
      onFinish();
    }, 2200);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onFinish]);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-gradient-to-br from-[#071D3B] via-[#0B1F3A] to-[#071D3B] transition-all duration-450 ease-out ${
        fadingOut ? 'opacity-0 scale-[1.02] pointer-events-none' : 'opacity-100 scale-100'
      }`}
      aria-label="Loading FUELFLOW"
    >
      {/* Subtle electric blue ambient glow */}
      <div className="pointer-events-none absolute w-80 h-80 rounded-full bg-[#1677F2]/20 blur-3xl animate-pulse" />

      <div className="relative flex flex-col items-center text-center px-6 animate-splashIn">
        <div className="bg-[#0B1F3A]/80 px-7 py-5 rounded-2xl shadow-2xl border border-white/15 mb-6">
          <BrandLogo className="w-44 h-28 sm:w-52 sm:h-32" />
        </div>

        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-blue-200/90 mb-4">
          Petrol Pump Management System
        </p>

        {/* Smooth 1.8s loading progress bar */}
        <div className="w-52 sm:w-64 h-1.5 rounded-full bg-white/15 overflow-hidden">
          <div className="h-full rounded-full bg-gradient-to-r from-[#1677F2] via-[#38BDF8] to-[#1677F2] animate-splashProgress" />
        </div>
      </div>
    </div>
  );
};
