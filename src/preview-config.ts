export const previewConfig = {
  entityTypes: {
    person: ['hasPart'],
    file: ['thumbnail', '@id'],
  },
  encodingFormat: ['image/jpeg', 'image/png', 'image/webp'],
} as const;
