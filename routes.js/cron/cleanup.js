import cron from 'node-cron'
import { QdrantClient } from '@qdrant/js-client-rest'

const ONE_DAY = 24 * 60 * 60 * 1000;

export function startCleanupJob() {
    const client = new QdrantClient({
        url: process.env.QDRANT_URL,
        apiKey: process.env.QDRANT_API_KEY,
    })
    cron.schedule('0 * * * *', async () => {
        console.log('[Cleanup] Running Qdrant cleanup...');
        try {
            const { collections } = await client.getCollections();
            const now = Date.now();

            for (const col of collections) {
                if (!col.name.startsWith('pdf_')) continue;
                const timestamp = parseInt(col.name.replace('pdf_', ''));
                if (isNaN(timestamp)) continue;

                if (now - timestamp > ONE_DAY) {
                    await client.deleteCollection(col.name);
                    console.log(`[Cleanup] Deleted ${col.name}`);
                }
            }
            console.log('[Cleanup] Done.');

        } catch (error) {

            console.error('[Cleanup] Error:', error.message);

        }
    })
    console.log('[Cleanup] Job scheduled — runs every hour, deletes collections older than 1 day.');
}