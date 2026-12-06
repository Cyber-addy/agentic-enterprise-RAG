// ============================================================
// RETRIEVAL.JS
// Multi-Score Retrieval Dashboard
// ============================================================


// ============================================================
// 1. API CONFIGURATION
// ============================================================

const API_BASE_URL =
    window.APP_CONFIG.API_BASE_URL;

const API_ENDPOINTS = {
    retrieval: "/api/query"
};


// ============================================================
// 2. SAFE HTML
// ============================================================

function escapeHtml(value) {
    const div = document.createElement("div");

    div.textContent = String(value ?? "");

    return div.innerHTML;
}


// ============================================================
// 3. FORMAT SCORE
// ============================================================

function formatScore(value) {

    if (
        value === null ||
        value === undefined ||
        Number.isNaN(Number(value))
    ) {
        return "—";
    }

    return Number(value).toFixed(4);
}


// ============================================================
// 4. FORMAT TIME
// ============================================================

function formatTime(ms) {

    if (
        ms === null ||
        ms === undefined
    ) {
        return "—";
    }

    const value = Number(ms);

    if (value < 1000) {
        return `${value.toFixed(0)} ms`;
    }

    return `${(value / 1000).toFixed(2)} s`;
}


// ============================================================
// 5. CALL BACKEND
// ============================================================

async function runRetrieval(query) {

    const response = await fetch(
        API_BASE_URL + API_ENDPOINTS.retrieval,
        {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                query: query
            })
        }
    );


    if (!response.ok) {

        const errorText = await response.text();

        throw new Error(
            `Backend error ${response.status}: ${errorText}`
        );
    }


    // Convert FastAPI response into JS object
    const result = await response.json();

    console.log(
        "Multi-score retrieval result:",
        result
    );

    return result;
}


// ============================================================
// 6. UPDATE SCORE CARDS
// ============================================================

function updateScores(scores = {}) {

    setText(
        "bm25-score",
        formatScore(scores.bm25)
    );

    setText(
        "semantic-score",
        formatScore(scores.semantic)
    );

    setText(
        "hybrid-score",
        formatScore(scores.hybrid)
    );

    setText(
        "crossencoder-score",
        formatScore(scores.crossEncoder)
    );
}


// ============================================================
// 7. UPDATE SUMMARY
// ============================================================

function updateSummary(result) {

    setText(
        "retrieved-count",
        result.retrievedDocuments ?? 0
    );

    setText(
        "total-time",
        formatTime(
            result.timings?.totalMs
        )
    );

    setText(
        "evidence-status",
        result.agent?.evidenceSufficient
            ? "Sufficient"
            : "Insufficient"
    );

    setText(
        "retrieval-attempts",
        result.agent?.attempts ?? 1
    );
}


// ============================================================
// 8. DISPLAY HYBRID CANDIDATES
// ============================================================

function displayHybridCandidates(candidates = []) {

    const container = document.getElementById(
        "hybrid-results"
    );

    if (!container) {
        return;
    }


    container.innerHTML = "";


    if (
        !Array.isArray(candidates) ||
        candidates.length === 0
    ) {

        container.innerHTML = `
            <div class="empty-state">
                No hybrid candidates returned.
            </div>
        `;

        return;
    }


    // Only show first 20 in UI
    const visibleCandidates = candidates.slice(
        0,
        20
    );


    visibleCandidates.forEach(
        (doc, index) => {

            const card = document.createElement(
                "div"
            );

            card.className = "retrieval-result-card";


            card.innerHTML = `
                <div class="result-rank">
                    #${index + 1}
                </div>

                <div class="result-main">

                    <h3>
                        ${escapeHtml(
                            doc.title ||
                            "Untitled Document"
                        )}
                    </h3>

                    <div class="document-id">
                        ${escapeHtml(
                            doc.doc_id ||
                            doc.document_id ||
                            "Unknown ID"
                        )}
                    </div>

                    <div class="score-row">

                        <span>
                            BM25:
                            <strong>
                                ${formatScore(
                                    doc.bm25_score
                                )}
                            </strong>
                        </span>

                        <span>
                            BGE:
                            <strong>
                                ${formatScore(
                                    doc.semantic_score
                                )}
                            </strong>
                        </span>

                        <span>
                            Hybrid:
                            <strong>
                                ${formatScore(
                                    doc.hybrid_score
                                )}
                            </strong>
                        </span>

                    </div>

                </div>
            `;


            container.appendChild(
                card
            );
        }
    );
}


// ============================================================
// 9. DISPLAY FINAL CROSSENCODER SOURCES
// ============================================================

