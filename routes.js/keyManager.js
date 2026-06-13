// A simple key manager to rotate Gemini API keys on 429 errors
const keys = process.env.GEMINI_API_KEY ? process.env.GEMINI_API_KEY.split(',') : [];
let currentKeyIndex = 0;

export function getCurrentGeminiKey() {
    if (keys.length === 0) return '';
    return keys[currentKeyIndex].trim();
}

export function rotateGeminiKey() {
    if (keys.length > 0) {
        currentKeyIndex = (currentKeyIndex + 1) % keys.length;
        console.log(`[KeyManager] ⚠️ Rate limit hit. Rotated to Key #${currentKeyIndex + 1}`);
    }
}

export function getTotalKeys() {
    return keys.length || 1;
}
