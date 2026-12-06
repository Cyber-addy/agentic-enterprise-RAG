// ============================================================
// KNOWLEDGE BASE
// ============================================================

const API_BASE_URL =
    window.APP_CONFIG.API_BASE_URL;

const API_ENDPOINTS = {
    info: "/api/knowledge-base",
    search: "/api/documents/search"
};


function setText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}


function escapeHtml(value) {
    const div = document.createElement("div");
    div.textContent = String(value ?? "");
    return div.innerHTML;
}


function formatNumber(value) {
    if (value === null || value === undefined) {
        return "—";
    }

    return Number(value).toLocaleString();
}


// ============================================================
// LOAD KNOWLEDGE BASE INFO
// ============================================================

async function loadKnowledgeBase() {

    const response = await fetch(
        API_BASE_URL + API_ENDPOINTS.info
    );

    if (!response.ok) {
        throw new Error(
            `Knowledge Base API returned ${response.status}`
        );
    }

    return await response.json();
}


function updateKnowledgeBase(data) {

    setText(
        "kb-documents",
        formatNumber(data.documents)
    );

    setText(
        "kb-corpus-size",
        data.corpusSize || "—"
    );

    setText(
        "kb-index-size",
        data.bm25IndexSize || "—"
    );

    setText(
        "kb-index-status",
        data.indexStatus || "—"
    );

    setText(
        "kb-lexical-model",
        data.retrieval?.lexical || "—"
    );

    setText(
        "kb-semantic-model",
        data.retrieval?.semantic || "—"
    );

    setText(
        "kb-reranker-model",
        data.retrieval?.reranker || "—"
    );


    const fieldsContainer =
        document.getElementById("kb-fields");

    if (fieldsContainer) {

        fieldsContainer.innerHTML = "";

        (data.fields || []).forEach(field => {

            const tag =
                document.createElement("span");

            tag.className = "field-tag";

            tag.textContent = field;

            fieldsContainer.appendChild(tag);
        });
    }
}


// ============================================================
// SEARCH DOCUMENTS
// ============================================================

async function searchDocuments(query) {

    const url =
        `${API_BASE_URL}${API_ENDPOINTS.search}` +
        `?q=${encodeURIComponent(query)}&limit=20`;

    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(
            `Document search returned ${response.status}`
        );
    }

    return await response.json();
}


function displayDocuments(data) {

    const container =
        document.getElementById(
            "document-results"
        );

    if (!container) {
        return;
    }

    container.innerHTML = "";

    const documents =
        data.documents || [];


    setText(
        "search-result-count",
        documents.length
    );


    if (documents.length === 0) {

        container.innerHTML = `
            <div class="empty-state">
                No matching documents found.
            </div>
        `;

        return;
    }


    documents.forEach((doc, index) => {

        const card =
            document.createElement("article");

        card.className = "document-card";

        card.innerHTML = `
            <div class="document-rank">
                #${index + 1}
            </div>

            <div class="document-content">

                <h3>
                    ${escapeHtml(
                        doc.title ||
                        "Untitled Document"
                    )}
                </h3>

                <div class="document-meta">

                    <span>
                        <strong>Document ID:</strong>
                        ${escapeHtml(doc.doc_id)}
                    </span>

                    <span>
                        <strong>Source:</strong>
                        ${escapeHtml(
                            doc.source_type
                        )}
                    </span>

                </div>

            </div>
        `;

        container.appendChild(card);
    });
}


// ============================================================
// SUBMIT SEARCH
// ============================================================

async function submitDocumentSearch() {

    const input =
        document.getElementById(
            "document-search"
        );

    if (!input) {
        return;
    }

    const query =
        input.value.trim();

    if (!query) {

        setText(
            "search-status",
            "Enter a document ID or title keyword."
        );

        return;
    }


    const button =
        document.getElementById(
            "search-documents"
        );

    if (button) {
        button.disabled = true;
        button.textContent = "Searching...";
    }


    setText(
        "search-status",
        "Searching enterprise documents..."
    );


    try {

        const data =
            await searchDocuments(query);

        displayDocuments(data);

        setText(
            "search-status",
            `Search completed for "${query}".`
        );

    }

    catch (error) {

        console.error(error);

        setText(
            "search-status",
            `Search failed: ${error.message}`
        );

    }

    finally {

        if (button) {
            button.disabled = false;
            button.textContent = "Search Documents";
        }
    }
}


// ============================================================
// INITIALIZE
// ============================================================

async function initializeKnowledgeBase() {

    try {

        const data =
            await loadKnowledgeBase();

        updateKnowledgeBase(data);

        setText(
            "kb-status",
            "Knowledge base ready."
        );

    }

    catch (error) {

        console.error(error);

        setText(
            "kb-status",
            "Unable to connect to knowledge base."
        );
    }


    const button =
        document.getElementById(
            "search-documents"
        );

    if (button) {

        button.addEventListener(
            "click",
            submitDocumentSearch
        );
    }


    const input =
        document.getElementById(
            "document-search"
        );

    if (input) {

        input.addEventListener(
            "keydown",
            event => {

                if (event.key === "Enter") {

                    event.preventDefault();

                    submitDocumentSearch();
                }
            }
        );
    }


    if (window.lucide) {
        lucide.createIcons();
    }
}


document.addEventListener(
    "DOMContentLoaded",
    initializeKnowledgeBase
);