import React, { useState, useEffect } from "react";
import axios from "axios";
import "./UploadPage.css";

function UploadPage() {
  const [files, setFiles] = useState([]);
  const [uploadProgress, setUploadProgress] = useState({});
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState([]);

  useEffect(() => {
    fetchUploadedFiles();
  }, []);

  const fetchUploadedFiles = async () => {
    try {
      const res = await axios.get("http://localhost:9100/uploaded-files");
      setUploadedFiles(res.data.files);
    } catch (err) {
      console.error("Failed to load uploaded files:", err.message);
    }
  };

  const handleFiles = (selectedFiles) => {
    setFiles(Array.from(selectedFiles));
    setStatus("");
    setUploadProgress({});
  };

  const handleDrop = (e) => {
    e.preventDefault();
    handleFiles(e.dataTransfer.files);
  };

  const uploadFiles = async () => {
    if (files.length === 0) return;
    setLoading(true);
    setStatus("");

    for (let i = 0; i < files.length; i++) {
      const formData = new FormData();
      formData.append("file", files[i]);

      try {
        const res = await axios.post("http://localhost:9100/upload", formData, {
          onUploadProgress: (progressEvent) => {
            const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            setUploadProgress((prev) => ({ ...prev, [files[i].name]: percent }));
          },
        });

        // Use returned secure filename
        setUploadedFiles((prev) => [...prev, res.data.filename]);
      } catch (err) {
        setStatus("Error uploading: " + err.message);
      }
    }

    setFiles([]);
    setLoading(false);
    setStatus("Upload completed.");
  };

  const deleteUploadedFile = async (fileName) => {
    try {
      await axios.delete(`http://localhost:9100/uploaded-files/${encodeURIComponent(fileName)}`);
      setUploadedFiles((prev) => prev.filter((name) => name !== fileName));
    } catch (err) {
      console.error("Delete error:", err.message);
    }
  };

  return (
    <div className="upload-container">
      <h2>Uploaded Documents</h2>

      <div className="uploaded-list">
        {uploadedFiles.length === 0 ? (
          <p className="empty">No files uploaded yet.</p>
        ) : (
          <ul>
            {uploadedFiles.map((file, idx) => (
              <li key={idx}>
                <span>{file}</span>
                <button
                  className="delete-btn"
                  onClick={() => deleteUploadedFile(file)}
                >
                  ✖
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div
        className="drop-zone small-drop"
        onDrop={handleDrop}
        onDragOver={(e) => e.preventDefault()}
      >
        Drag & Drop or{" "}
        <label htmlFor="file" className="file-label">
          choose file
        </label>
        <input
          type="file"
          id="file"
          onChange={(e) => handleFiles(e.target.files)}
          className="file-input"
        />
      </div>

      {files.length > 0 && (
        <div className="file-list">
          <h4>Ready to Upload:</h4>
          <ul>
            {files.map((file) => (
              <li key={file.name}>
                {file.name}
                {uploadProgress[file.name] && (
                  <div className="progress-bar">
                    <div
                      className="progress"
                      style={{ width: `${uploadProgress[file.name]}%` }}
                    ></div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <button
        onClick={uploadFiles}
        className="upload-button"
        disabled={loading || files.length === 0}
      >
        {loading ? "Uploading..." : "Upload"}
      </button>

      {status && <p className="status">{status}</p>}
    </div>
  );
}

export default UploadPage;
