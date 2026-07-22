/**
 * OpenAI Service for Advanced Generative Tasks
 * Handles Chat Completion and Image Generation using the user's API Key.
 */

const OPENAI_API_URL = 'https://api.openai.com/v1';

/**
 * Generates a social media caption or CRM message using GPT-4o-mini.
 */
export const generateText = async (apiKey, prompt, systemPrompt = "You are a helpful assistant for a business owner.") => {
    try {
        const response = await fetch(`${OPENAI_API_URL}/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                model: 'gpt-4o-mini',
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: prompt }
                ],
                temperature: 0.7
            })
        });

        const data = await response.json();
        if (data.error) throw new Error(data.error.message);
        return data.choices[0].message.content.trim();
    } catch (error) {
        console.error("OpenAI Text Generation failed", error);
        throw error;
    }
};

/**
 * Generates a chat response using a history of messages.
 */
export const generateChatCompletion = async (apiKey, messages, systemPrompt) => {
    try {
        const apiMessages = [
            { role: 'system', content: systemPrompt },
            ...messages.map(m => ({
                role: m.role, // 'user' or 'assistant'
                content: m.content
            }))
        ];

        const response = await fetch(`${OPENAI_API_URL}/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                model: 'gpt-4o-mini',
                messages: apiMessages,
                temperature: 0.7
            })
        });

        const data = await response.json();
        if (data.error) throw new Error(data.error.message);
        return data.choices[0].message.content.trim();
    } catch (error) {
        console.error("OpenAI Chat Completion failed", error);
        throw error;
    }
};

/**
 * Generates a high-quality image using DALL-E 3.
 */
export const generateImage = async (apiKey, prompt) => {
    try {
        const response = await fetch(`${OPENAI_API_URL}/images/generations`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                model: 'dall-e-3',
                prompt: prompt,
                n: 1,
                size: '1024x1024',
                quality: 'standard'
            })
        });

        const data = await response.json();
        if (data.error) throw new Error(data.error.message);
        return data.data[0].url;
    } catch (error) {
        console.error("OpenAI Image Generation failed", error);
        throw error;
    }
};

/**
 * Analyzes an image (URL or Base64) and generates a caption using GPT-4o-mini Vision.
 */
export const analyzeImage = async (apiKey, imageUrlOrBase64, prompt, language = 'en') => {
    try {
        const isSi = language === 'si';
        const response = await fetch(`${OPENAI_API_URL}/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                model: 'gpt-4o-mini',
                messages: [
                    {
                        role: 'user',
                        content: [
                            { type: 'text', text: prompt },
                            {
                                type: 'image_url',
                                image_url: {
                                    url: imageUrlOrBase64.startsWith('http') 
                                        ? imageUrlOrBase64 
                                        : (imageUrlOrBase64.startsWith('data:') ? imageUrlOrBase64 : `data:image/jpeg;base64,${imageUrlOrBase64}`)
                                }
                            }
                        ]
                    }
                ],
                max_tokens: 500
            })
        });

        const data = await response.json();
        if (data.error) throw new Error(data.error.message);
        return data.choices[0].message.content.trim();
    } catch (error) {
        console.error("OpenAI Image Analysis failed", error);
        throw error;
    }
};

/**
 * Verifies if the API Key is valid by making a minimal request.
 */
export const testConnection = async (apiKey) => {
    try {
        const response = await fetch(`${OPENAI_API_URL}/models`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${apiKey}`
            }
        });
        return response.ok;
    } catch (error) {
        return false;
    }
};
