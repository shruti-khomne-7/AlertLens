import mongoose from 'mongoose';

export function escapeSearch(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function decodeCursor(cursor) {
  if (!cursor) return null;
  let value;
  try {
    value = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    const error = new Error('Invalid pagination cursor');
    error.status = 400;
    throw error;
  }
  if (!value || !Number.isFinite(Date.parse(value.createdAt)) || !mongoose.isValidObjectId(value.id)) {
    const error = new Error('Invalid pagination cursor');
    error.status = 400;
    throw error;
  }
  return { createdAt: new Date(value.createdAt), id: new mongoose.Types.ObjectId(value.id) };
}

export function encodeCursor(item) {
  return Buffer.from(JSON.stringify({
    createdAt: item.createdAt.toISOString(),
    id: item._id.toString(),
  })).toString('base64url');
}

export async function paginate(model, filter, limit, cursor, projection = undefined) {
  const decoded = decodeCursor(cursor);
  const query = decoded
    ? {
        $and: [
          filter,
          {
            $or: [
              { createdAt: { $lt: decoded.createdAt } },
              { createdAt: decoded.createdAt, _id: { $lt: decoded.id } },
            ],
          },
        ],
      }
    : filter;
  let request = model.find(query, projection).sort({ createdAt: -1, _id: -1 }).limit(limit + 1);
  const results = await request.lean();
  const hasMore = results.length > limit;
  const items = hasMore ? results.slice(0, limit) : results;
  return {
    items,
    nextCursor: hasMore ? encodeCursor(items[items.length - 1]) : null,
  };
}
