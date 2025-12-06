/* src/lib/utils.js | Tailwind utility functions | Sree | 06 Dec 2025 */

import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

/* - - - - - - - - - - - - - - - - */