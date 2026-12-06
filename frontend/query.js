
/* =========================================
   1. BACKEND CONFIGURATION
========================================= */

// Add your Flask backend URL here.
const API_BASE_URL =
    window.APP_CONFIG.API_BASE_URL;

const API_ENDPOINTS = {
    query: "/api/query"
};


// IMPORTANT:
// Replace these empty values with your actual Flask routes.
// These are placeholders, not confirmed backend endpoints.



// Expected successful backend response:
//
// {
//     "answer": "Generated answer text",
//     "citations": ["[1]", "[2]"],
//     "retrievedDocuments": 2,
//     "sources": [
//         {
//             "id": "doc_01",
//             "name": "Financial Policy.pdf",
//             "type": "PDF",
//             "snippet": "Relevant document content...",
//             "relevanceScore": 0.94,
//             "citation": "[1]"
//         }
//     ],
//     "scores": {
//         "semantic": 0.94,
//         "bm25": 0.88,
//         "metadata": 0.91,
//         "recency": 0.85,
//         "authority": 0.92,
//         "crossEncoder": 0.96
//     },
//     "timings": {
//         "retrievalMs": 320,
//         "generationMs": 1200,
//         "totalMs": 1520
//     }
// }


// =========================================
// 2. GLOBAL VARIABLES
// =========================================

let lastQuery = "";

let lastAnswer = "";

let lastSources = [];

let isProcessing = false;

let conversationId = createConversationId();


// =========================================
// 3. ELEMENT REFERENCES
// =========================================

const queryInput = document.getElementById("queryInput");

const sendButton = document.getElementById("sendButton");

const newChatButton = document.getElementById("newChatButton");

const messageList = document.getElementById("messageList");

const welcomeState = document.getElementById("welcomeState");

const chatMessages = document.getElementById("chatMessages");

const chatFeedback = document.getElementById("chatFeedback");


// =========================================
// 4. HELPER FUNCTIONS
// =========================================

// Generate a simple conversation ID.

function createConversationId() {

    return "conversation_" + Date.now();

}


// Get an element by ID.

function getElement(id) {

    return document.getElementById(id);

}


// Load Lucide icons.

function refreshIcons() {

    if (window.lucide) {

        lucide.createIcons();

    }

}


// Escape HTML special characters before using dynamic HTML.

function escapeHTML(value) {

    return String(value ?? "").replace(/[&<>"']/g, function(character) {

        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        };

        return entities[character];

    });

}


// Convert milliseconds to a readable time.

function formatTime(milliseconds) {

    if (
        milliseconds === null ||
        milliseconds === undefined ||
        !Number.isFinite(Number(milliseconds))
    ) {

        return "--";

    }

    const value = Number(milliseconds);

    if (value >= 1000) {

        return (value / 1000).toFixed(2) + "s";

    }

    return Math.round(value) + "ms";

}


// Scroll to the latest chat message.

function scrollToBottom() {

    chatMessages.scrollTop = chatMessages.scrollHeight;

}


// =========================================
// 5. CHAT FEEDBACK
// =========================================

function showFeedback(message, type = "error") {

    chatFeedback.textContent = message;

    chatFeedback.className = "chat-feedback " + type;

    chatFeedback.hidden = false;

}


function hideFeedback() {

    chatFeedback.hidden = true;

    chatFeedback.textContent = "";

}


// =========================================
// 6. ASSISTANT STATUS
// =========================================

function updateAssistantStatus(status) {

    const statusElement = getElement("assistantStatus");

    statusElement.textContent = status;

}


// =========================================
// 7. QUERY STATUS
// =========================================

function updateQueryStatus(status, label) {

    const statusElement = getElement("queryStatus");

    statusElement.className = "query-status " + status;

    statusElement.innerHTML = `
        <span class="status-indicator"></span>
        ${escapeHTML(label)}
    `;

}


// =========================================
// 8. RETRIEVAL PIPELINE
// =========================================

