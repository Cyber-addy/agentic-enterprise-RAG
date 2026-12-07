# ============================================================
# RAG_BACKEND.PY
# DEPLOYMENT-READY AGENTIC MULTI-SCORE ENTERPRISE RAG BACKEND
# ============================================================

import os
import time
from pathlib import Path

import numpy as np
import pandas as pd
import requests
import torch
import bm25s

from sentence_transformers import (
    SentenceTransformer,
    CrossEncoder
)

from langchain_text_splitters import (
    RecursiveCharacterTextSplitter
)


# ============================================================
# 1. PORTABLE PROJECT PATHS
# ============================================================

BASE_DIR = Path(
    os.getenv(
        "RAG_BASE_DIR",
        str(Path(__file__).resolve().parent)
    )
).resolve()


DATA_DIR = Path(
    os.getenv(
        "RAG_DATA_DIR",
        str(BASE_DIR / "data")
    )
).resolve()


INDEX_DIR = Path(
    os.getenv(
        "RAG_INDEX_DIR",
        str(BASE_DIR / "indexes")
    )
).resolve()


RESULTS_DIR = Path(
    os.getenv(
        "RAG_RESULTS_DIR",
        str(BASE_DIR / "results")
    )
).resolve()


DATASET_FILE = Path(
    os.getenv(
        "RAG_DATASET_FILE",
        str(DATA_DIR / "test-2.parquet")
    )
).resolve()


BM25_INDEX_DIR = Path(
    os.getenv(
        "RAG_BM25_INDEX_DIR",
        str(
            INDEX_DIR
            / "full_corpus"
            / "bm25_full"
        )
    )
).resolve()


# ============================================================
# 2. VALIDATE FILES
# ============================================================

if not DATASET_FILE.exists():
    raise FileNotFoundError(
        "\nEnterprise corpus was not found.\n"
        f"Expected location:\n{DATASET_FILE}\n\n"
        "Set RAG_DATASET_FILE or RAG_DATA_DIR "
        "if the corpus is stored elsewhere."
    )


if not BM25_INDEX_DIR.exists():
    raise FileNotFoundError(
        "\nBM25 index was not found.\n"
        f"Expected location:\n{BM25_INDEX_DIR}\n\n"
        "Set RAG_BM25_INDEX_DIR or RAG_INDEX_DIR "
        "if the index is stored elsewhere."
    )


# ============================================================
# 3. GEMINI CONFIGURATION
# ============================================================

GEMINI_API_KEY = os.getenv(
    "GEMINI_API_KEY"
)


if not GEMINI_API_KEY:
    raise RuntimeError(
        "\nGEMINI_API_KEY environment variable "
        "is not set.\n\n"
        "Example:\n"
        "export GEMINI_API_KEY='YOUR_KEY'\n"
    )


GEMINI_API_KEY = GEMINI_API_KEY.strip()


GEMINI_URL = os.getenv(
    "GEMINI_URL",
    (
        "https://generativelanguage.googleapis.com/"
        "v1beta/models/"
        "gemini-3.5-flash-lite:generateContent"
    )
)


# ============================================================
# 4. MODEL / RETRIEVAL CONFIGURATION
# ============================================================

BGE_MODEL_NAME = os.getenv(
    "BGE_MODEL_NAME",
    "BAAI/bge-small-en-v1.5"
)


RERANKER_MODEL_NAME = os.getenv(
    "RERANKER_MODEL_NAME",
    "BAAI/bge-reranker-base"
)


BM25_TOP_K = int(
    os.getenv(
        "BM25_TOP_K",
        "1000"
    )
)


HYBRID_TOP_K = int(
    os.getenv(
        "HYBRID_TOP_K",
        "100"
    )
)


FINAL_TOP_K = int(
    os.getenv(
        "FINAL_TOP_K",
        "5"
    )
)


BGE_BATCH_SIZE = int(
    os.getenv(
        "BGE_BATCH_SIZE",
        "128"
    )
)


