import React from 'react';

interface BrandLogoProps {
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ className = 'w-10 h-10' }) => {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Outer petroleum drop in deep emerald */}
      <path
        d="M32 4C32 4 12 25.5 12 40C12 51.0457 20.9543 60 32 60C43.0457 60 52 51.0457 52 40C52 25.5 32 4 32 4Z"
        fill="#047857"
      />
      {/* Dynamic inner sweep */}
      <path
        d="M32 10C32 10 17 28 17 40C17 48.2843 23.7157 55 32 55C40.2843 55 47 48.2843 47 40C47 28 32 10 32 10Z"
        fill="#052E23"
      />
      {/* Golden flame inside the drop */}
      <path
        d="M32 20C32 20 22 32.5 22 41C22 46.5228 26.4772 51 32 51C37.5228 51 42 46.5228 42 41C42 32.5 32 20 32 20Z"
        fill="#F59E0B"
      />
      <path
        d="M32 30C32 30 27 36.5 27 41.5C27 44.2614 29.2386 46.5 32 46.5C34.7614 46.5 37 44.2614 37 41.5C37 36.5 32 30 32 30Z"
        fill="#FDE68A"
      />
    </svg>
  );
};