function updatePipeline(activeStage = -1, failedStage = -1) {

    const steps = document.querySelectorAll(".pipeline-step");

    steps.forEach(function(step, index) {

        const state = step.querySelector(".pipeline-state");

        step.classList.remove(
            "active",
            "completed",
            "failed"
        );


        if (failedStage === index) {

            step.classList.add("failed");

            state.textContent = "Failed";

        } else if (activeStage === index) {

            step.classList.add("active");

            state.textContent = "Processing";

        } else if (activeStage > index || activeStage === 7) {

            step.classList.add("completed");

            state.textContent = "Completed";

        } else {

            state.textContent = "Waiting";

        }

    });

}


// Update pipeline from actual backend response.

function displayBackendPipeline(stages) {

    if (!Array.isArray(stages)) {

        // The backend returned a complete successful response.
        // Mark all stages complete only after that response arrives.

        updatePipeline(7);

        return;
    }


    const stageElements = document.querySelectorAll(".pipeline-step");


    stages.forEach(function(stage) {

        const index = Number(stage.index);

        if (
            !Number.isInteger(index) ||
            index < 0 ||
            index >= stageElements.length
        ) {
            return;
        }

        const element = stageElements[index];

        const state = element.querySelector(".pipeline-state");

        element.classList.remove(
            "active",
            "completed",
            "failed"
        );


        const status = String(stage.status || "").toLowerCase();

        if (status === "completed" || status === "done") {

            element.classList.add("completed");

            state.textContent = "Completed";

        } else if (status === "processing" || status === "active") {

            element.classList.add("active");

            state.textContent = "Processing";

        } else if (status === "failed" || status === "error") {

            element.classList.add("failed");

            state.textContent = "Failed";

        } else {

            state.textContent = "Waiting";

        }

    });

}


// =========================================
// 9. QUERY INFORMATION
// =========================================

function updateQueryInformation(data) {

    const documentCount = data.retrievedDocuments;

    getElement("retrievedDocuments").textContent =
        documentCount !== undefined && documentCount !== null
            ? documentCount
            : "--";


    const timings = data.timings || {};


    getElement("retrievalTime").textContent =
        formatTime(timings.retrievalMs);


    getElement("generationTime").textContent =
        formatTime(timings.generationMs);


    getElement("totalProcessingTime").textContent =
        formatTime(timings.totalMs);

}


// Reset query information.

function resetQueryInformation() {

    getElement("retrievedDocuments").textContent = "--";

    getElement("retrievalTime").textContent = "--";

    getElement("generationTime").textContent = "--";

    getElement("totalProcessingTime").textContent = "--";

    updateQueryStatus("", "Idle");

    updatePipeline(-1);

}


// =========================================
// 10. ADD USER MESSAGE
// =========================================

function addUserMessage(query) {

    const row = document.createElement("div");

    row.className = "message-row user-message";


    row.innerHTML = `

        <div class="message-avatar">

            <i data-lucide="user"></i>

        </div>

        <div class="message-content">

            <div class="message-author">
                You
            </div>

            <div class="message-bubble"></div>

        </div>

    `;


    // Use textContent to safely display user input.

    row.querySelector(".message-bubble").textContent = query;


    messageList.appendChild(row);

    refreshIcons();

    scrollToBottom();

}


// =========================================
// 11. ADD PROCESSING INDICATOR
// =========================================

function addProcessingIndicator() {

    removeProcessingIndicator();


    const row = document.createElement("div");

    row.className = "message-row";

    row.id = "processingIndicator";


    row.innerHTML = `

        <div class="message-avatar">

            <i data-lucide="brain-circuit"></i>

        </div>

        <div class="message-content">

            <div class="message-author">
                Enterprise AI Assistant
            </div>

            <div class="processing-message">

                <div class="processing-dots">

                    <span></span>
                    <span></span>
                    <span></span>

                </div>

                Processing your query...

            </div>

        </div>

    `;


    messageList.appendChild(row);

    refreshIcons();

    scrollToBottom();

}


