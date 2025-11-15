import React, { useState, useRef, useEffect } from 'react';
import './App.css';

// A component to render different message types
const MessageContent = ({ msg }) => {
  // Check the file extension to determine if it's an image or video
  const isImage = /\.(jpeg|jpg|gif|png|webp)$/.test(msg.content);
  const isVideo = /\.(mp4|webm|ogg)$/.test(msg.content);

  switch (msg.type) {
    case 'image':
      return <img src={msg.content} alt="user upload" className="media-content" />;
    case 'video':
      return <video src={msg.content} controls className="media-content" />;
    case 'text':
    default:
      return <div className="text">{msg.content}</div>;
  }
};

function App() {
  const [isConnected, setIsConnected] = useState(false);
  const [username, setUsername] = useState('');
  const [serverUrl, setServerUrl] = useState('ws://localhost:8001');
  const [messages, setMessages] = useState([]);
  const [currentMessage, setCurrentMessage] = useState('');
  
  const ws = useRef(null);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null); // Ref for the file input

  // Auto-scroll logic
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // WebSocket cleanup
  useEffect(() => {
    return () => { if (ws.current) ws.current.close(); };
  }, []);

  const handleConnect = () => {
    // ... (This function remains unchanged)
    if (!username.trim() || !serverUrl.trim()) {
      alert("Please enter a username and server URL.");
      return;
    }
    ws.current = new WebSocket(serverUrl);
    ws.current.onopen = () => setIsConnected(true);
    ws.current.onclose = () => setIsConnected(false);
    ws.current.onmessage = (event) => {
      const messageData = JSON.parse(event.data);
      setMessages((prev) => [...prev, messageData]);
    };
    ws.current.onerror = (error) => console.error("WebSocket error:", error);
  };

  const sendMessage = (type, content) => {
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      const messageData = { username, type, content };
      ws.current.send(JSON.stringify(messageData));
    }
  };

  const handleSendText = (event) => {
    event.preventDefault();
    if (currentMessage.trim()) {
      sendMessage('text', currentMessage);
      setCurrentMessage('');
    }
  };

  const handleFileChange = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    try {
      // Determine the HTTP URL from the WebSocket URL for the upload
      const httpUrl = serverUrl.replace('ws://', 'http://');
      const response = await fetch(`${httpUrl}/upload`, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) throw new Error('File upload failed');

      const data = await response.json();
      
      // Determine if it's an image or video
      const fileType = file.type.startsWith('image/') ? 'image' : 
                       file.type.startsWith('video/') ? 'video' : 'file';

      sendMessage(fileType, data.url);

    } catch (error) {
      console.error('Error uploading file:', error);
      alert('Error uploading file.');
    } finally {
      // Reset the file input so the user can select the same file again
      event.target.value = null;
    }
  };

  // Login View
  if (!isConnected) {
    // ... (This JSX remains unchanged)
    return (
      <div className="app-container">
        <h1>Connect to Chat</h1>
        <div className="connection-setup">
          <input type="text" value={serverUrl} onChange={(e) => setServerUrl(e.target.value)} placeholder="Enter Server URL" />
          <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Enter your username" autoComplete="off" />
          <button onClick={handleConnect}>Connect</button>
        </div>
      </div>
    );
  }

  // Chat View
  return (
    <div className="app-container chat-container">
      <h1>Distributed Chat</h1>
      <div className="messages">
        {messages.map((msg, index) => (
          <div key={index} className={`message ${msg.username === username ? 'message-sent' : 'message-received'}`}>
            <div className="username">{msg.username}</div>
            <MessageContent msg={msg} />
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* NEW file input and updated message form */}
      <form className="message-form" onSubmit={handleSendText}>
        <input type="file" ref={fileInputRef} onChange={handleFileChange} style={{ display: 'none' }} />
        <button type="button" onClick={() => fileInputRef.current.click()} className="attach-btn">📎</button>
        <input type="text" value={currentMessage} onChange={(e) => setCurrentMessage(e.target.value)} placeholder="Type a message..." autoComplete="off" />
        <button type="submit">Send</button>
      </form>
      <div className="status">Connected as: {username}</div>
    </div>
  );
}

export default App;