# Smaller batch for CPU/cloud deployment.
RERANKER_BATCH_SIZE = int(
    os.getenv(
        "RERANKER_BATCH_SIZE",
        "8"
    )
)


# Maximum number of chunks sent to the expensive CrossEncoder.
RERANKER_MAX_CANDIDATES = int(
    os.getenv(
        "RERANKER_MAX_CANDIDATES",
        "150"
    )
)


BM25_WEIGHT = float(
    os.getenv(
        "BM25_WEIGHT",
        "0.45"
    )
)


SEMANTIC_WEIGHT = float(
    os.getenv(
        "SEMANTIC_WEIGHT",
        "0.55"
    )
)


CHUNK_SIZE = int(
    os.getenv(
        "RAG_CHUNK_SIZE",
        "700"
    )
)


CHUNK_OVERLAP = int(
    os.getenv(
        "RAG_CHUNK_OVERLAP",
        "120"
    )
)


# ============================================================
# 5. DEVICE SELECTION
# ============================================================

if torch.cuda.is_available():

    DEVICE = "cuda"

elif (
    hasattr(torch.backends, "mps")
    and
    torch.backends.mps.is_available()
):

    DEVICE = "mps"

else:

    DEVICE = "cpu"


# ============================================================
# 6. STARTUP INFORMATION
# ============================================================

print("\n" + "=" * 70)
print("AGENTIC MULTI-SCORE ENTERPRISE RAG")
print("=" * 70)

print(
    "\nBase directory:",
    BASE_DIR
)

print(
    "Dataset:",
    DATASET_FILE
)

print(
    "BM25 index:",
    BM25_INDEX_DIR
)

print(
    "Device:",
    DEVICE
)

print(
    "Gemini API key detected:",
    bool(GEMINI_API_KEY)
)

print(
    "Reranker batch size:",
    RERANKER_BATCH_SIZE
)

print(
    "Reranker max candidates:",
    RERANKER_MAX_CANDIDATES
)


# ============================================================
# 7. LOAD ENTERPRISE CORPUS
# ============================================================

print(
    "\nLoading enterprise corpus..."
)


docs_df = pd.read_parquet(
    DATASET_FILE,
    columns=[
        "doc_id",
        "source_type",
        "title",
        "content"
    ]
)


docs_df = (
    docs_df
    .reset_index(drop=True)
)


docs_df["title"] = (
    docs_df["title"]
    .fillna("")
    .astype(str)
)


docs_df["content"] = (
    docs_df["content"]
    .fillna("")
    .astype(str)
)


docs_df["retrieval_text"] = (
    docs_df["title"]
    + "\n"
    + docs_df["content"]
)


print(
    f"Documents loaded: "
    f"{len(docs_df):,}"
)


# ============================================================
# 8. LOAD BM25
# ============================================================

print(
    "\nLoading BM25 index..."
)


retriever = bm25s.BM25.load(
    str(BM25_INDEX_DIR),
    load_corpus=False
)


print(
    "BM25 ready."
)


# ============================================================
# 9. LOAD BGE
# ============================================================

print(
    "\nLoading BGE semantic model..."
)


embedding_model = SentenceTransformer(
    BGE_MODEL_NAME,
    device=DEVICE
)


print(
    "BGE-small ready."
)


# ============================================================
# 10. LOAD CROSSENCODER
# ============================================================

print(
    "\nLoading CrossEncoder..."
)


reranker = CrossEncoder(
    RERANKER_MODEL_NAME,
    device=DEVICE
)


print(
    "CrossEncoder ready."
)


# ============================================================
# 11. TEXT SPLITTER
# ============================================================

text_splitter = (
    RecursiveCharacterTextSplitter(
        chunk_size=CHUNK_SIZE,
        chunk_overlap=CHUNK_OVERLAP,
        separators=[
            "\n\n",
            "\n",
            ". ",
            " ",
            ""
        ]
    )
)


print(
    "Text splitter ready."
)


# ============================================================
# 12. SCORE NORMALIZATION
# ============================================================