// Remove processing indicator.

function removeProcessingIndicator() {

    const indicator = getElement("processingIndicator");

    if (indicator) {

        indicator.remove();

    }

}


// =========================================
// 12. DISPLAY ASSISTANT RESPONSE
// =========================================

function addAssistantMessage(data) {

    const row = document.createElement("div");

    row.className = "message-row assistant-message";


    const answer = String(data.answer || "");

    const citations = Array.isArray(data.citations)
        ? data.citations
        : [];


    row.innerHTML = `

        <div class="message-avatar">

            <i data-lucide="brain-circuit"></i>

        </div>

        <div class="message-content">

            <div class="message-author">
                Enterprise AI Assistant
            </div>

            <div class="message-bubble answer-content">

                <div class="answer-text"></div>

                <div class="citation-list"></div>

                <div class="answer-actions">

                    <button class="answer-action copy-answer">

                        <i data-lucide="copy"></i>

                        Copy Answer

                    </button>

                    <button class="answer-action regenerate-answer">

                        <i data-lucide="refresh-cw"></i>

                        Regenerate Response

                    </button>

                </div>

            </div>

        </div>

    `;


    // Display answer as plain text for safety.

    const answerElement = row.querySelector(".answer-text");

    answerElement.textContent = answer;


    // Store the answer for copy and regeneration.

    row.dataset.answer = answer;


    // Display citation references.

    const citationList = row.querySelector(".citation-list");

    citations.forEach(function(citation, index) {

        const reference =
            typeof citation === "object"
                ? (citation.reference || citation.id || citation.label || ("[" + (index + 1) + "]"))
                : citation;

        const citationButton = document.createElement("button");

        citationButton.className = "citation-chip";

        citationButton.textContent = String(reference);

        citationButton.addEventListener("click", function() {

            openCitationSource(citation);

        });

        citationList.appendChild(citationButton);

    });


    // Copy answer.

    row.querySelector(".copy-answer").addEventListener(
        "click",
        async function() {

            await copyAnswer(answer);

        }
    );


    // Regenerate response.

    row.querySelector(".regenerate-answer").addEventListener(
        "click",
        function() {

            regenerateResponse();

        }
    );


    messageList.appendChild(row);

    refreshIcons();

    scrollToBottom();

}


// =========================================
// 13. COPY ANSWER
// =========================================

async function copyAnswer(answer) {

    if (!answer) {
        return;
    }

    try {

        await navigator.clipboard.writeText(answer);

        showFeedback("Answer copied to clipboard.", "success");

    } catch (error) {

        console.error("Copy error:", error);

        showFeedback(
            "Unable to copy automatically. Please select the answer text."
        );

    }

}


// =========================================
// 14. DISPLAY RETRIEVAL SCORES
// =========================================

