import { useState, useRef, useEffect } from "react";
import axios from "axios";
import CryptoJS from "crypto-js"; // <-- NEW
import "./App.css";

// --- THE SMART FILTER ---
const isValuableEmail = (email) => {
  const prefix = email.split("@")[0].toLowerCase();
  const blocklist = [
    "admin",
    "info",
    "reception",
    "accounts",
    "support",
    "sales",
    "care",
    "contact",
    "hr",
    "enquiries",
    "hello",
  ];
  return !blocklist.some((blockedWord) => prefix.includes(blockedWord));
};

const parseRecipientsData = (rawText) => {
  // 1. The Omni-Regex: Finds anything that looks like an email anywhere in the text
  // The 'g' at the end means "global" - it won't stop after finding the first one!
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

  // 2. Extract all raw matches (returns null if none found, so fallback to empty array)
  const rawMatches = rawText.match(emailRegex) || [];

  // 3. Normalize (lowercase), Filter (isValuableEmail), and Deduplicate using a Set
  const validEmails = new Set();

  rawMatches.forEach((email) => {
    const cleanEmail = email.toLowerCase();
    if (isValuableEmail(cleanEmail)) {
      validEmails.add(cleanEmail);
    }
  });

  // 4. Format back into the array of objects the app expects
  return Array.from(validEmails).map((email) => ({
    email: email,
    name: "", // Left blank so your fallback ("there") takes over
    company: "", // Left blank so your fallback ("your company") takes over
  }));
};

