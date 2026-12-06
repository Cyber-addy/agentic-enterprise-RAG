// ============================================================
// EVALUATION.JS
// Enterprise RAG Evaluation Dashboard
// ============================================================

const API_BASE_URL =
    window.APP_CONFIG.API_BASE_URL;

const API_ENDPOINTS = {
    evaluation: "/api/evaluation"
};


// ============================================================
// FORMATTERS
// ============================================================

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


function number(value) {

    if (
        value === null ||
        value === undefined
    ) {
        return "—";
    }

    return Number(value).toLocaleString();
}


function setText(id, value) {

    const element =
        document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}


// ============================================================
// LOAD EVALUATION
// ============================================================

async function loadEvaluation() {

    const response = await fetch(
        API_BASE_URL +
        API_ENDPOINTS.evaluation
    );

    if (!response.ok) {

        const error =
            await response.text();

        throw new Error(
            `Evaluation API error ${response.status}: ${error}`
        );
    }

    return await response.json();
}


// ============================================================
// UPDATE CORPUS
// ============================================================

function updateCorpus(data) {

    setText(
        "corpus-documents",
        number(
            data.corpus?.documents
        )
    );

    setText(
        "benchmark-questions",
        number(
            data.corpus?.benchmarkQuestions
        )
    );
}


// ============================================================
// UPDATE BM25
// ============================================================

function updateBM25(data) {

    const bm25 = data.bm25 || {};

    setText(
        "bm25-recall10",
        percent(bm25.recall10)
    );

    setText(
        "bm25-recall100",
        percent(bm25.recall100)
    );

    setText(
        "bm25-recall1000",
        percent(bm25.recall1000)
    );

    setText(
        "bm25-mrr",
        percent(bm25.mrr)
    );

    setText(
        "bm25-hit10",
        percent(bm25.hitRate10)
    );

    setText(
        "bm25-questions",
        number(bm25.questions)
    );
}


// ============================================================
// UPDATE HYBRID
// ============================================================

function updateHybrid(data) {

    const hybrid =
        data.hybrid || {};

    setText(
        "hybrid-recall10",
        percent(hybrid.recall10)
    );

    setText(
        "hybrid-mrr",
        percent(hybrid.mrr)
    );

    setText(
        "hybrid-hit10",
        percent(hybrid.hitRate10)
    );

    setText(
        "hybrid-questions",
        number(hybrid.questions)
    );

    setText(
        "hybrid-config",
        hybrid.configuration || "—"
    );
}


// ============================================================
// UPDATE CROSSENCODER
// ============================================================

function updateCrossEncoder(data) {

    const ce =
        data.crossEncoder || {};

    setText(
        "ce-recall1",
        percent(ce.recall1)
    );

    setText(
        "ce-recall5",
        percent(ce.recall5)
    );

    setText(
        "ce-recall10",
        percent(ce.recall10)
    );

    setText(
        "ce-mrr",
        percent(ce.mrr)
    );

    setText(
        "ce-ndcg10",
        percent(ce.ndcg10)
    );

    setText(
        "ce-hit5",
        percent(ce.hitRate5)
    );

    setText(
        "ce-questions",
        number(ce.questions)
    );
}


// ============================================================
// UPDATE GEMINI
// ============================================================

function updateGemini(data) {

    const gemini =
        data.gemini || {};

    setText(
        "gemini-fact",
        percent(
            gemini.factCoverage
        )
    );

    setText(
        "gemini-correctness",
        percent(
            gemini.correctness
        )
    );

    setText(
        "gemini-relevance",
        percent(
            gemini.relevance
        )
    );

    setText(
        "gemini-overall",
        percent(
            gemini.overall
        )
    );

    setText(
        "gemini-questions",
        number(
            gemini.questions
        )
    );
}


// ============================================================
// COMPARISON
// ============================================================

function updateComparison(data) {

    const bm25 =
        data.bm25 || {};

    const hybrid =
        data.hybrid || {};

    const recallImprovement =
        (
            Number(
                hybrid.recall10 || 0
            )
            -
            Number(
                bm25.recall10 || 0
            )
        ) * 100;

    const mrrImprovement =
        (
            Number(
                hybrid.mrr || 0
            )
            -
            Number(
                bm25.mrr || 0
            )
        ) * 100;

    const hitImprovement =
        (
            Number(
                hybrid.hitRate10 || 0
            )
            -
            Number(
                bm25.hitRate10 || 0
            )
        ) * 100;


    setText(
        "recall-improvement",
        `+${recallImprovement.toFixed(2)} pp`
    );

    setText(
        "mrr-improvement",
        `+${mrrImprovement.toFixed(2)} pp`
    );

    setText(
        "hit-improvement",
        `+${hitImprovement.toFixed(2)} pp`
    );
}


// ============================================================
// MAIN
// ============================================================

async function initializeEvaluation() {

    setText(
        "evaluation-status",
        "Loading evaluation results..."
    );

    try {

        const data =
            await loadEvaluation();

        console.log(
            "Evaluation data:",
            data
        );

        updateCorpus(data);

        updateBM25(data);

        updateHybrid(data);

        updateCrossEncoder(data);

        updateGemini(data);

        updateComparison(data);

        setText(
            "evaluation-status",
            "Evaluation results loaded successfully."
        );

    }

    catch (error) {

        console.error(
            error
        );

        setText(
            "evaluation-status",
            `Unable to load evaluation: ${error.message}`
        );
    }
}


document.addEventListener(
    "DOMContentLoaded",
    initializeEvaluation
);