import express from 'express';
import { GoogleGenerativeAIEmbeddings, ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { QdrantVectorStore } from '@langchain/qdrant';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import { StringOutputParser } from '@langchain/core/output_parsers';
import { RunnableSequence, RunnablePassthrough } from '@langchain/core/runnables';

const router = express.Router();

// Initialized once at startup — same config for every request
const embeddings = new GoogleGenerativeAIEmbeddings({
    model: 'gemini-embedding-001',
    apiKey: process.env.GEMINI_API_KEY,
});

const llm = new ChatGoogleGenerativeAI({
    model: 'gemini-2.5-flash',
    temperature: 0,
    apiKey: process.env.GEMINI_API_KEY,
});

const prompt = ChatPromptTemplate.fromTemplate(`
You are a smart document assistant. Use ONLY the context below to answer.
If the answer is not in the context, say "I cannot find the answer in the document."
Context: {context}
Question: {question}
Answer:`);

const formatDocs = (docs) => docs.map((d) => d.pageContent).join('\n\n');

// Per-request: only vectorStore and chain change (different collectionName per user)
router.post('/', async (req, res) => {
    try {
        const { question, collectionName } = req.body;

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

        const answer = await ragChain.invoke(question);
        res.json({ answer });

    } catch (error) {
        console.error('chat error:', error);
        res.status(500).json({ error: error.message });
    }
});

export default router;
