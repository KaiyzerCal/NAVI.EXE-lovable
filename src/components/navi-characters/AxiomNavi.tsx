import React from 'react';
import { motion } from 'framer-motion';

interface NaviProps {
  size?: number;
  animated?: boolean;
}

const AxiomNavi: React.FC<NaviProps> = ({ size = 200, animated = true }) => {
  const loop = (duration: number) => ({ duration, repeat: Infinity, ease: 'easeInOut' as const });
  return (
    <div style={{ width: size, height: size }}>
      <motion.svg viewBox="0 0 200 200" className="w-full h-full" initial={false}>
        {/* Orbiting geometry: Axiom is pure structure. */}
        <motion.g animate={animated ? { rotate: [0, 360] } : {}} transition={{ duration: 14, repeat: Infinity, ease: 'linear' }} style={{ originX: '100px', originY: '105px' }}>
          <path d="M100 30 L165 143 L35 143 Z" fill="none" stroke="#67e8f9" strokeWidth="1.5" opacity="0.45" />
        </motion.g>
        <ellipse cx="100" cy="178" rx="40" ry="9" fill="#0e7490" opacity="0.25" />
        <motion.g animate={animated ? { y: [0, -5, 0] } : {}} transition={loop(3)}>
          <path d="M74 122 L100 108 L126 122 L118 164 L100 176 L82 164 Z" fill="#e2e8f0" stroke="#0891b2" strokeWidth="3" />
          <path d="M70 120 L52 134 L60 154 L76 140 Z M130 120 L148 134 L140 154 L124 140 Z" fill="#94a3b8" />
          <motion.path d="M100 126 L112 140 L100 154 L88 140 Z" fill="#22d3ee" animate={animated ? { opacity: [0.5, 1, 0.5] } : {}} transition={loop(2)} />
          <path d="M76 62 L124 62 L136 88 L100 112 L64 88 Z" fill="#f8fafc" stroke="#0891b2" strokeWidth="3" />
          <rect x="78" y="78" width="44" height="14" rx="7" fill="#083344" />
          <motion.g animate={animated ? { scaleY: [1, 1, 0.15, 1] } : {}} transition={{ duration: 4, repeat: Infinity, times: [0, 0.9, 0.95, 1] }} style={{ originY: '85px' }}>
            <circle cx="90" cy="85" r="4" fill="#67e8f9" /><circle cx="110" cy="85" r="4" fill="#67e8f9" />
          </motion.g>
          <motion.path d="M100 62 L100 44" stroke="#0891b2" strokeWidth="3" />
          <motion.circle cx="100" cy="40" r="6" fill="#22d3ee" animate={animated ? { r: [5, 8, 5] } : {}} transition={loop(1.6)} />
        </motion.g>
      </motion.svg>
    </div>
  );
};

export default AxiomNavi;
