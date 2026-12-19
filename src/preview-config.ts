export const previewConfig = {
  entityTypes: {
    person: ['hasPart'],
    file: ['thumbnail', '@id'],
  },
  encodingFormat: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'],
} as const;