function displayRetrievalScores(scores) {

    const container = getElement("retrievalScores");

    container.innerHTML = "";


    if (!scores || typeof scores !== "object") {

        container.innerHTML = `
            <div class="score-empty">
                Retrieval scores were not returned by the backend.
            </div>
        `;

        getElement("crossEncoderScore").textContent = "--";

        getElement("crossEncoderBar").style.width = "0%";

        return;
    }


    const scoreDefinitions = [

        {
            key: "semantic",
            name: "Semantic Similarity",
            color: "#75ABFF"
        },

        {
            key: "bm25",
            name: "BM25 Keyword Relevance",
            color: "#C49AFF"
        },

        {
            key: "metadata",
            name: "Metadata Score",
            color: "#39D9A1"
        },

        {
            key: "recency",
            name: "Recency Score",
            color: "#F2B76B"
        },

        {
            key: "authority",
            name: "Authority Score",
            color: "#8F83FF"
        }

    ];


    scoreDefinitions.forEach(function(definition) {

        const rawValue = scores[definition.key];

        if (
            rawValue === undefined ||
            rawValue === null ||
            !Number.isFinite(Number(rawValue))
        ) {
            return;
        }


        const value = Number(rawValue);

        // Values between 0 and 1 are treated as normalized scores.
        // Values between 0 and 100 are treated as percentages.

        const percentage = value <= 1
            ? value * 100
            : value;


        if (percentage < 0 || percentage > 100) {
            return;
        }


        const item = document.createElement("div");

        item.className = "retrieval-score-item";


        item.innerHTML = `

            <div class="retrieval-score-heading">

                <span class="retrieval-score-name"></span>

                <strong class="retrieval-score-value"></strong>

            </div>

            <div class="score-track">

                <div class="score-progress"></div>

            </div>

        `;


        item.querySelector(".retrieval-score-name").textContent =
            definition.name;


        item.querySelector(".retrieval-score-value").textContent =
            percentage.toFixed(1) + "%";


        const progress = item.querySelector(".score-progress");

        progress.style.width = percentage + "%";

        progress.style.backgroundColor = definition.color;


        container.appendChild(item);

    });


    // Display Cross-Encoder separately.

    const crossEncoder = scores.crossEncoder;

    if (
        crossEncoder !== undefined &&
        crossEncoder !== null &&
        Number.isFinite(Number(crossEncoder))
    ) {

        const value = Number(crossEncoder);

        const percentage = value <= 1
            ? value * 100
            : value;


        if (percentage >= 0 && percentage <= 100) {

            getElement("crossEncoderScore").textContent =
                percentage.toFixed(1) + "%";

            getElement("crossEncoderBar").style.width =
                percentage + "%";

        } else {

            getElement("crossEncoderScore").textContent = "--";

            getElement("crossEncoderBar").style.width = "0%";

        }

    } else {

        getElement("crossEncoderScore").textContent = "--";

        getElement("crossEncoderBar").style.width = "0%";

    }


    if (container.children.length === 0) {

        container.innerHTML = `
            <div class="score-empty">
                No valid retrieval scores were returned.
            </div>
        `;

    }

}


// Reset score breakdown.

function resetRetrievalScores() {

    getElement("retrievalScores").innerHTML = `
        <div class="score-empty">
            Scores will appear after a successful query.
        </div>
    `;

    getElement("crossEncoderScore").textContent = "--";

    getElement("crossEncoderBar").style.width = "0%";

}


// =========================================
// 15. DISPLAY RETRIEVED SOURCES
// =========================================

function displaySources(sources) {

    lastSources = Array.isArray(sources)
        ? sources
        : [];


    const container = getElement("sourcesList");

    container.innerHTML = "";


    getElement("sourceCount").textContent =
        lastSources.length + " documents retrieved";


    getElement("viewAllSources").disabled =
        lastSources.length === 0;


    if (lastSources.length === 0) {

        container.innerHTML = `
            <div class="sources-empty">

                <i data-lucide="file-search"></i>

                <span>No source documents were returned.</span>

            </div>
        `;

        refreshIcons();

        return;
    }


    lastSources.forEach(function(source, index) {

        const item = document.createElement("div");

        item.className = "source-item";


        const name = escapeHTML(
            source.name || "Untitled document"
        );

        const type = escapeHTML(
            source.type || "Unknown"
        );

        const citation = escapeHTML(
            source.citation || ("[Source " + (index + 1) + "]")
        );


        const rawScore = Number(source.relevanceScore);

        const scoreIsValid =
            Number.isFinite(rawScore) &&
            rawScore >= 0 &&
            rawScore <= 100;


        let relevance = "--";

        if (scoreIsValid) {

            const percentage = rawScore <= 1
                ? rawScore * 100
                : rawScore;

            relevance = percentage.toFixed(1) + "%";

        }


        item.innerHTML = `

            <div class="source-top">

                <div class="source-name">

                    <i data-lucide="file-text"></i>

                    <span>${name}</span>

                </div>

                <span class="source-relevance">
                    ${relevance}
                </span>

            </div>


            <div class="source-meta">

                <span class="source-type">${type}</span>

                <span class="source-citation">${citation}</span>

            </div>


            <p class="source-snippet collapsed"></p>


            <button class="source-expand" type="button">
                Show more
            </button>

        `;


        // Display snippet safely.

        const snippet = item.querySelector(".source-snippet");

        snippet.textContent =
            source.snippet || "No relevant snippet was returned.";


        // Expand and collapse snippet.

        const expandButton = item.querySelector(".source-expand");

        expandButton.addEventListener("click", function(event) {

            event.stopPropagation();

            const expanded = !snippet.classList.contains("collapsed");

            snippet.classList.toggle("collapsed");

            expandButton.textContent =
                expanded ? "Show more" : "Show less";

        });


        // Open source details.

        item.addEventListener("click", function() {

            openSourceModal(index);

        });


        container.appendChild(item);

    });


    refreshIcons();

}


