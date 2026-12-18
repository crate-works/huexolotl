import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { previewIdOf } from '../src/entity-meta.ts';
import { previewConfig } from '../src/preview-config.ts';
import { buildTestApp, ocflStorage } from './app.ts';

const BUNDLED = 'arcp://name,bundled';
const DISTRIBUTED = 'arcp://name,distributed_root';
const CONTENT_RESTRICTED = 'arcp://name,distributed_content_restricted';
const METADATA_RESTRICTED = 'arcp://name,distributed_metadata_restricted';
const OBJECT = 'http://pcdm.org/models#Object';

/** Oni's counts for the test data before aggregates were precomputed: collections, objects, subCollections, files */
const COUNTS: Record<string, [number, number, number, number]> = {
  [BUNDLED]: [2, 2, 2, 6],
  [`${BUNDLED}/ch1`]: [0, 1, 0, 1],
  [`${BUNDLED}/ch1/history`]: [0, 0, 0, 1],
  [`${BUNDLED}/ch2/facts`]: [0, 0, 0, 1],
  [`${BUNDLED}/intro`]: [0, 0, 0, 3],
  [CONTENT_RESTRICTED]: [0, 1, 0, 1],
  [`${CONTENT_RESTRICTED}/main`]: [0, 0, 0, 1],
  [METADATA_RESTRICTED]: [0, 1, 0, 1],
  [`${METADATA_RESTRICTED}/main`]: [0, 0, 0, 1],
  [DISTRIBUTED]: [2, 2, 2, 3],
};

const { ocflRoot } = ocflStorage();
let started: Awaited<ReturnType<typeof buildTestApp>>;

const get = async (path: string) => (await started.app.inject({ method: 'GET', url: `${started.config.prefix}${path}` })).json();

const entity = (id: string) => get(`/entity/${encodeURIComponent(id)}`);

beforeAll(async () => {
  started = await buildTestApp({ OCFL_ROOT: ocflRoot(), LOG_LEVEL: 'silent' }, { ocfl: true });
  await started.emptyEverything();
  await started.indexQueue.indexEverything();
  await started.workTheQueue();
});

afterAll(async () => {
  await started.emptyEverything();
  await started.app.close();
  await started.prisma.$disconnect();
});

