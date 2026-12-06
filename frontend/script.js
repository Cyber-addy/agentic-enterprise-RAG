
// ============================================================
// MAIN DASHBOARD
// ============================================================

const API_BASE_URL =
    window.APP_CONFIG.API_BASE_URL;

const API_ENDPOINTS = {
    health: "/health",
    evaluation: "/api/evaluation"
};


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
        value === undefined
    ) {
        return "—";
    }

    return Number(value).toLocaleString();
}


// ============================================================
// HEALTH
// ============================================================

async function loadHealth() {

    const response = await fetch(
        API_BASE_URL + API_ENDPOINTS.health
    );

    if (!response.ok) {
        throw new Error(
            `Health API returned ${response.status}`
        );
    }

    return await response.json();
}


// ============================================================
// EVALUATION
// ============================================================

async function loadEvaluation() {

    const response = await fetch(
        API_BASE_URL + API_ENDPOINTS.evaluation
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
// ============================================================

function updateDashboard(data) {

    // Corpus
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


    // Hybrid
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


    // BM25
    setText(
        "dashboard-bm25-recall1000",
        percent(
            data.bm25?.recall1000
        )
    );


    // CrossEncoder
    setText(
        "dashboard-crossencoder",
        percent(
            data.crossEncoder?.recall10
        )
    );


    // Gemini
    setText(
        "dashboard-gemini",
        percent(
            data.gemini?.relevance
        )
    );
}


// ============================================================
// INITIALIZE
// ============================================================

async function initializeDashboard() {

    try {

        // --------------------------
        // Backend health
        // --------------------------

        const health =
            await loadHealth();

        if (health.status === "online") {

            setText(
                "system-status",
                "Online"
            );

            const dot =
                document.getElementById(
                    "system-status-dot"
                );

            if (dot) {
                dot.classList.add(
                    "online"
                );
            }
        }


        // --------------------------
        // Evaluation metrics
        // --------------------------

        const evaluation =
            await loadEvaluation();

        updateDashboard(
            evaluation
        );


        setText(
            "dashboard-status",
            "System metrics loaded successfully."
        );

    }

    catch (error) {

        console.error(
            "Dashboard error:",
            error
        );

        setText(
            "system-status",
            "Offline"
        );

        setText(
            "dashboard-status",
            "Unable to connect to backend."
        );
    }


    // Render Lucide icons
    if (window.lucide) {
        lucide.createIcons();
    }
}


document.addEventListener(
    "DOMContentLoaded",
    initializeDashboard
);