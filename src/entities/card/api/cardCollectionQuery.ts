export const cardCollectionRequest = {
  path: '/v2/en/cards',
  params: {
    'pagination:page': 1,
    'pagination:itemsPerPage': 7_500,
    'sort:field': 'id',
    'sort:order': 'ASC',
  },
} as const;

export const cardCollectionQueryKey = [
  'tcgdex',
  cardCollectionRequest.path,
  cardCollectionRequest.params,
] as const;