// =========================================
// 16. VIEW ALL SOURCES
// =========================================

function viewAllSources() {

    const container = getElement("sourcesList");

    container.classList.toggle("expanded");

    const button = getElement("viewAllSources");

    button.innerHTML = container.classList.contains("expanded")
        ? 'Show Fewer Sources <i data-lucide="arrow-up"></i>'
        : 'View All Sources <i data-lucide="arrow-right"></i>';


    refreshIcons();

}


// =========================================
// 17. SOURCE DETAILS MODAL
// =========================================

function openSourceModal(index) {

    const source = lastSources[index];

    if (!source) {
        return;
    }


    getElement("modalSourceTitle").textContent =
        source.name || "Untitled document";


    getElement("modalSourceType").textContent =
        source.type || "--";


    const score = Number(source.relevanceScore);

    if (
        Number.isFinite(score) &&
        score >= 0 &&
        score <= 100
    ) {

        const percentage = score <= 1
            ? score * 100
            : score;

        getElement("modalSourceScore").textContent =
            percentage.toFixed(1) + "%";

    } else {

        getElement("modalSourceScore").textContent = "--";

    }


    getElement("modalSourceCitation").textContent =
        source.citation || "--";


    getElement("modalSourceSnippet").textContent =
        source.snippet || "No content available.";


    getElement("sourceModal").hidden = false;

}


// Open source using citation reference.

function openCitationSource(citation) {

    const reference =
        typeof citation === "object"
            ? (citation.reference || citation.id || citation.label)
            : citation;


    const sourceIndex = lastSources.findIndex(function(source) {

        return (
            source.citation === reference ||
            source.id === reference
        );

    });


    if (sourceIndex !== -1) {

        openSourceModal(sourceIndex);

    } else {

        showFeedback(
            "The referenced source details were not returned by the backend."
        );

    }

}


// Close modal.

function closeSourceModal() {

    getElement("sourceModal").hidden = true;

}


// =========================================
// 18. PROCESSING TIME
// =========================================

function resetProcessingTime() {

    getElement("retrievedDocuments").textContent = "--";

    getElement("retrievalTime").textContent = "--";

    getElement("generationTime").textContent = "--";

    getElement("totalProcessingTime").textContent = "--";

}


// =========================================
// 19. RESET CHAT
// =========================================

function newChat() {

    if (isProcessing) {
        return;
    }


    // Clear all messages.

    messageList.innerHTML = "";


    // Display welcome screen.

    welcomeState.hidden = false;


    // Clear previous response data.

    lastQuery = "";

    lastAnswer = "";

    lastSources = [];


    // Create new conversation ID.

    conversationId = createConversationId();


    // Reset right sidebar.

    resetQueryInformation();

    resetProcessingTime();

    resetRetrievalScores();

    displaySources([]);


    // Reset input.

    queryInput.value = "";

    queryInput.style.height = "auto";


    // Reset status.

    updateAssistantStatus("Interface ready");

    hideFeedback();


    // Restore initial scroll position.

    chatMessages.scrollTop = 0;

    refreshIcons();

}


