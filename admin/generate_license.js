const crypto = require('crypto');
const readline = require('readline');

// !!! MUST MATCH THE APP'S SECRET KEY !!!
const SECRET_KEY = "smartbiz-360-offline-secure-key-2024";

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

console.log("==========================================");
console.log("   SmartBIZ 360 - License Key Generator   ");
console.log("==========================================");
console.log("Use this tool to generate unlock codes for your clients.");

const generateKey = (systemId) => {
    try {
        const expectedKeyRaw = crypto.createHmac('sha256', SECRET_KEY)
            .update(systemId.trim())
            .digest('hex')
            .substring(0, 16)
            .toUpperCase();
        return expectedKeyRaw.match(/.{1,4}/g).join('-');
    } catch (e) {
        return "ERROR";
    }
};

const ask = () => {
    rl.question('\nEnter Client System ID (or "exit"): ', (systemId) => {
        if (systemId.toLowerCase() === 'exit') {
            rl.close();
            return;
        }

        if (systemId.length < 5) {
            console.log("Error: System ID looks too short.");
            ask();
            return;
        }

        const key = generateKey(systemId);
        console.log(`\n✅ GENERATED KEY:  \x1b[32m${key}\x1b[0m`); // Green Color
        console.log("------------------------------------------");
        ask();
    });
};

ask();
