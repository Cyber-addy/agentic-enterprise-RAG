import time
import math
import pandas as pd

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from agent import run_agent
from rag_backend import docs_df



# ============================================================
# FASTAPI APPLICATION
# ============================================================

app = FastAPI(
    title="Agentic Enterprise RAG API",
    version="1.0.0"
)
@app.get("/health")
def health():
    return {
        "status": "online",
        "service": "Agentic Enterprise RAG"
    }


# ============================================================
# CORS
# ============================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],   # restrict this after deployment
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================
# REQUEST MODEL
# ============================================================

class QueryRequest(BaseModel):
    query: str
    conversationId: str | None = None


# ============================================================
# HELPERS
# ============================================================

def safe_number(value):

    try:
        value = float(value)

        if math.isnan(value) or math.isinf(value):
            return None

        return value

    except (TypeError, ValueError):
        return None


def dataframe_to_records(df):

    if not isinstance(df, pd.DataFrame):
        return []

    clean = df.copy()

    clean = clean.where(
        pd.notnull(clean),
        None
    )

    return clean.to_dict(
        orient="records"
    )


# ============================================================
# HEALTH
# ============================================================

@app.get("/health")
def health():

    return {
        "status": "online",
        "service": "Agentic Enterprise RAG"
    }


# ============================================================
# MAIN QUERY ENDPOINT
# ============================================================

@app.post("/api/query")
def query_rag(request: QueryRequest):

    question = request.query.strip()

    if not question:

        raise HTTPException(
            status_code=400,
            detail="Query cannot be empty."
        )

    start_time = time.perf_counter()

    try:

        result = run_agent(
            question=question,
            max_retries=1
        )

    except Exception as error:

        raise HTTPException(
            status_code=500,
            detail=str(error)
        )


    total_ms = (
        time.perf_counter() - start_time
    ) * 1000


    # --------------------------------------------------------
    # SOURCES
    # --------------------------------------------------------

    source_df = result.get("sources")

    sources = []

    if isinstance(source_df, pd.DataFrame):

        for index, row in source_df.iterrows():

            reranker_score = safe_number(
                row.get("reranker_score")
            )

            sources.append({
                "id":
                    str(
                        row.get(
                            "doc_id",
                            ""
                        )
                    ),

                "name":
                    str(
                        row.get(
                            "title",
                            "Untitled document"
                        )
                    ),

                "type":
                    str(
                        row.get(
                            "source_type",
                            "Unknown"
                        )
                    ),

                "snippet":
                    "",

                "relevanceScore":
                    reranker_score,

                "citation":
                    f"[{len(sources) + 1}]"
            })


    # --------------------------------------------------------
    # HYBRID CANDIDATES
    # --------------------------------------------------------

    hybrid_df = result.get(
        "hybrid_candidates"
    )

    hybrid_records = dataframe_to_records(
        hybrid_df
    )


    # --------------------------------------------------------
    # REPRESENTATIVE SCORES
    # --------------------------------------------------------

    semantic_score = None
    bm25_score = None
    hybrid_score = None
    crossencoder_score = None

    if isinstance(
        hybrid_df,
        pd.DataFrame
    ) and not hybrid_df.empty:

        first = hybrid_df.iloc[0]

        semantic_score = safe_number(
            first.get("semantic_score")
        )

        bm25_score = safe_number(
            first.get("bm25_norm")
            if "bm25_norm" in first
            else first.get("bm25_score")
        )

        hybrid_score = safe_number(
            first.get("hybrid_score")
        )


    if isinstance(
        source_df,
        pd.DataFrame
    ) and not source_df.empty:

        crossencoder_score = safe_number(
            source_df.iloc[0].get(
                "reranker_score"
            )
        )


    # --------------------------------------------------------
    # AGENT PIPELINE
    # --------------------------------------------------------

    pipeline_stages = [
        {
            "index": 0,
            "name": "Agent Query Analysis",
            "status": "completed"
        },
        {
            "index": 1,
            "name": "BM25 Retrieval",
            "status": "completed"
        },
        {
            "index": 2,
            "name": "BGE Semantic Scoring",
            "status": "completed"
        },
        {
            "index": 3,
            "name": "Hybrid Ranking",
            "status": "completed"
        },
        {
            "index": 4,
            "name": "CrossEncoder Reranking",
            "status": "completed"
        },
        {
            "index": 5,
            "name": "Gemini Generation",
            "status": "completed"
        },
        {
            "index": 6,
            "name": "Evidence Validation",
            "status": (
                "completed"
                if result.get(
                    "evidence_sufficient"
                )
                else "failed"
            )
        }
    ]


    # --------------------------------------------------------
    # RESPONSE EXPECTED BY query.js
    # --------------------------------------------------------

    return {
        "answer":
            result.get(
                "answer",
                ""
            ),

        "citations": [
            source["citation"]
            for source in sources
        ],

        "retrievedDocuments":
            len(sources),

        "sources":
            sources,

        "scores": {
            "semantic":
                semantic_score,

            "bm25":
                bm25_score,

            "hybrid":
                hybrid_score,

            "crossEncoder":
                crossencoder_score
        },

        "timings": {
            "retrievalMs":
                None,

            "generationMs":
                None,

            "totalMs":
                round(
                    total_ms,
                    2
                )
        },

        "pipelineStages":
            pipeline_stages,

        "agent": {
            "evidenceSufficient":
                result.get(
                    "evidence_sufficient",
                    False
                ),

            "validationReason":
                result.get(
                    "validation_reason",
                    ""
                ),

            "missingInformation":
                result.get(
                    "missing_information",
                    ""
                ),

            "attempts":
                result.get(
                    "attempts",
                    1
                ),

            "retrievalQuery":
                result.get(
                    "retrieval_query",
                    question
                ),

            "activity":
                result.get(
                    "agent_activity",
                    []
                )
        },

        "hybridCandidates":
            hybrid_records,

        "conversationId":
            request.conversationId
    }
    
    # ============================================================