// =========================================
// 20. SEND QUERY TO BACKEND
// =========================================

async function sendQuery(query, options = {}) {

    query = String(query || "").trim();


    // Do not send an empty query.

    if (!query) {

        showFeedback("Please enter a question first.");

        return;
    }


    // Prevent multiple simultaneous requests.

    if (isProcessing) {
        return;
    }


    const isRegeneration = options.regenerate === true;


    // If the backend endpoint is not configured,
    // do not pretend that a query was processed.

    if (!API_ENDPOINTS.query) {

        if (!isRegeneration) {

            welcomeState.hidden = true;

            addUserMessage(query);

        }

        lastQuery = query;

        updateQueryStatus("failed", "Not configured");

        updateAssistantStatus("Backend not configured");

        updatePipeline(-1);

        showFeedback(
            "The query interface is ready, but the backend query endpoint is not configured. Add your actual Flask API route in query.js to receive answers."
        );

        return;
    }


    hideFeedback();

    welcomeState.hidden = true;


    if (!isRegeneration) {

        addUserMessage(query);

    } else {

        // Remove the previous assistant answer before regenerating.

        const oldAnswers = messageList.querySelectorAll(
            ".assistant-message"
        );

        if (oldAnswers.length > 0) {

            oldAnswers[oldAnswers.length - 1].remove();

        }

    }


    lastQuery = query;

    isProcessing = true;

    sendButton.disabled = true;

    updateAssistantStatus("Processing query");

    updateQueryStatus("processing", "Processing");

    updatePipeline(0);


    // Clear old retrieval details.

    resetQueryInformation();

    updateQueryStatus("processing", "Processing");

    resetRetrievalScores();

    displaySources([]);


    // Add processing animation.

    addProcessingIndicator();


    try {

        // Send query to the Flask backend.

        const response = await fetch(
            API_BASE_URL + API_ENDPOINTS.query,
            {

                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({

                    query: query,

                    conversationId: conversationId

                })

            }
        );


        if (!response.ok) {

            throw new Error(
                "Backend request failed with status " + response.status
            );

        }


        const data = await response.json();


        // Validate that an answer was actually returned.

        if (
            !data ||
            typeof data.answer !== "string" ||
            !data.answer.trim()
        ) {

            throw new Error(
                "The backend did not return a valid answer."
            );

        }


        removeProcessingIndicator();


        // Save the actual backend answer.

        lastAnswer = data.answer;


        // Display response.

        addAssistantMessage(data);


        // Display retrieval scores.

        displayRetrievalScores(data.scores);


        // Display sources.

        displaySources(data.sources);


        // Display processing information.

        updateQueryInformation(data);


        // Update pipeline from backend data or successful completion.

        displayBackendPipeline(data.pipelineStages);


        // Update status.

        updateQueryStatus("completed", "Completed");

        updateAssistantStatus("Response received");


    } catch (error) {

        console.error("Query request error:", error);


        removeProcessingIndicator();


        updateQueryStatus("failed", "Failed");

        updateAssistantStatus("Request failed");


        updatePipeline(-1);


        showFeedback(
            error.message ||
            "Unable to connect to the backend. Please try again."
        );

    } finally {

        isProcessing = false;

        sendButton.disabled = false;

        scrollToBottom();

    }

}


// =========================================
// 21. REGENERATE RESPONSE
// =========================================

function regenerateResponse() {

    if (!lastQuery) {

        showFeedback("There is no previous query to regenerate.");

        return;
    }


    if (!lastAnswer) {

        showFeedback(
            "A successful previous response is required for regeneration."
        );

        return;
    }


    sendQuery(lastQuery, {
        regenerate: true
    });

}


// =========================================
// 22. SEND BUTTON
// =========================================

function setupSendButton() {

    sendButton.addEventListener("click", function() {

        sendQuery(queryInput.value);

        queryInput.value = "";

        queryInput.style.height = "auto";

    });

}


