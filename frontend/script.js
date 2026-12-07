// ============================================================
// MAIN DASHBOARD
// ============================================================

const API_BASE_URL =
    window.APP_CONFIG.API_BASE_URL;

const API_ENDPOINTS = {
    health: "/health",
    evaluation: "/api/evaluation"
};


// ============================================================
// HELPERS
// ============================================================

function setText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}


function percent(value) {
    if (
        value === null ||
        value === undefined ||
        Number.isNaN(Number(value))
    ) {
        return "—";
    }

    return `${(Number(value) * 100).toFixed(2)}%`;
}


function formatNumber(value) {
    if (
        value === null ||
        value === undefined ||
        Number.isNaN(Number(value))
    ) {
        return "—";
    }

    return Number(value).toLocaleString();
}


function setSystemStatus(status, online = false) {
    setText("system-status", status);

    const dot =
        document.getElementById("system-status-dot");

    if (dot) {
        dot.classList.toggle("online", online);
    }
}


// ============================================================
// HEALTH API
// ============================================================

async function loadHealth() {
    const response = await fetch(
        `${API_BASE_URL}${API_ENDPOINTS.health}`,
        {
            method: "GET",
            cache: "no-store"
        }
    );

    if (!response.ok) {
        throw new Error(
            `Health API returned ${response.status}`
        );
    }

    return await response.json();
}


// ============================================================
// EVALUATION API
// ============================================================

async function loadEvaluation() {
    const response = await fetch(
        `${API_BASE_URL}${API_ENDPOINTS.evaluation}`,
        {
            method: "GET",
            cache: "no-store"
        }
    );

    if (!response.ok) {
        throw new Error(
            `Evaluation API returned ${response.status}`
        );
    }

    return await response.json();
}


// ============================================================
// UPDATE DASHBOARD
// IDs are according to your existing index.html
// ============================================================

function updateDashboard(data) {

    // Corpus information
    setText(
        "totalDocuments",
        formatNumber(
            data.corpus?.documents
        )
    );

    setText(
        "totalQueries",
        formatNumber(
            data.corpus?.benchmarkQuestions
        )
    );


    // Hybrid retrieval accuracy
    setText(
        "retrievalAccuracy",
        percent(
            data.hybrid?.recall10
        )
    );


    // Average response time
    // This value is not provided by your evaluation API.
    setText(
        "responseTime",
        "—"
    );


    // Additional dashboard fields
    setText(
        "dashboard-documents",
        formatNumber(
            data.corpus?.documents
        )
    );

    setText(
        "dashboard-questions",
        formatNumber(
            data.corpus?.benchmarkQuestions
        )
    );

    setText(
        "dashboard-hybrid-recall",
        percent(
            data.hybrid?.recall10
        )
    );

    setText(
        "dashboard-hybrid-mrr",
        percent(
            data.hybrid?.mrr
        )
    );

    setText(
        "dashboard-bm25-recall1000",
        percent(
            data.bm25?.recall1000
        )
    );

    setText(
        "dashboard-crossencoder",
        percent(
            data.crossEncoder?.recall10
        )
    );

    // Your API has "overall", not "relevance"
    setText(
        "dashboard-gemini",
        percent(
            data.gemini?.overall
        )
    );
}


// ============================================================
// INITIALIZE DASHBOARD
// ============================================================

async function initializeDashboard() {

    try {
        setSystemStatus(
            "Checking...",
            false
        );

        const health =
            await loadHealth();

        if (health.status !== "online") {
            throw new Error(
                "Backend is not online"
            );
        }

        setSystemStatus(
            "Online",
            true
        );

        const evaluation =
            await loadEvaluation();

        updateDashboard(
            evaluation
        );

        setText(
            "dashboard-status",
            "System metrics loaded successfully."
        );

    } catch (error) {

        console.error(
            "Dashboard connection error:",
            error
        );

        setSystemStatus(
            "Offline",
            false
        );

        setText(
            "dashboard-status",
            "Unable to connect to backend."
        );
    }

    if (window.lucide) {
        lucide.createIcons();
    }
}


// ============================================================
// START DASHBOARD
// ============================================================

document.addEventListener(
    "DOMContentLoaded",
    initializeDashboard
);