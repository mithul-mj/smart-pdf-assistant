import express from 'express'
import multer from 'multer'
import { PDFLoader } from '@langchain/community/document_loaders/fs/pdf';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { GoogleGenerativeAIEmbeddings } from '@langchain/google-genai';
import { QdrantVectorStore } from '@langchain/qdrant';


const router = express.Router();

const storage = multer.memoryStorage();
const upload = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB max
    fileFilter: (req, file, cb) => {
        if (file.mimetype !== 'application/pdf') {
            return cb(new Error('Only PDF files are allowed.'));
        }
        cb(null, true);
    }
});

router.post('/', (req, res) => {
    // Run multer manually so we can catch its errors cleanly
    upload.single('pdf')(req, res, async (err) => {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ error: 'File too large. Maximum allowed size is 10MB.' });
        }
        if (err) {
            return res.status(400).json({ error: err.message });
        }

        try {
            const blob = new Blob([req.file.buffer], { type: 'application/pdf' });
            const loader = new PDFLoader(blob);
            const rawDocs = await loader.load();

            const splitter = new RecursiveCharacterTextSplitter({
                chunkSize: 1000,
                chunkOverlap: 200,
            });
            const docs = await splitter.splitDocuments(rawDocs);

            const embeddings = new GoogleGenerativeAIEmbeddings({
                model: 'gemini-embedding-001',
                apiKey: process.env.GEMINI_API_KEY,
            });

            const collectionName = `pdf_${Date.now()}`;

            await QdrantVectorStore.fromDocuments(docs, embeddings, {
                url: process.env.QDRANT_URL,
                apiKey: process.env.QDRANT_API_KEY,
                collectionName,
            });

            res.json({ success: true, collectionName });
        } catch (error) {
            console.error('Upload error', error);
            res.status(500).json({ error: error.message });
        }
    });
});

export default router