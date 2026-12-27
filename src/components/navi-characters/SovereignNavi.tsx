import React from 'react';
import { motion } from 'framer-motion';

interface NaviProps {
  size?: number;
  animated?: boolean;
}

const SovereignNavi: React.FC<NaviProps> = ({ size = 200, animated = true }) => {
  const loop = (duration: number) => ({ duration, repeat: Infinity, ease: 'easeInOut' as const });
  return (
    <div style={{ width: size, height: size }}>
      <motion.svg viewBox="0 0 200 200" className="w-full h-full" initial={false}>
        <motion.circle cx="100" cy="108" r="62" fill="#f59e0b" opacity="0.12" animate={animated ? { r: [58, 68, 58] } : {}} transition={loop(3.5)} />
        <ellipse cx="100" cy="180" rx="46" ry="9" fill="#78350f" opacity="0.3" />
        <motion.g animate={animated ? { y: [0, -3, 0] } : {}} transition={loop(4)}>
          {/* Royal cape */}
          <motion.path d="M72 112 Q46 156 58 178 Q100 166 142 178 Q154 156 128 112 Z" fill="#7f1d1d" animate={animated ? { scaleX: [1, 1.08, 1] } : {}} transition={loop(3)} style={{ originX: '100px' }} />
          <rect x="78" y="112" width="44" height="52" rx="10" fill="#1c1917" stroke="#fbbf24" strokeWidth="3" />
          <path d="M100 122 L106 134 L119 136 L109 145 L112 158 L100 151 L88 158 L91 145 L81 136 L94 134 Z" fill="#fbbf24" />
          <ellipse cx="74" cy="118" rx="14" ry="10" fill="#fbbf24" /><ellipse cx="126" cy="118" rx="14" ry="10" fill="#fbbf24" />
          <ellipse cx="100" cy="86" rx="27" ry="25" fill="#292524" stroke="#fbbf24" strokeWidth="3" />
          <rect x="80" y="80" width="40" height="11" rx="5" fill="#0c0a09" />
          <motion.g animate={animated ? { opacity: [1, 0.55, 1] } : {}} transition={loop(2.4)}>
            <rect x="84" y="83" width="11" height="5" rx="2" fill="#fde68a" /><rect x="105" y="83" width="11" height="5" rx="2" fill="#fde68a" />
          </motion.g>
          <motion.g animate={animated ? { y: [0, -5, 0], rotate: [0, -3, 3, 0] } : {}} transition={loop(3)} style={{ originX: '100px', originY: '55px' }}>
            <path d="M76 62 L72 38 L88 50 L100 30 L112 50 L128 38 L124 62 Z" fill="#fbbf24" stroke="#b45309" strokeWidth="2" />
            <circle cx="100" cy="50" r="4" fill="#ef4444" />
          </motion.g>
        </motion.g>
      </motion.svg>
    </div>
  );
};

export default SovereignNavi;
