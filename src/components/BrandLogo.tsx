import React from 'react';

interface BrandLogoProps {
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ className = 'w-10 h-10' }) => {
  return (
    <img
      src={`${import.meta.env.BASE_URL}fuelflow-logo.png?v=2`}
      alt="FUELFLOW — Petrol Pump Management System"
      className={`object-contain ${className}`}
    />
  );
};