function App() {
  const [theme, setTheme] = useState("light");

  // --- FORM STATE ---
  const [formData, setFormData] = useState({
    senderEmail: "",
    appPassword: "",
    geminiKey: "",
    subject: "",
    body: "",
    rawEmails: "",
  });

  const [file, setFile] = useState(null);
  const [statusLog, setStatusLog] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [emailCount, setEmailCount] = useState(0);
  const [dragOver, setDragOver] = useState(false);

  // --- ADVANCED FEATURE STATES ---
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [activeModal, setActiveModal] = useState(null); // Controls the instruction popups
  // --- MONETIZATION STATES ---
  const [isPro, setIsPro] = useState(
    () => localStorage.getItem("resumeBlastPro") === "true",
  );
  const [deviceId, setDeviceId] = useState("Loading...");
  const [showProModal, setShowProModal] = useState(false);
  const [unlockCodeInput, setUnlockCodeInput] = useState("");

  const fileInputRef = useRef(null);

  useEffect(() => {
    document.body.setAttribute("data-theme", theme);
  }, [theme]);

  const toggleTheme = () => setTheme(theme === "dark" ? "light" : "dark");
  // Fetch Hardware ID from Electron on boot
  useEffect(() => {
    const fetchId = async () => {
      if (window.electronAPI && window.electronAPI.getDeviceId) {
        const id = await window.electronAPI.getDeviceId();
        setDeviceId(id);
      } else {
        setDeviceId("NUST-DEV-MODE"); // Fallback for local browser testing
      }
    };
    fetchId();
  }, []);
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (name === "rawEmails") {
      setEmailCount(parseRecipientsData(value).length);
    }
  };

  const handleFileChange = (e) => {
    const selected = e.target.files[0];
    if (selected) setFile(selected);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const dropped = e.dataTransfer.files[0];
    if (dropped) setFile(dropped);
  };

  const addLog = (msg, type = "info") => {
    const timestamp = new Date().toLocaleTimeString("en-US", { hour12: false });
    setStatusLog((prev) => [{ msg, type, timestamp }, ...prev].slice(0, 50));
  };

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // --- THE AI DRAFTER ---
  const handleGenerateAI = async () => {
    if (!formData.geminiKey || !file) {
      addLog(
        "❌ Please provide a Gemini API Key and attach your CV first.",
        "error",
      );
      return;
    }

    setIsAiLoading(true);
    addLog("🧠 Sending CV to Gemini for analysis...", "info");

    const aiPayload = new FormData();
    aiPayload.append("gemini_api_key", formData.geminiKey);
    aiPayload.append("resume", file);

    try {
      const response = await axios.post(
        "http://localhost:8000/api/draft-ai/",
        aiPayload,
        {
          headers: { "Content-Type": "multipart/form-data" },
        },
      );

      setFormData((prev) => ({
        ...prev,
        subject: response.data.subject,
        body: response.data.body,
      }));

      addLog("✅ AI successfully drafted your message!", "success");
    } catch (error) {
      addLog(
        `❌ AI Drafting failed: ${error.response?.data?.error || error.message}`,
        "error",
      );
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleUnlockPro = () => {
    const secretSalt = "TadaisheExodus2026"; // Must match your secret Python script!
    const hash = CryptoJS.SHA256(deviceId + secretSalt).toString(
      CryptoJS.enc.Hex,
    );
    const expectedCode = hash.substring(0, 16).toUpperCase();

    if (unlockCodeInput.trim().toUpperCase() === expectedCode) {
      localStorage.setItem("resumeBlastPro", "true");
      setIsPro(true);
      setShowProModal(false);
      addLog(
        "✅ PRO UNLOCKED! Unlimited sending enabled. Thank you for your support!",
        "success",
      );
    } else {
      addLog(
        "❌ Invalid Unlock Code. Please check your WhatsApp message and try again.",
        "error",
      );
    }
  };

  // --- THE INVERTED LOOP ENGINE ---
  // --- THE INVERTED LOOP ENGINE ---
  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setStatusLog([]);

    const recipientData = parseRecipientsData(formData.rawEmails);
    const totalEmails = recipientData.length;

    if (totalEmails === 0) {
      addLog(
        "❌ No valid or high-value email addresses found. Check your formatting.",
        "error",
      );
      setIsLoading(false);
      return;
    }

    // --- THE SMART GATEKEEPER ---
    // If Pro, take all. If Free, slice only the first 10.
    const activeTargets = isPro ? recipientData : recipientData.slice(0, 10);
    const processCount = activeTargets.length;

    setProgress({ current: 0, total: processCount });

    if (!isPro && totalEmails > 10) {
      addLog(
        `⚠️ Free tier detected. Processing the first 10 targets out of ${totalEmails}...`,
        "warn",
      );
    } else {
      addLog(`🚀 Initiating sequence for ${processCount} targets...`, "info");
    }

    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < processCount; i++) {
      const target = activeTargets[i];

      const payload = new FormData();
      payload.append("sender_email", formData.senderEmail);
      payload.append("app_password", formData.appPassword);
      payload.append("subject", formData.subject);
      payload.append("body", formData.body);
      payload.append("resume", file);
      payload.append("recipient_email", target.email);
      payload.append("recipient_name", target.name || "there");
      payload.append("recipient_company", target.company || "your company");

      try {
        await axios.post("http://localhost:8000/api/send-bulk/", payload, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        successCount++;
        // This line explicitly logs the exact email it successfully sent to!
        addLog(`✅ Delivered: ${target.email}`, "success");
        // } catch (error) {
        //   failCount++;
        //   const errorMessage =
        //     error.response?.data?.error || "Connection timeout or SMTP block";
        //   addLog(`❌ Failed: ${target.email} - ${errorMessage}`, "error");
        // }
      } catch (error) {
        failCount++;

        // --- 🔍 ADVANCED DIAGNOSTIC EXTRACTION ---
        // 1. Get the HTTP Status Code (e.g., 401, 500, 429)
        const httpCode = error.response?.status
          ? `HTTP ${error.response.status}`
          : "NO_RESPONSE";

        // 2. Get the Axios Network Code (e.g., ERR_CONNECTION_REFUSED, ECONNABORTED)
        const netCode = error.code ? `[${error.code}]` : "";

        // 3. Get the exact error string Python sent back, or fallback to the JS error
        const backendMsg =
          error.response?.data?.error ||
          error.response?.data?.detail ||
          error.message;

        // 4. Assemble the ultimate debug string
        const debugMessage = `${httpCode} ${netCode} - ${backendMsg}`;

        addLog(`❌ Failed: ${target.email} | ${debugMessage}`, "error");
      }

      setProgress({ current: i + 1, total: processCount });

      if (i < processCount - 1) {
        const delay = Math.floor(Math.random() * (5500 - 2500 + 1) + 2500);
        await sleep(delay);
      }
    }

    addLog(
      `🏁 Campaign paused. Delivered: ${successCount}. Failed: ${failCount}.`,
      "info",
    );
    setProgress({ current: 0, total: 0 });
    setIsLoading(false);

    // --- THE PAYWALL TRIGGER ---
    // After the first 10 finish sending, if there are still more left, pop the modal!
    if (!isPro && totalEmails > 10) {
      const remaining = totalEmails - 10;
      addLog(
        `🔒 Free tier limit reached. Upgrade to Pro to send to the remaining ${remaining} recruiters!`,
        "warn",
      );
      setShowProModal(true);
    }
  };

  return (
    <div className="fluent-root" data-theme={theme}>
      <div className="fluent-container">
        <header className="fluent-header">
          <div className="fluent-title-area">
            <div className="fluent-icon">✉</div>
            <h1 className="fluent-title">Resume Blast</h1>
          </div>
          <button
            className="fluent-icon-btn"
            onClick={toggleTheme}
            title="Toggle Theme"
          >
            {theme === "dark" ? "☼" : "☾"}
          </button>
        </header>

        <div className="fluent-surface">
          <form onSubmit={handleSubmit} className="fluent-form">
            <div className="fluent-group">
              <h2 className="fluent-group-title">Account Credentials</h2>
              <div className="fluent-row">
                <div className="fluent-field">
                  <label htmlFor="senderEmail">Email Address</label>
                  <input
                    id="senderEmail"
                    type="email"
                    name="senderEmail"
                    placeholder="you@gmail.com"
                    onChange={handleInputChange}
                    required
                    className="fluent-input"
                  />
                </div>

                {/* App Password with Info Button */}
                <div className="fluent-field">
                  <label htmlFor="appPassword">
                    App Password
                    <button
                      type="button"
                      className="fluent-info-btn"
                      onClick={() => setActiveModal("appPassword")}
                      title="What is this?"
                    >
                      ?
                    </button>
                  </label>
                  <input
                    id="appPassword"
                    type="password"
                    name="appPassword"
                    placeholder="16-character code"
                    onChange={handleInputChange}
                    required
                    className="fluent-input"
                  />
                </div>

                {/* Gemini Key with Info Button */}
                <div className="fluent-field">
                  <label htmlFor="geminiKey">
                    Gemini API Key (Optional)
                    <button
                      type="button"
                      className="fluent-info-btn"
                      onClick={() => setActiveModal("gemini")}
                      title="How to get a key"
                    >
                      ?
                    </button>
                  </label>
                  <input
                    id="geminiKey"
                    type="password"
                    name="geminiKey"
                    placeholder="AI Drafter Key"
                    onChange={handleInputChange}
                    className="fluent-input"
                  />
                </div>
              </div>
            </div>

            <div className="fluent-group">
              <div
                className="fluent-group-header-row"
                style={{ justifyContent: "space-between" }}
              >
                <h2 className="fluent-group-title">Message Details</h2>
                <button
                  type="button"
                  onClick={handleGenerateAI}
                  disabled={isAiLoading || !file}
                  style={{
                    fontSize: "12px",
                    padding: "4px 12px",
                    background: "var(--bg-input-hover)",
                    border: "1px solid var(--border-subtle)",
                    borderRadius: "4px",
                    cursor: "pointer",
                    display: "flex",
                    gap: "6px",
                    alignItems: "center",
                    color: "var(--text-main)",
                  }}
                >
                  {isAiLoading ? "⏳ Drafting..." : "✨ Auto-Draft from CV"}
                </button>
              </div>
              <div className="fluent-field">
                <label htmlFor="subject">Subject Line</label>
                <input
                  id="subject"
                  type="text"
                  name="subject"
                  value={formData.subject}
                  placeholder="Industrial Attachment Application..."
                  onChange={handleInputChange}
                  required
                  className="fluent-input"
                />
              </div>
              <div className="fluent-field">
                <label htmlFor="body">
                  Message Body (Use {"{name}"} and {"{company}"})
                </label>
                <textarea
                  id="body"
                  name="body"
                  value={formData.body}
                  placeholder="Hi {name},..."
                  rows="5"
                  onChange={handleInputChange}
                  required
                  className="fluent-input fluent-textarea"
                />
              </div>
            </div>

            <div className="fluent-group">
              <div className="fluent-group-header-row">
                <h2 className="fluent-group-title">Targets & Payload</h2>
                {emailCount > 0 && (
                  <span className="fluent-badge">
                    {emailCount} valid detected
                  </span>
                )}
              </div>
              <div className="fluent-row fluent-row-uneven">
                <div className="fluent-field" style={{ flex: 1.5 }}>
                  <label htmlFor="rawEmails">
                    Raw Email List (email, name, company)
                  </label>
                  <textarea
                    id="rawEmails"
                    name="rawEmails"
                    placeholder="hiring@google.com, Sarah, Google"
                    rows="4"
                    onChange={handleInputChange}
                    required
                    className="fluent-input fluent-textarea"
                  />
                </div>
                <div className="fluent-field" style={{ flex: 1 }}>
                  <label>Attachment (CV)</label>
                  <div
                    className={`fluent-dropzone ${dragOver ? "drag-over" : ""} ${file ? "has-file" : ""}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOver(true);
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.doc,.docx"
                      onChange={handleFileChange}
                      required
                      style={{ display: "none" }}
                    />
                    <div className="dropzone-content">
                      <span className="dropzone-icon">
                        {file ? "📄" : "📁"}
                      </span>
                      <span className="dropzone-text">
                        {file ? file.name : "Browse or drop file"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="fluent-actions">
              <button
                type="submit"
                disabled={isLoading}
                className="fluent-btn-primary"
              >
                {isLoading ? "Transmitting..." : "Send Campaign"}
              </button>
            </div>
          </form>
        </div>

        {progress.total > 0 && (
          <div
            className="fluent-progress-container"
            style={{ marginTop: "10px", padding: "0 10px" }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                marginBottom: "8px",
                fontSize: "13px",
              }}
            >
              <span>Transmitting payload...</span>
              <span style={{ fontWeight: "600" }}>
                {progress.current} / {progress.total}
              </span>
            </div>
            <div
              style={{
                width: "100%",
                height: "6px",
                background: "var(--bg-input)",
                borderRadius: "4px",
                overflow: "hidden",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <div
                style={{
                  height: "100%",
                  background: "var(--accent-primary)",
                  width: `${(progress.current / progress.total) * 100}%`,
                  transition: "width 0.3s ease",
                }}
              />
            </div>
          </div>
        )}

        {statusLog.length > 0 && (
          <div className="fluent-status-panel">
            <h3 className="fluent-status-title">Operation Log</h3>
            <div
              className="fluent-status-list"
              style={{ maxHeight: "200px", overflowY: "auto" }}
            >
              {statusLog.map((entry, i) => (
                <div key={i} className={`fluent-log-item log-${entry.type}`}>
                  <span className="log-time">{entry.timestamp}</span>
                  <span className="log-msg">{entry.msg}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {/* ── PRO PAYWALL MODAL ── */}
        {showProModal && (
          <div
            className="fluent-modal-overlay"
            onClick={() => setShowProModal(false)}
          >
            <div
              className="fluent-modal-content"
              onClick={(e) => e.stopPropagation()}
              style={{ borderTop: "4px solid var(--accent-primary)" }}
            >
              <div className="fluent-modal-header">
                <h3
                  className="fluent-modal-title"
                  style={{ color: "var(--accent-primary)" }}
                >
                  ✨ Upgrade to Resume Blast Pro
                </h3>
                <button
                  className="fluent-modal-close"
                  onClick={() => setShowProModal(false)}
                >
                  &times;
                </button>
              </div>
              <div className="fluent-modal-body">
                <p>
                  The free tier allows you to blast up to{" "}
                  <strong>10 recruiters</strong> at a time.
                </p>
                <p>
                  To unlock <strong>unlimited sending</strong> for your massive
                  campaigns, upgrade to Pro.
                </p>

                <div
                  style={{
                    background: "var(--bg-dropzone)",
                    padding: "16px",
                    borderRadius: "6px",
                    margin: "20px 0",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <p style={{ margin: "0 0 10px 0", fontWeight: "600" }}>
                    How to unlock:
                  </p>
                  <ol style={{ marginTop: "0" }}>
                    <li>
                      Send $1 via EcoCash to <strong>[+263789956550]</strong>.
                    </li>
                    <li>
                      WhatsApp me your payment proof and your unique Device ID:{" "}
                      <br />
                      <strong
                        style={{
                          fontFamily: "monospace",
                          fontSize: "16px",
                          color: "var(--text-bright)",
                          background: "var(--bg-input)",
                          padding: "2px 6px",
                          borderRadius: "4px",
                          display: "inline-block",
                          marginTop: "6px",
                        }}
                      >
                        {deviceId}
                      </strong>
                    </li>
                    <li>I will reply with your 16-character Unlock Code!</li>
                  </ol>
                </div>

                <div className="fluent-field">
                  <label>Enter your Unlock Code:</label>
                  <input
                    type="text"
                    placeholder="XXXX-XXXX-XXXX-XXXX"
                    value={unlockCodeInput}
                    onChange={(e) => setUnlockCodeInput(e.target.value)}
                    className="fluent-input"
                    style={{
                      textTransform: "uppercase",
                      letterSpacing: "2px",
                      fontFamily: "monospace",
                      textAlign: "center",
                      fontSize: "16px",
                    }}
                  />
                </div>

                <button
                  type="button"
                  onClick={handleUnlockPro}
                  className="fluent-btn-primary"
                  style={{ width: "100%", marginTop: "16px", padding: "12px" }}
                >
                  Activate Pro
                </button>
              </div>
            </div>
          </div>
        )}
        {/* ── Instructional Modals ── */}
        {activeModal && (
          <div
            className="fluent-modal-overlay"
            onClick={() => setActiveModal(null)}
          >
            <div
              className="fluent-modal-content"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="fluent-modal-header">
                <h3 className="fluent-modal-title">
                  {activeModal === "appPassword"
                    ? "How to get your App Password"
                    : "How to get your AI Drafter Key"}
                </h3>
                <button
                  className="fluent-modal-close"
                  onClick={() => setActiveModal(null)}
                >
                  &times;
                </button>
              </div>
              <div className="fluent-modal-body">
                {activeModal === "appPassword" ? (
                  <>
                    <p>
                      Google requires a special, secure password for apps to
                      send emails on your behalf. Your normal Gmail password
                      will not work.
                    </p>
                    <ol>
                      <li>
                        Go to your <strong>Google Account Management</strong>{" "}
                        page.
                      </li>
                      <li>
                        Click the <strong>Security</strong> tab on the left.
                      </li>
                      <li>
                        Ensure <strong>2-Step Verification</strong> is turned
                        ON.
                      </li>
                      <li>
                        In the search bar at the top, type{" "}
                        <strong>"App passwords"</strong>.
                      </li>
                      <li>
                        Enter "Resume Blast" as the app name and click Create.
                      </li>
                      <li>
                        Copy the 16-letter code (no spaces) and paste it here!
                      </li>
                    </ol>
                  </>
                ) : (
                  <>
                    <p>
                      This app uses Google's Gemini AI to read your CV and write
                      your emails. To keep the app free, you just need to
                      connect your own free developer key.
                    </p>
                    <ol>
                      <li>
                        Go to <strong>aistudio.google.com/app/apikey</strong>{" "}
                        and sign in.
                      </li>
                      <li>
                        Click the blue <strong>"Create API key"</strong> button.
                      </li>
                      <li>Select "Create API key in new project".</li>
                      <li>
                        Copy the generated key (it usually starts with AIza...)
                        and paste it here.
                      </li>
                    </ol>
                    <p
                      style={{
                        marginTop: "10px",
                        fontSize: "11px",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <em>
                        Note: Google gives developers a massive free tier
                        allowance. You will not be charged.
                      </em>
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
