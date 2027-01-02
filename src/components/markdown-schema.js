import { defaultSchema } from 'rehype-sanitize';
export const customSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    div: [
      ...(defaultSchema.attributes?.div || []),
      'className',
      'dir',
    ],
    blockquote: [
      ...(defaultSchema.attributes?.blockquote || []),
      'className',
      'dir',
    ],
    p: [
      ...(defaultSchema.attributes?.p || []),
      'className',
      'dir',
    ],
    img: [
      ...(defaultSchema.attributes?.img || []),
      'loading',
      'decoding',
    ],
    svg: [
      'className',
      'viewBox',
      'width',
      'height',
      'ariaHidden',
      ['aria-hidden', 'true'],
    ],
    path: ['d'],
    h1: [...(defaultSchema.attributes?.h1 || []), 'id'],
    h2: [...(defaultSchema.attributes?.h2 || []), 'id'],
    h3: [...(defaultSchema.attributes?.h3 || []), 'id'],
    h4: [...(defaultSchema.attributes?.h4 || []), 'id'],
    h5: [...(defaultSchema.attributes?.h5 || []), 'id'],
    h6: [...(defaultSchema.attributes?.h6 || []), 'id'],
  },
  tagNames: [
    ...(defaultSchema.tagNames || []),
    'svg',
    'path',
  ],
};