# EVALUATION RESULTS API
# ============================================================

@app.get("/api/evaluation")
def get_evaluation_results():

    return {

        "corpus": {
            "documents": 511962,
            "benchmarkQuestions": 500
        },

        # ====================================================
        # BM25 — FULL 500 QUESTION EVALUATION
        # ====================================================

        "bm25": {

            "questions": 500,

            "evaluationType":
                "Full benchmark",

            "recall10": 0.6522,

            "recall100": 0.7985,

            "recall1000": 0.8832,

            "mrr": 0.5764,

            "hitRate10": 0.7040
        },

        # ====================================================
        # HYBRID — 500 QUESTION OPTIMIZED EVALUATION
        # ====================================================

        "hybrid": {

            "questions": 500,

            "evaluationType":
                "Optimized Top-50 candidate evaluation",

            "configuration":
                "45% BM25 + 55% BGE",

            "recall10": 0.6662,

            "mrr": 0.5986,

            "hitRate10": 0.7180
        },

        # ====================================================
        # CROSSENCODER — 10 QUESTION DETAILED EVALUATION
        # ====================================================

        "crossEncoder": {

            "questions": 10,

            "evaluationType":
                "Detailed reranking evaluation",

            "model":
                "BAAI/bge-reranker-base",

            "recall1": 0.6000,

            "recall5": 0.9000,

            "recall10": 0.9000,

            "mrr": 0.7277,

            "ndcg10": 0.7649,

            "hitRate5": 0.9000,

            "hitRate10": 0.9000
        },

        # ====================================================
        # GEMINI — 10 QUESTION ANSWER QUALITY EVALUATION
        # ====================================================

        "gemini": {

            "questions": 10,

            "evaluationType":
                "Answer quality evaluation",

            "factCoverage": 0.6340,

            "correctness": 0.6170,

            "relevance": 0.7000,

            "overall": 0.6170
        }
    }
    
    # ============================================================
# KNOWLEDGE BASE INFORMATION
# ============================================================

@app.get("/api/knowledge-base")
def knowledge_base_info():

    return {
        "documents": 511962,
        "corpusSize": "2.4 GB",
        "bm25IndexSize": "3.7 GB",
        "indexStatus": "Ready",

        "fields": [
            "doc_id",
            "source_type",
            "title",
            "content"
        ],

        "retrieval": {
            "lexical": "BM25 / bm25s",
            "semantic": "BAAI/bge-small-en-v1.5",
            "reranker": "BAAI/bge-reranker-base"
        }
    }


# ============================================================
# DOCUMENT SEARCH
# ============================================================

@app.get("/api/documents/search")
def search_documents(
    q: str = "",
    limit: int = 20
):

    query = q.strip().lower()

    if not query:
        return {
            "query": q,
            "count": 0,
            "documents": []
        }

    # Prevent excessively large responses
    limit = max(
        1,
        min(limit, 50)
    )

    # Search document ID and title
    mask = (
        docs_df["doc_id"]
        .astype(str)
        .str.lower()
        .str.contains(
            query,
            regex=False,
            na=False
        )
        |
        docs_df["title"]
        .astype(str)
        .str.lower()
        .str.contains(
            query,
            regex=False,
            na=False
        )
    )

    matches = (
        docs_df.loc[
            mask,
            [
                "doc_id",
                "source_type",
                "title"
            ]
        ]
        .head(limit)
        .copy()
    )

    documents = []

    for _, row in matches.iterrows():

        documents.append({
            "doc_id":
                str(row["doc_id"]),

            "source_type":
                str(row["source_type"]),

            "title":
                str(row["title"])
        })

    return {
        "query": q,
        "count": len(documents),
        "documents": documents
    }