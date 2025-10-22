import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import "./ChatPage.css";

function ChatPage() {
  const [input, setInput] = useState("");
  const [chat, setChat] = useState([]);
  const [isTyping, setIsTyping] = useState(false);
  const [typingText, setTypingText] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [historyList, setHistoryList] = useState([]);
  const [isChatSaved, setIsChatSaved] = useState(false);
  const chatContainerRef = useRef(null);

  // State for model selection
  const [selectedModel, setSelectedModel] = useState('');
  const [availableModels, setAvailableModels] = useState([]);
  
  // --- NEW: State for source documents ---
  const [currentSources, setCurrentSources] = useState([]);

  const [loadingMessages, setLoadingMessages] = useState([
    "Fetching context", "Searching documents", "Generating response", "Indexing relevant sections",
    "Reading uploaded files", "Looking for answers", "Scanning knowledge base", "Summarizing key points",
    "Thinking deeply", "Analyzing query intent", "Checking related data", "Finding the best match",
    "Formulating a response"
  ]);
  const [currentLoadingMessage, setCurrentLoadingMessage] = useState("");

  useEffect(() => {
    const savedHistory = localStorage.getItem("chatHistoryList");
    if (savedHistory) {
      setHistoryList(JSON.parse(savedHistory));
    }

    // Fetch available models on component load
    const fetchModels = async () => {
      try {
        const res = await axios.get("http://localhost:9100/models");
        setAvailableModels(res.data.models || []);
        if (res.data.models && res.data.models.length > 0) {
          setSelectedModel(res.data.models[0]);
        }
      } catch (error) {
        console.error("Failed to fetch models:", error);
      }
    };
    fetchModels();

  }, []);

  useEffect(() => {
    let interval;
    if (isTyping) {
      interval = setInterval(() => {
        const randomIndex = Math.floor(Math.random() * loadingMessages.length);
        setCurrentLoadingMessage(loadingMessages[randomIndex]);
      }, 2000);
    } else {
      setCurrentLoadingMessage("");
    }

    return () => clearInterval(interval);
  }, [isTyping, loadingMessages]);

  const sendMessage = async () => {
    if (!input.trim()) return;

    const userMessage = {
      type: "user",
      text: input,
      time: new Date().toLocaleTimeString(),
    };
    const updatedChat = [...chat, userMessage];
    setChat(updatedChat);
    setInput("");
    setTypingText("");
    setIsTyping(true);
    setIsChatSaved(false);
    
    // --- MODIFIED: Clear previous sources ---
    setCurrentSources([]); 

    try {
      // Send the selected model to the backend
      const res = await axios.post("http://localhost:9100/chat", {
        message: input,
        model: selectedModel,
      });

      // --- MODIFIED: Set the sources from the API response ---
      if (res.data.sources && res.data.sources.length > 0) {
        setCurrentSources(res.data.sources);
      }

      animateTyping(res.data.reply, updatedChat);
    } catch (err) {
      setChat([
        ...updatedChat,
        {
          type: "bot",
          text: "Error: " + err.message,
          time: new Date().toLocaleTimeString(),
        },
      ]);
      setIsTyping(false);
    }
  };
  
  // All other functions (animateTyping, handleKeyPress, etc.) remain the same
  const animateTyping = (fullText, currentChat) => {
    let i = 0;
    const interval = setInterval(() => {
      setTypingText(fullText.slice(0, i + 1));
      i++;
      if (i === fullText.length) {
        clearInterval(interval);
        setIsTyping(false);
        setChat([
          ...currentChat,
          {
            type: "bot",
            text: fullText,
            time: new Date().toLocaleTimeString(),
          },
        ]);
        setTypingText("");
      }
    }, 30);
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter") sendMessage();
  };

  const clearCurrentChat = () => {
    setChat([]);
    setTypingText("");
    setIsTyping(false);
    setIsChatSaved(false);
    setCurrentSources([]); // Also clear sources on chat clear
  };

  const saveCurrentChat = () => {
    if (chat.length === 0 || isChatSaved) return;
    const title = chat.find((m) => m.type === "user")?.text || "Conversation";
    const time = chat.find((m) => m.type === "user")?.time || new Date().toLocaleTimeString();
    const newHistory = [
      ...historyList,
      { id: Date.now(), conversation: chat, title, time },
    ];
    setHistoryList(newHistory);
    localStorage.setItem("chatHistoryList", JSON.stringify(newHistory));
    setIsChatSaved(true);
  };

  const loadConversation = (conversation) => {
    setChat(conversation);
    setIsChatSaved(true);
    setCurrentSources([]); // Clear sources when loading old chat
  };

  const deleteHistoryItem = (id) => {
    const updated = historyList.filter((h) => h.id !== id);
    setHistoryList(updated);
    localStorage.setItem("chatHistoryList", JSON.stringify(updated));
  };


  return (
    <div className="chat-container">
      <div className="chat-layout">
        {/* Left Sidebar */}
        {showHistory && (
          <div className="chat-history-panel">
            <h3>Chat History</h3>
            {historyList.map((item) => (
              <div key={item.id} className="history-msg">
                <div className="history-title" onClick={() => loadConversation(item.conversation)}>
                  <b>You:</b> {item.title}
                  <div className="timestamp">({item.time})</div>
                </div>
                <button className="delete-history-btn" onClick={() => deleteHistoryItem(item.id)} title="Delete this history">
                  X
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Right Chat Area */}
        <div style={{ flex: 1, position: "relative" }}>
          <div className="chat-top-bar">
            <div className="left-buttons">
              <button onClick={() => setShowHistory(!showHistory)} className="history-toggle">
                {showHistory ? "Hide History" : "Show History"}
              </button>
              
              <div className="model-selector">
                <label htmlFor="model-select">Model:</label>
                <select
                  id="model-select"
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  disabled={isTyping}
                >
                  {availableModels.map((model) => (
                    <option key={model} value={model}>
                      {model}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* --- NEW: Source Document Display --- */}
            <div className="source-display">
              {currentSources.length > 0 && (
                <span>Source: {currentSources.join(", ")}</span>
              )}
            </div>

            <div className="right-buttons">
              <button className="save-chat-btn" onClick={saveCurrentChat} title="Save current chat">
                Save Chat
              </button>
              <button className="clear-chat-btn" onClick={clearCurrentChat} title="Clear current chat">
                Clear Chat
              </button>
            </div>
          </div>

          <div className="chat-box" ref={chatContainerRef}>
            {chat.map((msg, i) => (
              <div key={i} className={`chat-bubble ${msg.type}`}>
                <span>
                  <b>{msg.type === "user" ? "You" : "Bot"}:</b> {msg.text}
                </span>
                <div className="timestamp">{msg.time}</div>
              </div>
            ))}

            {isTyping && (
              <div className="chat-bubble bot">
                <span>
                  <b>Bot:</b>{" "}
                  {typingText || (
                    <>
                      <i>{currentLoadingMessage}</i>
                      <span className="typing-dots"><span>.</span><span>.</span><span>.</span></span>
                    </>
                  )}
                </span>
              </div>
            )}
          </div>

          <div className="input-area">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyPress}
              placeholder="Ask something..."
            />
            <button onClick={sendMessage}>Send</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ChatPage;