const SECRET_KEY = "smartbiz-360-offline-secure-key-2024";

/**
 * Generates an HMAC-SHA256 signature for a given systemId.
 * Uses Web Crypto API for platform compatibility.
 */
export const generateLicenseKey = async (systemId) => {
    const encoder = new TextEncoder();
    const keyData = encoder.encode(SECRET_KEY);
    const messageData = encoder.encode(systemId);

    // Import the secret key
    const cryptoKey = await crypto.subtle.importKey(
        'raw',
        keyData,
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
    );

    // Sign the systemId
    const signature = await crypto.subtle.sign(
        'HMAC',
        cryptoKey,
        messageData
    );

    // Convert to hex and format
    const hashArray = Array.from(new Uint8Array(signature));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();

    // Create short 16-char hash and format as XXXX-XXXX-XXXX-XXXX
    const shortHash = hashHex.substring(0, 16);
    return shortHash.match(/.{1,4}/g).join('-');
};

/**
 * Formats a raw ID into the XXXX-XXXX-XXXX-XXXX format
 */
export const formatSystemId = async (rawId) => {
    const encoder = new TextEncoder();
    const data = encoder.encode(rawId);

    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();

    const shortId = hashHex.substring(0, 16);
    return shortId.match(/.{1,4}/g).join('-');
};