function displayFinalSources(sources = []) {

    const container = document.getElementById(
        "crossencoder-results"
    );

    if (!container) {
        return;
    }


    container.innerHTML = "";


    if (
        !Array.isArray(sources) ||
        sources.length === 0
    ) {

        container.innerHTML = `
            <div class="empty-state">
                No final sources returned.
            </div>
        `;

        return;
    }


    sources.forEach(
        (source, index) => {

            const card = document.createElement(
                "div"
            );

            card.className = "final-source-card";


            card.innerHTML = `
                <div class="result-rank final-rank">
                    #${index + 1}
                </div>

                <div class="result-main">

                    <h3>
                        ${escapeHtml(
                            source.name ||
                            source.title ||
                            "Untitled Document"
                        )}
                    </h3>

                    <p class="source-type">
                        ${escapeHtml(
                            source.type ||
                            source.source_type ||
                            "Unknown source"
                        )}
                    </p>

                    <p class="document-id">
                        ${escapeHtml(
                            source.id ||
                            source.doc_id ||
                            ""
                        )}
                    </p>

                    <div class="score-row">

                        <span>
                            CrossEncoder:
                            <strong>
                                ${formatScore(
                                    source.relevanceScore ??
                                    source.reranker_score
                                )}
                            </strong>
                        </span>

                    </div>

                </div>
            `;


            container.appendChild(
                card
            );
        }
    );
}


// ============================================================
// 10. DISPLAY PIPELINE
// ============================================================

function displayPipeline(stages = []) {

    const container = document.getElementById(
        "pipeline-stages"
    );

    if (!container) {
        return;
    }


    container.innerHTML = "";


    if (!Array.isArray(stages)) {
        return;
    }


    stages.forEach(
        stage => {

            const item = document.createElement(
                "div"
            );

            item.className = (
                "pipeline-stage " +
                (stage.status || "")
            );


            item.innerHTML = `
                <div class="pipeline-index">
                    ${Number(stage.index ?? 0) + 1}
                </div>

                <div>
                    <strong>
                        ${escapeHtml(
                            stage.name
                        )}
                    </strong>

                    <div class="pipeline-status">
                        ${escapeHtml(
                            stage.status
                        )}
                    </div>
                </div>
            `;


            container.appendChild(
                item
            );
        }
    );
}


// ============================================================
// 11. DISPLAY AGENT INFORMATION
// ============================================================

function displayAgentInfo(agent = {}) {

    setText(
        "final-retrieval-query",
        agent.retrievalQuery || "—"
    );

    setText(
        "validation-reason",
        agent.validationReason || "—"
    );
}


// ============================================================
// 12. SAFE TEXT UPDATE
// ============================================================

function setText(id, value) {

    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}


// ============================================================
// 13. SET LOADING STATE
// ============================================================

function setLoading(isLoading) {

    const button = document.getElementById(
        "run-retrieval"
    );

    const status = document.getElementById(
        "retrieval-status"
    );


    if (button) {

        button.disabled = isLoading;

        button.textContent = isLoading
            ? "Running Retrieval..."
            : "Run Multi-Score Retrieval";
    }


    if (status) {

        status.textContent = isLoading
            ? (
                "Searching 511,962 documents " +
                "and running the Agentic RAG pipeline..."
            )
            : "";
    }
}


// ============================================================
// 14. MAIN SUBMIT FUNCTION
// ============================================================

async function submitRetrieval() {

    const input = document.getElementById(
        "retrieval-query"
    );


    if (!input) {

        console.error(
            "retrieval-query element not found"
        );

        return;
    }


    const query = input.value.trim();


    if (!query) {

        setText(
            "retrieval-status",
            "Please enter a query."
        );

        return;
    }


    setLoading(true);


    try {

        const result = await runRetrieval(
            query
        );


        // ------------------------------------
        // Overall scores
        // ------------------------------------

        updateScores(
            result.scores || {}
        );


        // ------------------------------------
        // Summary
        // ------------------------------------

        updateSummary(
            result
        );


        // ------------------------------------
        // Hybrid candidates
        // ------------------------------------

        displayHybridCandidates(
            result.hybridCandidates || []
        );


        // ------------------------------------
        // CrossEncoder final sources
        // ------------------------------------

        displayFinalSources(
            result.sources || []
        );


        // ------------------------------------
        // Pipeline
        // ------------------------------------

        displayPipeline(
            result.pipelineStages || []
        );


        // ------------------------------------
        // Agent
        // ------------------------------------

        displayAgentInfo(
            result.agent || {}
        );


        setText(
            "retrieval-status",
            "Retrieval completed successfully."
        );

    }

    catch (error) {

        console.error(
            "Retrieval error:",
            error
        );


        setText(
            "retrieval-status",
            `Error: ${error.message}`
        );

    }

    finally {

        setLoading(false);
    }
}


// ============================================================
// 15. EVENT LISTENERS
// ============================================================

document.addEventListener(
    "DOMContentLoaded",
    () => {

        const button = document.getElementById(
            "run-retrieval"
        );


        if (button) {

            button.addEventListener(
                "click",
                submitRetrieval
            );
        }


        const input = document.getElementById(
            "retrieval-query"
        );


        if (input) {

            input.addEventListener(
                "keydown",
                event => {

                    if (
                        event.key === "Enter" &&
                        !event.shiftKey
                    ) {

                        event.preventDefault();

                        submitRetrieval();
                    }
                }
            );
        }
    }
);