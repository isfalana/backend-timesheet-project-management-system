const getPaginationParams = (query, allowedSortFields = ['created_at'], defaultSortField = 'created_at') => {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const offset = (page - 1) * limit;

  const requestedSortBy = query.sort_by || defaultSortField;
  const sortBy = allowedSortFields.includes(requestedSortBy) ? requestedSortBy : defaultSortField;
  const sortOrder = String(query.sort_order || 'desc').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  return {
    page,
    limit,
    offset,
    sortBy,
    sortOrder,
  };
};

const buildPaginationMeta = (totalItems, page, limit, extra = {}) => ({
  pagination: {
    total: totalItems,
    page,
    limit,
    total_pages: Math.ceil(totalItems / limit) || 1,
  },
  ...extra,
});

module.exports = {
  getPaginationParams,
  buildPaginationMeta,
};
