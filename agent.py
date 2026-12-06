# ============================================================
# AGENT.PY
# Agentic AI Controller for Enterprise Multi-Score RAG
# ============================================================

import os
import json
import requests

from rag_backend import enterprise_rag


# ============================================================
# 1. GEMINI CONFIGURATION
# ============================================================

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")

if not GEMINI_API_KEY:
    raise RuntimeError(
        "GEMINI_API_KEY environment variable is not set.\n"
        "Run:\n"
        'export GEMINI_API_KEY="YOUR_GEMINI_API_KEY"'
    )

GEMINI_API_KEY = GEMINI_API_KEY.strip()


# IMPORTANT:
# Keep this model URL the SAME as the working URL
# in rag_backend.py.
GEMINI_URL = (
    "https://generativelanguage.googleapis.com/v1beta/"
    "models/gemini-3.5-flash-lite:generateContent"
)


# ============================================================
# 2. AGENT LLM CALL
# ============================================================

def call_agent_llm(prompt):
    """
    Call Gemini for agent decisions such as:
    - evidence validation
    - query rewriting
    """

    response = requests.post(
        GEMINI_URL,
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": GEMINI_API_KEY
        },
        json={
            "contents": [
                {
                    "parts": [
                        {
                            "text": prompt
                        }
                    ]
                }
            ]
        },
        timeout=60
    )

    if response.status_code != 200:
        raise RuntimeError(
            f"Agent Gemini API error "
            f"{response.status_code}: "
            f"{response.text}"
        )

    data = response.json()

    try:
        return (
            data["candidates"][0]
            ["content"]["parts"][0]
            ["text"]
        )

    except (
        KeyError,
        IndexError,
        TypeError
    ) as error:

        raise RuntimeError(
            "Unexpected Gemini response format."
        ) from error


# ============================================================
# 3. EVIDENCE VALIDATION
# ============================================================

def validate_evidence(question, rag_result):
    """
    Determine whether the retrieved evidence is
    sufficient to answer the user's question.
    """

    context = rag_result.get(
        "context",
        ""
    )

    answer = rag_result.get(
        "answer",
        ""
    )

    prompt = f"""
You are an evidence validator for an enterprise
Retrieval-Augmented Generation system.

Your task is to determine whether the RETRIEVED
EVIDENCE contains enough information to answer
the USER QUESTION.

USER QUESTION:
{question}

RETRIEVED EVIDENCE:
{context}

GENERATED ANSWER:
{answer}

IMPORTANT RULES:

1. Judge the retrieved evidence itself.
2. Do not assume the generated answer is correct.
3. The answer must be supported by the evidence.
4. If important information required by the
   question is missing, mark the evidence as
   insufficient.
5. Do not use outside knowledge.

Return ONLY valid JSON using this exact structure:

{{
    "sufficient": true,
    "reason": "Short explanation",
    "missing_information": ""
}}

If evidence is insufficient:

{{
    "sufficient": false,
    "reason": "Short explanation",
    "missing_information": "Describe what information is missing"
}}
"""

    raw = call_agent_llm(
        prompt
    )

    raw = raw.strip()

    # Remove possible Markdown code fences
    if raw.startswith("```"):
        raw = raw.replace(
            "```json",
            ""
        )

        raw = raw.replace(
            "```",
            ""
        )

        raw = raw.strip()

    try:

        result = json.loads(
            raw
        )

        sufficient = result.get(
            "sufficient",
            False
        )

        # Handle accidental string values
        if isinstance(
            sufficient,
            str
        ):

            sufficient = (
                sufficient
                .strip()
                .lower()
                == "true"
            )

        else:

            sufficient = bool(
                sufficient
            )

        return {
            "sufficient":
                sufficient,

            "reason":
                str(
                    result.get(
                        "reason",
                        ""
                    )
                ),

            "missing_information":
                str(
                    result.get(
                        "missing_information",
                        ""
                    )
                )
        }

    except json.JSONDecodeError:

        return {
            "sufficient": False,

            "reason": (
                "Evidence validator returned "
                "an invalid JSON response."
            ),

            "missing_information": (
                "Evidence sufficiency could "
                "not be determined."
            )
        }


# ============================================================
# 4. QUERY REWRITING
# ============================================================

