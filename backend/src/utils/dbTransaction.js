import mongoose from 'mongoose';

/**
 * Executes an async database operation inside a MongoDB multi-document transaction
 * when connected to a replica set (e.g., MongoDB Atlas), and safely falls back to
 * sequential execution with atomic preconditions on standalone local MongoDB instances.
 */
export async function runWithOptionalTransaction(workFn) {
  const session = await mongoose.startSession();
  try {
    let result;
    try {
      await session.withTransaction(async () => {
        result = await workFn(session);
      });
      return result;
    } catch (err) {
      const msg = String(err?.message || '');
      const isStandaloneUnsupported =
        err?.code === 20 ||
        err?.codeName === 'IllegalOperation' ||
        msg.includes('Transaction numbers are only allowed on a replica set');

      if (!isStandaloneUnsupported) {
        throw err;
      }
      // Fallback on standalone MongoDB without transaction session
      return await workFn(null);
    }
  } finally {
    await session.endSession();
  }
}
