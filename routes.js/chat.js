import express from 'express';
import { GoogleGenerativeAIEmbeddings, ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { QdrantVectorStore } from '@langchain/qdrant';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import { StringOutputParser } from '@langchain/core/output_parsers';
import { RunnableSequence, RunnablePassthrough } from '@langchain/core/runnables';
import { getCurrentGeminiKey, rotateGeminiKey, getTotalKeys } from './keyManager.js';

const router = express.Router();
const prompt = ChatPromptTemplate.fromTemplate(`
You are a smart document assistant. Use ONLY the context below to answer.
If the answer is not in the context, say "I cannot find the answer in the document."
Context: {context}
Question: {question}
Answer:`);

const formatDocs = (docs) => docs.map((d) => d.pageContent).join('\n\n');

// Per-request: models rebuild inside retry loop
router.post('/', async (req, res) => {
    try {
        const { question, collectionName } = req.body;
        
        let attempt = 0;
        const maxAttempts = getTotalKeys();

        while (attempt < maxAttempts) {
            try {
                const currentApiKey = getCurrentGeminiKey();

                const embeddings = new GoogleGenerativeAIEmbeddings({
                    model: 'gemini-embedding-001',
                    apiKey: currentApiKey,
                });

                const llm = new ChatGoogleGenerativeAI({
                    model: 'gemini-2.5-flash',
                    temperature: 0,
                    apiKey: currentApiKey,
                });

                const vectorStore = await QdrantVectorStore.fromExistingCollection(embeddings, {
                    url: process.env.QDRANT_URL,
                    apiKey: process.env.QDRANT_API_KEY,
                    collectionName,
                });

                const retriever = vectorStore.asRetriever({ k: 2 });

                const ragChain = RunnableSequence.from([
                    {
                        context: retriever.pipe(formatDocs),
                        question: new RunnablePassthrough(),
                    },
                    prompt,
                    llm,
                    new StringOutputParser(),
                ]);

                // If successful, send response and exit the route
                const answer = await ragChain.invoke(question);
                return res.json({ answer });

            } catch (err) {
                // Check if the error is a 429 Rate Limit
                if (err.message && err.message.includes('429')) {
                    attempt++;
                    if (attempt < maxAttempts) {
                        rotateGeminiKey();
                        continue; // Try next key
                    } else {
                        throw new Error('All API keys have reached their rate limits. Please try again later.');
                    }
                }
                // If it's not a 429, throw the error immediately
                throw err;
            }
        }

    } catch (error) {
        console.error('chat error:', error);
        res.status(500).json({ error: error.message });
    }
});

export default router;