def rewrite_query(
    original_question,
    validation
):
    """
    Rewrite the original query when retrieved
    evidence is insufficient.
    """

    reason = validation.get(
        "reason",
        ""
    )

    missing_information = (
        validation.get(
            "missing_information",
            ""
        )
    )

    prompt = f"""
You are a search-query optimizer for an
enterprise knowledge-base retrieval system.

The retrieval system uses:

- BM25 lexical retrieval
- BGE semantic retrieval
- Hybrid ranking
- CrossEncoder reranking

ORIGINAL USER QUESTION:
{original_question}

WHY THE PREVIOUS RETRIEVAL WAS INSUFFICIENT:
{reason}

MISSING INFORMATION:
{missing_information}

Rewrite the ORIGINAL USER QUESTION to improve
retrieval.

RULES:

1. Preserve the original user's intent.
2. Do not invent facts.
3. Do not invent names.
4. Do not invent dates.
5. Do not invent identifiers.
6. Use clearer and more precise terminology.
7. Keep the query concise.
8. Return ONLY the rewritten query.
9. Do not provide explanations.
"""

    rewritten_query = (
        call_agent_llm(
            prompt
        )
        .strip()
    )

    # Remove possible quotation marks
    rewritten_query = (
        rewritten_query
        .strip('"')
        .strip("'")
        .strip()
    )

    # Fallback
    if not rewritten_query:
        return original_question

    return rewritten_query


# ============================================================
# 5. AGENTIC RAG CONTROLLER
# ============================================================

def run_agent(
    question,
    max_retries=1
):
    """
    Main Agentic AI controller.

    Workflow:

    User Query
        ↓
    Enterprise RAG
        ↓
    Evidence Validation
        ↓
    Sufficient?
       /   \
     Yes    No
      |      |
    Return   Query Rewrite
             |
             ↓
          Retry RAG
    """

    # --------------------------------------------------------
    # Validate user input
    # --------------------------------------------------------

    if not isinstance(
        question,
        str
    ):

        raise ValueError(
            "Question must be a string."
        )

    question = question.strip()

    if not question:

        raise ValueError(
            "Question cannot be empty."
        )

    # --------------------------------------------------------
    # Agent state
    # --------------------------------------------------------

    activity = []

    current_query = question

    final_result = None

    final_validation = None

    total_attempts = 0


    # ========================================================
    # AGENT LOOP
    # ========================================================

    for attempt in range(
        max_retries + 1
    ):

        total_attempts += 1

        print(
            "\n" +
            "=" * 70
        )

        print(
            f"AGENT RETRIEVAL ATTEMPT "
            f"{total_attempts}"
        )

        print(
            "=" * 70
        )

        print(
            "Retrieval query:"
        )

        print(
            current_query
        )


        # ----------------------------------------------------
        # Record query activity
        # ----------------------------------------------------

        activity.append({
            "step":
                "Query Analysis",

            "status":
                "Completed",

            "details":
                current_query
        })


        # ====================================================
        # CALL EXISTING ENTERPRISE RAG
        # ====================================================

        print(
            "\nCalling Enterprise RAG..."
        )

        rag_result = enterprise_rag(
            current_query
        )

        final_result = rag_result


        activity.append({
            "step":
                "Enterprise RAG",

            "status":
                "Completed",

            "details": (
                "BM25 → BGE → "
                "Hybrid → CrossEncoder → Gemini"
            )
        })


        # ====================================================
        # EVIDENCE VALIDATION
        # ====================================================

        print(
            "\nValidating retrieved evidence..."
        )

        validation = validate_evidence(
            current_query,
            rag_result
        )

        final_validation = validation


        if validation[
            "sufficient"
        ]:

            validation_status = (
                "Passed"
            )

        else:

            validation_status = (
                "Insufficient"
            )


        activity.append({
            "step":
                "Evidence Validation",

            "status":
                validation_status,

            "details":
                validation[
                    "reason"
                ]
        })


        print(
            "Evidence sufficient:",
            validation[
                "sufficient"
            ]
        )

        print(
            "Validation reason:",
            validation[
                "reason"
            ]
        )


        # ====================================================
        # SUFFICIENT EVIDENCE
        # ====================================================

        if validation[
            "sufficient"
        ]:

            print(
                "\nEvidence validation passed."
            )

            print(
                "Agent will return the answer."
            )

            break


        # ====================================================
        # INSUFFICIENT EVIDENCE
        # ====================================================

        print(
            "\nEvidence is insufficient."
        )


        # ----------------------------------------------------
        # Check whether retry is available
        # ----------------------------------------------------

        if attempt < max_retries:

            print(
                "\nRewriting query..."
            )

            rewritten_query = (
                rewrite_query(
                    original_question=
                        question,

                    validation=
                        validation
                )
            )


            activity.append({
                "step":
                    "Query Rewrite",

                "status":
                    "Completed",

                "details":
                    rewritten_query
            })


            print(
                "Rewritten query:"
            )

            print(
                rewritten_query
            )


            # ------------------------------------------------
            # Avoid duplicate retry
            # ------------------------------------------------

            if (
                rewritten_query
                .strip()
                .lower()
                ==
                current_query
                .strip()
                .lower()
            ):

                activity.append({
                    "step":
                        "Retry",

                    "status":
                        "Skipped",

                    "details": (
                        "The rewritten query "
                        "was identical to the "
                        "previous query."
                    )
                })

                print(
                    "\nRetry skipped because "
                    "the query did not change."
                )

                break


            # Use rewritten query
            current_query = (
                rewritten_query
            )


        # ----------------------------------------------------
        # No retries remaining
        # ----------------------------------------------------

        else:

            activity.append({
                "step":
                    "Retry Limit",

                "status":
                    "Reached",

                "details": (
                    "Maximum number of "
                    "retrieval retries reached."
                )
            })

            print(
                "\nMaximum retry limit reached."
            )


    # ========================================================
    # SAFETY CHECK
    # ========================================================

    if final_result is None:

        raise RuntimeError(
            "Agent failed to produce "
            "a RAG result."
        )


    if final_validation is None:

        final_validation = {
            "sufficient":
                False,

            "reason":
                "Evidence was not validated.",

            "missing_information":
                ""
        }


    # ========================================================
    # FINAL AGENT RESPONSE
    # ========================================================

    return {
        # Original user question
        "question":
            question,

        # Query used for final retrieval
        "retrieval_query":
            current_query,

        # Generated answer
        "answer":
            final_result.get(
                "answer",
                ""
            ),

        # Final sources
        "sources":
            final_result.get(
                "sources"
            ),

        # Hybrid candidates
        "hybrid_candidates":
            final_result.get(
                "hybrid_candidates"
            ),

        # Retrieved context
        "context":
            final_result.get(
                "context",
                ""
            ),

        # Agent evidence decision
        "evidence_sufficient":
            final_validation.get(
                "sufficient",
                False
            ),

        # Validation explanation
        "validation_reason":
            final_validation.get(
                "reason",
                ""
            ),

        # Missing evidence
        "missing_information":
            final_validation.get(
                "missing_information",
                ""
            ),

        # Number of retrieval attempts
        "attempts":
            total_attempts,

        # Agent execution history
        "agent_activity":
            activity
    }


