import { buildFindOneRecordForShowPageOperationSignature } from '@/object-record/record-show/graphql/operations/factories/findOneRecordForShowPageOperationSignatureFactory';
import { getMockObjectMetadataItemOrThrow } from '~/testing/utils/getMockObjectMetadataItemOrThrow';
import { getTestEnrichedObjectMetadataItemsMock } from '~/testing/utils/getTestEnrichedObjectMetadataItemsMock';

describe('buildFindOneRecordForShowPageOperationSignature', () => {
  it('loads Company details and other relations without loading mail links', () => {
    const company = getMockObjectMetadataItemOrThrow('company');
    const noteTargets = company.fields.find(
      ({ name }) => name === 'noteTargets',
    );

    if (!noteTargets) {
      throw new Error('The Company fixture must include a target relation');
    }

    const { fields } = buildFindOneRecordForShowPageOperationSignature({
      objectMetadataItem: {
        ...company,
        fields: [
          ...company.fields,
          { ...noteTargets, name: 'messageThreadTargets' },
        ],
      },
      objectMetadataItems: getTestEnrichedObjectMetadataItemsMock(),
    });

    expect(fields).toMatchObject({
      id: true,
      name: true,
      noteTargets: expect.any(Object),
      people: expect.any(Object),
    });
    expect(fields).not.toHaveProperty('messageThreadTargets');
  });
});
