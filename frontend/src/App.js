import React, { useState, useEffect } from "react";
import UploadPage from "./UploadPage";
import ChatPage from "./ChatPage";
import "./App.css";

function App() {
  const [page, setPage] = useState("chat");
  const [showLogin, setShowLogin] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [theme, setTheme] = useState("dark"); // light or dark
  const [loginDetails, setLoginDetails] = useState({ username: "", password: "" });

  useEffect(() => {
    document.body.classList.toggle("light-theme", theme === "light");
  }, [theme]);

  useEffect(() => {
  document.title = "RagBot";
}, []);

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  const handleUploadClick = () => {
    if (!isAdmin) {
      setShowLogin(true);
    } else {
      setPage("upload");
    }
  };

  const handleLoginSubmit = () => {
    if (loginDetails.username === "admin" && loginDetails.password === "123") {
      setIsAdmin(true);
      setShowLogin(false);
      setPage("upload");
    } else {
      alert("Invalid admin credentials");
    }
  };

  const handleLogout = () => {
    setIsAdmin(false);
    setPage("chat");
  };

  // Dynamic logo based on theme
  const logoSrc =
    theme === "light"
      ? "/chatboticonlightremovebg-preview.png"
      : "/chatboticondarkremovebg-preview.png"; 

  return (
    <div className="app-container">
      <nav className="navbar">
        <div className="logo-title">
          <img src={logoSrc} alt="Chatbot Logo" className="logo-icon" />
          <span className="logo-text">RagBot</span>
        </div>

        <div className="nav-buttons">
          <button className={page === "chat" ? "active" : ""} onClick={() => setPage("chat")}>
            Chat
          </button>
          <button className={page === "upload" ? "active" : ""} onClick={handleUploadClick}>
            Upload
          </button>
          {isAdmin && (
            <button className="logout-button" onClick={handleLogout}>
              Logout
            </button>
          )}
        </div>
      </nav>

      <div className="page-content">
        {page === "chat" && <ChatPage />}
        {page === "upload" && isAdmin && <UploadPage />}
      </div>

      {showLogin && (
        <div className="modal">
          <div className="modal-content">
            <h3>Admin Login</h3>
            <input
              type="text"
              placeholder="Username"
              value={loginDetails.username}
              onChange={(e) =>
                setLoginDetails({ ...loginDetails, username: e.target.value })
              }
            />
            <input
              type="password"
              placeholder="Password"
              value={loginDetails.password}
              onChange={(e) =>
                setLoginDetails({ ...loginDetails, password: e.target.value })
              }
            />
            <div className="modal-buttons">
              <button onClick={handleLoginSubmit}>Login</button>
              <button onClick={() => setShowLogin(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      <button className="theme-toggle-btn" onClick={toggleTheme}>
        {theme === "light" ? "🌞" : "🌙"}
      </button>

      <footer className="footer-disclaimer">
        <p>
          This is an AI-powered chatbot and may occasionally produce incorrect or misleading
          responses. Please verify important information independently.
        </p>
      </footer>
    </div>
  );
}

export default App;
