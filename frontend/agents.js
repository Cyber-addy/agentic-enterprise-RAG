const API_BASE_URL =
    window.APP_CONFIG.API_BASE_URL;

async function runAgentQuery(question) {
    const response = await fetch(
        `${API_BASE_URL}/api/query`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                query: question,
                conversationId: crypto.randomUUID()
            })
        }
    );

    if (!response.ok) {
        const error = await response.text();
        throw new Error(error);
    }

    return await response.json();
}


async function submitAgentQuery() {

    const input = document.getElementById("agent-query");
    const button = document.getElementById("run-agent");
    const status = document.getElementById("agent-status");

    const question = input.value.trim();

    if (!question) {
        status.textContent = "Please enter a question.";
        return;
    }

    button.disabled = true;
    status.textContent = "Agent is working...";

    try {

        const result = await runAgentQuery(question);

        // ANSWER
        document.getElementById(
            "agent-answer"
        ).textContent = result.answer || "No answer returned.";

        // EVIDENCE
        const evidence = result.agent?.evidenceSufficient;

        document.getElementById(
            "evidence-status"
        ).textContent = evidence
            ? "Sufficient"
            : "Insufficient";

        // ATTEMPTS
        document.getElementById(
            "agent-attempts"
        ).textContent = result.agent?.attempts ?? 1;

        // FINAL RETRIEVAL QUERY
        document.getElementById(
            "retrieval-query"
        ).textContent =
            result.agent?.retrievalQuery || question;

        // VALIDATION REASON
        document.getElementById(
            "validation-reason"
        ).textContent =
            result.agent?.validationReason || "—";

        // AGENT ACTIVITY
        const activityContainer =
            document.getElementById("agent-activity");

        activityContainer.innerHTML = "";

        const activity = result.agent?.activity || [];

        activity.forEach((step, index) => {

            const item = document.createElement("div");

            item.className = "activity-item";

            item.innerHTML = `
                <div class="activity-number">${index + 1}</div>

                <div>
                    <strong>${escapeHtml(step.step)}</strong>
                    <span class="activity-status">
                        ${escapeHtml(step.status)}
                    </span>

                    <p>
                        ${escapeHtml(step.details || "")}
                    </p>
                </div>
            `;

            activityContainer.appendChild(item);
        });

        status.textContent = "Agent completed successfully.";

    } catch (error) {

        console.error(error);

        status.textContent =
            `Agent error: ${error.message}`;

    } finally {

        button.disabled = false;
    }
}


function escapeHtml(value) {

    const div = document.createElement("div");

    div.textContent = String(value ?? "");

    return div.innerHTML;
}


document.addEventListener(
    "DOMContentLoaded",
    () => {

        document
            .getElementById("run-agent")
            .addEventListener(
                "click",
                submitAgentQuery
            );

    }
);