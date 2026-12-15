// swipeui:cn@1.3.0
import { clsx } from 'clsx';
import type { ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Custom type sizes must be recognized separately from text-color utilities.
const mergeClasses = extendTailwindMerge({
  extend: {
    theme: {
      radius: ['control', 'demo-action', 'field', 'card', 'sheet'],
      spacing: ['control-sm', 'control-md', 'control-lg'],
      shadow: ['card', 'floating', 'raised'],
      text: [
        'large-title',
        'title-1',
        'title-2',
        'title-3',
        'headline',
        'body',
        'callout',
        'subheadline',
        'footnote',
        'caption-1',
        'caption-2',
      ],
    },
  },
});

/** Join conditional classes and resolve conflicting Tailwind utilities. */
export function cn(...inputs: ClassValue[]) {
  return mergeClasses(clsx(inputs));
}
