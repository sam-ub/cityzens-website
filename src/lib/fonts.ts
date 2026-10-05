import { Anton } from 'next/font/google';

/** Condensed display face. Reserved for page heroes, the lived-experience walls, closing calls to action and big numerals. */
export const anton = Anton({ weight: '400', subsets: ['latin'], display: 'swap' });

/** Ordinary section heading: the body typeface, sentence case. Keeps the loud display face for the few moments that earn it. */
export const sectionTitle = 'font-extrabold tracking-[-0.02em] text-[32px] md:text-[44px] leading-[1.1]';

/** Sub-section and card heading. */
export const sectionTitleSm = 'font-extrabold tracking-[-0.02em] text-2xl md:text-[32px] leading-[1.15]';
