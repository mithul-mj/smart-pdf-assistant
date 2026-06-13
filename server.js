import express from 'express';
import cors from 'cors';
import 'dotenv/config';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import uploadRoute from './routes.js/uploads.js';
import chatRoute from './routes.js/chat.js';
import { startCleanupJob } from './routes.js/cron/cleanup.js';


const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Serve static files from the root folder
app.use(express.static(__dirname));

// Explicitly send index.html for the root route to prevent intermittent 404s
app.get('/', (req, res) => {
    res.sendFile(join(__dirname, 'index.html'));
});
app.use('/api/upload', uploadRoute);

app.use('/api/chat', chatRoute);

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    startCleanupJob();
});