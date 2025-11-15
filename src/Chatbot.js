import React, { useEffect, useState, useRef, useCallback } from "react";
import axios from "axios";
import { FaPlus, FaEdit, FaPaperPlane, FaTimes } from "react-icons/fa";
import "./Chatbot.css";

const API = "https://amyneee-citoyen-douane.hf.space";

const Chatbot = () => {
  const [sessions, setSessions] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [renameTarget, setRenameTarget] = useState(null);
  const [typingMessage, setTypingMessage] = useState(false);
  const chatEndRef = useRef(null);

  // =====================
  // Utils
  // =====================
  const generateMessageId = (sender, text) => `${sender}-${text}-${Date.now()}`;

  const deduplicateMessages = (msgs) =>
    msgs.filter(
      (v, i, a) => a.findIndex((m) => m.sender === v.sender && m.text === v.text) === i
    );

  const scrollToBottom = useCallback(() => {
    const chatContainer = chatEndRef.current?.parentNode;
    if (!chatContainer) return;

    const isNearBottom =
      chatContainer.scrollHeight - chatContainer.scrollTop - chatContainer.clientHeight < 150;

    if (isNearBottom || messages.length === 0) {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [messages]);

  // =====================
  // Load sessions
  // =====================
  const loadSessions = async () => {
    try {
      const res = await axios.get(`${API}/sessions`);
      const list = Object.entries(res.data).map(([id, data]) => ({
        session_id: id,
        title: data.title || "Nouvelle session",
        updated_at: new Date(data.updated_at).getTime() || 0,
      }));
      list.sort((a, b) => b.updated_at - a.updated_at);
      setSessions(list);
    } catch (err) {
      console.error("Erreur lors du chargement des sessions:", err);
      setSessions([]);
    }
  };

  // =====================
  // Load messages
  // =====================
  const loadMessages = async (id) => {
    setSessionId(id);
    try {
      const res = await axios.get(`${API}/sessions/${id}/messages`);
      const newMessages = res.data.map((m) => ({
        sender: m.type === "human" ? "user" : "ai",
        text: m.content,
        id: m.id || generateMessageId(m.type, m.content),
      }));
      setMessages(deduplicateMessages(newMessages));
    } catch (err) {
      console.error("Erreur lors du chargement des messages:", err);
      setMessages([]);
    }
  };

  // =====================
  // Create new session
  // =====================
  const newSession = async () => {
    try {
      const res = await axios.post(`${API}/sessions/new`);
      const id = res.data.session_id;
      setSessionId(id);
      setMessages([]);
      await loadSessions();
      return id;
    } catch (err) {
      console.error("Impossible de créer une session:", err);
      alert("Impossible de créer une session");
    }
  };

  // =====================
  // Rename session
  // =====================
  const renameSession = async () => {
    if (!renameTarget?.title.trim()) return;
    try {
      await axios.post(`${API}/sessions/rename`, {
        session_id: renameTarget.id,
        new_title: renameTarget.title,
      });
      setRenameTarget(null);
      await loadSessions();
    } catch (err) {
      console.error("Erreur lors du renommage:", err);
      alert("Échec du renommage");
    }
  };

  // =====================
  // ✅ DELETE SESSION
  // =====================
  const deleteSession = async (id) => {
    if (!window.confirm("Voulez-vous vraiment supprimer cette session ?")) return;

    try {
      await axios.delete(`${API}/sessions/${id}`);

      if (id === sessionId) {
        setSessionId(null);
        setMessages([]);
      }

      await loadSessions();
    } catch (err) {
      console.error("Erreur suppression session:", err);
      alert("Échec de la suppression de la session");
    }
  };

  // =====================
  // Send message
  // =====================
  const sendMessage = async () => {
    if (loading || !input.trim()) return;
    setLoading(true);

    let id = sessionId;
    const userMessage = { sender: "user", text: input, id: generateMessageId("user", input) };

    if (!id) {
      id = await newSession();
      if (!id) return setLoading(false);
    }

    setMessages((prev) => [...prev, userMessage]);
    setTypingMessage(true);

    try {
      await axios.post(`${API}/sessions/add_message`, {
        session_id: id,
        message: { type: "human", content: input },
      });

      const res = await axios.post(`${API}/chat`, { question: input, session_id: id });
      const botReply = res.data.answer;

      await axios.post(`${API}/sessions/add_message`, {
        session_id: id,
        message: { type: "ai", content: botReply },
      });

      setMessages((prev) =>
        deduplicateMessages([
          ...prev,
          { sender: "ai", text: botReply, id: generateMessageId("ai", botReply) },
        ])
      );

      if (!sessionId) {
        await axios.post(`${API}/sessions/update_title/${id}`);
        loadSessions();
      }
    } catch (err) {
      console.error("Erreur lors de l'envoi du message:", err);
      setMessages((prev) => [
        ...prev,
        { sender: "ai", text: "❌ Erreur serveur", id: generateMessageId("ai", "error") },
      ]);
    } finally {
      setInput("");
      setTypingMessage(false);
      setLoading(false);
    }
  };

  // =====================
  // Scroll effect
  // =====================
  useEffect(() => {
    requestAnimationFrame(scrollToBottom);
  }, [messages, typingMessage, scrollToBottom]);

  useEffect(() => {
    loadSessions();
  }, []);

  // =====================
  // JSX
  // =====================
  return (
    <div className="app-background">
      <div className="chat-container">

        {/* Sidebar */}
        <aside className="sidebar">
          <div className="sidebar-header">
            <img src="/douane_logo.png" alt="Logo Douane" className="sidebar-logo" />
            <h3 className="sidebar-title">💬 Conversations</h3>
          </div>

          <button className="new-btn" onClick={newSession}>
            <FaPlus /> Nouveau Chat
          </button>

          <div className="sessions-list">
            {sessions.map((s) => (
              <div
                key={s.session_id}
                className={`session-item ${s.session_id === sessionId ? "active" : ""}`}
              >
                <span onClick={() => loadMessages(s.session_id)}>{s.title}</span>

                <div className="session-actions">
                  <FaEdit
                    className="edit-icon"
                    onClick={() => setRenameTarget({ id: s.session_id, title: s.title })}
                  />

                  {/* ✅ DELETE BUTTON */}
                  <FaTimes
                    className="delete-icon"
                    onClick={() => deleteSession(s.session_id)}
                  />
                </div>

              </div>
            ))}
          </div>
        </aside>

        {/* Chat Section */}
        <main className="chat-section">
          <div className="chatbox">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`message-wrapper ${m.sender === "ai" ? "ai-wrapper" : "user-wrapper"}`}
              >
                <img
                  src={m.sender === "ai" ? "/douanier_logo.png" : "/user.png"}
                  className="avatar"
                  alt={m.sender}
                />
                <div className={`message ${m.sender}`}>{m.text}</div>
              </div>
            ))}

            {typingMessage && (
              <div className="message-wrapper ai-wrapper">
                <img src="/douanier_logo.png" className="avatar" alt="ai" />
                <div className="message ai">
                  <div className="typing-indicator">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Input */}
          <div className="input-box">
            <input
              type="text"
              placeholder="Écrivez votre question..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendMessage()}
              disabled={loading}
            />
            <button onClick={sendMessage} disabled={loading}>
              <FaPaperPlane />
            </button>
          </div>
        </main>

        {/* Modal Rename */}
        {renameTarget && (
          <div className="modal-overlay">
            <div className="modal">
              <div className="modal-header">
                <h4>Renommer la session</h4>
                <FaTimes onClick={() => setRenameTarget(null)} className="close" />
              </div>
              <input
                value={renameTarget.title}
                onChange={(e) =>
                  setRenameTarget({ ...renameTarget, title: e.target.value })
                }
              />
              <button className="save-btn" onClick={renameSession}>
                Enregistrer
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

export default Chatbot;