// =========================================
// 23. KEYBOARD INTERACTIONS
// =========================================

function setupKeyboardEvents() {

    queryInput.addEventListener("keydown", function(event) {

        // Enter sends the query.
        // Shift + Enter creates a new line.

        if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.isComposing
        ) {

            event.preventDefault();

            if (isProcessing) {
                return;
            }

            const query = queryInput.value;

            queryInput.value = "";

            queryInput.style.height = "auto";

            sendQuery(query);

        }

    });


    // Auto-adjust textarea height.

    queryInput.addEventListener("input", function() {

        queryInput.style.height = "auto";

        queryInput.style.height =
            Math.min(queryInput.scrollHeight, 130) + "px";

    });


    // Global search shortcut.

    document.addEventListener("keydown", function(event) {

        if (
            (event.ctrlKey || event.metaKey) &&
            event.key.toLowerCase() === "k"
        ) {

            event.preventDefault();

            getElement("pageSearch").focus();

        }

    });

}


// =========================================
// 24. SUGGESTED QUERY BUTTONS
// =========================================

function setupSuggestedQueries() {

    const suggestions = document.querySelectorAll(
        ".suggestion-card"
    );


    suggestions.forEach(function(button) {

        button.addEventListener("click", function() {

            if (isProcessing) {
                return;
            }


            const query = button.dataset.query;

            queryInput.value = query;

            queryInput.focus();


            // Automatically submit selected suggestion.

            sendQuery(query);

            queryInput.value = "";

        });

    });

}


// =========================================
// 25. NEW CHAT BUTTON
// =========================================

function setupNewChatButton() {

    newChatButton.addEventListener("click", function() {

        newChat();

    });

}


// =========================================
// 26. SOURCE MODAL EVENTS
// =========================================

function setupSourceModal() {

    getElement("closeSourceModal").addEventListener(
        "click",
        closeSourceModal
    );


    getElement("closeModalButton").addEventListener(
        "click",
        closeSourceModal
    );


    getElement("sourceModal").addEventListener(
        "click",
        function(event) {

            if (event.target === getElement("sourceModal")) {

                closeSourceModal();

            }

        }
    );


    // Escape key closes modal.

    document.addEventListener("keydown", function(event) {

        if (event.key === "Escape") {

            closeSourceModal();

        }

    });

}


// =========================================
// 27. VIEW ALL SOURCES
// =========================================

function setupSourceButtons() {

    getElement("viewAllSources").addEventListener(
        "click",
        viewAllSources
    );

}


// =========================================
// 28. HEADER SEARCH
// =========================================

function setupPageSearch() {

    const searchInput = getElement("pageSearch");

    searchInput.addEventListener("input", function() {

        const searchValue = searchInput.value
            .toLowerCase()
            .trim();


        const messages = messageList.querySelectorAll(
            ".message-row"
        );


        messages.forEach(function(message) {

            const matches = message.textContent
                .toLowerCase()
                .includes(searchValue);

            message.style.display = matches ? "" : "none";

        });

    });

}


// =========================================
// 29. SYNC BUTTON
// =========================================

function setupSyncButton() {

    getElement("syncButton").addEventListener(
        "click",
        function() {

            alert(
                "Vector store synchronization will be available after configuring your actual sync endpoint."
            );

        }
    );

}


// =========================================
// 30. INITIALIZE PAGE
// =========================================

document.addEventListener("DOMContentLoaded", function() {

    // Load icons.

    refreshIcons();


    // Initial state.

    updateQueryStatus("", "Idle");

    updatePipeline(-1);


    // Setup all interactions.

    setupSendButton();

    setupKeyboardEvents();

    setupSuggestedQueries();

    setupNewChatButton();

    setupSourceModal();

    setupSourceButtons();

    setupPageSearch();

    setupSyncButton();


    // Empty initial source state.

    displaySources([]);


    console.log("RAG Query Interface initialized.");

});