def normalize_scores(series):

    series = pd.Series(
        series,
        dtype=float
    )

    minimum = series.min()
    maximum = series.max()

    if maximum == minimum:

        return pd.Series(
            np.zeros(
                len(series),
                dtype=float
            ),
            index=series.index
        )

    return (
        (series - minimum)
        /
        (maximum - minimum)
    )


# ============================================================
# 13. FULL-CORPUS BM25 SEARCH
# ============================================================

def full_bm25_search(
    query,
    top_k=BM25_TOP_K
):

    if not isinstance(
        query,
        str
    ):

        raise ValueError(
            "Query must be a string."
        )


    query = query.strip()


    if not query:

        raise ValueError(
            "Query cannot be empty."
        )


    query_tokens = bm25s.tokenize(
        [query],
        stopwords="english"
    )


    results, scores = (
        retriever.retrieve(
            query_tokens,
            k=top_k
        )
    )


    indices = np.asarray(
        results[0]
    )


    bm25_scores = np.asarray(
        scores[0],
        dtype=float
    )


    candidates = (
        docs_df
        .iloc[indices]
        .copy()
        .reset_index(drop=True)
    )


    candidates[
        "bm25_score"
    ] = bm25_scores


    candidates[
        "bm25_rank"
    ] = (
        np.arange(
            len(candidates)
        )
        + 1
    )


    return candidates


# ============================================================
# 14. GEMINI ANSWER GENERATION
# ============================================================

def generate_gemini_answer(
    question,
    context
):

    prompt = f"""
You are an enterprise knowledge-base assistant.

Answer the user's question using ONLY the retrieved
enterprise documents supplied below.

RULES:

1. Do not invent information.
2. Do not use outside knowledge.
3. Base the answer only on the retrieved evidence.
4. Give a direct and concise answer.
5. Preserve important names, numbers and dates exactly.
6. If multiple documents provide complementary evidence,
   combine the evidence carefully.
7. If sources conflict, explain the conflict.
8. If the retrieved documents do not contain enough
   information, say:

"I could not find enough information in the retrieved documents."

USER QUESTION:
{question}

RETRIEVED DOCUMENTS:
{context}

ANSWER:
"""


    response = requests.post(
        GEMINI_URL,

        headers={
            "Content-Type":
                "application/json",

            "x-goog-api-key":
                GEMINI_API_KEY
        },

        json={
            "contents": [
                {
                    "parts": [
                        {
                            "text":
                                prompt
                        }
                    ]
                }
            ]
        },

        timeout=120
    )


    if response.status_code != 200:

        raise RuntimeError(
            f"Gemini API error "
            f"{response.status_code}: "
            f"{response.text}"
        )


    data = response.json()


    try:

        answer = (
            data[
                "candidates"
            ][0][
                "content"
            ][
                "parts"
            ][0][
                "text"
            ]
        )

    except (
        KeyError,
        IndexError,
        TypeError
    ) as error:

        raise RuntimeError(
            "Unexpected Gemini response format."
        ) from error


    return answer.strip()


# ============================================================
# 15. ENTERPRISE RAG
# ============================================================

