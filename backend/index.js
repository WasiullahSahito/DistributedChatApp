import { WebSocketServer } from 'ws';
import { createClient } from 'redis';
import express from 'express';
import http from 'http';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import cors from 'cors';

// --- Configuration ---
const port = process.argv[2];
const REDIS_CHANNEL = "chat_messages";

if (!port) {
    console.error("Error: A port must be specified.");
    console.log("Usage: node index.js <port>");
    process.exit(1);
}

// Helper for ES Modules to get __dirname equivalent
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// --- Express App for File Uploads ---
const app = express();
const server = http.createServer(app);

// Use CORS to allow requests from your React app's origin
app.use(cors());

// Create a publicly accessible folder for uploads
const uploadsDir = path.join(__dirname, 'public/uploads');
app.use('/uploads', express.static(uploadsDir));

// Multer configuration for file storage
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadsDir);
    },
    filename: function (req, file, cb) {
        // Create a unique filename to prevent overwrites
        cb(null, Date.now() + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage });

// The /upload endpoint
app.post('/upload', upload.single('file'), (req, res) => {
    if (!req.file) {
        return res.status(400).send('No file uploaded.');
    }
    // Construct the file URL
    const fileUrl = `http://localhost:${port}/uploads/${req.file.filename}`;
    // Send the URL back to the client
    res.json({ url: fileUrl });
});

// --- WebSocket and Redis Logic (mostly unchanged) ---
const wss = new WebSocketServer({ server }); // Attach WebSocket server to the HTTP server
const connectedClients = new Set();

async function main() {
    const redisPublisher = createClient();
    const redisSubscriber = redisPublisher.duplicate();
    await Promise.all([redisPublisher.connect(), redisSubscriber.connect()]);
    console.log('[Redis] Connected to Redis successfully.');

    wss.on('connection', (ws) => {
        console.log(`[WebSocket] New client connected. Total clients: ${connectedClients.size + 1}`);
        connectedClients.add(ws);

        ws.on('message', async (message) => {
            const messageString = message.toString();
            console.log(`[WebSocket] Received: ${messageString}`);
            await redisPublisher.publish(REDIS_CHANNEL, messageString);
        });

        ws.on('close', () => {
            connectedClients.delete(ws);
            console.log(`[WebSocket] Client disconnected. Total clients: ${connectedClients.size}`);
        });

        ws.on('error', (error) => console.error('[WebSocket] Error:', error));
    });

    await redisSubscriber.subscribe(REDIS_CHANNEL, (message, channel) => {
        console.log(`[Redis] Received from channel '${channel}': ${message}`);
        for (const client of connectedClients) {
            if (client.readyState === 1) client.send(message);
        }
    });
}

// --- Start the Server ---
server.listen(port, () => {
    console.log(`[HTTP Server] Listening on http://localhost:${port}`);
    // Start the WebSocket and Redis logic after the server is listening
    main().catch(err => {
        console.error('Failed to start services:', err);
        process.exit(1);
    });
});