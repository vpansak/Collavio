// Existing pending accounts become active when their authenticated session is used.
// Explicit moderation decisions (blocked/rejected) are preserved.
async function approvePendingAccount(db, user) {
  if (!user || user.status !== 'pending') return user;
  await db.prepare("UPDATE users SET status='approved' WHERE id=? AND status='pending'").run(user.id);
  const current = await db.prepare('SELECT status FROM users WHERE id=?').get(user.id);
  await db.prepare(`DELETE FROM notifications WHERE user_id=? AND message IN (?,?,?)`).run(
    user.id,
    'Your registration is awaiting admin approval. Email and phone verification providers are not yet configured.',
    'Your ID is under review. Posting becomes available after admin approval.',
    'Google account connected. Complete your profile; admin approval is required before your account goes public.'
  );
  return current ? { ...user, status: current.status } : null;
}
module.exports = { approvePendingAccount };