def enterprise_rag(
    question,
    bm25_k=BM25_TOP_K,
    hybrid_k=HYBRID_TOP_K,
    final_k=FINAL_TOP_K
):

    if not isinstance(
        question,
        str
    ):

        raise ValueError(
            "Question must be a string."
        )


    question = (
        question
        .strip()
    )


    if not question:

        raise ValueError(
            "Question cannot be empty."
        )


    total_start = (
        time.perf_counter()
    )


    print(
        "\n" + "=" * 70
    )

    print(
        "ENTERPRISE MULTI-SCORE RAG"
    )

    print(
        "=" * 70
    )


    print(
        "\nQuestion:"
    )

    print(
        question
    )


    # ========================================================
    # STAGE 1 — BM25
    # ========================================================

    print(
        "\n[1/5] BM25 retrieval..."
    )


    bm25_start = (
        time.perf_counter()
    )


    bm25_candidates = (
        full_bm25_search(
            question,
            top_k=bm25_k
        )
    )


    bm25_time = (
        time.perf_counter()
        - bm25_start
    )


    print(
        "BM25 candidates:",
        len(bm25_candidates)
    )


    # ========================================================
    # STAGE 2 — BGE SEMANTIC SCORING
    # ========================================================

    print(
        "\n[2/5] BGE semantic scoring..."
    )


    semantic_start = (
        time.perf_counter()
    )


    candidate_texts = (
        bm25_candidates[
            "retrieval_text"
        ]
        .astype(str)
        .tolist()
    )


    candidate_embeddings = (
        embedding_model.encode(
            candidate_texts,
            batch_size=BGE_BATCH_SIZE,
            normalize_embeddings=True,
            show_progress_bar=False,
            convert_to_numpy=True
        )
    )


    query_embedding = (
        embedding_model.encode(
            [question],
            batch_size=BGE_BATCH_SIZE,
            normalize_embeddings=True,
            show_progress_bar=False,
            convert_to_numpy=True
        )[0]
    )


    semantic_scores = (
        candidate_embeddings
        @ query_embedding
    )


    bm25_candidates[
        "semantic_score"
    ] = semantic_scores


    semantic_time = (
        time.perf_counter()
        - semantic_start
    )


    # Free the temporary embedding matrix as soon as scoring is done.
    del candidate_embeddings
    del query_embedding
    del candidate_texts


    # ========================================================
    # STAGE 3 — HYBRID RANKING
    # ========================================================

    print(
        "\n[3/5] Hybrid "
        f"{BM25_WEIGHT:.0%} BM25 + "
        f"{SEMANTIC_WEIGHT:.0%} BGE..."
    )


    hybrid_start = (
        time.perf_counter()
    )


    bm25_candidates[
        "bm25_norm"
    ] = normalize_scores(
        bm25_candidates[
            "bm25_score"
        ]
    )


    bm25_candidates[
        "semantic_norm"
    ] = normalize_scores(
        bm25_candidates[
            "semantic_score"
        ]
    )


    bm25_candidates[
        "hybrid_score"
    ] = (
        BM25_WEIGHT
        *
        bm25_candidates[
            "bm25_norm"
        ]
        +
        SEMANTIC_WEIGHT
        *
        bm25_candidates[
            "semantic_norm"
        ]
    )


    hybrid_docs = (
        bm25_candidates
        .sort_values(
            "hybrid_score",
            ascending=False
        )
        .head(hybrid_k)
        .reset_index(drop=True)
    )


    hybrid_docs[
        "hybrid_rank"
    ] = (
        np.arange(
            len(hybrid_docs)
        )
        + 1
    )


    hybrid_time = (
        time.perf_counter()
        - hybrid_start
    )


    print(
        "Hybrid top documents:",
        len(hybrid_docs)
    )


    # ========================================================
    # STAGE 4 — CHUNKING + CROSSENCODER
    # ========================================================

    print(
        "\n[4/5] CrossEncoder reranking..."
    )


    reranker_start = (
        time.perf_counter()
    )


    chunks = []


    for _, row in (
        hybrid_docs
        .iterrows()
    ):

        document_text = str(
            row[
                "content"
            ]
        )


        document_chunks = (
            text_splitter
            .split_text(
                document_text
            )
        )


        # Fallback for empty content.
        if not document_chunks:

            document_chunks = [
                document_text
            ]


        for chunk_number, chunk_text in enumerate(
            document_chunks
        ):

            chunks.append({

                "doc_id":
                    row[
                        "doc_id"
                    ],

                "source_type":
                    row[
                        "source_type"
                    ],

                "title":
                    row[
                        "title"
                    ],

                "chunk_id":
                    (
                        f"{row['doc_id']}_"
                        f"{chunk_number}"
                    ),

                "text":
                    chunk_text,

                "bm25_score":
                    float(
                        row[
                            "bm25_score"
                        ]
                    ),

                "bm25_norm":
                    float(
                        row[
                            "bm25_norm"
                        ]
                    ),

                "semantic_score":
                    float(
                        row[
                            "semantic_score"
                        ]
                    ),

                "semantic_norm":
                    float(
                        row[
                            "semantic_norm"
                        ]
                    ),

                "hybrid_score":
                    float(
                        row[
                            "hybrid_score"
                        ]
                    )
            })


    chunks_df = pd.DataFrame(
        chunks
    )


    print(
        "Chunks generated:",
        len(chunks_df)
    )


    if chunks_df.empty:

        raise RuntimeError(
            "No chunks were generated "
            "for CrossEncoder reranking."
        )


    # ========================================================
    # CROSSENCODER CANDIDATE PRESELECTION
    # ========================================================
    #
    # The old implementation sent every generated chunk to the
    # CrossEncoder. On the cloud CPU VM this produced roughly
    # 1,580 CrossEncoder pairs for some queries.
    #
    # The parent documents have already been ranked using BM25
    # and BGE, so use their hybrid score as a coarse filter and
    # run the expensive CrossEncoder only on the strongest
    # chunks.
    # ========================================================

    if "hybrid_score" not in chunks_df.columns:

        raise RuntimeError(
            "Chunks are missing hybrid_score "
            "required for CrossEncoder "
            "candidate preselection."
        )


    chunks_df[
        "hybrid_score"
    ] = pd.to_numeric(
        chunks_df[
            "hybrid_score"
        ],
        errors="coerce"
    ).fillna(
        0.0
    )


    rerank_candidates = (
        chunks_df
        .sort_values(
            "hybrid_score",
            ascending=False
        )
        .head(
            RERANKER_MAX_CANDIDATES
        )
        .reset_index(
            drop=True
        )
    )


    print(
        "Chunks selected for CrossEncoder:",
        len(rerank_candidates)
    )


    if rerank_candidates.empty:

        raise RuntimeError(
            "No candidates remained "
            "for CrossEncoder reranking."
        )


    # ========================================================
    # CROSSENCODER PAIRS
    # ========================================================

    rerank_pairs = [
        (
            question,
            str(chunk_text)
        )
        for chunk_text
        in rerank_candidates[
            "text"
        ]
    ]


    print(
        "CrossEncoder pairs:",
        len(rerank_pairs)
    )


    # ========================================================
    # CROSSENCODER INFERENCE
    # ========================================================

    reranker_scores = (
        reranker.predict(
            rerank_pairs,
            batch_size=RERANKER_BATCH_SIZE,
            show_progress_bar=False
        )
    )


    rerank_candidates[
        "reranker_score"
    ] = np.asarray(
        reranker_scores,
        dtype=float
    )


    # ========================================================
    # FINAL EVIDENCE SELECTION
    # ========================================================

    final_chunks = (
        rerank_candidates
        .sort_values(
            "reranker_score",
            ascending=False
        )
        .head(final_k)
        .reset_index(drop=True)
    )


    if final_chunks.empty:

        raise RuntimeError(
            "CrossEncoder did not produce "
            "any final evidence chunks."
        )


    final_chunks[
        "final_rank"
    ] = (
        np.arange(
            len(final_chunks)
        )
        + 1
    )


    reranker_time = (
        time.perf_counter()
        - reranker_start
    )


    print(
        "CrossEncoder reranking complete."
    )

    print(
        "Final evidence chunks:",
        len(final_chunks)
    )

    print(
        "CrossEncoder time:",
        round(
            reranker_time,
            2
        ),
        "seconds"
    )


    # ========================================================
    # STAGE 5 — GEMINI
    # ========================================================

    print(
        "\n[5/5] Generating Gemini answer..."
    )


    context_parts = []


    for _, row in (
        final_chunks
        .iterrows()
    ):

        context_parts.append(
            (
                f"DOCUMENT ID: "
                f"{row['doc_id']}\n\n"

                f"TITLE:\n"
                f"{row['title']}\n\n"

                f"SOURCE TYPE:\n"
                f"{row['source_type']}\n\n"

                f"CONTENT:\n"
                f"{row['text']}"
            )
        )


    context = (
        "\n\n"
        "========================================"
        "\n\n"
        .join(
            context_parts
        )
    )


    print(
        "Context documents:",
        len(final_chunks)
    )

    print(
        "Context characters:",
        len(context)
    )


    generation_start = (
        time.perf_counter()
    )


    answer = generate_gemini_answer(
        question,
        context
    )


    generation_time = (
        time.perf_counter()
        - generation_start
    )


    total_time = (
        time.perf_counter()
        - total_start
    )


    print(
        "Gemini generation complete."
    )

    print(
        "Generation time:",
        round(
            generation_time,
            2
        ),
        "seconds"
    )

    print(
        "Total RAG time:",
        round(
            total_time,
            2
        ),
        "seconds"
    )


    # ========================================================
    # SOURCE TABLE
    # ========================================================

    sources = (
        final_chunks[
            [
                "doc_id",
                "title",
                "source_type",
                "chunk_id",
                "bm25_score",
                "semantic_score",
                "hybrid_score",
                "reranker_score",
                "final_rank"
            ]
        ]
        .copy()
    )


    # ========================================================
    # HYBRID CANDIDATE TABLE
    # ========================================================

    hybrid_candidates = (
        hybrid_docs[
            [
                "doc_id",
                "title",
                "source_type",
                "bm25_score",
                "bm25_norm",
                "semantic_score",
                "semantic_norm",
                "hybrid_score",
                "hybrid_rank"
            ]
        ]
        .copy()
    )


    # ========================================================
    # RETURN
    # ========================================================

    return {

        "question":
            question,

        "answer":
            answer,

        "sources":
            sources,

        "hybrid_candidates":
            hybrid_candidates,

        "context":
            context,

        "timings": {

            "bm25_seconds":
                round(
                    bm25_time,
                    4
                ),

            "semantic_seconds":
                round(
                    semantic_time,
                    4
                ),

            "hybrid_seconds":
                round(
                    hybrid_time,
                    4
                ),

            "reranker_seconds":
                round(
                    reranker_time,
                    4
                ),

            "generation_seconds":
                round(
                    generation_time,
                    4
                ),

            "total_seconds":
                round(
                    total_time,
                    4
                )
        },

        "configuration": {

            "documents":
                len(
                    docs_df
                ),

            "bm25_top_k":
                bm25_k,

            "hybrid_top_k":
                hybrid_k,

            "reranker_candidates":
                len(
                    rerank_candidates
                ),

            "reranker_max_candidates":
                RERANKER_MAX_CANDIDATES,

            "reranker_batch_size":
                RERANKER_BATCH_SIZE,

            "final_top_k":
                final_k,

            "bm25_weight":
                BM25_WEIGHT,

            "semantic_weight":
                SEMANTIC_WEIGHT,

            "chunk_size":
                CHUNK_SIZE,

            "chunk_overlap":
                CHUNK_OVERLAP,

            "device":
                DEVICE,

            "embedding_model":
                BGE_MODEL_NAME,

            "reranker_model":
                RERANKER_MODEL_NAME
        }
    }


# ============================================================
# 16. INITIALIZATION TEST
# ============================================================

if __name__ == "__main__":

    print(
        "\n" + "=" * 70
    )

    print(
        "RAG BACKEND INITIALIZATION SUCCESSFUL"
    )

    print(
        "=" * 70
    )


    print(
        f"\nDocuments: "
        f"{len(docs_df):,}"
    )


    print(
        f"Dataset: "
        f"{DATASET_FILE}"
    )


    print(
        f"BM25 index: "
        f"{BM25_INDEX_DIR}"
    )


    print(
        f"Device: "
        f"{DEVICE}"
    )


    print(
        f"Reranker batch size: "
        f"{RERANKER_BATCH_SIZE}"
    )


    print(
        f"Reranker max candidates: "
        f"{RERANKER_MAX_CANDIDATES}"
    )


    print(
        "\nNo expensive RAG query was run."
    )