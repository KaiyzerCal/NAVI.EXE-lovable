import React from 'react';
import { motion } from 'framer-motion';

interface NaviProps {
  size?: number;
  animated?: boolean;
}

const SpecterNavi: React.FC<NaviProps> = ({ size = 200, animated = true }) => {
  const loop = (duration: number) => ({ duration, repeat: Infinity, ease: 'easeInOut' as const });
  return (
    <div style={{ width: size, height: size }}>
      <motion.svg viewBox="0 0 200 200" className="w-full h-full" initial={false}>
        <motion.ellipse cx="100" cy="180" rx="34" ry="7" fill="#4c1d95" animate={animated ? { opacity: [0.35, 0.15, 0.35], rx: [34, 26, 34] } : {}} transition={loop(3)} />
        {/* Specter never quite holds still, or quite solid. */}
        <motion.g animate={animated ? { y: [0, -10, 0], opacity: [0.95, 0.6, 0.95] } : {}} transition={loop(3)}>
          <motion.path fill="#a78bfa" fillOpacity="0.55" stroke="#c4b5fd" strokeWidth="2"
            d="M100 40 C68 40 58 70 58 100 L52 164 Q64 150 74 166 Q86 150 100 170 Q114 150 126 166 Q136 150 148 164 L142 100 C142 70 132 40 100 40 Z"
            animate={animated ? { d: [
              'M100 40 C68 40 58 70 58 100 L52 164 Q64 150 74 166 Q86 150 100 170 Q114 150 126 166 Q136 150 148 164 L142 100 C142 70 132 40 100 40 Z',
              'M100 40 C68 40 58 70 58 100 L56 172 Q64 158 74 154 Q86 168 100 154 Q114 168 126 154 Q136 158 144 172 L142 100 C142 70 132 40 100 40 Z',
              'M100 40 C68 40 58 70 58 100 L52 164 Q64 150 74 166 Q86 150 100 170 Q114 150 126 166 Q136 150 148 164 L142 100 C142 70 132 40 100 40 Z',
            ] } : {}} transition={loop(2.6)} />
          <ellipse cx="100" cy="86" rx="27" ry="24" fill="#0f0a1e" />
          <motion.g animate={animated ? { x: [-3, 3, -3] } : {}} transition={loop(5)}>
            <path d="M82 82 L96 88 L82 92 Z M118 82 L104 88 L118 92 Z" fill="#e9d5ff" />
          </motion.g>
          <motion.circle cx="46" cy="110" r="5" fill="#c4b5fd" animate={animated ? { y: [0, -18, 0], opacity: [0.2, 0.9, 0.2] } : {}} transition={loop(2.2)} />
          <motion.circle cx="156" cy="92" r="4" fill="#c4b5fd" animate={animated ? { y: [0, 14, 0], opacity: [0.9, 0.2, 0.9] } : {}} transition={loop(2.8)} />
        </motion.g>
      </motion.svg>
    </div>
  );
};

export default SpecterNavi;
