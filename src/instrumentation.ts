export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startGmailSyncScheduler } = await import("@/lib/gmail/scheduler");
    startGmailSyncScheduler();
  }
}