# ============================================================
# 6. LOCAL TEST
# ============================================================

if __name__ == "__main__":

    print(
        "\n" +
        "=" * 70
    )

    print(
        "AGENTIC ENTERPRISE RAG TEST"
    )

    print(
        "=" * 70
    )


    # You can replace this later with
    # an actual benchmark question.
    test_question = (
        "What information is available "
        "in the knowledge base?"
    )


    try:

        result = run_agent(
            question=
                test_question,

            max_retries=1
        )


        print(
            "\n" +
            "=" * 70
        )

        print(
            "FINAL AGENT ANSWER"
        )

        print(
            "=" * 70
        )

        print(
            result["answer"]
        )


        print(
            "\n" +
            "=" * 70
        )

        print(
            "EVIDENCE VALIDATION"
        )

        print(
            "=" * 70
        )

        print(
            "Sufficient:",
            result[
                "evidence_sufficient"
            ]
        )

        print(
            "Reason:",
            result[
                "validation_reason"
            ]
        )

        print(
            "Missing information:",
            result[
                "missing_information"
            ]
        )


        print(
            "\n" +
            "=" * 70
        )

        print(
            "AGENT EXECUTION"
        )

        print(
            "=" * 70
        )

        print(
            "Retrieval attempts:",
            result[
                "attempts"
            ]
        )

        print(
            "Final retrieval query:",
            result[
                "retrieval_query"
            ]
        )


        print(
            "\nAGENT ACTIVITY:"
        )


        for step in result[
            "agent_activity"
        ]:

            print(
                f"\n• {step['step']}"
            )

            print(
                f"  Status: "
                f"{step['status']}"
            )

            print(
                f"  Details: "
                f"{step['details']}"
            )


        print(
            "\n" +
            "=" * 70
        )

        print(
            "FINAL SOURCES"
        )

        print(
            "=" * 70
        )

        print(
            result[
                "sources"
            ]
        )


    except Exception as error:

        print(
            "\nAGENT ERROR:"
        )

        print(
            str(error)
        )