describe('Oni entity fields', () => {
  it('uses the preview rules in the test config', () => {
    const meta = {
      rocrate: {
        '@graph': [
          { '@id': `${BUNDLED}/person`, hasPart: [{ '@id': `${BUNDLED}/image.jpg` }] },
          { '@id': `${BUNDLED}/image.jpg`, encodingFormat: ['image/jpeg'] },
        ],
      },
    };

    expect(previewIdOf(meta, `${BUNDLED}/person`, 'http://schema.org/Person', previewConfig)).toBe(`${BUNDLED}/image.jpg`);
  });

  it('resolves string thumbnail references and ignores a missing crate root', () => {
    const id = `${BUNDLED}/media/document.pdf`;
    const thumbnailId = `${BUNDLED}/media/document.png`;
    const meta = {
      rocrate: {
        '@graph': [
          { '@id': id, thumbnail: thumbnailId, encodingFormat: ['application/pdf'] },
          { '@id': thumbnailId, encodingFormat: ['image/png'] },
        ],
      },
    };

    expect(previewIdOf(meta, id, 'http://schema.org/MediaObject')).toBe(thumbnailId);
    expect(previewIdOf(meta, `${BUNDLED}/missing`, 'http://schema.org/Person')).toBeUndefined();
  });

  it('count what is below each entity, across crates, as before aggregates were precomputed', async () => {
    const ids = (await started.prisma.entity.findMany({ select: { id: true } })).map(({ id }) => id);

    const counts = Object.fromEntries(await Promise.all(ids.map(async (id) => [id, Object.values((await entity(id)).counts) as number[]] as const)));

    expect(Object.keys(counts)).toHaveLength(28);
    expect(Object.fromEntries(Object.entries(counts).filter(([, values]) => values.some((n) => n > 0)))).toEqual(COUNTS);
  });

  it('list the languages, communication modes and media types at or below an entity, by their search facet labels', async () => {
    expect(await entity(BUNDLED)).toMatchObject({
      language: ['English'],
      communicationMode: ['https://w3id.org/ldac/terms#WrittenLanguage'],
      // Not text/csv: its object is a member of nothing
      mediaType: ['application/pdf', 'image/jpeg', 'text/plain', 'video/mpeg'],
    });
  });

  it('pass on the accessControl the indexer stored', async () => {
    expect((await entity(DISTRIBUTED)).accessControl).toBe('Public');
    expect((await entity(`${CONTENT_RESTRICTED}/main`)).accessControl).toBe('AuthorizationByApplication');
  });

  it('use the first image in a Person’s hasPart as its preview', async () => {
    const id = `${BUNDLED}/person`;
    const imageId = `${BUNDLED}/media/portrait.jpg`;
    const videoId = `${BUNDLED}/media/talk.mp4`;
    await started.prisma.entity.create({
      data: {
        id,
        name: 'Alice',
        description: '',
        entityType: 'http://schema.org/Person',
        metadataLicenseId: '',
        contentLicenseId: '',
        meta: {
          rocrate: {
            '@graph': [
              { '@id': id, '@type': ['Person', 'Dataset'], hasPart: [{ '@id': videoId }, { '@id': imageId }] },
              { '@id': videoId, '@type': ['File'], encodingFormat: ['video/mp4'] },
              { '@id': imageId, '@type': ['File'], encodingFormat: ['image/jpeg'] },
            ],
          },
        },
      },
    });

    try {
      expect(await entity(id)).toMatchObject({
        entityType: 'http://schema.org/Person',
        preview: `${started.config.prefix}/file/${encodeURIComponent(imageId)}`,
      });
    } finally {
      await started.prisma.entity.delete({ where: { id } });
    }
  });

  it('prefer a MediaObject thumbnail and otherwise use the file itself only when it is an image', async () => {
    const id = `${BUNDLED}/media/document.pdf`;
    const thumbnailId = `${BUNDLED}/media/document-thumbnail.png`;
    await started.prisma.entity.create({
      data: {
        id,
        name: 'Document',
        description: '',
        entityType: 'http://schema.org/MediaObject',
        metadataLicenseId: '',
        contentLicenseId: '',
        meta: {
          rocrate: {
            '@graph': [
              { '@id': id, '@type': ['File', 'Dataset'], encodingFormat: ['application/pdf'], thumbnail: [{ '@id': thumbnailId }] },
              { '@id': thumbnailId, '@type': ['File'], encodingFormat: ['image/png'] },
            ],
          },
        },
      },
    });

    try {
      expect(await entity(id)).toMatchObject({ preview: `${started.config.prefix}/file/${encodeURIComponent(thumbnailId)}` });
    } finally {
      await started.prisma.entity.delete({ where: { id } });
    }
  });

  it('fall back to an image MediaObject itself and omit previews for video and PDF files', async () => {
    const imageId = `${BUNDLED}/media/image.png`;
    const videoId = `${BUNDLED}/media/video.mp4`;
    const pdfId = `${BUNDLED}/media/document.pdf`;
    const image = {
      id: imageId,
      name: 'Image',
      description: '',
      entityType: 'http://schema.org/MediaObject',
      metadataLicenseId: '',
      contentLicenseId: '',
      meta: { rocrate: { '@graph': [{ '@id': imageId, '@type': ['File', 'Dataset'], encodingFormat: ['image/png'] }] } },
    };
    const withoutPreview = (id: string, encodingFormat: string) => ({
      id,
      name: id,
      description: '',
      entityType: 'http://schema.org/MediaObject',
      metadataLicenseId: '',
      contentLicenseId: '',
      meta: { rocrate: { '@graph': [{ '@id': id, '@type': ['File', 'Dataset'], encodingFormat: [encodingFormat] }] } },
    });
    await started.prisma.entity.createMany({ data: [image, withoutPreview(videoId, 'video/mp4'), withoutPreview(pdfId, 'application/pdf')] });

    try {
      expect(await entity(imageId)).toMatchObject({ preview: `${started.config.prefix}/file/${encodeURIComponent(imageId)}` });
      expect(await entity(videoId)).not.toHaveProperty('preview');
      expect(await entity(pdfId)).not.toHaveProperty('preview');
    } finally {
      await started.prisma.entity.deleteMany({ where: { id: { in: [imageId, videoId, pdfId] } } });
    }
  });

  it('leave out accessControl for an entity indexed without one', async () => {
    const id = `${BUNDLED}/unindexed`;
    await started.prisma.entity.create({
      data: { id, name: 'unindexed', description: '', entityType: OBJECT, metadataLicenseId: '', contentLicenseId: '' },
    });

    expect(await entity(id)).not.toHaveProperty('accessControl');
    await started.prisma.entity.delete({ where: { id } });
  });

  it('fail every entity of the page when they cannot be read', async () => {
    const { oniEntityTransformer } = await import('../src/oni.ts');
    const read = vi.spyOn(started.prisma, '$queryRaw').mockRejectedValueOnce(new Error('database down'));
    try {
      const transform = oniEntityTransformer(started.prisma) as (...args: unknown[]) => Promise<unknown>;
      const request = {};

      const page = [BUNDLED, DISTRIBUTED].map((id) => transform({ id }, { request }, { meta: null }));

      for (const entity of page) {
        await expect(entity).rejects.toThrow('database down');
      }
    } finally {
      read.mockRestore();
    }
  });

  it('are read for a whole page of entities in one query', async () => {
    const read = vi.spyOn(started.prisma, '$queryRaw');

    const { entities } = await get(`/entities?memberOf=${encodeURIComponent(DISTRIBUTED)}`);

    expect(read.mock.calls.filter(([sql]) => String(sql).includes('FROM aggregate'))).toHaveLength(1);
    read.mockRestore();
    expect(entities.find(({ id }: { id: string }) => id === CONTENT_RESTRICTED)).toMatchObject({
      counts: { collections: 0, objects: 1, subCollections: 0, files: 1 },
      language: ['English'],
    });
  });

  it('give an entity listed twice in a page its aggregates both times', async () => {
    const { oniEntityTransformer } = await import('../src/oni.ts');
    const transform = oniEntityTransformer(started.prisma) as (...args: unknown[]) => Promise<{ counts: unknown }>;
    const request = {};

    const page = await Promise.all([BUNDLED, BUNDLED].map((id) => transform({ id }, { request }, { meta: null })));

    const [collections, objects, subCollections, files] = COUNTS[BUNDLED] ?? [];
    for (const entity of page) {
      expect(entity.counts).toEqual({ collections, objects, subCollections, files });
    }
  });
});
